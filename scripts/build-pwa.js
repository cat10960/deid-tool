"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const srcDir = path.join(root, "src");
const pwaDir = path.join(root, "pwa");
const outDir = path.join(root, "dist-pwa");
const pkgPath = path.join(root, "package.json");

const noBump = process.argv.includes("--no-bump");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

let currentVer = String(pkg.appVersion || "1.1");
if (!noBump) {
  const parts = currentVer.split(".").map((n) => parseInt(n, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) ? parts[1] + 1 : 2;
  currentVer = `${major}.${minor}`;
  pkg.appVersion = currentVer;
  pkg.version = `${major}.${minor}.0`;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

const verTag = `v${currentVer}`;
fs.mkdirSync(outDir, { recursive: true });

// 複製 src 內的 JS 檔案
for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith(".js")) {
    fs.copyFileSync(path.join(srcDir, file), path.join(outDir, file));
  }
}

// 複製 PWA 靜態資源
for (const file of ["manifest.webmanifest", "sw-register.js", "icon-192.png", "icon-512.png"]) {
  fs.copyFileSync(path.join(pwaDir, file), path.join(outDir, file));
}

// 產生帶版號的 Service Worker
const swCode = fs
  .readFileSync(path.join(pwaDir, "sw.template.js"), "utf8")
  .replace(/\{\{VERSION\}\}/g, verTag);
fs.writeFileSync(path.join(outDir, "sw.js"), swCode, "utf8");

// 產生 PWA 版 index.html（允許同源 Service Worker，維持封鎖外部連線）
const pwaHeadMeta = [
  '<link rel="manifest" href="manifest.webmanifest">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<meta name="apple-mobile-web-app-title" content="文件去識別化">',
  '<link rel="apple-touch-icon" href="icon-192.png">',
  '<meta name="theme-color" content="#1f7ae0">'
].join("\n");

let html = fs
  .readFileSync(path.join(srcDir, "index.html"), "utf8")
  .replace(/worker-src blob:;/, "worker-src 'self' blob:;")
  .replace(/connect-src blob: data:;/, "connect-src 'self' blob: data:;")
  .replace(/<title>文件去識別化工具[^<]*<\/title>/, `<title>文件去識別化工具 ${verTag}</title>`)
  .replace(/<span class="ver">[^<]*<\/span>/, `<span class="ver">${verTag}</span>`)
  .replace(/<\/head>/, `${pwaHeadMeta}\n</head>`)
  .replace(/<\/body>/, `<script src="sw-register.js"></script>\n</body>`);

fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");

// 同步複製到 docs/ 供 GitHub Pages 自動發佈
const docsDir = path.join(root, "docs");
fs.mkdirSync(docsDir, { recursive: true });
for (const file of fs.readdirSync(outDir)) {
  fs.copyFileSync(path.join(outDir, file), path.join(docsDir, file));
}

console.log(`Built PWA ${verTag} in ${outDir} (and synced to ${docsDir})`);
