# 文件去識別化工具（跨平台完全離線專案）

本專案從 `V1.95` 整理而成，**一份原始碼同時支援**：
1. **Windows 電腦版**（Electron 免安裝 `.exe`，保留原本介面與功能）
2. **iPhone / iPad / Windows 跨平台單檔離線版**（單一 `.html` 檔，完全不連網）

## 資料夾結構
- `src/`：共用核心程式碼（`index.html`、`core.js`、`ui.js`、`assets.js` 與離線函式庫）
- `desktop/`：Windows Electron 桌面外殼（`main.js`、`preload.js`）
- `scripts/build-single-html.js`：一鍵將 `src/` 打包成單一離線 `.html` 檔
- `dist/`：產出的可執行檔／單檔 HTML 放置處

## 產生單一離線 HTML 檔（iPhone / iPad / Windows 共用）
```bash
npm run build:html
```
執行後會產生 `dist/文件去識別化工具_跨平台離線版.html`（完全離線，無外部網路請求）。

### 在 iPhone / iPad 使用方式
因 iOS/iPadOS 內建「檔案」App 直接點開 `.html` 會停用 JavaScript，請使用 App Store 免費的離線 HTML 檢視器（或本地網頁瀏覽器 App）開啟此 `.html` 檔即可完整離線運作。
