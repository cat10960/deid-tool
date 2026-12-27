"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopAPI", {
  openFile: () => ipcRenderer.invoke("open-file"),
  openOcrFile: () => ipcRenderer.invoke("open-ocr-file"),
  saveFile: (filename, data) => ipcRenderer.invoke("save-file", filename, data),
  getSettings: () => ipcRenderer.invoke("get-settings"),
  setManualZoom: (manual) => ipcRenderer.invoke("set-manual-zoom", manual),
  onZoom: (cb) => ipcRenderer.on("zoom-changed", (_e, st) => cb(st))
});
