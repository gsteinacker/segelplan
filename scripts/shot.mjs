// Screenshot-Werkzeug: node scripts/shot.mjs <out.png> [js-to-eval-before] [waitMs]
import puppeteer from 'puppeteer-core';
const [,, out = '/tmp/shot.png', pre = '', wait = '6000', w = '1600', h = '1000', textSel = ''] = process.argv;
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${w},${h}`],
});
const page = await browser.newPage();
await page.setViewport({ width: +w, height: +h, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(process.env.SHOT_URL ?? 'http://localhost:5199/', { waitUntil: 'networkidle0' });
await page.evaluate(() => document.getElementById('intro')?.remove());
if (pre) { await new Promise(r => setTimeout(r, 1500)); await page.evaluate(pre); }
await new Promise((r) => setTimeout(r, +wait));
await page.screenshot({ path: out });
if (textSel) console.log(await page.evaluate((sel) => [...document.querySelectorAll(sel)].map(e => e.innerText).join('\n---\n'), textSel));
console.log(logs.filter(l => !l.includes('[vite]')).slice(0, 30).join('\n'));
await browser.close();
