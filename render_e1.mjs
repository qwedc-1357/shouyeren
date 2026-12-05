// E1 逐帧渲染：Playwright + 确定性 render(t)
import { chromium } from 'playwright';
import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';

const FPS = 30, DUR = 210;
const dir = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(path.join(dir, 'frames/e1'), { recursive: true });

const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('pageerror', e => { console.error('PAGEERROR', e.message); process.exit(2); });
await page.goto(pathToFileURL(path.join(dir, 'render.html')).href);
await page.waitForFunction('window.READY === true', { timeout: 20000 });

const total = DUR * FPS;
const t0 = Date.now();
for (let i = 0; i < total; i++) {
  const t = i / FPS;
  await page.evaluate(tt => window.render(tt), t);
  await page.screenshot({ path: path.join(dir, `frames/e1/${String(i + 1).padStart(6, '0')}.png`), type: 'png' });
  if (i % 300 === 0) console.log(`frame ${i + 1}/${total} ${(Date.now() - t0) / 1000}s`);
}
console.log(`DONE ${total} frames in ${(Date.now() - t0) / 1000}s`);
await browser.close();
