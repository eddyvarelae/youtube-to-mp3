// Renders build/icon-src.html with Electron into build/icon.png (512) and build/icon.icns.
// Run: npm run icon
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const buildDir = path.join(__dirname, '..', 'build');
const iconset = path.join(buildDir, 'icon.iconset');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1024,
    height: 1024,
    frame: false,
    webPreferences: { offscreen: true },
  });
  await win.loadFile(path.join(buildDir, 'icon-src.html'));
  await win.webContents.executeJavaScript("document.documentElement.style.zoom = '2'; document.fonts.ready.then(() => true)");
  await new Promise((r) => setTimeout(r, 600));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  const big = img.resize({ width: 1024, height: 1024 });

  fs.rmSync(iconset, { recursive: true, force: true });
  fs.mkdirSync(iconset, { recursive: true });
  fs.writeFileSync(path.join(iconset, 'icon_512x512@2x.png'), big.toPNG());
  for (const s of [16, 32, 128, 256, 512]) {
    fs.writeFileSync(path.join(iconset, `icon_${s}x${s}.png`), big.resize({ width: s, height: s }).toPNG());
    if (s !== 512) {
      fs.writeFileSync(path.join(iconset, `icon_${s}x${s}@2x.png`), big.resize({ width: s * 2, height: s * 2 }).toPNG());
    }
  }
  fs.writeFileSync(path.join(buildDir, 'icon.png'), big.resize({ width: 512, height: 512 }).toPNG());
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(buildDir, 'icon.icns')]);
  console.log('wrote build/icon.png, build/icon.iconset/, build/icon.icns');
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
