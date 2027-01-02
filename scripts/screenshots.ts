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
  /** Kachel der Startseite der Segelschule statt Bild einer Neuerung */
  kachel?: boolean;
}
const SZENEN: Szene[] = [
  // Die untere Hälfte liegt auf der Startseite unter Text: Boot und Feuerschiff stehen darum oben im Bild
  { name: 'hafenkino', kachel: true, hafen: 'cuxhaven', belegung: 'normal', wind: [12, 40], boot: { x: 281, y: -218, kurs: 128 }, kamera: [258, -252, 6], blick: [290, -206, -3] },
  // Wasser mit Wellenbild und Böen: freie Bucht, frischer Wind, flach über das Wasser zur Sonne
  { name: 'wasser', hafen: 'gelting', wind: [16, 250], boot: { x: 265, y: 175, kurs: 160 }, kamera: [300, 215, 4], blick: [240, 120, 1], zoom: 1 },
  { name: 'kongebro', hafen: 'kongebro', boot: { x: 105, y: 165, kurs: 215 }, kamera: [140, 125, 6], blick: [85, 205, 11], zoom: 1 },
  { name: 'schleimuende', hafen: 'schleimuende', boot: { x: 258, y: -62, kurs: 300 }, kamera: [238, -100, 5], blick: [288, -46, 6.5], zoom: 1.25 },
  { name: 'elbe1', hafen: 'cuxhaven', belegung: 'normal', motor: true, boot: { x: 281, y: -218, kurs: 128 }, kamera: [262, -246, 6], blick: [298, -196, 6], zoom: 1.05 },
  { name: 'hooksiel', hafen: 'hooksiel-aussen', belegung: 'normal', motor: true, boot: { x: -112, y: -82, kurs: 211 }, kamera: [-86, -52, 7], blick: [-178, -119, 3], zoom: 1.15 },
  { name: 'stromkaje', hafen: 'stromkaje', belegung: 'normal', boot: { x: 590, y: -470, kurs: 330 }, kamera: [545, -515, 6], blick: [700, -250, 22], zoom: 1 },
  { name: 'museumsschiffe', hafen: 'bremerhaven', belegung: 'normal', motor: true, boot: { x: -322, y: 492, kurs: 118 }, kamera: [-296, 452, 5], blick: [-334, 540, 7.5], zoom: 1.25 },
  { name: 'stade', hafen: 'stade', schiff: 'folkeboot', boot: { x: 34, y: 30, kurs: 265 }, kamera: [62, 48, 9], blick: [-20, -8, 4], motor: true },
  { name: 'schafe', hafen: 'vlieland', schiff: 'avenir', boot: { x: 146, y: -80, kurs: 127 }, kamera: [163, -108, 8], blick: [122, -48, 1], motor: true },
  { name: 'dannebrog', hafen: 'troense', schiff: 'folkeboot', boot: { x: -120, y: -110, kurs: 225 }, kamera: [-95, -92, 5], blick: [-190, -190, 6], motor: true, zoom: 1.4 },
  { name: 'riva', hafen: 'trogir', schiff: 'avenir', boot: { x: 150, y: 62, kurs: 14 }, kamera: [122, 44, 4.5], blick: [178, 108, 5], motor: true },
  { name: 'weitblick', hafen: 'komiza', schiff: 'avenir', boot: { x: -300, y: -40, kurs: 30 }, kamera: [-345, -72, 6], blick: [-120, 60, 26] },
  { name: 'wein', hafen: 'starigrad', schiff: 'folkeboot', boot: { x: -330, y: -40, kurs: 0 }, kamera: [-215, -400, 26], blick: [-150, -445, 6], zoom: 1.2 },
  { name: 'raps', hafen: 'lyoe', boot: { x: 60, y: 150, kurs: -100 }, kamera: [-60, -300, 14], blick: [-260, -480, 2], zoom: 1.5 },
  { name: 'inseln', hafen: 'korcula', schiff: 'folkeboot', boot: { x: 40, y: 60, kurs: 200 }, kamera: [85, 95, 6], blick: [-90, -30, 14] },
  { name: 'waelder', hafen: 'dyvig', schiff: 'auguste', boot: { x: 150, y: 330, kurs: 40 }, kamera: [118, 300, 4.5], blick: [185, 372, 7] },
  { name: 'laub', hafen: 'thuroebund', boot: { x: -420, y: -190, kurs: 35 }, kamera: [-455, -225, 5], blick: [-330, -110, 6], motor: true, belegung: 'voll' },
  { name: 'gedraenge', hafen: 'lemmer-ort', boot: { x: -20, y: 425, kurs: -15 }, kamera: [-62, 452, 13], blick: [30, 405, 0], motor: true, belegung: 'knallvoll' },
  { name: 'crew', hafen: 'troense', schiff: 'auguste', boot: { x: -20, y: 10, kurs: 60 }, kamera: [-10, 17.5, 3.6], blick: [-19, 11, 1.7], motor: true, zoom: 1.35 },
  { name: 'crew-vorn', hafen: 'lyoe', schiff: 'hr352', boot: { x: 30, y: 40, kurs: -100 }, kamera: [38, 26, 3.6], blick: [30, 38, 1.8], motor: true, zoom: 1.4 },
  { name: 'so349', hafen: 'hvar', schiff: 'so349', boot: { x: -60, y: 60, kurs: 60 }, kamera: [-79, 48, 3.6], blick: [-58, 62, 4], wind: [12, 330] },
  { name: 'haefen', hafen: 'hoorn', schiff: 'folkeboot', boot: { x: 150, y: -330, kurs: 105 }, kamera: [166, -362, 4], blick: [118, -240, 13], zoom: 1.2 },
  { name: 'fotos', hafen: 'dubrovnik', schiff: 'avenir', boot: { x: -70, y: -420, kurs: 20 }, kamera: [-95, -470, 6], blick: [-110, -250, 14], motor: true },
  { name: 'abend', hafen: 'dubrovnik', schiff: 'schoner', boot: { x: -70, y: -420, kurs: -20 }, kamera: [-54.6, -444.8, 2.2], blick: [-109, -361, 20.7], zeit: 'abend', wind: [16, 45] },
  { name: 'boote', hafen: 'dyvig', schiff: 'schoner', boot: { x: 285, y: 520, kurs: 105 }, kamera: [271, 494.8, 4.5], blick: [285, 520, 6.4], wind: [12, 330] },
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
  { name: 'schleuse-foerdeby', hafen: 'schleuse', schiff: 'auguste', boot: { x: 2.5, y: -50, kurs: 90 }, kamera: [-45, -105, 22], blick: [5, 30, 2], motor: true },
];

