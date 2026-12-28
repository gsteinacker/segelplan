// Bilder für die Kacheln der Segelschule (segelschule/bilder/*.webp) neu aufnehmen: `npx tsx scripts/screenshots.ts`.
// Startet Vite selbst und nimmt Segelplan, Hafenkino und Kartentisch mit Chrome auf (CHROME_PATH wie bei den
// Browser-Tests). Das Bild der Auguste (auguste.jpg) stammt von der Webseite und wird hier nicht erzeugt.
// Nur einzelne Bilder: Namen als Argumente, z. B. `npm run screenshots -- kartentisch`.
//
// Dazu die Bilder der Neuerungen (segelschule/bilder/neues/*.webp, ADR 0039): `npm run screenshots -- neues` nimmt alle auf,
// `npm run screenshots -- neues/helgoland` eines. Ohne Argument entstehen nur die Kacheln.

import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { starteChrome } from './chrome';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'segelschule/bilder');
const CHROME = process.env.CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.error('Kein Chrome gefunden – CHROME_PATH setzen.'); process.exit(1); }
const wahl = process.argv.slice(2);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SHOTS: { name: string; path: string; wait: number; zoom?: { x: number; y: number; klicks: number } }[] = [
  { name: 'segelplan', path: 'segelplan/?boot=auguste', wait: 6000 },
  { name: 'hafenkino', path: 'hafenkino/?boot=auguste', wait: 4000 },
  // etwas hineingezoomt, damit Namen und Seezeichen auf der Kachel lesbar sind
  { name: 'kartentisch', path: 'kartentisch/?karte=suedsee', wait: 2500, zoom: { x: 640, y: 430, klicks: 3 } },
];

/** Szenen im Hafenkino für die Neuerungen: Boot und Kamera stehen fest, die Bedienung ist ausgeblendet. Lagen in m wie im
 *  Hafenplan (x Osten, y Norden), h Höhe über dem Wasser. */
interface Szene {
  name: string; hafen: string; boot: { x: number; y: number; kurs: number }; kamera: [x: number, y: number, h: number]; blick: [x: number, y: number, h: number];
  zeit?: 'abend' | 'nacht'; /** ohne Angabe leer */ belegung?: string; bruecke?: boolean;
  /** anderes Boot als die Auguste (id aus boats.ts) */
  schiff?: string;
  /** Wind (kn, aus °): Das Boot segelt damit kurz, bis die Segel stehen */
  wind?: [kn: number, aus: number];
  /** unter Maschine statt unter Segeln */
  motor?: boolean;
  /** Tele: vergrößert das Bild, ohne näher heranzugehen */
  zoom?: number;
}
const SZENEN: Szene[] = [
  { name: 'abend', hafen: 'dubrovnik', schiff: 'schoner', boot: { x: -70, y: -420, kurs: -20 }, kamera: [-54.6, -444.8, 2.2], blick: [-109, -361, 20.7], zeit: 'abend', wind: [16, 45] },
  { name: 'flensburg', hafen: 'flensburg', boot: { x: -52, y: -150, kurs: 215 }, kamera: [-22, -118, 5], blick: [-118, -232, 12], motor: true },
  { name: 'svendborg', hafen: 'svendborg-stadt', boot: { x: 232, y: 385, kurs: 20 }, kamera: [262, 362, 5], blick: [205, 425, 7], motor: true },
  { name: 'hamburg', hafen: 'hamburg', boot: { x: -40, y: -345, kurs: 60 }, kamera: [-95, -385, 6], blick: [180, -330, 26], motor: true },
  { name: 'middelfart', hafen: 'middelfart', boot: { x: -215, y: -30, kurs: 165 }, kamera: [-238, 6, 9], blick: [-150, -130, 6], motor: true },
  { name: 'dubrovnik', hafen: 'dubrovnik', schiff: 'avenir', boot: { x: 150, y: -95, kurs: 290 }, kamera: [185, -112, 5], blick: [-60, -40, 14] },
  { name: 'muring', hafen: 'korcula', schiff: 'avenir', boot: { x: -78, y: -170, kurs: -30 }, kamera: [-66, -200, 6], blick: [-94, -166, 3], motor: true, belegung: 'voll' },
  { name: 'avenir', hafen: 'birkholm', schiff: 'avenir', boot: { x: 3, y: -30, kurs: 100 }, kamera: [-4.5, -37.5, 3], blick: [3, -29.6, 1.5], motor: true, zoom: 1.35 },
  { name: 'auguste', hafen: 'dyvig', schiff: 'auguste', boot: { x: 285, y: 520, kurs: 40 }, kamera: [275.5, 505.5, 3.3], blick: [284.6, 518.4, 1.7], motor: true, zoom: 2.3 },
  { name: 'trogir', hafen: 'trogir', schiff: 'avenir', boot: { x: 5, y: 28, kurs: 14 }, kamera: [-28, 8, 6], blick: [45, 78, 9] },
  { name: 'faaborg', hafen: 'faaborg-stadt', boot: { x: 292, y: -205, kurs: 60 }, kamera: [262, -218, 7], blick: [345, -190, 6], motor: true, zoom: 1.1 },
  { name: 'aeroeskoebing', hafen: 'aeroeskoebing', boot: { x: -395, y: 590, kurs: 330 }, kamera: [-352, 560, 5], blick: [-440, 640, 4], motor: true, zoom: 1.2 },
  { name: 'dyvig-ufer', hafen: 'dyvig', boot: { x: 285, y: 520, kurs: 40 }, kamera: [300, 470, 5], blick: [265, 600, 6], motor: true, zoom: 1.2 },
  { name: 'birkholm', hafen: 'birkholm', boot: { x: 3, y: -30, kurs: 100 }, kamera: [22, -62, 6], blick: [2, 20, 2], motor: true, zoom: 1.4 },
  { name: 'bagenkop', hafen: 'bagenkop', schiff: 'sunbeam40', boot: { x: -3, y: -8, kurs: 75 }, kamera: [-17, -27, 4.5], blick: [5, 16, 3.5], motor: true },
  { name: 'soenderborg', hafen: 'soenderborg-stadt', boot: { x: -123, y: 236, kurs: -86 }, kamera: [-100, 178, 8], blick: [-126, 262, 8], bruecke: true },
  { name: 'dyvig', hafen: 'dyvig', boot: { x: -352, y: -468, kurs: 20 }, kamera: [-322, -414, 4.5], blick: [-342, -450, 1.5] },
  { name: 'zierikzee', hafen: 'zierikzee', boot: { x: 815, y: 566, kurs: 15 }, kamera: [778, 552, 9], blick: [880, 600, 9] },
  { name: 'nacht', hafen: 'terschelling', boot: { x: -48, y: 75, kurs: 95 }, kamera: [-10, 20, 7], blick: [-130, 155, 17], zeit: 'nacht', zoom: 1.3 },
  { name: 'helgoland', hafen: 'helgoland', boot: { x: -1660, y: 1330, kurs: 60 }, kamera: [-1700, 1285, 7], blick: [-1560, 1420, 20] },
  { name: 'pula', hafen: 'pula', boot: { x: 560, y: 20, kurs: -70 }, kamera: [505, 60, 7], blick: [780, -45, 18], zoom: 1.7 },
  { name: 'knallvoll', hafen: 'marstal', boot: { x: -395, y: 300, kurs: -88 }, kamera: [-430, 345, 28], blick: [-385, 240, 0], belegung: 'knallvoll', motor: true },
  { name: 'ankern', hafen: 'krivica', boot: { x: 105, y: 85, kurs: -110 }, kamera: [85, 50, 9], blick: [125, 170, 6], motor: true },
  { name: 'schleuse', hafen: 'schleuse', boot: { x: 2.5, y: 0, kurs: 90 }, kamera: [-9, -34, 13], blick: [3, 14, 0], motor: true },
];

