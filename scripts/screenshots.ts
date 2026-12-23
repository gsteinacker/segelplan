// Bilder für die Kacheln der Segelschule (segelschule/bilder/*.webp) neu aufnehmen: `npx tsx scripts/screenshots.ts`.
// Startet Vite selbst und nimmt Segelplan, Hafenkino und Kartentisch mit Chrome auf (CHROME_PATH wie bei den
// Browser-Tests). Das Bild der Auguste (auguste.jpg) stammt von der Webseite und wird hier nicht erzeugt.
// Nur einzelne Bilder: Namen als Argumente, z. B. `npm run screenshots -- kartentisch`.

import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { starteChrome } from './chrome';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'segelschule/bilder');
const CHROME = process.env.CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.error('Kein Chrome gefunden – CHROME_PATH setzen.'); process.exit(1); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SHOTS: { name: string; path: string; wait: number; zoom?: { x: number; y: number; klicks: number } }[] = [
  { name: 'segelplan', path: 'segelplan/?boot=auguste', wait: 6000 },
  { name: 'hafenkino', path: 'hafenkino/?boot=auguste', wait: 4000 },
  // etwas hineingezoomt, damit Namen und Seezeichen auf der Kachel lesbar sind
  { name: 'kartentisch', path: 'kartentisch/?karte=suedsee', wait: 2500, zoom: { x: 640, y: 430, klicks: 3 } },
];

mkdirSync(OUT, { recursive: true });
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1', open: false }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls!.local[0];
const browser = await starteChrome({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const s of SHOTS.filter((s) => process.argv.length <= 2 || process.argv.slice(2).includes(s.name))) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
    await page.goto(base + s.path, { waitUntil: 'networkidle0' });
    // Startfenster schließen (wie ein Klick auf „Los“)
    await page.evaluate(() => { document.querySelector<HTMLButtonElement>('#intro button, #startleiste .los')?.click(); });
    await sleep(s.wait);
    // Segelplan: Die Suche nach dem perfekten Trimm läuft im Worker, erst danach steht der Knopf wieder richtig
    await page.waitForFunction(() => !document.querySelector('#busy.on') && ![...document.querySelectorAll('button')].some((b) => /^Suche\s*(…|\.\.\.)/.test(b.textContent ?? '')), { timeout: 60000 });
    await sleep(600); // „rechnet“ blendet aus
    if (s.zoom) {
      await page.mouse.move(s.zoom.x, s.zoom.y);
      for (let i = 0; i < s.zoom.klicks; i++) { await page.mouse.wheel({ deltaY: -100 }); await sleep(300); }
      await sleep(1500);
    }
    await page.screenshot({ path: join(OUT, `${s.name}.webp`) as `${string}.webp`, type: 'webp', quality: 78 });
    console.log(`${s.name}.webp`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