mkdirSync(join(OUT, 'neues'), { recursive: true });
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1', open: false }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls!.local[0];
const browser = await starteChrome({ executablePath: CHROME, protocolTimeout: 300_000, headless: true, args: process.platform === 'darwin' ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] : ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const s of SHOTS.filter((s) => !wahl.length || wahl.includes(s.name))) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
    await page.goto(base + s.path, { waitUntil: 'networkidle0' });
    // Startfenster schließen (wie ein Klick auf „Los“)
    await page.evaluate(() => { document.querySelector<HTMLButtonElement>('#intro button, #startdock .los')?.click(); });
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
  const speichere = async (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }, ordner = 'neues') => {
    await page.screenshot({ clip, path: join(OUT, ordner, `${name}.webp`) as `${string}.webp`, type: 'webp', quality: 80 });
    console.log(join(ordner, `${name}.webp`));
    await page.close();
  };
  for (const s of SZENEN.filter((s) => (s.kachel ? !wahl.length || wahl.includes(s.name) : neues(s.name)))) {
    const page = await seite(`hafenkino/?boot=${s.schiff ?? 'auguste'}&hafen=${s.hafen}&belegung=${s.belegung ?? 'leer'}&zeit=${s.zeit ?? 'tag'}`, ...(s.kachel ? [1280, 800] : []));
    await page.evaluate(async (s) => {
      const H = (window as any).__hafen, S = H.stage;
      if (s.motor) H.leiste.aendere({ antrieb: 'motor' });
      document.querySelector<HTMLButtonElement>('#startdock .los')!.click();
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
    await speichere(page, s.name, undefined, s.kachel ? '' : 'neues');
  }
  // Neuerungen an der Bedienung: das Spiel mit seiner Oberfläche, in dem Zustand, um den es geht
  const los = (page: Page) => page.evaluate(() => document.querySelector<HTMLButtonElement>('#startdock .los')!.click());
  const drueck = (page: Page, text: string) => page.evaluate((t) => { const b = [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.offsetHeight && (b.textContent!.trim().startsWith(t) || b.title.startsWith(t))); if (!b) throw new Error(`Knopf fehlt: ${t}`); b.click(); }, text);
  const OBERFLAECHE: { name: string; pfad: string; tun: (page: Page) => Promise<unknown>; clip?: { x: number; y: number; width: number; height: number } }[] = [
    // Alexandra unter Dampf vor der Altstadt, ein Segler in Lee
    { name: 'alexandra', pfad: 'hafenkino/?boot=hr352&hafen=flensburg&zeit=tag', tun: async (p) => {
      await los(p); await p.evaluate(() => { const H = (window as any).__hafen; H.setTask('frei'); H.st.windKn = 9; H.st.windFromDeg = 100; H.setPaused(false); });
      await p.evaluate(async () => { const H = (window as any).__hafen, f = H.verkehr.fahrten[0], z = H.zeit; while (H.zeit - z < 17) { Object.assign(H.sim, { x: -34, y: 146, psi: 1.2, u: 0, v: 0, r: 0 }); await new Promise(requestAnimationFrame); }
        H.setPaused(true); H.setCam('frei'); const S = H.stage; S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
        S.camera.position.set(f.x - 2, 5, -(f.y + 74)); S.controls.target.set(f.x - 17, 9, -f.y); });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Kielwasser und Bugwelle: Auguste unter Maschine in einer leichten Kurve, von schräg oben
    { name: 'kielwasser', pfad: 'hafenkino/?boot=auguste&hafen=gelting&belegung=leer&zeit=tag', tun: async (p) => {
      await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor' })); await los(p);
      await p.evaluate(async () => { const H = (window as any).__hafen; H.setTask('frei'); H.st.windKn = 8; H.st.windFromDeg = 250; H.setPaused(false);
        Object.assign(H.sim, { x: 300, y: 150, psi: 3.6, u: 0, v: 0, r: 0 }); const z = H.zeit;
        while (H.zeit - z < 14) { Object.assign(H.sim, { u: 3.2, v: 0, r: 0.035 }); await new Promise(requestAnimationFrame); }
        H.setPaused(true); H.setCam('frei'); const S = H.stage, s = H.sim; S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
        const c = Math.cos(s.psi), q = Math.sin(s.psi);
        S.camera.position.set(s.x + 14 * c - 16 * q, 13, -(s.y + 14 * q + 16 * c)); S.controls.target.set(s.x - 12 * c, 0, -(s.y - 12 * q)); });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Übungsschäre (Schalter fels): Bug am Fels, zwei Schärenhaken, Heckanker achteraus
    { name: 'schaere', pfad: 'hafenkino/?boot=auguste&hafen=schaere&zeit=tag&probe=fels', tun: async (p) => {
      await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor' })); await los(p);
      await p.evaluate(async () => {
        const H = (window as any).__hafen, m = H.mooring, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), L = H.st.boat.hull.loa;
        H.setTask('frei'); H.st.windKn = 4; H.setPaused(false); await warte(0.5);
        Object.assign(H.sim, { x: 2, y: -140, psi: -Math.PI / 2, u: 0.5, v: 0, r: 0 }); await warte(0.3);
        m.command('heckanker', 'fest');
        let y = -140; while (m.nearestLand(...m.toWorld(L / 2, 0)).d > 0.5 && y > -175) { y -= 0.1; Object.assign(H.sim, { y, u: 0, v: 0, r: 0 }); }
        await warte(0.5); m.belay('heckanker'); m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest'); H.test.warp = 4;
        for (let i = 0; i < 600 && !(m.lines['vor-bb'].att && m.lines['vor-stb'].att); i++) { Object.assign(H.sim, { y, u: 0, v: 0, r: 0 }); await warte(0.1); }
        H.test.warp = 1; await warte(1);
        H.setPaused(true); H.setCam('frei'); const S = H.stage, s = H.sim; S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
        S.camera.position.set(s.x + 14, 7, -(s.y + 12)); S.controls.target.set(s.x - 1, 1, -(s.y - 6));
      });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Bohuslän (Schalter fels): die Swede 55 mit dem Bug am Fels in Roparen, Heckanker achteraus, von schräg vorn über den Felsen
    { name: 'bohuslaen', pfad: 'hafenkino/?boot=swede55&hafen=roparen&belegung=leer&zeit=abend&probe=fels', tun: async (p) => {
      await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor' })); await los(p);
      await p.evaluate(async () => {
        const H = (window as any).__hafen, m = H.mooring, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), L = H.st.boat.hull.loa;
        H.setTask('fels'); H.st.windKn = 4; H.setPaused(false); await warte(0.5);
        const z = m.h.tasks.fels.zone, c = Math.cos(z.psi), q = Math.sin(z.psi);
        let x = z.x - c * 22, y = z.y - q * 22; Object.assign(H.sim, { x, y, psi: z.psi, u: 0.5, v: 0, r: 0 }); await warte(0.3);
        m.command('heckanker', 'fest');
        while (m.nearestLand(...m.toWorld(L / 2, 0)).d > 0.6 && Math.hypot(x - z.x, y - z.y) < 30) { x += c * 0.1; y += q * 0.1; Object.assign(H.sim, { x, y, psi: z.psi, u: 0, v: 0, r: 0 }); }
        await warte(0.5); m.belay('heckanker'); m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest'); H.test.warp = 4;
        for (let i = 0; i < 600 && !(m.lines['vor-bb'].att && m.lines['vor-stb'].att); i++) { Object.assign(H.sim, { x, y, psi: z.psi, u: 0, v: 0, r: 0 }); await warte(0.1); }
        H.test.warp = 1; await warte(1);
        H.setPaused(true); H.setCam('frei'); const S = H.stage, s = H.sim; S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
        H.harborView.setZone(null);
        S.camera.position.set(s.x - c * 17 + q * 11, 7, -(s.y - q * 17 - c * 11)); S.controls.target.set(s.x + c * 9, 1.5, -(s.y + q * 9));
      });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Auguste im 2. Reff bei 24 kn hoch am Wind, von Lee
    { name: 'reffen', pfad: 'hafenkino/?boot=auguste&hafen=ochseninseln&zeit=tag&stelle=300,-600,150,5&wind=24,300&segel=1', tun: async (p) => {
      await los(p); await sleep(500);
      await p.evaluate(async () => { const H = (window as any).__hafen, z = H.zeit; H.arbeit.reff = { head: 2, main: 2 }; H.toggleSail && (H.st.sheet.main = null); H.setPaused(false);
        const psi = ((90 - 300 + 50) * Math.PI) / 180; H.sim.psi = psi; H.sim.u = 3; while (H.zeit - z < 12) { H.sim.psi = psi; H.sim.r = 0; await new Promise(requestAnimationFrame); }
        H.setPaused(true); H.setCam('frei'); const S = H.stage, s = H.sim; S.controls.enableDamping = false; S.controls.minDistance = 0; S.controls.maxDistance = 1e4; S.controls.maxPolarAngle = Math.PI;
        const w = psi + 0.75; S.camera.position.set(s.x + 24 * Math.cos(w), 4, -(s.y + 24 * Math.sin(w))); S.controls.target.set(s.x, 5.5, -s.y); });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Hinnerk und Fiete auf der Bank, schräg von vorn, mitten im Dialog
    { name: 'zuschauer', pfad: 'hafenkino/?boot=hr352&hafen=bagenkop&zeit=tag', tun: async (p) => {
      await los(p);
      await p.evaluate(async () => { const H = (window as any).__hafen, Z = H.zuschauer, S = H.stage; H.setTask('frei'); await new Promise((f) => setTimeout(f, 500));
        H.setPaused(false); Z.reagiere('segelrein'); await new Promise((f) => setTimeout(f, 2200)); H.setCam('frei'); S.controls.enableDamping = false; S.controls.minDistance = 0;
        H.setPaused(true); g0(); function g0() { const g = Z.group; g.updateWorldMatrix(true, false); const v = (x: number, y: number, z: number) => g.localToWorld(new (g.position.constructor)(x, y, z));
          S.camera.position.copy(v(3, 1.5, -1.4)); S.controls.target.copy(v(0, 0.75, 0)); S.controls.update(); } });
      await p.addStyleTag({ content: '#app > :not(#viewport):not(.zuschauer), body > :not(#app) { visibility: hidden !important; }' }); await sleep(2500);
    } },
    // Segellehrer Enno beim ersten Schritt, Boot am Kai im Übungshafen
    { name: 'enno', pfad: 'hafenkino/?boot=hr352&hafen=uebung&zeit=tag', clip: { x: 0, y: 0, width: 1040, height: 650 }, tun: async (p) => {
      await los(p); await p.evaluate(() => (window as any).__hafen.lesson('vorspring')); await sleep(2500);
    } },
    // Hot Dogs und Bier im Cockpit, dahinter Annies Kiosk
    { name: 'annies-kiosk', pfad: 'hafenkino/?boot=hr352&hafen=ochseninseln&zeit=tag', tun: async (p) => {
      await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor' })); await los(p);
      await p.evaluate(() => { const H = (window as any).__hafen, m = H.mooring, psi = Math.atan2(32, -15); H.setTask('frei'); H.st.windKn = 3; H.setPaused(false);
        Object.assign(H.sim, { x: -389.5 - 2.9 * Math.sin(psi), y: 212 + 2.9 * Math.cos(psi), psi, u: 0, v: 0, r: 0 }); for (const id of ['vor-stb', 'achter-stb']) m.fastNow(id, -1); });
      await p.waitForFunction(() => (window as any).__hafen.mooring.gather, { timeout: 90_000 });
      await p.evaluate(() => { const H = (window as any).__hafen, S = H.stage, s = H.sim, L = H.st.boat.hull.loa, x = s.x - 0.2 * L * Math.cos(s.psi), y = s.y - 0.2 * L * Math.sin(s.psi), w = Math.hypot(-433 - x, 236 - y), dx = (-433 - x) / w, dy = (236 - y) / w;
        H.setCam('frei'); S.controls.enableDamping = false; S.controls.minDistance = 0;
        S.camera.position.set(x - 4.6 * dx, 3.5, -(y - 4.6 * dy)); S.controls.target.set(x + 3 * dx, 1.9, -(y + 3 * dy)); });
      await p.addStyleTag({ content: '#app > :not(#viewport), #app > :not(#viewport) *, body > :not(#app) { visibility: hidden !important; }' }); await sleep(4000);
    } },
    // Neue Startseite: der Leuchtturm von Schleimünde, davor ein Telefon mit der echten Seite (390 px breit im Rahmen), nur Logo, Suche und die erste Reihe.
    // Als Kachel liegen unten Text und Verlauf darüber, links oben die Marke „Neu“: Das Telefon steht darum rechts
    { name: 'startseite', pfad: 'hafenkino/', clip: { x: 0, y: 0, width: 960, height: 600 }, tun: async (p) => {
      await p.evaluate(() => {
        const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;top:0;width:960px;height:600px;z-index:9999;overflow:hidden;background:#0c1f2e';
        b.innerHTML = '<img src="/segelschule/bilder/neues/schleimuende.webp" style="position:absolute;left:-576px;top:-200px;width:1536px;height:960px">'
          + '<div style="position:absolute;left:470px;top:104px;box-sizing:content-box;width:390px;height:844px;padding:11px;border-radius:58px;transform:scale(1.12);transform-origin:0 0;background:#10161c;box-shadow:0 18px 50px rgba(5,20,35,.45)"><iframe src="/hafenkino/" style="width:390px;height:844px;border:0;border-radius:47px;background:#eef5f7"></iframe></div>';
        document.body.append(b);
      });
      const f = await (await p.waitForSelector('iframe'))!.contentFrame();
      await f.waitForSelector('#startbild .sb-uebreihe .sb-k', { timeout: 60_000 });
      await f.evaluate(() => { const r = document.getElementById('startbild')!; r.style.scrollbarWidth = 'none'; Object.assign(r.querySelector<HTMLElement>('.sb-kopf')!.style, { paddingTop: '22px', background: '#dbecf4' }); r.scrollTop += r.querySelector('.sb-ennokopf')!.getBoundingClientRect().top - r.querySelector('.sb-kopf')!.getBoundingClientRect().height - 14; }); await sleep(2000);
    } },
    // Anlegebier am Kai: Die Kamera steht vor dem Cockpit, der Skipper hat das Wort
    { name: 'anlegebier', pfad: 'hafenkino/?boot=hr352&hafen=bagenkop&zeit=tag', clip: { x: 160, y: 0, width: 960, height: 600 }, tun: async (p) => {
      await los(p); await p.evaluate(() => { const H = (window as any).__hafen; H.setTask('ablegen'); H.setPaused(false); }); await sleep(2500);
      await p.click('.hs-leinen .bier'); await p.waitForFunction(() => document.getElementById('fluch')!.className === 'on', { timeout: 60_000 });
      await p.evaluate(() => { const H = (window as any).__hafen, S = H.stage, s = H.sim, c = Math.cos(s.psi), q = Math.sin(s.psi);
        H.setCam('frei'); S.controls.enableDamping = false; S.controls.minDistance = 0;
        S.camera.position.set(s.x - 9 * c - 3 * q, 3.6, -(s.y - 9 * q + 3 * c));  S.controls.target.set(s.x - 2.5 * c, 1.5, -(s.y - 2.5 * q));  });
      await p.addStyleTag({ content: '#app > :not(#viewport):not(#fluch), body > :not(#app) { visibility: hidden !important; } #fluch { font-size: 20px !important; }' });
    } },
    { name: 'steuerrad', pfad: 'hafenkino/?boot=hr352&hafen=dyvig&zeit=tag', clip: { x: 480, y: 300, width: 720, height: 450 }, tun: async (p) => { await los(p); await sleep(1500); } },
    { name: 'stelle', pfad: 'hafenkino/?boot=avenir&hafen=trogir&zeit=tag', clip: { x: 240, y: 140, width: 720, height: 450 }, tun: async (p) => {
      await los(p); await sleep(1500); await drueck(p, '📍'); await sleep(500);
      // die Adresse des Prüfservers gehört nicht ins Bild
      await p.evaluate(() => { const f = document.querySelector<HTMLInputElement>('.stelle-link')!; f.value = f.value.replace(/^https?:\/\/[^/]+/, 'https://auguste-von-orust.de'); });
    } },
    ...([['tiefen', 'dyvig'], ['tiefen-nl', 'terschelling'], ['tiefen-suedsee', 'svendborg'], ['hafenplan', 'pula']] as const).map(([name, hafen]) => ({ name, pfad: `hafenkino/?boot=auguste&hafen=${hafen}&zeit=tag`, clip: { x: 240, y: 40, width: 960, height: 600 }, tun: async (p: Page) => { await los(p); await sleep(800); await p.keyboard.press('4'); } })),
    { name: 'skipper', pfad: 'hafenkino/?boot=auguste&hafen=aeroeskoebing&zeit=tag', clip: { x: 160, y: 0, width: 960, height: 600 }, tun: async (p) => {
      await los(p); await p.evaluate(() => { const H = (window as any).__hafen; H.setTask('ablegen'); H.setPaused(false); }); await sleep(1500);
      await p.evaluate(() => { const H = (window as any).__hafen, S = H.stage, s = H.sim, c = Math.cos(s.psi), q = Math.sin(s.psi); H.sagt('steg');
        H.setCam('frei'); S.controls.enableDamping = false; S.controls.minDistance = 0;
        S.camera.position.set(s.x + 12 * c - 6 * q, 4, -(s.y + 12 * q + 6 * c)); S.controls.target.set(s.x - c, 1.6, -(s.y - q)); });
      await p.addStyleTag({ content: '#app > :not(#viewport):not(#fluch), body > :not(#app) { visibility: hidden !important; } #fluch { font-size: 20px !important; }' });
    } },
    // goldene Ringe: Leine gewählt, kurz vor dem Liegeplatz
    { name: 'ringe', pfad: 'hafenkino/?boot=hr352&hafen=bagenkop&aufgabe=laengsseits&zeit=tag', clip: { x: 280, y: 150, width: 640, height: 400 }, tun: async (p) => {
      await p.evaluate(() => (window as any).__hafen.leiste.aendere({ antrieb: 'motor' }));
      await los(p); await sleep(800);
      await p.evaluate(() => {
        const H = (window as any).__hafen, z = H.platz, q = [-Math.sin(z.psi), Math.cos(z.psi)], s = H.isWater(z.x + q[0] * 9, z.y + q[1] * 9) ? 1 : -1;
        Object.assign(H.sim, { x: z.x + q[0] * 2 * s, y: z.y + q[1] * 2 * s, psi: z.psi, u: 0, v: 0, r: 0 }); H.setCam('oben');
      });
      await sleep(400); for (const l of ['vor-bb', 'achter-bb']) await p.evaluate((l) => { const k = [...document.querySelectorAll<HTMLElement>('.dk-punkt')]; const e = k.find((x) => x.dataset.leine?.startsWith(l)); if (!e) throw new Error(k.map((x) => x.dataset.leine).join()); e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }, l);
      await p.addStyleTag({ content: '#app > :not(#viewport), body > :not(#app) { visibility: hidden !important; }' });
    } },
    { name: 'rueckblick', pfad: 'hafenkino/?boot=auguste&hafen=bagenkop&zeit=tag', clip: { x: 240, y: 40, width: 960, height: 600 }, tun: async (p) => {
      await los(p); await p.evaluate(() => { (window as any).__hafen.test.warp = 6; }); await sleep(9000); await p.evaluate(() => { (window as any).__hafen.test.warp = 1; }); await p.keyboard.press('6'); } },
  ];
  // Kartentisch und Segelplan: Seiten ohne Hafen
  const APPS: { name: string; pfad: string; tun: (page: Page) => Promise<unknown>; clip: { x: number; y: number; width: number; height: number } }[] = [
    { name: 'trainer', pfad: 'kartentisch/', clip: { x: 0, y: 127, width: 390, height: 248 }, tun: async (p) => {
      await p.evaluate(() => (document.querySelector('[data-klein=trainer]') as HTMLElement).click());
      await drueck(p, '🚢'); await sleep(400);
    } },
    { name: 'diagnose', pfad: 'segelplan/', clip: { x: 280, y: 60, width: 1040, height: 650 }, tun: async (p) => {
      await p.evaluate(() => { document.querySelector<HTMLButtonElement>('#intro button')?.click(); document.querySelector<HTMLButtonElement>('#dock button[data-id="aufgaben"]')!.click(); if (document.body.classList.contains('no-left')) document.querySelector<HTMLButtonElement>('.panel-btn')!.click(); });
      await sleep(500); await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.aufgaben .lesson-list button')].find((b) => b.textContent!.includes('Kaum Fahrt'))!.click());
      await p.waitForFunction(() => { const b = [...document.querySelectorAll<HTMLButtonElement>('.auf-antworten button')]; return b.length >= 3 && b.every((x) => !x.disabled); }, { timeout: 90_000 }); await sleep(2500);
    } },
  ];
  for (const a of APPS.filter((x) => neues(x.name))) {
    const page = await browser.newPage();
    await page.setViewport(a.name === 'trainer' ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1600, height: 1000 });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
    await page.goto(base + a.pfad, { waitUntil: 'networkidle0' }); await a.tun(page); await speichere(page, a.name, a.clip);
  }
  for (const o of OBERFLAECHE.filter((o) => neues(o.name))) {
    const page = await seite(o.pfad, 1200, 750);
    await o.tun(page); await sleep(2500);
    await speichere(page, o.name, o.clip);
  }
  if (neues('revierkarte')) {
    const page = await seite('hafenkino/?boot=auguste', 1280, 800);
    await page.waitForSelector('[data-revier=suedsee]'); await page.evaluate(() => document.querySelector<HTMLElement>('[data-revier=suedsee]')!.click());
    await page.waitForSelector('.sb-grosskarte .rk-punkt'); await sleep(2500);
    await speichere(page, 'revierkarte', { x: 0, y: 0, width: 1280, height: 800 });
  }
} finally {
  await browser.close();
  await server.close();
}
