"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const srcDir = path.join(root, "src");
const distDir = path.join(root, "dist");
const pkgPath = path.join(root, "package.json");

const noBump = process.argv.includes("--no-bump");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

let currentVer = String(pkg.appVersion || "1.0");
if (!noBump) {
  const parts = currentVer.split(".").map((n) => parseInt(n, 10));
  const major = Number.isFinite(parts[0]) ? parts[0] : 1;
  const minor = Number.isFinite(parts[1]) ? parts[1] + 1 : 1;
  currentVer = `${major}.${minor}`;
  pkg.appVersion = currentVer;
  pkg.version = `${major}.${minor}.0`;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

const verTag = `v${currentVer}`;
const outFile = path.join(distDir, `文件去識別化工具_跨平台離線版_${verTag}.html`);

fs.mkdirSync(distDir, { recursive: true });

// 單檔離線版需要允許 inline <script>，同時維持完全封鎖任何外部連線的 CSP
let origHtml = fs
  .readFileSync(path.join(srcDir, "index.html"), "utf8")
  .replace(
    /script-src 'self' blob: 'wasm-unsafe-eval';/,
    "script-src 'self' 'unsafe-inline' blob: 'wasm-unsafe-eval';"
  )
  .replace(/<title>文件去識別化工具[^<]*<\/title>/, `<title>文件去識別化工具 ${verTag}</title>`)
  .replace(/<span class="ver">[^<]*<\/span>/, `<span class="ver">${verTag}</span>`);

const scriptTagRe = /<script src="([^"]+)"><\/script>/g;
let result = "";
let lastIndex = 0;
let m;

while ((m = scriptTagRe.exec(origHtml)) !== null) {
  result += origHtml.slice(lastIndex, m.index);
  const jsPath = path.join(srcDir, m[1]);
  const code = fs.readFileSync(jsPath, "utf8").replace(/<\/script>/gi, "<\\/script>");
  result += `<script>\n${code}\n</script>`;
  lastIndex = scriptTagRe.lastIndex;
}
result += origHtml.slice(lastIndex);

fs.writeFileSync(outFile, result, "utf8");
const mb = (Buffer.byteLength(result, "utf8") / (1024 * 1024)).toFixed(2);
console.log(`Built ${verTag}: ${outFile} (${mb} MB)`);
