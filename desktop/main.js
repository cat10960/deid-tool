"use strict";
const { app, BrowserWindow, dialog, ipcMain, session, Menu, screen } = require("electron");
const fs = require("fs");
const path = require("path");

// V1.95 單檔版：設定固定存在 AppData（不隨暫存解壓目錄消失，跨版本保留）
try {
  app.setPath("userData", path.join(app.getPath("appData"), "文件去識別化工具"));
} catch (e) {}

let blockedRequests = 0;
/* 記住視窗大小/位置與整體縮放；拖曳視窗邊框時內容等比例縮放
   （以 1600px 寬為基準，視窗變大內容跟著放大、變小跟著縮小） */
const settingsPath = () => path.join(app.getPath("userData"), "deid-settings.json");
let settings = { bounds: null, manualZoom: 1 };
function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), "utf8"));
    if (raw && typeof raw === "object") settings = { ...settings, ...raw };
  } catch (e) { /* 第一次開啟沒有設定檔 */ }
  if (!Number.isFinite(settings.manualZoom)) settings.manualZoom = 1;
  settings.manualZoom = Math.max(0.5, Math.min(2, settings.manualZoom));
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(settingsPath(), JSON.stringify(settings)); } catch (e) {}
  }, 300);
}
function zoomState(win) {
  const b = win.getBounds();
  const auto = Math.max(0.7, Math.min(1.5, b.width / 1600));
  const factor = Math.max(0.4, Math.min(2.5, settings.manualZoom * auto));
  return { manualZoom: settings.manualZoom, auto, factor };
}
function applyZoom(win) {
  const st = zoomState(win);
  win.webContents.setZoomFactor(st.factor);
  if (!win.webContents.isDestroyed())
    win.webContents.send("zoom-changed", st);
  return st;
}
function validBounds(b) {
  if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) return null;
  if (b.width < 900 || b.height < 600) return null;
  const area = screen.getDisplayMatching(b).workArea;
  const x = Math.max(area.x - b.width + 200, Math.min(b.x, area.x + area.width - 200));
  const y = Math.max(area.y, Math.min(b.y, area.y + area.height - 100));
  return { x, y, width: Math.min(b.width, area.width), height: Math.min(b.height, area.height) };
}

function createWindow() {
  const saved = validBounds(settings.bounds);
  const win = new BrowserWindow({
    width: saved ? saved.width : 1600,
    height: saved ? saved.height : 1000,
    x: saved ? saved.x : undefined,
    y: saved ? saved.y : undefined,
    minWidth: 1000,
    minHeight: 650,
    title: "文件去識別化工具 V1.95",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) event.preventDefault();
  });
  win.webContents.on("did-finish-load", () => applyZoom(win));
  let resizeTimer = null;
  const remember = () => {
    settings.bounds = win.getBounds();
    saveSettings();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => applyZoom(win), 120);
  };
  win.on("resize", remember);
  win.on("move", remember);
  win.on("close", () => { settings.bounds = win.getBounds(); saveSettings(); });
  win.loadFile(path.join(__dirname, "..", "src", "index.html"));
  return win;
}

app.whenReady().then(() => {
  loadSettings();
  // 完全離線：封鎖所有網路請求（http/https/ws/wss），只允許本機檔案與 blob/data
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    if (/^(https?|wss?):/i.test(details.url)) {
      blockedRequests++;
      callback({ cancel: true });
    } else {
      callback({});
    }
  });
  // 拒絕所有權限請求（相機、麥克風、定位等都不需要）
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));

  ipcMain.handle("get-settings", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return zoomState(win);
  });
  ipcMain.handle("set-manual-zoom", (event, manual) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    settings.manualZoom = Math.max(0.5, Math.min(2, Number(manual) || 1));
    saveSettings();
    return applyZoom(win);
  });

  ipcMain.handle("open-file", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showOpenDialog(win, {
      title: "選要去識別化的檔案",
      properties: ["openFile"],
      filters: [
        { name: "支援的檔案（Word、Excel、PDF、圖片）",
          extensions: ["docx", "xlsx", "pdf", "png", "jpg", "jpeg", "webp", "bmp", "gif", "tif", "tiff"] },
        { name: "所有檔案", extensions: ["*"] }
      ]
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const filePath = res.filePaths[0];
    const data = await fs.promises.readFile(filePath);
    return { canceled: false, name: path.basename(filePath), data: new Uint8Array(data) };
  });

  ipcMain.handle("open-ocr-file", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const res = await dialog.showOpenDialog(win, {
      title: "選要 OCR 識別文字的檔案（PDF 或圖片，產出可選取文字的 PDF）",
      properties: ["openFile"],
      filters: [
        { name: "PDF 或圖片",
          extensions: ["pdf", "png", "jpg", "jpeg", "webp", "bmp", "gif", "tif", "tiff"] },
        { name: "所有檔案", extensions: ["*"] }
      ]
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    const filePath = res.filePaths[0];
    const data = await fs.promises.readFile(filePath);
    return { canceled: false, name: path.basename(filePath), data: new Uint8Array(data) };
  });

  ipcMain.handle("save-file", async (event, filename, data) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const ext = (String(filename).split(".").pop() || "").toLowerCase();
    const res = await dialog.showSaveDialog(win, {
      title: "儲存去識別化檔案",
      defaultPath: filename,
      filters: ext ? [{ name: ext.toUpperCase() + " 檔案", extensions: [ext] }] : []
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    await fs.promises.writeFile(res.filePath, Buffer.from(data));
    return { canceled: false, path: res.filePath };
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