mkdirSync(join(OUT, 'neues'), { recursive: true });
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1', open: false }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls!.local[0];
const browser = await starteChrome({ executablePath: CHROME, protocolTimeout: 300_000, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const s of SHOTS.filter((s) => !wahl.length || wahl.includes(s.name))) {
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
  const neues = (name: string) => wahl.includes('neues') || wahl.includes(`neues/${name}`);
  const seite = async (pfad: string, breite = 960, hoehe = 600) => {
    const page = await browser.newPage();
    await page.setViewport({ width: breite, height: hoehe });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "hoch");');
    await page.goto(base + pfad, { waitUntil: 'load', timeout: 120_000 });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 120_000 });
    // ohne Grafikkarte schaltete das Hafenkino sonst auf „Einfach“ zurück
    await page.evaluate(() => { (window as any).__hafen.stage.onRawFrame.splice(0); });
    return page;
  };
  const speichere = async (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) => {
    await page.screenshot({ clip, path: join(OUT, 'neues', `${name}.webp`) as `${string}.webp`, type: 'webp', quality: 80 });
    console.log(`neues/${name}.webp`);
    await page.close();
  };
  for (const s of SZENEN.filter((s) => neues(s.name))) {
    const page = await seite(`hafenkino/?boot=${s.schiff ?? 'auguste'}&hafen=${s.hafen}&belegung=${s.belegung ?? 'leer'}&zeit=${s.zeit ?? 'tag'}`);
    await page.evaluate(async (s) => {
      const H = (window as any).__hafen, S = H.stage;
      if (s.motor) [...document.querySelectorAll<HTMLElement>('#startleiste button')].find((b) => b.textContent === 'Maschine')!.click();
      document.querySelector<HTMLButtonElement>('#startleiste .los')!.click();
      const hin = () => Object.assign(H.sim, { x: s.boot.x, y: s.boot.y, psi: (s.boot.kurs * Math.PI) / 180, u: 0, v: 0, r: 0 });
      hin();
      if (s.wind) { [H.st.windKn, H.st.windFromDeg] = s.wind; H.sim.u = 3; await new Promise((f) => setTimeout(f, 4000)); }
      if (s.bruecke) { // die Brücke öffnet für das wartende Boot
        H.test.warp = 4;
        for (let i = 0; i < 150 && H.klapp[0].auf < 1; i++) { await new Promise((f) => setTimeout(f, 200)); hin(); }
        H.test.warp = 1;
      }
      H.setPaused(true); H.setCam('frei');
      S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
      hin();
    }, s);
    await sleep(1500); // Boot und Wasser rücken nach, erst danach steht die Kamera fest
    await page.evaluate((s) => {
      const S = (window as any).__hafen.stage;
      S.camera.position.set(s.kamera[0], s.kamera[2], -s.kamera[1]); S.controls.target.set(s.blick[0], s.blick[2], -s.blick[1]);
      S.camera.zoom = s.zoom ?? 1; S.camera.updateProjectionMatrix();
    }, s);
    await page.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' });
    await sleep(4000);
    await speichere(page, s.name);
  }
  if (neues('revierkarte')) {
    const page = await seite('hafenkino/?boot=auguste&hafen=marstal', 1280, 800);
    await page.evaluate(() => document.querySelector<HTMLElement>('.sl-hafen')!.click());
    await page.waitForSelector('.rk-blatt');
    await sleep(2500);
    await speichere(page, 'revierkarte', { x: 20, y: 190, width: 640, height: 400 });
  }
} finally {
  await browser.close();
  await server.close();
}
