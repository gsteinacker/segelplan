// Browser-Tests des Kartentischs (Puppeteer + Chrome, Vite startet selbst): `npm run test:e2e`.
//   --update   Referenzwerte in scripts/golden/ neu schreiben (nach einer gewollten Änderung)
//   --only=a,b nur diese Tests (Namen siehe TESTS unten)
//   --plaetze=n so viele Browser nebeneinander (ADR 0043), 1: alles nacheinander wie früher
//   --rechner=i/n nur der i-te von n Anteilen (CI)
// Chrome: Umgebungsvariable CHROME_PATH, sonst die übliche Installation unter macOS bzw. Linux.
// Datum und Zufall sind festgelegt, damit jeder Lauf gleich ist. Beschreibung: docs/testing.md.

import { stufeFuer } from '../src/view/quality';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import { createServer } from 'vite';
import { PLANS } from '../src/hafen/plans';
import { starteChrome } from './chrome';
import { NEUES } from '../src/ui/neues';
import { SCHALTER } from '../src/ui/schalter';
import { SEITEN } from './seo';
import { E2E_ALLEIN, E2E_DAUER, NUR_LOKAL } from './testplan';
import { nebeneinander } from './nebeneinander';
import { dauer, notiere, stand } from './testlauf';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ROOT = resolve(import.meta.dirname, '..');
const GOLDEN = join(ROOT, 'scripts/golden');
const OUT = join(tmpdir(), 'segelplan-e2e');
mkdirSync(OUT, { recursive: true }); // macOS räumt den Ordner beim Neustart weg
const args = process.argv.slice(2);
const UPDATE = args.includes('--update');
const PLATZ = args.find((a) => a.startsWith('--platz='))?.slice(8); // gesetzt: Dieser Prozess ist einer der Browser nebeneinander
const ONLY = (args.find((a) => a.startsWith('--only='))?.slice(7) || process.env.E2E_ONLY || undefined)?.split(',');

const CHROME = process.env.CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
if (!CHROME) { console.error('Kein Chrome gefunden – CHROME_PATH setzen.'); process.exit(1); }

// ── Gerüst ──
let fails = 0, checks = 0;
function ok(cond: unknown, what: string) { checks++; if (!cond) { fails++; console.log(`  FEHLER: ${what}`); } }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sha = (x: unknown) => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16);
function golden<T>(name: string, actual: T, compare: (want: T, got: T) => string[] = (w, g) => (JSON.stringify(w) === JSON.stringify(g) ? [] : ['weicht ab'])) {
  const file = join(GOLDEN, `${name}.json`);
  if (UPDATE || !existsSync(file)) { mkdirSync(GOLDEN, { recursive: true }); writeFileSync(file, JSON.stringify(actual, null, 1) + '\n'); console.log(`  Referenz ${name}.json geschrieben`); return; }
  const diff = compare(JSON.parse(readFileSync(file, 'utf8')), actual);
  if (diff.length) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `${name}.json`), JSON.stringify(actual, null, 1)); console.log(`  Ist-Stand: ${join(OUT, `${name}.json`)}`); }
  for (const d of diff.slice(0, 10)) ok(false, `${name}: ${d}`);
  if (!diff.length) ok(true, name);
}

/** Datum fest (1. Juli 2026, 10:00 UTC) und – mit seed – fester Zufall; Willkommensfenster nur, wenn gewünscht */
function fixtures(seed: number | null, welcome: boolean) {
  const F = Date.UTC(2026, 6, 1, 10, 0);
  const RD = Date as any;
  function FD(this: unknown, ...a: unknown[]) { if (!new.target) return new RD(F).toString(); return a.length ? new RD(...a) : new RD(F); }
  FD.prototype = RD.prototype; (FD as any).now = () => F; (FD as any).UTC = RD.UTC; (FD as any).parse = RD.parse;
  (globalThis as any).Date = FD;
  if (seed !== null) {
    let a = (seed * 2654435761) >>> 0;
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  if (!sessionStorage.getItem('e2e')) { localStorage.clear(); sessionStorage.setItem('e2e', '1'); }
  if (!welcome && !localStorage.getItem('karte.willkommen')) localStorage.setItem('karte.willkommen', 'aus');
}

let browser: Browser, base = '';
interface Opened { page: Page; errors: string[] }
async function open(opts: { revier?: string; seed?: number | null; welcome?: boolean } = {}): Promise<Opened> {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  // tsx (esbuild) setzt in übersetzten Funktionen __name(…) ein; im Browser gibt es das nicht – wirkungslos bereitstellen
  await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
  await page.evaluateOnNewDocument(fixtures, opts.seed ?? null, !!opts.welcome);
  await page.goto(`${base}kartentisch/?karte=${opts.revier ?? 'suedsee'}`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => (window as any).karte?.szenario);
  return { page, errors };
}
/** Knopf mit diesem Text im Element sel anklicken – Textanfang, mit exact der ganze Text */
async function click(page: Page, text: string, sel = 'body', exact = false) {
  const okay = await page.evaluate((t, s, ex) => { const b = [...document.querySelectorAll(`${s} button`)].find((x) => { const c = (x.textContent ?? '').trim(); return ex ? c === t : c.startsWith(t); }) as HTMLButtonElement | undefined; b?.click(); return !!b; }, text, sel, exact);
  if (!okay) throw new Error(`Knopf „${text}“ nicht gefunden`);
}
/** Kartenpunkt (mm) in Bildschirmkoordinaten – vorher dorthin schieben */
async function screenOf(page: Page, p: [number, number]): Promise<[number, number]> {
  // laufende Kamerafahrten (Fokus beim Start von Törn oder Szenario, etwa 650 ms) erst ausklingen lassen
  await sleep(900);
  await page.evaluate(([x, y]) => (window as any).karte.centerOn(x, y, 0.15), p);
  await sleep(150);
  return page.evaluate(([x, y]) => { const K = (window as any).karte; const [sx, sy] = K.toScreen(x, y); const r = document.getElementById('viewport')!.getBoundingClientRect(); return [r.left + sx, r.top + sy]; }, p) as Promise<[number, number]>;
}

/** Navigator-Bot in der Seite: plant entlang der Router-Route (kurze Strecken auf Sicht), fährt bis zur Nachbesprechung */
async function botPlay(page: Page): Promise<any> {
  return page.evaluate(async () => {
    const K = (window as any).karte, S = K.szenario, P = S.panel, f = S.f, T = S.T;
    const b = (t: string) => { const x = [...P.querySelectorAll('button')].find((x: any) => x.textContent.trim().startsWith(t)) as HTMLButtonElement; if (!x) throw new Error('kein Knopf ' + t); x.click(); };
    S.wps = T.route.slice(0, -1); S.buildLegTable(); S.closeRoute();
    const p3 = (v: number) => String(Math.round(v) % 360).padStart(3, '0');
    const fill = () => S.legs.forEach((L: any, i: number) => {
      const c = S.checkLeg(i);
      if (c.trueNm <= 2) { L.sicht = true; return; }
      L.sicht = false; L.rwk = p3(c.trueRwk); L.dist = c.trueNm.toFixed(1).replace('.', ',');
      const m = f.diagnose(T, 0, Math.round(c.trueRwk), 'KueG', { p: S.wps[i], t: T.start }).text.match(/Richtig wäre etwa MgK (\d+)/);
      L.mgk = m ? m[1] : '000';
    });
    fill(); S.buildLegTable();
    S.schritt = 4; S.render();
    b('Plan übergeben');
    if (S.phase === 'plan') return { err: 'Plan nicht übergeben: ' + S.msg.textContent };
    if (P.innerText.includes('anders als')) { b('Plan anpassen'); fill(); S.buildLegTable(); b('Plan übergeben'); }
    b('Leinen los');
    const pick = S.h.pick; S.h.pick = (cb: any) => cb(S.T.pos);
    for (let n = 0; n < 80 && S.phase === 'fahrt'; n++) {
      b('▶ Weiter'); const A = S.task; if (!A) continue;
      if (A.needOrt) b('📍 Ort eintragen');
      if (A.needKurs) {
        const leg = A.art === 'wegpunkt' ? S.leg + 1 : S.leg, tgt = S.wps[Math.min(leg + 1, S.wps.length - 1)], pos = S.T.pos;
        const rw = Math.round(((Math.atan2(tgt[0] - pos[0], -(tgt[1] - pos[1])) * 180) / Math.PI + 360) % 360);
        const m = f.diagnose(S.T, 0, rw, 'KueG').text.match(/Richtig wäre etwa MgK (\d+)/);
        S.mgkIn.value = m ? m[1] : '000'; b('Kurs freigeben');
      }
    }
    S.h.pick = pick;
    if (S.phase === 'fahrt') b('Szenario beenden');
    return { phase: S.phase, over: S.T.over, nebelSicht: S.nebelSicht.size, debrief: P.innerText.includes('auf Sicht geplant, aber im Nebel'), sicht: S.legs.filter((L: any) => L.sicht).length, meldungen: S.meldungen.length, from: S.T.from.name, to: S.T.to.name, log: [...P.querySelectorAll('.t-log tr')].map((r: any) => r.innerText) };
  });
}

// ── Tests ──
async function neueHaefen(teil: 0 | 1) {
  // Häfen ohne eigenen Browser-Test: laden fehlerfrei, Zeichenaufrufe im Rahmen, erste Aufgabe startet
  const ids = ['soenderborg-stadt', 'hamburg', 'wedel', 'glueckstadt', 'stade', 'bremerhaven', 'stromkaje', 'hooksiel-aussen', 'vlissingen-sluis', 'enkhuizen-naviduct', 'vegesack', 'fedderwardersiel', 'schleimuende', 'maasholm', 'graasten', 'kongebro', 'palmizana', 'harriersand', 'flensburg', 'flensburg-museum', 'quellental', 'bockholmwik', 'langballigau', 'gelting', 'ochseninseln', 'egernsund', 'marinaminde', 'hoeruphav', 'middelfart', 'middelfart-nyhavn', 'middelfart-marina', 'split', 'trogir', 'hvar', 'vis', 'komiza', 'milna', 'korcula', 'starigrad', 'vrboska', 'bol', 'maslinica', 'sesula', 'vinogradisce', 'stoncica', 'stiniva', 'krknjasi', 'lucice', 'dubrovnik', 'gruz', 'komolac', 'cavtat', 'sipan', 'lopud', 'polace', 'pomena', 'okuklje', 'skrivenaluka', 'zaklopatica', 'cres', 'rab', 'krk', 'ilovik', 'krivica', 'balvanida', 'veere', 'zierikzee', 'goes', 'vlissingen', 'brouwershaven', 'haringvreter', 'norderney', 'hoernum', 'hooksiel', 'omoe', 'agersoe', 'vejroe', 'femoe', 'dybvig', 'karrebaeksminde', 'vordingborg', 'stubbekoebing', 'nyord', 'troense', 'kerteminde', 'hoorn', 'hindeloopen', 'workum', 'middelburg', 'greetsiel', 'vrsar', 'velilosinj'];
  const eins = async (id: string) => {
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setViewport({ width: 1000, height: 640 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'normal'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=${id}`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 45000 });
    const r = await page.evaluate(async () => {
      const H = (window as any).__hafen, bilder = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
      const info = H.stage.renderer.info; info.autoReset = false;
      (document.querySelector('#startdock .los') as HTMLElement).click(); await bilder(5);
      const h = H.mooring.h, t = h.available.find((q: string) => q !== 'frei') ?? 'frei'; H.setTask(t); await bilder(20);
      info.reset(); await bilder(4);
      return { hafen: H.st.harbor, aufgabe: H.st.task === t, aufrufe: Math.round(info.render.calls / 4), kueste: h.kueste, wahrzeichen: h.wahrzeichen?.length ?? 0 };
    });
    ok(r.hafen === id && r.aufgabe && r.aufrufe < 4000 && !errors.length, `${id}: ${JSON.stringify(r)} ${errors.slice(0, 2).join(' | ')}`);
    await page.close();
  };
  const meine = ids.filter((_, i) => i % 2 === teil);
  for (let i = 0; i < meine.length; i += 2) await Promise.all(meine.slice(i, i + 2).map(eins));
}
/** Referenzläufe des Törns in einem Revier: drei Wetter, fünf feste Zufallsfolgen */
async function toernLaeufe(karte: string) {
  const got: Record<string, string> = {};
  for (const wetter of ['tag', 'nacht', 'nebel']) for (const seed of [1, 2, 3, 4, 5]) {
    const { page, errors } = await open({ revier: karte, seed });
    const r = await page.evaluate(async (wetter) => {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const click = (root: ParentNode, txt: string) => { const b = [...root.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim().startsWith(txt)) as HTMLButtonElement; if (!b) throw new Error('kein Knopf ' + txt); b.click(); };
      click(document, '⛵ Törn'); await wait(300);
      click(document, ({ tag: '☀️', nacht: '🌙', nebel: '🌫️' } as Record<string, string>)[wetter]); await wait(300);
      const P = document.querySelector('.toern-panel')!;
      const set = (sel: string, v: string) => { (P.querySelector(sel) as HTMLInputElement).value = v; };
      const snaps: string[] = [];
      const snap = () => snaps.push((P as HTMLElement).innerText);
      snap();
      set('.t-mgk:not(.t-plan)', '090'); set('.t-plan', '085');
      click(P, 'Kurs anlegen'); snap();
      click(P, '+10'); click(P, '+3'); snap();
      click(document, '👀 Ausguck'); await wait(300); snap();
      [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Lotung')?.click();
      click(document, '👀 Ausguck'); await wait(100);
      for (let i = 0; i < 3; i++) { click(P, '▶ bis Meldung'); snap(); }
      set('.t-mgk:not(.t-plan)', '200'); click(P, 'Kurs anlegen'); click(P, '+30'); snap();
      click(P, 'Törn beenden'); await wait(200); snap();
      // Kommazahlen der Kartenebene runden: Intel (CI) und Apple Silicon rechnen in der letzten Stelle verschieden
      return { snaps, layer: document.querySelector('svg.tool.toern')!.innerHTML.replace(/-?\d+\.\d+/g, (x) => (+x).toFixed(3)) };
    }, wetter);
    got[`${karte}/${wetter}/${seed}`] = sha(r);
    // zum Vergleich zwischen Rechnern: Rohdaten ablegen (E2E_DUMP=1)
    if (process.env.E2E_DUMP) { mkdirSync(join(OUT, 'toern'), { recursive: true }); writeFileSync(join(OUT, 'toern', `${karte}-${wetter}-${seed}.json`), JSON.stringify(r, null, 1)); }
    ok(!errors.length, `Törn ${karte}/${wetter}/${seed}: keine Fehler auf der Seite (${errors[0] ?? ''})`);
    await page.close();
  }
  golden(`toern-${karte}`, got, (w, g) => Object.keys({ ...w, ...g }).filter((k) => w[k] !== g[k]).map((k) => `Lauf ${k} weicht ab`));
}
/** Hafen mit Boot an Ort und Stelle öffnen (?scherz=), wartet auf das erwartete Wort */
const szene = async (hafen: string, scherz: string, wort: RegExp | null) => {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = []; page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
  await page.setViewport({ width: 900, height: 600 }); await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
  await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}&zeit=tag&scherz=${scherz}`, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 40000 });
  const worte = () => page.evaluate(() => [...document.querySelectorAll('.sprechblase, #fluch.on')].map((e) => e.textContent).join(' '));
  if (wort) { await page.waitForFunction((q) => new RegExp(q).test([...document.querySelectorAll('.sprechblase, #fluch.on')].map((e) => e.textContent).join(' ')), { timeout: 45000 }, wort.source).catch(() => 0); const w = await worte(); ok(wort.test(w) && !errors.length, `Szene ${scherz} in ${hafen} (${w} ${errors[0] ?? ''})`); }
  return { page, worte, errors, ende: () => ctx.close() };
};

const TESTS: Record<string, () => Promise<void>> = {
  /** Törn: 45 Läufe mit fester Bedienfolge gegen die Referenz (Panel-Text und Kartenebene) */
  // je Revier ein Test, damit sie nebeneinander laufen
  async toernSuedsee() {
    await toernLaeufe('suedsee');
  },
  async toernDeutscheBucht() {
    await toernLaeufe('deutsche-bucht');
  },
  async toernOstfriesland() {
    await toernLaeufe('ostfriesland');
  },
  async toernKanalinseln() {
    await toernLaeufe('kanalinseln');
  },

  /** Demo im Willkommensfenster: spielt sich bis zur Ankunft durch, Meldungen des Steuermanns wie in der Referenz */
  async demo() {
    const { page, errors } = await open({ welcome: true });
    ok(await page.evaluate(() => !document.querySelector('.welcome')!.hasAttribute('hidden')), 'Willkommensfenster beim ersten Öffnen sichtbar');
    await click(page, '▶ Demo ansehen', '.welcome');
    const caps: string[] = [];
    for (let n = 0; n < 800; n++) {
      const c = await page.evaluate(() => document.querySelector('.demo-caption')?.textContent ?? '');
      if (caps.at(-1) !== c) caps.push(c);
      if (c.startsWith('Das war die Demo')) break;
      await click(page, '▶', '.demo-bar', true);
      await sleep(120);
    }
    const st = await page.evaluate(() => { const S = (window as any).karte.szenario.demo.state(); return { phase: S.phase, over: S.T?.over, meldungen: [...document.querySelectorAll('.sz-panel .t-log tr')].map((r) => (r as HTMLElement).innerText).filter((l) => l.includes('Steuermann:')).map((l) => l.split('\t').slice(0, 1).concat(l.split('\t')[2]).join(' ')) }; });
    ok(caps.at(-1)?.startsWith('Das war die Demo'), 'Demo läuft bis zum Ende');
    ok(st.over === 'ziel', `Demo kommt an (${st.over})`);
    ok(caps.some((c) => /abgelesen \d{3}° missweisend/.test(c)), 'Demo führt eine Kreuzpeilung vor');
    ok(caps.some((c) => /Meridian/.test(c)) && caps.some((c) => /Breitenskala/.test(c)), 'Demo misst Kurs und Distanz');
    ok(!caps.some((c) => /⏭/.test(c)), 'Demo nennt nur vorhandene Knöpfe');
    golden('demo', st.meldungen);
    // zurück und vor
    await click(page, '🧭 Eigenes Szenario', '.demo-bar');
    ok(!errors.length, `Demo: keine Fehler auf der Seite (${errors[0] ?? ''})`);
    await page.close();
  },

  /** Demo in jedem Revier: Teil 1 öffnet Aufgaben und wählt eine, Teil 2 kommt an */
  async demoReviere() {
    for (const r of process.env.REV?.split(',') ?? ['suedsee', 'deutsche-bucht', 'ostfriesland', 'kanalinseln']) {
      const { page, errors } = await open({ revier: r });
      await page.evaluate(() => { void (window as any).karte.demo.run('karte'); });
      let ring = false, aufg = false;
      for (let n = 0; n < 200; n++) {
        const s = await page.evaluate(() => ({ c: document.querySelector('.demo-caption')?.textContent ?? '', ring: !!document.querySelector('.demo-ring'), aufg: !document.querySelector('.lesson-panel')!.hasAttribute('hidden') }));
        ring ||= s.ring; aufg ||= s.aufg;
        if (s.c.startsWith('Das war Teil 1')) break;
        await click(page, '▶', '.demo-bar', true); await sleep(120);
      }
      ok(ring && aufg, `${r}: Teil 1 zeigt Pulsring und Aufgabenfeld`);
      await click(page, '▶ Teil 2', '.demo-bar');
      let c = '';
      for (let n = 0; n < 800 && !c.startsWith('Das war die Demo'); n++) {
        c = await page.evaluate(() => document.querySelector('.demo-caption')?.textContent ?? '');
        if (c.startsWith('Das war die Demo') || await page.evaluate(() => document.querySelector('.demo-bar')!.hasAttribute('hidden'))) break;
        await click(page, '▶', '.demo-bar', true); await sleep(120);
      }
      const [over, info] = await page.evaluate(() => { const S = (window as any).karte.szenario.demo.state(); return [S.T?.over, `${S.phase} ${(S.T?.entries ?? []).slice(-4).map((e: any) => e.text).join(' | ')}`]; });
      ok(c.startsWith("Das war die Demo") && over === "ziel", `${r}: Szenario-Demo kommt an (${over}) ${info}`);
      await page.evaluate(() => (window as any).karte.demo.stop());
      ok(!errors.length, `${r}: Demo ohne Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  /** Demo: ◀ hält an und blättert zurück, ▶ blättert vor und läuft an der aktuellen Erklärung weiter */
  async demoNavigation() {
    const { page } = await open();
    await page.evaluate(() => { void (window as any).karte.demo.run(); });
    const cap = () => page.evaluate(() => [document.querySelector('.demo-where')!.textContent, document.querySelector('.demo-caption')!.textContent]) as Promise<[string, string]>;
    for (let i = 0; i < 3; i++) { await click(page, '▶', '.demo-bar', true); await sleep(300); }
    const now = (await cap())[1];
    await click(page, '◀', '.demo-bar', true);
    const back = await cap();
    ok(back[0].includes('frühere Erklärung') && back[1] !== now, 'Zurück zeigt die vorige Erklärung');
    await sleep(2500);
    ok((await cap())[1] === back[1], 'beim Zurückblättern steht die Demo');
    await click(page, '▶', '.demo-bar', true);
    const fwd = await cap();
    ok(fwd[1] === now && fwd[0] === '', `Vor kehrt zur aktuellen Erklärung zurück („${fwd[0]}“ | „${fwd[1].slice(0, 40)}“ statt „${now.slice(0, 40)}“)`);
    await page.evaluate(() => (window as any).karte.demo.stop());
    await page.close();
  },

  /** Willkommensfenster: abwählbar, über den Titel zurück, Esc schließt */
  async willkommen() {
    const { page } = await open({ welcome: true });
    const shown = () => page.evaluate(() => !document.querySelector('.welcome')!.hasAttribute('hidden'));
    ok(await shown(), 'sichtbar beim ersten Öffnen');
    await page.evaluate(() => { const s = document.querySelector('#topbar select') as HTMLSelectElement; s.value = 'deutsche-bucht'; s.dispatchEvent(new Event('change')); });
    await page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {});
    ok(!(await shown()), 'nach dem Kartenwechsel nicht wieder');
    await page.evaluate(() => { const c = document.querySelector('.welcome input[type=checkbox]') as HTMLInputElement; c.click(); });
    await page.reload({ waitUntil: 'networkidle0' });
    ok(!(await shown()), 'nach „nicht mehr zeigen“ beim Öffnen verborgen');
    await page.evaluate(() => (document.querySelector('#topbar .brand') as HTMLElement).click());
    ok(await shown(), 'Klick auf „Kartentisch“ holt es zurück');
    await page.keyboard.press('Escape');
    ok(!(await shown()), 'Esc schließt');
    await page.close();
  },

  /** Smartphone: Hinweis „braucht Platz“ statt Willkommen, führt in den Trainer; in jedem Thema eine Frage beantworten */
  async trainer() {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
    await page.goto(`${base}kartentisch/?karte=deutsche-bucht`, { waitUntil: 'networkidle0' });
    const sicht = (sel: string) => page.evaluate((s) => !document.querySelector(s)!.hasAttribute('hidden'), sel);
    ok(await sicht('#small-notice') && !(await sicht('.welcome')), 'Handy: Hinweis statt Willkommensfenster');
    await page.evaluate(() => (document.querySelector('[data-klein=trainer]') as HTMLElement).click());
    ok(await sicht('.trainer') && !(await sicht('#small-notice')), 'Handy: „Zum Trainer“ öffnet den Trainer');
    for (const tab of ['💡 Kennungen', '🛟 Tonnen', '🚩 Flaggen', '🚢 Lichter', '⚫ Signalkörper', '🔊 Schall']) {
      await click(page, tab, '.tr-tabs');
      const r = await page.evaluate(() => {
        const opts = [...document.querySelectorAll<HTMLButtonElement>('.tr-option')];
        const T = document.querySelector('.trainer')!, breit = Math.max(T.scrollWidth, ...[...T.querySelectorAll('button, svg, canvas')].map((o) => o.getBoundingClientRect().right));
        // Das Bild darf Vorlesern beschreiben, was zu sehen ist, aber keine der Antworten nennen
        const alt = document.querySelector('.tr-buehne [role=img]')?.getAttribute('aria-label') ?? '';
        const verraten = opts.some((o) => alt.toLowerCase().includes(o.textContent!.toLowerCase()));
        opts[0].click();
        return { alt, verraten, n: opts.length, eine: document.querySelectorAll('.tr-option.tr-ok').length, text: document.querySelector('.tr-ergebnis')!.textContent ?? '', breit };
      });
      ok(r.n === 4 && r.eine === 1 && /Richtig|richtig ist/.test(r.text), `Trainer ${tab}: vier Antworten, eine richtig markiert (${JSON.stringify(r)})`);
      ok(r.breit <= 390, `Trainer ${tab}: alles passt in die Breite (${r.breit})`);
      if (!/Kennungen|Tonnen/.test(tab)) ok(r.alt.length > 10 && !r.verraten, `Trainer ${tab}: Bild beschrieben, ohne die Lösung zu nennen („${r.alt}“)`);
    }
    // Schall: kein Ton von allein, Knopf „noch einmal“, die Bildfolge geht auch ohne Ton
    await page.evaluate(() => {
      const w = window as any, A = w.AudioContext; w.toene = 0;
      const alt = A.prototype.createOscillator; A.prototype.createOscillator = function (this: AudioContext) { w.toene++; return alt.call(this); };
    });
    const toene = () => page.evaluate(() => (window as any).toene as number);
    await click(page, '🔊 Schall', '.tr-tabs');
    ok(await toene() === 0 && !(await sicht('.tr-folge')), 'Trainer Schall: kein Ton und keine Bildfolge vor dem Tippen');
    await click(page, 'Als Bild zeigen', '.trainer');
    ok(await sicht('.tr-folge') && await toene() === 0, 'Trainer Schall: Bildfolge ohne Ton');
    await click(page, '▶ Signal abspielen', '.trainer');
    const einmal = await toene();
    await click(page, '🔊 Noch einmal', '.trainer');
    ok(einmal > 0 && await toene() === 2 * einmal, `Trainer Schall: abspielen und noch einmal (${einmal})`);
    // Tastatur: Antwort mit Enter, Fokus auf „Weiter“, danach steht er bei der neuen Frage; der Ton ist aus
    await click(page, '🚩 Flaggen', '.tr-tabs');
    await page.focus('.tr-option');
    await page.keyboard.press('Enter');
    ok(await page.evaluate(() => document.activeElement?.textContent?.startsWith('Weiter')), 'Trainer: nach der Antwort Fokus auf „Weiter“');
    await page.keyboard.press('Enter');
    ok(await page.evaluate(() => document.activeElement?.className === 'tr-buehne' && !document.querySelector('.tr-ok')), 'Trainer: nach „Weiter“ Fokus auf der neuen Frage');
    await page.keyboard.press('Tab');
    ok(await page.evaluate(() => document.activeElement?.classList.contains('tr-option')), 'Trainer: Tab führt zu den Antworten');
    // jede Flagge einmal, bevor sich eine wiederholt
    const gesehen = new Set<string>();
    for (let i = 0; i < 40; i++) { gesehen.add(await page.evaluate(() => document.querySelector('.tr-buehne [role=img]')!.getAttribute('aria-label')!)); await page.evaluate(() => { (document.querySelector('.tr-option') as HTMLElement).click(); (document.querySelector('.tr-aktion button') as HTMLElement).click(); }); }
    ok(gesehen.size === 10, `Trainer Flaggen: alle zehn kommen vor (${gesehen.size})`);
    await page.keyboard.press('Escape');
    ok(!(await sicht('.trainer')), 'Trainer: Esc schließt');
    ok(!errors.length, `Trainer: keine Fehler (${errors[0] ?? ''})`);
    await page.close();
  },

  /** Alle Aufgaben in allen Revieren: die richtigen Werte gehen durch die Prüfung (je Aufgabe mehrere Zufallsaufgaben) */
  async aufgaben() {
    for (const revier of ['suedsee', 'deutsche-bucht', 'ostfriesland', 'kanalinseln']) {
      const { page, errors } = await open({ revier });
      await page.keyboard.press('u');
      const r: { fails: string[]; n: number } = await page.evaluate(() => {
        const L = (window as any).karte.lessons, sel = L.panel.querySelector('.l-select') as HTMLSelectElement, fails: string[] = [];
        const btn = (t: string) => ([...L.panel.querySelectorAll('button')].find((b: any) => b.textContent.trim() === t) as HTMLButtonElement).click();
        const pad = (n: number) => String(n).padStart(2, '0');
        const ids = [...sel.querySelectorAll('option')].map((o) => o.value);
        let n = 0;
        for (const id of ids) {
          try { sel.value = id; sel.dispatchEvent(new Event('change')); } catch (e) { fails.push(`${id}: Fehler beim Öffnen ${e}`); continue; }
          // Ankunftszeiten hängen am Runden von Distanz und Fahrt – dort mehr Aufgaben würfeln
          for (let i = 0; i < (L.L.rows.includes('eta') ? 60 : 6); i++) {
            const T = L.T;
            if (L.L.id !== id) { fails.push(`${id}: ließ sich nicht öffnen`); break; }
            for (const [k, inp] of L.inputs as Map<string, HTMLInputElement>) {
              const v = T.truth[k];
              if (k === 'pos') { inp.dataset.mm = `${T.fix[0]},${T.fix[1]}`; continue; }
              if (inp.classList.contains('l-mark')) { inp.dataset.mark = String(v); continue; }
              if (v === undefined) continue;
              const tag = inp.tagName;
              const kind = inp.closest('.l-row')?.querySelector('.l-key')?.textContent ?? '';
              void kind;
              if (tag === 'SELECT') { inp.value = String(v); continue; }
              const ph = inp.placeholder;
              inp.value = ph === '000' ? String(Math.round(v) % 360).padStart(3, '0')
                : ph === '±0' ? `${v >= 0 ? '+' : '-'}${Math.abs(v)}`
                : ph === 'hh:mm' || ph === 'h:mm' ? (() => { const m = ((Math.round(v) % 1440) + 1440) % 1440; return `${Math.floor(m / 60)}:${pad(m % 60)}`; })()
                : String(Math.round(v * 10) / 10).replace('.', ',');
            }
            btn('Prüfen'); n++;
            if (!L.summary.classList.contains('ok')) {
              const bad = [...(L.notes as Map<string, HTMLElement>)].filter(([k]) => (L.inputs.get(k) as HTMLElement).dataset.state !== 'ok').map(([k, el]) => `${k}=${(L.inputs.get(k) as HTMLInputElement).value}: ${el.textContent}`);
              fails.push(`${id}: ${bad.join(' | ')}`);
            }
            const vorher = L.T;
            try { btn('↻ Nochmal (neue Werte)'); } catch (e) { fails.push(`${id}: Fehler bei neuer Aufgabe ${e}`); break; }
            if (L.T === vorher) { fails.push(`${id}: neue Aufgabe ließ sich nicht erzeugen`); break; }
          }
        }
        return { fails, n };
      });
      ok(!r.fails.length, `${revier}: ${r.n} Aufgaben mit richtigen Werten bestanden${r.fails.length ? ` – ${r.fails.length} nicht: ${r.fails.join(' ;; ')}` : ''}`);
      ok(!errors.length, `${revier}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },

  /** Stromrauten: Zeichen in der Karte, Klick schlägt die Tabelle auf, Aufgabe mit richtigen und falschen Werten */
  async rauten() {
    const { page, errors } = await open({ revier: 'deutsche-bucht' });
    ok(await page.evaluate(() => document.querySelectorAll('.raute').length) === 8, 'acht Stromrauten in der Karte');
    const c = await page.evaluate(() => { const r = document.querySelector('.raute path')!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: document.querySelector('.raute text')!.textContent }; });
    await page.mouse.click(c.x, c.y);
    ok(await page.evaluate((id) => !!document.querySelector(`.book-win[data-book=stromtabelle] #raute-${id}.mark`), c.id), `Klick auf Raute ${c.id} schlägt die Gezeitenstromtabelle dort auf`);
    await page.keyboard.press('Escape');
    // Aufgabe: zehnmal lösen – richtige Werte gehen durch, Gegenrichtung wird erkannt
    await page.keyboard.press('u');
    const r = await page.evaluate(() => {
      const L = (window as any).karte.lessons, sel = L.panel.querySelector('.l-select') as HTMLSelectElement, out: string[] = [];
      sel.value = 'gz-raute'; sel.dispatchEvent(new Event('change'));
      const btn = (t: string) => ([...L.panel.querySelectorAll('button')].find((b: any) => b.textContent.trim() === t) as HTMLButtonElement).click();
      for (let i = 0; i < 10; i++) {
        const T = L.T, set = (k: string, v: string) => { const inp = L.inputs.get(k); inp.value = v; };
        set('StR', String(T.truth.StR).padStart(3, '0')); set('StG', String(T.truth.StG).replace('.', ','));
        btn('Prüfen');
        if (!L.summary.classList.contains('ok')) out.push(`richtig nicht erkannt: ${T.text[0]} → ${T.truth.StR}/${T.truth.StG}`);
        set('StR', String((T.truth.StR + 180) % 360).padStart(3, '0'));
        btn('Prüfen');
        const note = L.notes.get('StR').textContent as string;
        if (!/Gegenrichtung/.test(note)) out.push(`Gegenrichtung nicht erkannt: ${note}`);
        btn('↻ Nochmal (neue Werte)');
      }
      return out;
    });
    ok(!r.length, `Aufgabe „Gezeitenstrom aus der Stromraute“ zehnmal geprüft (${r.join('; ') || 'ok'})`);
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },

  /** Prüfungsstoff: jede Aufgabe hat Kürzel, der Filter nach Schein wirkt und bleibt gemerkt */
  async scheine() {
    for (const revier of ['suedsee', 'deutsche-bucht']) {
      const { page, errors } = await open({ revier });
      await page.keyboard.press('u');
      const items = () => page.evaluate(() => [...document.querySelectorAll('.l-picklist .l-pickitem')].map((b) => ({ id: (b as HTMLElement).dataset.id!, k: ((b.querySelector('.l-info') as HTMLElement)?.dataset.scheine ?? '').split(',').filter(Boolean) })));
      const alle = await items();
      ok(alle.length > 10 && alle.every((i) => i.k.length > 0), `${revier}: alle ${alle.length} Aufgaben mit Kürzel (ohne: ${alle.filter((i) => !i.k.length).map((i) => i.id).join(', ') || '–'})`);
      const chip = (t: string) => page.evaluate((t) => ([...document.querySelectorAll('.l-schein')].find((b) => b.textContent === t) as HTMLElement).click(), t);
      await chip('SBF');
      const sbf = await items();
      ok(sbf.length < alle.length && sbf.every((i) => i.k.includes('SBF')), `${revier}: Filter SBF zeigt nur SBF-Aufgaben (${sbf.length} von ${alle.length})`);
      ok(!sbf.some((i) => i.id.startsWith('strom')), `${revier}: keine Stromaufgaben im SBF`);
      // Auswahl → Aufgabe → „Nächste Aufgabe“ → „Zur Auswahl“
      const ansicht = await page.evaluate((erste) => {
        const P = (window as any).karte.lessons, q = (s: string) => P.panel.querySelector(s) as HTMLElement;
        (q(`.l-pickitem[data-id="${erste}"]`)).click();
        const inAufgabe = q('.l-wahl').hidden && !q('.l-aufgabe').hidden && P.L.id === erste && !q('.l-aufgabe .l-schein, .l-aufgabe .l-info');
        (q('.l-naechste')).click();
        const weiter = P.L.id !== erste;
        (q('.l-zurueck')).click();
        return { inAufgabe, weiter, zurueck: !q('.l-wahl').hidden && q('.l-aufgabe').hidden };
      }, sbf[0].id);
      ok(ansicht.inAufgabe && ansicht.weiter && ansicht.zurueck, `${revier}: Auswahl und Aufgabe getrennt, „Nächste Aufgabe“ und „Zur Auswahl“ wirken (${JSON.stringify(ansicht)})`);
      await page.reload({ waitUntil: 'networkidle0' });
      await page.waitForFunction(() => (window as any).karte?.lessons);
      await page.keyboard.press('u');
      ok(await page.evaluate(() => document.querySelector('.l-schein.on')?.textContent === 'SBF'), `${revier}: Filter bleibt nach dem Neuladen`);
      await chip('Alle');
      ok((await items()).length === alle.length, `${revier}: „Alle“ zeigt wieder alles`);
      ok(!errors.length, `${revier}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },

  /** Bücherschapp: mehrere Bücher gleichzeitig, Klick holt nach vorn, × schließt eines, Esc alle */
  async buecher() {
    const { page, errors } = await open({});
    const books = () => page.evaluate(() => [...document.querySelectorAll('.book-win')].map((b) => (b as HTMLElement).dataset.book));
    await page.keyboard.press('s');
    const spine = (t: string) => page.evaluate((t) => ([...document.querySelectorAll('.shelf .spine')].find((s) => s.textContent?.includes(t)) as HTMLElement).click(), t);
    await spine('Leuchtfeuerverzeichnis');
    ok(await page.evaluate(() => !document.querySelector('.shelf')!.hasAttribute('hidden')), 'Schapp bleibt offen');
    await spine('Karte 1');
    await spine('Ablenkungstabelle');
    ok((await books()).join() === 'feuer,int1,abl', `drei Bücher offen, das letzte oben (${await books()})`);
    await page.evaluate(() => document.querySelector('.book-win[data-book=feuer]')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    ok((await books()).at(-1) === 'feuer', `Klick holt das Leuchtfeuerverzeichnis nach vorn (${await books()})`);
    await spine('Karte 1');
    ok((await books()).join() === 'abl,feuer,int1', `offenes Buch noch einmal gewählt: nach vorn, nicht doppelt (${await books()})`);
    await page.evaluate(() => (document.querySelector('.book-win[data-book=abl] .book-close') as HTMLElement).click());
    ok((await books()).join() === 'feuer,int1', '× schließt nur dieses Buch');
    await page.keyboard.press('l');
    ok(!(await books()).includes('feuer'), 'L schließt das offene Leuchtfeuerverzeichnis');
    await page.keyboard.press('l');
    ok((await books()).at(-1) === 'feuer', 'L öffnet es wieder oben');
    await page.keyboard.press('Escape');
    ok((await books()).length === 0, 'Esc schließt alle Bücher');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },

  /** Szenario im Übungsmodus: richtiger Plan geht durch, typische Fehler werden benannt, Folgefehler der ETA zählen nicht doppelt */
  async kartenZoom() {
    // Knöpfe unten links: Karte und Plan vergrößern, verkleinern, ganz zeigen (Rückmeldung vom 2026-12-28)
    const { page, errors } = await open({ seed: 1 });
    const mass = (sel: string) => page.evaluate((s) => { const w = [...document.querySelectorAll<HTMLElement>(s)].find((q) => q.offsetParent !== null || q.style.transform); return Number(/scale\(([\d.e-]+)\)/.exec(w?.style.transform ?? '')?.[1]); }, sel);
    const druck = async (n: number) => { await page.click(`#zoomknoepfe button:nth-child(${n})`); return mass('.world'); };
    const a = await mass('.world'), gross = await druck(1), klein = await druck(2);
    ok(Math.abs(gross / a - 1.5) < 0.01 && Math.abs(klein / a - 1) < 0.01, `Karte: + und − (${a.toFixed(3)} → ${gross.toFixed(3)} → ${klein.toFixed(3)})`);
    await druck(1); await druck(1);
    ok(Math.abs(await druck(3) / a - 1) < 0.01, 'Karte: ⤢ zeigt sie wieder ganz');
    // Windows mit 150 % Anzeige: 66,67 je Raste
    await page.evaluate(() => { const v = document.getElementById('viewport')!, e = new WheelEvent('wheel', { deltaY: -66.67, clientX: 700, clientY: 500, bubbles: true, cancelable: true }); Object.defineProperty(e, 'wheelDeltaY', { value: 120 }); v.dispatchEvent(e); });
    ok(await mass('.world') > a * 1.1, 'Karte: Mausrad vergrößert auch bei vergrößerter Windows-Anzeige');
    ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
    await page.close();
  },
  async planpruefung() {
    const { page, errors } = await open({ seed: 3 });
    const r = await page.evaluate(async () => {
      const K = (window as any).karte, S = K.szenario, P = S.panel;
      const b = (t: string) => ([...P.querySelectorAll('button')].find((x: any) => x.textContent.trim().startsWith(t)) as HTMLButtonElement).click();
      [...document.querySelectorAll('button')].find((x) => x.textContent?.trim().startsWith('🧭 Szenario'))!.dispatchEvent(new MouseEvent('click'));
      (P.querySelector('input[name="sz-wahl"][value="aeroeskoebing-faaborg"]') as HTMLInputElement).click(); (P.querySelector('input[name="sz-modus"][value="uebung"]') as HTMLInputElement).click(); b('Beginnen');
      const C = await import('/src/karte/course.ts' as any);
      const T = S.T, f = S.f;
      S.wps = T.route.slice(0, -1); S.buildLegTable(); S.closeRoute();
      const p3 = (v: number) => String(Math.round(v) % 360).padStart(3, '0'), sg = (v: number) => (v >= 0 ? '+' : '-') + Math.abs(v);
      let eta = T.start;
      S.legs.forEach((L: any, i: number) => {
        const c = S.checkLeg(i), kueg = Math.round(c.trueRwk); L.rwk = p3(kueg); L.dist = c.trueNm.toFixed(1).replace('.', ',');
        const ha = C.holdAgainst(kueg, T.fdw, f.currentAt(T, S.wps[i], T.start, false)), kdw = Math.round(ha.kdw);
        const bw = f.bwForKdw(T, kdw), rwk = C.norm(kdw - bw), mw = C.mwFor(S.h.meta, f.year), mwk = C.norm(rwk - mw), { mgk, abl } = C.mgkFromMwk(mwk);
        const fueg = Math.round(ha.fueg * 10) / 10, zeit = Math.round((parseFloat(L.dist.replace(',', '.')) / fueg) * 60); eta += zeit;
        L.sch = { KdW: p3(kdw), BW: sg(bw), rwK: p3(rwk), Mw: sg(mw), mwK: p3(mwk), Abl: sg(abl), FueG: String(fueg).replace('.', ','), Zeit: `${Math.floor(zeit / 60)}:${String(zeit % 60).padStart(2, '0')}`, ETA: C.fmtTime(eta) }; L.mgk = p3(mgk);
      });
      S.buildLegTable(); S.schritt = 4; S.render(); b('Plan prüfen');
      const ohnePP = S.msg.textContent;
      // Passage Plan: ohne Fluchthafen ein Hinweis, mit einem Hafen an der Route alles in Ordnung
      S.pp.flucht = 'Søby'; b('Plan prüfen');
      const right = S.msg.textContent;
      // Fehler in Strecke 2: Vorzeichen BW und Mw verdreht, Abl ohne Vorzeichen, FüG = Fahrt durchs Wasser, ETA falsch
      const L = S.legs[1], flip = (x: string) => (x.startsWith('+') ? '-' + x.slice(1) : '+' + x.slice(1));
      const keep = { ...L.sch };
      L.sch = { ...L.sch, BW: L.sch.BW === '+0' ? '+0' : flip(L.sch.BW), Mw: flip(L.sch.Mw), Abl: '7', FueG: String(T.fdw + 2).replace('.', ','), ETA: '23:59' };
      S.buildLegTable(); b('Plan prüfen');
      const wrong = S.msg.textContent;
      L.sch = keep; S.buildLegTable();
      return { right, wrong, bw0: keep.BW === '+0', ohnePP };
    });
    ok(/Passage Plan: Fluchthafen fehlt/.test(r.ohnePP), `ohne Fluchthafen ein Hinweis („${r.ohnePP}“)`);
    ok(r.right === 'Plan geprüft: alles in Ordnung.', `richtiger Plan geht durch („${r.right}“)`);
    for (const [k, t] of [['Mw', 'Vorzeichen verdreht'], ['Abl', 'Vorzeichen fehlt'], ['FueG', 'passt nicht zum Stromdreieck'], ['ETA', 'nachrechnen']] as const) ok(r.wrong.includes(`${k}: ${t}`), `Fehler „${k}: ${t}“ wird benannt`);
    if (!r.bw0) ok(r.wrong.includes('BW: Vorzeichen verdreht'), 'BW mit falschem Vorzeichen wird benannt');
    ok(!/Strecke 3:[^·]*ETA/.test(r.wrong), 'eine falsche ETA zieht keinen Folgefehler in der nächsten Strecke nach sich');
    ok(!errors.length, `keine Fehler auf der Seite (${errors[0] ?? ''})`);
    await page.close();
  },

  /** Alle Vorlagen in beiden Modi: ein Navigator-Bot plant (kurze Strecken auf Sicht) und fährt bis zum Ende */
  async szenarien() {
    const { page, errors } = await open({ seed: 5 });
    const ids: string[] = await page.evaluate(async () => (await import('/src/karte/szenario/vorlagen.ts' as any)).VORLAGEN.filter((v: any) => v.revier === 'suedsee' && !v.pilotage).map((v: any) => v.id));
    for (const id of ids) for (const modus of ['uebung', 'ernst']) {
      await page.evaluate((id, modus) => {
        const S = (window as any).karte.szenario, P = S.panel;
        if (P.hidden) [...document.querySelectorAll('button')].find((x) => x.textContent?.trim().startsWith('🧭 Szenario'))!.dispatchEvent(new MouseEvent('click'));
        S.demo.reset();
        (P.querySelector(`input[name="sz-wahl"][value="${id}"]`) as HTMLInputElement).click(); (P.querySelector(`input[name="sz-modus"][value="${modus}"]`) as HTMLInputElement).click();
        ([...P.querySelectorAll('button')].find((x: any) => x.textContent.trim() === 'Beginnen') as HTMLButtonElement).click();
      }, id, modus);
      const r = await botPlay(page);
      ok(!r.err, `${id}/${modus}: ${r.err ?? ''}`);
      ok(r.phase === 'ende', `${id}/${modus}: bis zur Nachbesprechung (${r.phase}, ${r.over})`);
      ok(r.sicht > 0, `${id}/${modus}: Strecken auf Sicht geplant`);
      ok(r.nebelSicht > 0 === r.debrief, `${id}/${modus}: Sicht im Nebel ⇔ in der Nachbesprechung genannt`);
      ok(r.meldungen > 0, `${id}/${modus}: der Steuermann meldet sich`);
      console.log(`  ${id}/${modus}: ${r.over ?? 'beendet'}, ${r.meldungen} Meldungen, Sicht im Nebel: ${r.nebelSicht}`);
      if (process.env.E2E_LOG?.split(',').includes(id)) console.log(r.log.map((l: string) => '    ' + l.replace(/\t/g, ' | ')).join('\n'));
    }
    ok(!errors.length, `keine Fehler auf der Seite (${errors[0] ?? ''})`);
    await page.close();
  },

  /** Szenario: aus Planung und Nachbesprechung zurück zur Auswahl; Schließen und Öffnen behält den Stand */
  async zurueck() {
    const { page, errors } = await open({});
    await page.keyboard.press('n');
    const r = await page.evaluate(() => {
      const S = (window as any).karte.szenario, P = S.panel, b = (t: string) => ([...P.querySelectorAll('button')].find((x: any) => x.textContent.trim().startsWith(t)) as HTMLButtonElement).click();
      b('Beginnen'); const imPlan = S.demo.state().phase;
      (P.querySelector('.m-close') as HTMLElement).click(); (window as any).karte; return imPlan;
    });
    await page.keyboard.press('n');
    const r2 = await page.evaluate(() => {
      const S = (window as any).karte.szenario, P = S.panel, nachOeffnen = S.demo.state().phase;
      ([...P.querySelectorAll('button')].find((x: any) => x.textContent.trim().startsWith('✕ Abbrechen')) as HTMLButtonElement).click();
      return { nachOeffnen, jetzt: S.demo.state().phase, liste: !!P.querySelector('input[name="sz-wahl"]') };
    });
    ok(r === 'plan' && r2.nachOeffnen === 'plan', 'Schließen und Öffnen behält die Planung');
    ok(r2.jetzt === 'wahl' && r2.liste, '„Abbrechen“ führt zurück zur Szenario-Liste');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },

  /** Radar: Aufgabe zeigt das Bild, Klick aufs Echo liefert Seitenpeilung und Abstand; im Törn mit X ein- und aus */
  async radar() {
    const { page, errors } = await open({ revier: 'suedsee', seed: 4 });
    await page.keyboard.press('u');
    const soll = await page.evaluate(() => {
      const L = (window as any).karte.lessons, sel = L.panel.querySelector('.l-select'); sel.value = 'radar-peilung'; sel.dispatchEvent(new Event('change'));
      const T = L.T, P = L.h.proj, C = T.a, S = T.fix, mm = P.mmPerNm(S[1]);
      const dx = (C[0] - S[0]) / mm, dy = (S[1] - C[1]) / mm, rw = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360, nm = Math.hypot(dx, dy);
      return { sp: (rw - T.radar.head + 360) % 360, nm };
    });
    const sichtbar = await page.evaluate(() => !document.querySelector('.radar')!.hasAttribute('hidden'));
    ok(sichtbar, 'Radar erscheint zur Radaraufgabe');
    const r = await page.evaluate(() => document.querySelector('.radar-schirm')!.getBoundingClientRect().toJSON());
    const a = (soll.sp * Math.PI) / 180, rad = (soll.nm / 3) * (200 / 440) * r.width;
    await page.mouse.click(r.left + r.width / 2 + Math.sin(a) * rad, r.top + r.height / 2 - Math.cos(a) * rad);
    const txt = await page.evaluate(() => document.querySelector('.radar-anzeige')!.textContent ?? '');
    const m = txt.match(/EBL (\d{3})° \(vom Bug\) · VRM ([\d,]+) sm/);
    ok(!!m && Math.abs(((+m[1] - soll.sp + 540) % 360) - 180) <= 2 && Math.abs(parseFloat(m[2].replace(',', '.')) - soll.nm) < 0.08, `Klick aufs Echo: EBL/VRM ${m ? `${m[1]}°/${m[2]} sm` : txt} (soll ${soll.sp.toFixed(0)}°/${soll.nm.toFixed(2)} sm)`);
    await page.keyboard.press('u');
    ok(await page.evaluate(() => document.querySelector('.radar')!.hasAttribute('hidden')), 'Radar geht mit den Aufgaben zu');
    await page.keyboard.press('t');
    await page.waitForFunction(() => (window as any).karte.toern.lage());
    await page.keyboard.press('x');
    ok(await page.evaluate(() => !document.querySelector('.radar')!.hasAttribute('hidden')), 'Radar im Törn mit X');
    await page.keyboard.press('x');
    ok(await page.evaluate(() => document.querySelector('.radar')!.hasAttribute('hidden')), 'X schaltet es wieder aus');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },

  /** Ansteuerung nach Sicht: Beispiel mit vorgemachter Strecke, Marke per Mausklick, Prüfung, Vorführung bis zum Ziel */
  async ansteuerung() {
    for (const [revier, id, frei] of [['suedsee', 'as-beispiel-suedsee', 'pilot-marstal-rudkoebing'], ['ostfriesland', 'as-beispiel-watt', 'pilot-nessmersiel-norddeich']]) {
      const { page, errors } = await open({ revier, seed: 7 });
      const start = (vid: string) => page.evaluate((vid) => {
        const S = (window as any).karte.szenario, P = S.panel;
        if (P.hidden) [...document.querySelectorAll('button')].find((x) => x.textContent?.trim().startsWith('🧭 Szenario'))!.dispatchEvent(new MouseEvent('click'));
        S.demo.reset();
        (P.querySelector(`input[name="sz-wahl"][value="${vid}"]`) as HTMLInputElement).click();
        (P.querySelector('input[name="sz-modus"][value="uebung"]') as HTMLInputElement).click();
        ([...P.querySelectorAll('button')].find((x: any) => x.textContent.trim() === 'Beginnen') as HTMLButtonElement).click();
      }, vid);
      await start(id);
      const b = await page.evaluate(async () => {
        const S = (window as any).karte.szenario, Pi = await import('/src/karte/szenario/pilotage.ts' as any), proj = S.demo.chart().proj;
        const chk = Pi.checkPilot(proj, S.wps, S.legs.map((L: any) => L.pilot), S.pMarks, S.clearing, []);
        return { legs: S.legs.length, vorgemacht: [...S.vorgemacht], ersteOk: chk.leg[0].length === 0, closed: S.closed };
      });
      ok(b.closed && b.legs >= 2 && b.vorgemacht.includes(0), `${revier}: Beispiel mit ${b.legs} Strecken, die erste vorgemacht`);
      ok(b.ersteOk, `${revier}: die vorgemachte Strecke besteht die Prüfung`);
      // Schritt 2, Strecke 2: Marke per Mausklick in die Karte wählen
      await page.evaluate(() => { const S = (window as any).karte.szenario; S.schritt = 1; S.render(); });
      const ziel: { k: number; x?: number; y?: number } = await page.evaluate(() => {
        const S = (window as any).karte.szenario, wp2 = S.wps[2], k = S.pMarks.map((m: any, i: number) => ({ i, d: m.name ? Math.hypot(m.p[0] - wp2[0], m.p[1] - wp2[1]) : 1e9 })).sort((a: any, b: any) => a.d - b.d)[0].i;
        (document.querySelectorAll('.as-marke')[1] as HTMLButtonElement).click();
        (window as any).karte.centerOn(S.pMarks[k].p[0], S.pMarks[k].p[1]);
        return { k };
      });
      await new Promise((r) => setTimeout(r, 600));
      Object.assign(ziel, await page.evaluate((k) => { const M = (window as any).karte.szenario.pMarks[k], w = (window as any).karte.toScreen(M.p[0], M.p[1]); return { x: w[0], y: w[1] }; }, ziel.k));
      await page.mouse.click(ziel.x!, ziel.y!);
      const gesetzt = await page.evaluate(() => (window as any).karte.szenario.legs[1].pilot.mark);
      const info = await page.evaluate(() => ({ msg: (window as any).karte.szenario.msg.textContent, el: (() => { const e = document.elementFromPoint(0, 0); return e?.className; })() }));
      ok(gesetzt >= 0, `${revier}: Marke per Mausklick gewählt (${gesetzt}; ${ziel.x},${ziel.y}; ${info.msg})`);
      // Vorführung im schnellen Durchlauf: plant, übergibt, biegt selbst ab, kommt an
      const v = await page.evaluate(async (id) => {
        const S = (window as any).karte.szenario, V = (await import('/src/karte/szenario/vorlagen.ts' as any)).VORLAGEN.find((x: any) => x.id === id);
        await S.vorfuehren(V, 0);
        return { phase: S.demo.state().phase, over: S.demo.state().T.over, turns: S.turns.map((t: any) => t.auto), legs: S.legs.length, text: S.panel.textContent, log: S.T.entries.map((e: any) => e.text).join(' | ') };
      }, id);
      ok(v.phase === 'ende', `${revier}: Vorführung bis zur Nachbesprechung (${v.over})`);
      ok(v.turns.length >= v.legs - 1 && v.turns.every((a: boolean) => !a), `${revier}: an jedem Wegpunkt selbst abgebogen (${v.turns.length} von ${v.legs - 1})${v.turns.length >= v.legs - 1 ? '' : ` – ${v.over}: ${v.log}`}`);
      // die schwereren Szenarien lassen sich beginnen
      await start(frei);
      ok(await page.evaluate(() => (window as any).karte.szenario.demo.state().phase === 'plan'), `${revier}: ${frei} beginnt in der Planung`);
      ok(!errors.length, `${revier}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },

  /** Freies Szenario: Start aus der Liste, Ziel per Mausklick in die Karte; im Gezeitenrevier mit zwei Häfen */
  async frei() {
    {
      const { page, errors } = await open({ seed: 8 });
      await click(page, '🧭 Szenario');
      const sel = await page.evaluate(() => {
        const S = () => [...(window as any).karte.szenario.panel.querySelectorAll('select.sz-select')] as HTMLSelectElement[];
        // Szenario-Liste: freies Szenario wählen, dann Modus, Szenario, Start, Ziel, Strom – Start: Marstal
        ((window as any).karte.szenario.panel.querySelector('input[name="sz-wahl"][value="__frei"]') as HTMLInputElement).click();
        const sels = S(), start = sels[0], opt = [...start.options].find((o) => o.textContent!.includes('Marstal'))!;
        start.value = opt.value; start.dispatchEvent(new Event('change'));
        ([...(window as any).karte.szenario.panel.querySelectorAll('.sz-point button')] as HTMLButtonElement[])[1].click();
        return sels.length;
      });
      ok(sel === 3, `Auswahlfelder für Start, Ziel, Strom (${sel})`);
      // Ziel: in die Bucht zwischen Ærø und Langeland klicken (südöstlich von Marstal ist offenes Wasser)
      const target = await page.evaluate(() => { const P = (window as any).karte.proj; return [P.x(10.62), P.y(54.88)]; });
      const [x, y] = await screenOf(page, target as [number, number]);
      await page.mouse.click(x, y); await sleep(200);
      const z = await page.evaluate(() => (window as any).karte.szenario.frei.b);
      ok(z?.eigen && Math.hypot(z.p[0] - target[0], z.p[1] - target[1]) < 30, `Zielpunkt rastet in der Nähe des Klicks ein (${z?.name})`);
      await page.evaluate(() => { const P = (window as any).karte.szenario.panel; (P.querySelectorAll('.sz-check input')[0] as HTMLInputElement).click(); });
      await click(page, 'Freies Szenario beginnen', '.sz-panel');
      ok(await page.evaluate(() => (window as any).karte.szenario.phase === 'plan'), 'freies Szenario beginnt mit der Planung');
      const r = await botPlay(page);
      ok(!r.err, `freies Szenario: ${r.err ?? ''}`);
      ok(r.phase === 'ende', `freies Szenario bis zur Nachbesprechung (${r.phase}, ${r.over})`);
      ok(r.log.some((l: string) => l.includes('Nebel zieht auf')) || r.over === 'grund' || r.over === 'ziel', 'mit Nebel gewählt: Nebel zieht auf (oder die Fahrt endete vorher)');
      console.log(`  ${r.from} → ${r.to}: ${r.over}, ${r.meldungen} Meldungen`);
      ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
    {
      const { page, errors } = await open({ revier: 'deutsche-bucht', seed: 9 });
      await click(page, '🧭 Szenario');
      const none = await page.evaluate(() => (window as any).karte.szenario.panel.innerText.includes('noch keine vorbereiteten Szenarien'));
      ok(none, 'Deutsche Bucht: Hinweis, dass es nur das freie Szenario gibt');
      await page.evaluate(() => {
        const P = (window as any).karte.szenario.panel, sels = [...P.querySelectorAll('select.sz-select')] as HTMLSelectElement[];
        const set = (s: HTMLSelectElement, name: string) => { s.value = [...s.options].find((o) => o.textContent!.includes(name))!.value; s.dispatchEvent(new Event('change')); };
        set(sels[0], 'Cuxhaven'); set(sels[1], 'Helgoland');
      });
      await click(page, 'Freies Szenario beginnen', '.sz-panel');
      const st = await page.evaluate(() => { const S = (window as any).karte.szenario; return { phase: S.phase, tide: !!S.T?.tide, msg: S.msg.textContent }; });
      ok(st.phase === 'plan' && st.tide, `Gezeitenrevier: freies Szenario Cuxhaven → Helgoland beginnt (${st.msg})`);
      if (st.phase === 'plan') {
        const r = await botPlay(page);
        ok(r.phase === 'ende', `Gezeitenrevier bis zur Nachbesprechung (${r.phase}, ${r.over}, ${r.err ?? ''})`);
        console.log(`  ${r.from} → ${r.to}: ${r.over}, ${r.meldungen} Meldungen`);
      }
      ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  /** Feedback: Knopf auf jeder Seite sichtbar, Dialog sendet und meldet Fehler, Tasten gehen nicht an die App */
  async feedback() {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
    // Form.taxi nachstellen: erst Ablehnung (Status 200, success: false), danach Erfolg
    let gesendet: string[] = [], annehmen = false;
    await page.setRequestInterception(true);
    page.on('request', async (q) => {
      if (!q.url().startsWith('https://feedback.test/')) { void q.continue(); return; }
      gesendet.push(q.postData() ?? (await q.fetchPostData()) ?? '');
      void q.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(annehmen ? { success: true } : { success: false, error_msg: 'nein' }) });
    });
    const info = (t: string) => page.waitForFunction((x) => document.querySelector('.fb-info')!.textContent!.includes(x), { timeout: 5000 }, t).then(() => true, () => false);
    const TEXT = 'Zeile 1 & mehr\nkrs 100 % ä?';
    for (const [pfad, app, knopf] of [['segelschule/', 'Startseite', '[data-feedback]'], ['segelschule/hilfe/', 'Hilfe', '[data-feedback]'], ['segelplan/', 'Segelplan', '.fb-knopf'], ['hafenkino/', 'Hafenkino', '.fb-menue'], ['kartentisch/?karte=suedsee', 'Kartentisch', '.fb-knopf']]) {
      // 3D-Bild ohne Grafikkarte zu zäh (ADR 0022) – diese beiden Seiten nur auf dem eigenen Rechner
      if (process.env.CI && /^(segelplan|hafenkino)/.test(pfad)) continue;
      for (const [breite, hoehe] of [[1600, 1000], [1024, 768], [390, 844]]) {
        await page.setViewport({ width: breite, height: hoehe });
        await page.goto(base + pfad, { waitUntil: 'networkidle0' });
        await page.waitForSelector(knopf);
        if (knopf === '.fb-menue') await page.$eval('.sitenav-btn', (b) => (b as HTMLElement).click());
        const r = await page.$eval(knopf, (b) => { const x = b.getBoundingClientRect(); return { l: x.left, r: x.right, b: x.width }; });
        ok(r.b > 0 && r.l >= 0 && r.r <= breite, `${app} (${breite}): Knopf im Bild (${Math.round(r.l)}–${Math.round(r.r)})`);
      }
      await page.setViewport({ width: 1600, height: 1000 });
      await page.goto(base + pfad, { waitUntil: 'networkidle0' });
      // Startfenster des Segelplans liegt darüber – hier zählt der Dialog
      await page.$eval(knopf, (b) => (b as HTMLElement).click());
      ok(await page.$eval('dialog.fb', (d) => (d as HTMLDialogElement).open), `${app}: Dialog offen`);
      await page.$eval('.fb-los', (b) => (b as HTMLElement).click());
      ok(!gesendet.length, `${app}: ohne Text wird nichts gesendet`);
      await page.evaluate(() => { (window as any).tasten = 0; window.addEventListener('keydown', () => (window as any).tasten++); });
      await page.type('#fb-text', TEXT);
      ok(await page.evaluate(() => (window as any).tasten === 0), `${app}: Tasten bleiben im Dialog`);
      await page.type('#fb-email', 'keine-adresse');
      await page.$eval('.fb-los', (b) => (b as HTMLElement).click());
      ok(!gesendet.length && await info('sieht nicht richtig aus'), `${app}: falsche Adresse wird nicht gesendet`);
      await page.$eval('#fb-email', (x) => { (x as HTMLInputElement).value = 'a@example.org'; });
      annehmen = false;
      await page.$eval('.fb-los', (b) => (b as HTMLElement).click());
      ok(await info('nicht geklappt'), `${app}: Ablehnung wird gemeldet`);
      ok(await page.$eval('#fb-text', (x) => (x as HTMLTextAreaElement).value) === TEXT, `${app}: Text bleibt nach Fehler stehen`);
      ok(gesendet.length === 1 && ['Zeile 1 & mehr', 'a@example.org', `Feedback ${app}: Fehler`, `Seite: /${pfad}`, 'Browser: '].every((t) => gesendet[0].includes(t)), `${app}: Nachricht, Adresse, Betreff und Angaben gesendet`);
      await page.$eval('.fb-mit input', (b) => (b as HTMLElement).click());
      gesendet = []; annehmen = true;
      await page.$eval('.fb-los', (b) => (b as HTMLElement).click());
      ok(await info('Danke'), `${app}: Erfolg wird gemeldet`);
      ok(gesendet.length === 1 && !gesendet[0].includes('Browser: '), `${app}: Angaben abwählbar`);
      ok(await page.$eval('#fb-text', (x) => (x as HTMLTextAreaElement).value) === '', `${app}: Text nach dem Senden geleert`);
      gesendet = [];
      await page.keyboard.press('Escape');
      ok(await page.$eval('dialog.fb', (d) => !(d as HTMLDialogElement).open), `${app}: Esc schließt`);
    }
    ok(!errors.length, `keine Fehler (${errors.join(' | ')})`);
    await page.close();
  },

  /** Verlinkung: jede App hat das Menü mit allen Apps, Karten und der Hilfe; jeder Link führt auf eine geladene Seite */
  async ladeanzeige() {
    // Hafenkino und Kartentisch: Ladeanzeige steht samt Stil im HTML (ohne Skript zu sehen; Modulskripte laufen erst danach)
    // und ist nach dem Aufbau weg
    for (const [pfad, wort] of [['hafenkino/?boot=hr352', 'Hafen'], ['kartentisch/?karte=suedsee', 'Seekarte']] as const) {
      const html = await (await fetch(base + pfad)).text();
      ok(/id="laden"/.test(html) && html.includes(wort) && /<style>[^<]*#laden \{/.test(html), `${pfad}: Ladeanzeige samt Stil im HTML`);
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 700 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
      await page.goto(base + pfad, { waitUntil: 'load' });
      const weg = await page.waitForFunction(() => !document.getElementById('laden'), { timeout: 30000 }).then(() => true, () => false);
      ok(weg && !errors.length, `${pfad}: Ladeanzeige verschwindet nach dem Aufbau (${errors[0] ?? ''})`);
      await page.close();
    }
  },
  async neues() {
    // „Was ist neu?“ auf der Startseite (ADR 0039): drei Einträge groß, darunter alle übrigen offen, Neueste zuerst; Bilder weit unten laden erst beim Scrollen
    for (const w of [1280, 390]) {
      const page = await browser.newPage();
      await page.setViewport({ width: w, height: 900 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.goto(base + 'segelschule/', { waitUntil: 'networkidle0' });
      const zu = await page.evaluate(() => {
        const d = document.querySelector('#neues-alle')!, v = document.querySelector('#neues')!, r = v.getBoundingClientRect();
        const spaet = new Set([...d.querySelectorAll('img')].slice(-5).map((i) => i.src));
        return { sichtbar: [...d.querySelectorAll('li')].filter((l) => l.checkVisibility()).length, vorn: v.querySelectorAll('li').length, mitBild: [...v.querySelectorAll('li img')].filter((i) => i.getBoundingClientRect().height > 0).length, spende: !!v.querySelector('a[data-spende]'), unterKacheln: r.top >= document.querySelector('.tiles')!.getBoundingClientRect().bottom, geladen: performance.getEntriesByType('resource').filter((e) => spaet.has(e.name)).length };
      });
      ok(zu.sichtbar === NEUES.length - 3 && zu.unterKacheln && zu.vorn === 3 && zu.mitBild === (w > 760 ? 3 : 1) && zu.spende && !zu.geladen, `${w}px: drei Neuerungen groß unter den Kacheln, alle übrigen offen darunter, die untersten Bilder noch nicht geladen (${JSON.stringify(zu)})`);
      const auf = await page.evaluate(async () => {
        const d = document.querySelector('#neues-alle')!, bilder = [...d.querySelectorAll('img')];
        for (const b of bilder) { b.loading = 'eager'; await b.decode().catch(() => {}); }
        const tage = [...d.querySelectorAll('time')].map((t) => t.dateTime);
        return { zahl: d.querySelectorAll('li').length, bilder: bilder.length, kaputt: bilder.filter((b) => !b.naturalWidth).length, sortiert: tage.join() === [...tage].sort().reverse().join(), breit: document.documentElement.scrollWidth <= innerWidth,
          haefen: [...d.querySelectorAll<HTMLAnchorElement>('li a')].map((a) => new URL(a.href).searchParams.get('hafen')).filter((h): h is string => !!h) };
      });
      ok(auf.zahl === NEUES.length - 3 && auf.bilder === NEUES.filter((n) => n.bild).length - 3 && !auf.kaputt && auf.sortiert && auf.breit, `${w}px: Liste vollständig (${JSON.stringify(auf)})`);
      for (const h of auf.haefen) ok(h === 'schleuse' || h === 'uebung' || PLANS.some((p) => p.id === h), `Hafen „${h}“ gibt es`);
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async verlinkung() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
    const want = ['🎓 Segelschule', '⛵ Segelplan', '⚓ Hafenkino', '🧭 Kartentisch', '✨ Was ist neu?', '⌨ Tastatur und Hilfe', '☕ Unterstützen', '⛵ Auguste von Orust', 'Impressum', 'Datenschutz'];
    const hrefs = new Set<string>();
    for (const [path, name] of [['segelplan/', 'Segelplan'], ['hafenkino/', 'Hafenkino'], ['kartentisch/?karte=suedsee', 'Kartentisch']]) {
      await page.goto(base + path, { waitUntil: 'networkidle0' });
      const links: [string, string][] = await page.evaluate(() => [...document.querySelectorAll('.sitenav-menu a')].map((a) => [(a.textContent ?? '').trim(), (a as HTMLAnchorElement).href]));
      ok(links.map(([t]) => t).join() === want.join(), `${name}: Menü vollständig und in der richtigen Reihenfolge (${links.map(([t]) => t).join(', ')})`);
      for (const [, h] of links) hrefs.add(h);
      const spende = await page.evaluate(() => { const a = document.querySelector<HTMLAnchorElement>('.sitenav-menu a[data-spende]'); return { href: a?.href, tab: a?.target, geladen: performance.getEntriesByType('resource').some((r) => /paypal/i.test(r.name)) }; });
      ok(spende.href?.startsWith('https://www.paypal.com/donate/?hosted_button_id=') && spende.tab === '_blank' && !spende.geladen, `${name}: Menü mit „Unterstützen“ im neuen Tab, lädt nichts von PayPal`);
      // Startfenster bzw. Willkommen verweist auf die anderen Apps
      const intro: string[] = await page.evaluate(() => [...document.querySelectorAll('#intro a, .welcome a')].map((a) => (a as HTMLAnchorElement).href));
      for (const h of intro) hrefs.add(h);
      // das Hafenkino hat kein Startfenster, dort steht die Startleiste und das Menü genügt
      ok(intro.some((h) => /\/kartentisch\//.test(h)) || !path.startsWith('segelplan'), `${name}: Startfenster verlinkt den Kartentisch`);
    }
    await page.goto(base + 'segelschule/hilfe/', { waitUntil: 'networkidle0' });
    const help: string[] = await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => (a as HTMLAnchorElement).href).filter((h) => h.startsWith(location.origin)));
    for (const [app, eigen] of [['hafenkino', '#lektion-schleuse'], ['segelplan', '#tasten'], ['kartentisch', '#maus']]) {
      ok(help.some((h) => h.endsWith(`/${app}/hilfe/`)), `Hilfe verlinkt die Hilfe zu ${app}`);
      await page.goto(`${base}${app}/hilfe/`, { waitUntil: 'networkidle0' });
      const h = await page.evaluate((e) => ({ eigen: !!document.querySelector(e), links: [...document.querySelectorAll('a')].map((a) => a.href).filter((x) => x.startsWith(location.origin)), breit: document.documentElement.scrollWidth <= innerWidth,
        fremd: ['hafenkino', 'segelplan', 'kartentisch'].filter((x) => !location.pathname.startsWith(`/${x}/`) && document.querySelector(`main a[href^="/${x}/"]`)),
        // alle Sprungmarken der Seite führen irgendwohin
        lose: [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].map((a) => a.getAttribute('href')!).filter((x) => !document.querySelector(x)) }), eigen);
      ok(h.eigen && !h.fremd.length && !h.lose.length && h.breit, `Hilfe zu ${app}: nur die eigene App, Sprungmarken stimmen (${JSON.stringify({ ...h, links: h.links.length })})`);
      help.push(...h.links);
    }
    for (const k of ['suedsee', 'deutsche-bucht', 'ostfriesland', 'kanalinseln']) ok(help.some((h) => h.endsWith(`/kartentisch/?karte=${k}`)), `Hilfe verlinkt die Karte ${k}`);
    for (const h of help) hrefs.add(h);
    // Startseite der Segelschule: vier Kacheln mit Bild, drei Apps und die Auguste-Webseite
    await page.goto(base + 'segelschule/', { waitUntil: 'networkidle0' });
    const tiles: { href: string; img: boolean }[] = await page.evaluate(() => [...document.querySelectorAll('a.tile')].map((a) => { const i = a.querySelector('img'); return { href: (a as HTMLAnchorElement).href, img: !!i && i.complete && i.naturalWidth > 0 }; }));
    ok(tiles.length === 4, `Segelschule: vier Kacheln (${tiles.length})`);
    for (const p of ['/segelplan/', '/hafenkino/', '/kartentisch/']) ok(tiles.some((t) => new URL(t.href).pathname === p), `Segelschule verlinkt ${p}`);
    ok(tiles.some((t) => t.href.startsWith('https://auguste-von-orust.de/')), 'Segelschule verlinkt die Auguste-Webseite');
    // zweiter Link in der Hafenkino-Kachel: nennt die Zahl der Häfen und überdeckt den ersten bei keiner Breite
    for (const w of [1600, 900, 390, 340]) {
      await page.setViewport({ width: w, height: 1000 });
      const zweit = await page.evaluate(() => {
        const z = document.querySelector<HTMLAnchorElement>('.doppelt .zweit')!, q = z.getBoundingClientRect(), k = document.querySelector('.doppelt a.tile')!.getBoundingClientRect(), r = document.createRange();
        r.selectNodeContents(document.querySelector('.doppelt .go')!); const g = r.getBoundingClientRect();
        return { text: z.textContent!, pfad: new URL(z.href).pathname, frei: q.left >= g.right || q.top >= g.bottom - 2, drin: q.left >= k.left && q.right <= k.right && q.bottom <= k.bottom };
      });
      ok(zweit.text.startsWith(`${PLANS.filter((p) => !p.schalter).length} Häfen`) && zweit.pfad === '/hafenkino/haefen/' && zweit.frei && zweit.drin, `Hafenkino-Kachel bei ${w}px: Link zur Hafenliste (${JSON.stringify(zweit)})`);
    }
    await page.setViewport({ width: 1600, height: 1000 });
    for (const [seite, pfad] of [['segelschule/', 'Startseite'], ['segelschule/hilfe/', 'Hilfe'], ['hafenkino/hilfe/', 'Hilfe zum Hafenkino'], ['segelplan/hilfe/', 'Hilfe zum Segelplan'], ['kartentisch/hilfe/', 'Hilfe zum Kartentisch']]) {
      if (seite !== 'segelschule/') await page.goto(base + seite, { waitUntil: 'networkidle0' });
      const legal: string[] = await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.href));
      for (const z of ['impressum', 'datenschutz']) ok(legal.includes(`https://auguste-von-orust.de/${z}/`), `${pfad} verlinkt ${z}`);
      // Spende: ein Link, auf der Startseite ein zweiter bei den Neuerungen; vor dem Klick darf nichts von PayPal geladen werden
      const spende = await page.evaluate(() => ({ links: [...document.querySelectorAll<HTMLAnchorElement>('a[data-spende]')].map((a) => a.href), geladen: performance.getEntriesByType('resource').some((r) => /paypal/i.test(r.name)) }));
      ok(spende.links.length === (seite === 'segelschule/' ? 2 : 1) && spende.links.every((l) => l.startsWith('https://www.paypal.com/donate/?hosted_button_id=')), `${pfad} verlinkt die Spende`);
      ok(!spende.geladen, `${pfad} lädt nichts von PayPal`);
      if (seite !== 'segelschule/') await page.goto(base + 'segelschule/', { waitUntil: 'networkidle0' });
    }
    await page.evaluate(() => document.querySelectorAll('a.tile img').forEach((i) => ((i as HTMLImageElement).loading = 'eager')));
    await page.waitForFunction(() => [...document.querySelectorAll('a.tile img')].every((i) => (i as HTMLImageElement).complete));
    ok(await page.evaluate(() => [...document.querySelectorAll('a.tile img')].every((i) => (i as HTMLImageElement).naturalWidth > 0)), 'Segelschule: alle Bilder laden');
    for (const t of tiles) hrefs.add(t.href);
    ok(await page.$eval('.danke', (e) => (e as HTMLElement).offsetHeight === 0), 'Segelschule: ohne Spende kein Dank');
    await page.goto(base + 'segelschule/?danke', { waitUntil: 'networkidle0' });
    ok(await page.$eval('.danke', (e) => (e as HTMLElement).offsetHeight > 0) && !page.url().includes('danke'), 'Segelschule: Dank nach der Rückkehr von PayPal');
    // alte Adressen leiten mit Suchparametern und Anker weiter
    for (const [alt, neu] of [['segelplan/karte.html?karte=ostfriesland', '/kartentisch/?karte=ostfriesland'], ['segelplan/hafen.html?boot=auguste', '/hafenkino/?boot=auguste'], ['segelplan/hilfe.html#karte', '/kartentisch/hilfe/'], ['segelschule/hilfe/#lektion-ankern', '/hafenkino/hilfe/#lektion-ankern']]) {
      await page.goto(base + alt, { waitUntil: 'networkidle0' });
      const u = new URL(page.url());
      ok(u.pathname + u.search + u.hash === neu, `alte Adresse ${alt} → ${neu} (${u.pathname + u.search + u.hash})`);
    }
    // Angaben für Suchmaschinen (scripts/seo.ts, ADR 0036) und die Hafenliste
    for (const pfad of Object.keys(SEITEN)) {
      const quelltext = await (await fetch(base + pfad)).text(), zahl = (r: RegExp) => (quelltext.match(r) ?? []).length;
      ok(zahl(/<title>/g) === 1 && zahl(/<meta name="description"/g) === 1 && zahl(/<h1/g) === 1 && quelltext.includes(`<link rel="canonical" href="https://auguste-von-orust.de/${pfad}"`) && !/<!-- (SEO|HAEFEN|ANZAHL) -->/.test(quelltext), `${pfad}: Titel, Beschreibung, eine Überschrift, kanonische Adresse`);
    }
    await page.goto(base + 'hafenkino/haefen/', { waitUntil: 'networkidle0' });
    const haefen: string[] = await page.evaluate(() => [...document.querySelectorAll('li h3 a')].map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get('hafen') ?? ''));
    { const frei = PLANS.filter((p) => !p.schalter); ok(haefen.length === frei.length && frei.every((p) => haefen.includes(p.id)), `Hafenliste nennt alle Häfen ohne Schalter (${haefen.length} von ${frei.length})`); }
    for (const h of await page.evaluate(() => [...document.querySelectorAll('.top a, nav a')].map((a) => (a as HTMLAnchorElement).href))) hrefs.add(h);
    // jedem Link folgen: Seite lädt ohne Fehler. Drei Seiten nebeneinander, die meiste Zeit wartet jede aufs Laden
    const wege = [...hrefs].filter((h) => h.startsWith(base));
    ok(wege.length > 20, `genug Links zum Folgen (${wege.length})`);
    await Promise.all([0, 1, 2].map(async () => {
      const p = await browser.newPage(); await p.setViewport({ width: 1600, height: 1000 });
      p.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await p.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("karte.willkommen", "aus");');
      for (let h = wege.shift(); h; h = wege.shift()) {
        const res = await p.goto(h, { waitUntil: 'networkidle0' }), hash = new URL(h).hash.slice(1);
        // 304: aus dem Cache; ohne Antwort: nur Sprung zu einem Anker auf derselben Seite – dann muss es den Anker geben
        const loaded = res ? res.ok() || res.status() === 304 : !!hash;
        ok(loaded && (!hash || (await p.evaluate((id) => !!document.getElementById(id), hash))), `Link ${h.slice(base.length) || '/'} lädt (${res?.status() ?? 'Anker'})`);
      }
      await p.close();
    }));
    // Smartphone: Das Menü ☰ hängt unter der rollenden Kopfleiste und darf nicht mit ihr abgeschnitten werden (Fehler im Kartentisch bis 2026-12-28)
    for (const app of ['segelplan/', 'hafenkino/?hafen=marstal', 'kartentisch/']) {
      const h = await browser.newPage(); await h.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await h.goto(base + app, { waitUntil: 'load' }); await h.waitForSelector('.sitenav-btn'); await h.waitForFunction(() => !document.getElementById('laden'));
      const m = await h.evaluate(() => { (document.querySelector('.sitenav-btn') as HTMLButtonElement).click(); const e = document.querySelector('.sitenav-menu')!, r = e.getBoundingClientRect(); return { b: r.width, h: r.height, vorn: [0.1, 0.5, 0.9].every((t) => e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * t))) }; });
      ok(m.h > 200 && m.vorn, `390px, ${app}: Menü ☰ liegt sichtbar obenauf (${JSON.stringify(m)})`);
      await h.close();
    }
    // Kopfleiste überall gleich: Logo ganz links, Menü ☰ ganz rechts im Bild, auch wo die Leiste rollt; das Menü ragt nicht hinaus
    await Promise.all(['segelplan/', 'hafenkino/?hafen=marstal', 'kartentisch/'].map(async (app) => { for (const [w, h] of [[390, 844], [740, 900], [960, 800], [1280, 800]] as const) {
      const q = await (await browser.createBrowserContext()).newPage(); await q.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      await q.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; });
      await q.goto(base + app, { waitUntil: 'load' }); await q.waitForSelector('.sitenav-btn'); await q.waitForFunction(() => !document.getElementById('laden'));
      const k = await q.evaluate(() => { const g = (e: Element) => e.getBoundingClientRect(), alle = [...document.querySelectorAll<HTMLElement>('#topbar > *')].filter((e) => e.offsetWidth && !e.classList.contains('grow') && e.id !== 'busy'), logo = g(document.querySelector('#topbar .logo')!);
        const l = { logo: logo.left, breit: logo.width, links: Math.min(...alle.filter((e) => !e.classList.contains('brand')).map((e) => g(e).left)), knopf: g(document.querySelector('.sitenav-btn')!).right }; (document.querySelector('.sitenav-btn') as HTMLElement).click(); const m = g(document.querySelector('.sitenav-menu')!); return { ...l, menue: [m.left, m.right] }; });
      ok(k.breit > 10 && k.logo < 40 && k.logo + k.breit <= k.links + 1 && k.knopf > w - 40 && k.knopf <= w && k.menue[0] >= 0 && k.menue[1] <= w, `${w}px, ${app}: Logo ganz links, Menü ☰ ganz rechts (${JSON.stringify(k)})`);
      await q.close();
    } }));
    // vom Hafenkino über das Menü zu „Was ist neu?“: die Liste steht offen da
    await page.goto(base + 'hafenkino/', { waitUntil: 'networkidle0' });
    await page.evaluate(() => { (document.querySelector('.sitenav-btn') as HTMLButtonElement).click(); });
    ok(await page.evaluate(() => !document.querySelector('.sitenav-menu')!.hasAttribute('hidden')), 'Menü klappt auf');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.evaluate(() => ([...document.querySelectorAll('.sitenav-menu a')].find((a) => a.textContent?.includes('Was ist neu?')) as HTMLAnchorElement).click())]);
    ok(await page.evaluate(() => { const d = document.querySelector('#neues-liste li')!.getBoundingClientRect(), t = document.querySelector('#neues')!.getBoundingClientRect().top; return d.height > 40 && t >= -1 && t < innerHeight; }), 'Menü führt zu „Was ist neu?“, im Bild und mit offener Liste');
    ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
    await page.close();
  },

  /** Bedienung mit der Maus: Wegpunkte setzen, im Törn peilen per Klick, auf ein Objekt zuhalten, nachts ein Feuer peilen */
  async maus() {
    // Wegpunkte per Mausklick
    {
      const { page, errors } = await open({ seed: 2 });
      await click(page, '🧭 Szenario');
      await page.evaluate(() => { const P = (window as any).karte.szenario.panel; (P.querySelector('input[name="sz-wahl"][value="soeby-svendborg"]') as HTMLInputElement).click(); });
      await click(page, 'Beginnen', '.sz-panel');
      await click(page, 'Weiter ▶', '.sz-panel');
      const route: [number, number][] = await page.evaluate(() => (window as any).karte.szenario.T.route);
      await click(page, '➕ Wegpunkte setzen', '.sz-panel');
      for (const p of [route[2], route[4]]) { const [x, y] = await screenOf(page, p); await page.mouse.click(x, y); await sleep(200); }
      await click(page, '✓ Route fertig', '.sz-panel');
      const wps: [number, number][] = await page.evaluate(() => (window as any).karte.szenario.wps);
      ok(wps.length === 4, `zwei Wegpunkte per Klick, dazu Start und Ziel (${wps.length})`);
      ok(wps.length === 4 && Math.hypot(wps[1][0] - route[2][0], wps[1][1] - route[2][1]) < 0.5 && Math.hypot(wps[2][0] - route[4][0], wps[2][1] - route[4][1]) < 0.5, 'Wegpunkte liegen, wo geklickt wurde');
      ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
    // Törn: peilen per Klick in die Karte, auf ein Objekt zuhalten
    {
      const { page, errors } = await open({ seed: 4 });
      await click(page, '⛵ Törn');
      const mark = await page.evaluate(() => {
        const K = (window as any).karte, T = K.toern.trip, P = K.proj;
        const ms = K.szenario.demo.chart().data.marks;
        let best: any = null;
        // nächstes peilbares Objekt in Reichweite (Tonnen bis 2 sm, Landmarken und Feuer weiter), das man sieht
        const mm = P.mmPerNm(T.pos[1]);
        for (const m of ms) {
          const buoy = m.type.startsWith('buoy'), p = [P.x(m.lon), P.y(m.lat)], d = Math.hypot(p[0] - T.pos[0], p[1] - T.pos[1]);
          if (d < 0.3 * mm || d > (buoy ? 1.8 : 5) * mm || (best && d >= best.d) || !K.toern.pano.sees(T.pos, m)) continue;
          best = { p, d, m: { lon: m.lon, lat: m.lat } };
        }
        return best;
      });
      ok(mark, 'ein peilbares Objekt in Sicht');
      if (mark) {
        await click(page, '🎯 Peilen', '.toern-panel');
        const [x, y] = await screenOf(page, mark.p); await page.mouse.click(x, y); await sleep(200);
        ok(await page.evaluate(() => (window as any).karte.toern.trip.entries.some((e: any) => e.kind === 'peil')), 'Peilung per Klick steht im Logbuch');
        const st = await page.evaluate((mk) => {
          const K = (window as any).karte, T = K.toern.trip, P = K.proj;
          K.toern.optic('compass', true);
          const brg = (Math.atan2(P.x(mk.lon) - T.pos[0], -(P.y(mk.lat) - T.pos[1])) * 180) / Math.PI;
          K.toern.pano.aimAt(brg);
          ([...K.toern.pano.root.querySelectorAll('button')].find((b: any) => b.textContent.startsWith('Darauf zuhalten')) as HTMLButtonElement).click();
          const d0 = Math.hypot(P.x(mk.lon) - T.pos[0], P.y(mk.lat) - T.pos[1]);
          return { steer: !!T.steer, d0 };
        }, mark.m);
        ok(st.steer, 'Darauf zuhalten setzt den Rudergänger auf das Objekt');
        await click(page, '+3', '.toern-panel');
        const d1 = await page.evaluate((mk) => { const K = (window as any).karte, T = K.toern.trip, P = K.proj; return Math.hypot(P.x(mk.lon) - T.pos[0], P.y(mk.lat) - T.pos[1]); }, mark.m);
        ok(d1 < st.d0, 'das Boot kommt dem Objekt näher');
      }
      ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
    // Nacht: gemeldetes Feuer peilen
    {
      const { page, errors } = await open({ seed: 6 });
      await click(page, '⛵ Törn');
      await click(page, '🌙');
      await page.evaluate(() => { (window as any).karte.toern.cockpit(true); });
      await sleep(300);
      const has = await page.evaluate(() => !!document.querySelector('.t-lights button'));
      ok(has, 'nachts meldet der Ausguck Feuer');
      if (has) {
        await page.evaluate(() => (document.querySelector('.t-lights button') as HTMLButtonElement).click());
        ok(await page.evaluate(() => (window as any).karte.toern.trip.entries.some((e: any) => e.kind === 'peil' && /Peilung L\d/.test(e.text))), 'Peilung auf ein gemeldetes Feuer im Logbuch');
      }
      ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  // Hafenkino: Crew-Figuren – sitzen frei in der Plicht, stehen nach dem Übersteigen auf dem Kai, bewegen beim Gehen die Beine;
  // echte Umgebung – Pflaster am Hafen, Bäume im Bild
  async hafenCrew() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "normal");');
    await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLButtonElement).click(); const H = (window as any).__hafen; H.setTask('ablegen'); H.setPaused(false); });
    await sleep(2500);
    const lage = () => page.evaluate(() => { const H = (window as any).__hafen, g = H.crewBild()[0], b = H.boot; g.updateWorldMatrix(true, false); b.updateWorldMatrix(true, false); const e = g.matrixWorld.elements; return { y: e[13], x: e[12], z: e[14], amBoot: g.parent === b, h: g.children[0].position.y as number }; });
    const sitzt = await lage();
    ok(sitzt.amBoot && sitzt.h < 0.65, `freie Crew sitzt in der Plicht (Hüfte ${sitzt.h.toFixed(2)} m über den Füßen)`);
    // Bier geht immer: fest als Anlegebier, unterwegs als Manöverschluck; „auf Slip“ nur für eine Leine an Bord
    const knopf = (sel: string) => page.evaluate((sel: string) => { const e = document.querySelector<HTMLElement>(sel)!; return !e.hidden && !!e.offsetParent; }, sel);
    ok(await knopf('.hs-leinen .bier'), 'Anlegebier-Knopf sichtbar');
    await page.click('.hs-leinen .bier'); await sleep(200);
    ok(await page.evaluate(() => (window as any).__hafen.mooring.gather), 'Anlegebier-Knopf ruft die Crew ins Cockpit');
    const spruch = await page.waitForFunction(() => { const b = document.getElementById('fluch')!; return b.className === 'on' && b.textContent; }, { timeout: 40_000 }).then((h) => h.jsonValue(), () => null);
    ok(!!spruch, `beim Anstoßen sagt der Skipper etwas (${spruch})`);
    await page.click('.hs-leinen .bier'); await sleep(200);
    await page.click('.dk-punkt[data-leine="vorspring"]'); await sleep(200);
    const amKai = await knopf('.hs-leinen .slip');
    await page.click('.dk-punkt[data-leine="vorspring"]'); await sleep(200);
    await page.click('.dk-punkt[data-leine="mittel-stb"]'); await sleep(200);
    ok(!amKai && await knopf('.hs-leinen .slip'), '„auf Slip“ nur bei einer Leine an Bord');
    // „auf Slip“ schickt noch niemanden los: erst danach Poller oder Klampe im Bild wählen (gemeldeter Fehler)
    await page.click('.hs-leinen .slip'); await sleep(200);
    const slipZiel = await page.evaluate(() => {
      const H = (window as any).__hafen, l = H.mooring.lines['mittel-stb'], cam = H.stage.camera, r = H.stage.renderer.domElement.getBoundingClientRect();
      const an = document.querySelector('.hs-leinen .slip')!.getAttribute('aria-pressed') === 'true' && !l.busy && !l.queued;
      const sicht = H.mooring.h.points.map((p: any, i: number) => { const v = cam.position.clone().set(p.x, p.z, -p.y).project(cam); return { i, x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, z: v.z, d: Math.hypot(p.x - H.sim.x, p.y - H.sim.y) }; })
        .filter((p: any) => p.z < 1 && p.d < 40 && document.elementFromPoint(p.x, p.y) === H.stage.renderer.domElement).sort((a: any, b: any) => a.d - b.d);
      return { an, p: sicht[0] };
    });
    ok(slipZiel.an, '„auf Slip“ schaltet um und wartet auf die Wahl des Festpunkts');
    await page.mouse.click(slipZiel.p.x, slipZiel.p.y); await sleep(200);
    ok(await page.evaluate(() => { const l = (window as any).__hafen.mooring.lines['mittel-stb']; return !!l.target && l.slipWunsch; }), 'Leine auf Slip geht zum gewählten Poller');
    await page.evaluate(() => (window as any).__hafen.mooring.cancel('mittel-stb')); await sleep(300);
    if (await page.evaluate(() => document.querySelector('.dk-punkt[data-leine="mittel-stb"]')!.getAttribute('aria-pressed') !== 'true')) { await page.click('.dk-punkt[data-leine="mittel-stb"]'); await sleep(200); }
    await page.click('.dk-punkt[data-leine="mittel-stb"]'); await sleep(200);
    await page.evaluate(() => { (window as any).__hafen.mooring.crewCommand(0); });
    let land = sitzt;
    for (let i = 0; i < 60 && land.amBoot; i++) { await sleep(500); land = await lage(); }
    await sleep(2500); land = await lage();
    const kai = await page.evaluate(() => { const c = (window as any).__hafen.mooring.crew[0]; return { an: !c.aboard, x: c.wx, y: c.wy }; });
    ok(kai.an && !land.amBoot && land.y > 1 && land.y < 1.7 && land.h > 0.8 && Math.hypot(land.x - kai.x, land.z + kai.y) < 0.6, `nach dem Übersteigen steht die Figur auf dem Kai (${land.y.toFixed(2)} m über Wasser)`);
    const baeume = async (hafen: string) => {
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}`, { waitUntil: 'networkidle0' });
      return page.evaluate(() => { let n = 0; (window as any).__hafen.stage.scene.traverse((o: any) => { if (o.isInstancedMesh && o.instanceColor && o.geometry.type !== 'BoxGeometry') n = Math.max(n, o.count); }); return n; });
    };
    const n = await baeume('aeroeskoebing');
    ok(n >= 80, `Ærøskøbing: ${n} Bäume aus OpenStreetMap im Bild`);
    ok(!errors.length, `Crew und Umgebung: keine Fehler (${errors[0] ?? ''})`);
    await page.close();
  },

  // Hafenkino: im 3D-Bild Klampe antippen, dann Poller – die Leine wird umgelegt (Desktop und Smartphone),
  // Frage einer Lektion (falsche Antwort mit Begründung, richtige schaltet weiter)
  async hafenLeinen() {
    for (const [w, h] of [[1600, 1000], [390, 844]]) {
      const page = await browser.newPage();
      const mobile = w < 800;
      await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
      await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLButtonElement).click(); const H = (window as any).__hafen; H.lesson('verholen'); H.setCam('oben'); H.mooring.crewCommand(0); });
      await sleep(6000);
      const pos = await page.evaluate(() => {
        const H = (window as any).__hafen, m = H.mooring, l = m.lines['vor-bb'];
        const target = m.h.points.filter((q: any) => q.kind === 'poller').reduce((a: any, q: any) => (Math.abs(q.x - (l.att.ax + 4)) < Math.abs(a.x - (l.att.ax + 4)) ? q : a));
        return { cleat: H.cleatScreen('vor-bb'), poller: H.screenOf(target.x, target.y, target.z), tx: target.x };
      });
      const tap = (q: [number, number]) => (mobile ? page.touchscreen.tap(q[0], q[1]) : page.mouse.click(q[0], q[1]));
      await tap(pos.cleat);
      // nach der Wahl der Klampe zoomt die Kamera „von oben“ heran – warten, bis der Poller still steht (die CI
      // rendert ohne Grafikkarte und braucht dafür deutlich länger als 1,5 s), dann neu bestimmen
      const pollerAt = () => page.evaluate((tx) => { const H = (window as any).__hafen; const t = H.mooring.h.points.find((q: any) => q.kind === 'poller' && q.x === tx); return H.screenOf(t.x, t.y, t.z); }, pos.tx) as Promise<[number, number]>;
      await sleep(1500);
      for (let i = 0, prev = await pollerAt(); i < 30; i++) { await sleep(400); const q = await pollerAt(); if (Math.hypot(q[0] - prev[0], q[1] - prev[1]) < 0.5) break; prev = q; }
      pos.poller = await pollerAt();
      ok(await page.evaluate(() => (document.querySelector('.hs-leinen .ln-name') as HTMLElement).innerText === 'Vorleine Bb'), `${w}px: Klampe antippen wählt die Vorleine im Leinenkasten`);
      await tap(pos.poller);
      let moved = false;
      // umgelegt – oder die Crew ist schon dabei (die CI rendert ohne Grafikkarte mit wenigen Bildern je Sekunde,
      // die Simulation läuft dann langsamer als die Uhr)
      for (let i = 0; i < 40 && !moved; i++) { await sleep(500); moved = await page.evaluate((tx) => { const l = (window as any).__hafen.mooring.lines['vor-bb']; return Math.abs(l.att?.ax - tx) < 0.1 || !!l.busy || !!l.queued; }, pos.tx); }
      ok(moved, `${w}px: Poller antippen – die Crew legt die Vorleine dorthin um`);
      // Frage: falsch, dann richtig
      await page.evaluate(() => { (window as any).__hafen.lesson('liegeplatz'); });
      await sleep(300);
      await click(page, 'Lücke am Kai', '#lesson');
      await sleep(200);
      ok(await page.evaluate(() => /Mauer/.test((document.querySelector('#lesson .fail') as HTMLElement)?.innerText ?? '')), `${w}px: falsche Antwort mit Begründung`);
      await click(page, 'Box westlich', '#lesson');
      let weiter = false;
      for (let i = 0; i < 40 && !weiter; i++) { await sleep(500); weiter = await page.evaluate(() => (window as any).__hafen.ls.step === 1); }
      ok(weiter, `${w}px: richtige Antwort schaltet weiter`);
      ok(!errors.length, `${w}px: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  /** Hafenkino, Decksplan: Leine wählen, dicht/fieren, los und wieder fest, Person bestimmen und an Land schicken,
   *  Bucht, alle los, Info-Kasten; Kai auf der richtigen Seite, Pinne, Motorboot */
  async hafenBoote() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 760 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && /THREE|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
    await page.goto(`${base}hafenkino/?boot=vindo50ketch&hafen=marstal`, { waitUntil: 'networkidle0' });
    await sleep(800);
    ok(errors.length === 0, `Marstal mit Steinmolen: ${errors[0] ?? 'ohne Fehler'}`);
    await page.goto(`${base}hafenkino/?boot=vindo50ketch`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => { document.querySelector<HTMLElement>('#startdock .los')!.click(); });
    for (const id of ['vindo50ketch', 'vindo40', 'folkeboot', 'contessa32', 'avenir', 'fellowship28', 'hr352', 'so349', 'sunbeam40', 'cruiser2005', 'cruiser2022', 'performance36', 'schoner', 'motorkreuzer34']) {
      errors.length = 0;
      await page.evaluate((b) => (window as any).__hafen.setBoat(b), id);
      // zwei Bilder abwarten: Erst dann sind Segel und Fender des neuen Boots gestellt
      await page.evaluate(() => new Promise<void>((r) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }));
      const z = await page.evaluate(() => {
        const g = (window as any).__hafen.boot as { rotation: { x: number; z: number }; getObjectByName(n: string): { visible: boolean } | undefined };
        return { boot: (window as any).__hafen.st.boat.id as string, fender: g.getObjectByName('fender')?.visible, segel: !!(window as any).__hafen.segelOben, z: Math.abs(g.rotation.z) };
      });
      ok(z.boot === id && errors.length === 0, `${id}: ${errors[0] ?? 'gezeichnet ohne Fehler'}`);
      ok(z.fender === !z.segel && z.z < 0.0175, `${id}: Fender ${z.fender ? 'draußen' : 'an Deck'}, Segel ${z.segel ? 'oben' : 'geborgen'}, wiegt unter 1°`);
    }
    // Doppelruder: Übungen, die den Schraubenstrahl auf dem Ruder brauchen, sind mit Begründung gesperrt
    await page.goto(`${base}hafenkino/?boot=so349`, { waitUntil: 'networkidle0' });
    const gesperrt = await page.evaluate(() => {
      const druecke = (sel: string, t = '') => [...document.querySelectorAll<HTMLElement>(sel)].find((b) => b.textContent!.startsWith(t))!.click();
      druecke('[data-fenster=aufgabe]'); let n = 0;
      for (const id of [...document.querySelectorAll<HTMLElement>('#startbild [data-thema]')].map((b) => b.dataset.thema!).filter((t) => t !== 'frei')) {
        druecke(`#startbild [data-thema=${id}]`); n += [...document.querySelectorAll<HTMLButtonElement>('#startbild [data-lektion]')].filter((e) => e.disabled && e.textContent!.includes('Doppelruder')).length;
        [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click();
      }
      [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click(); return n;
    });
    ok(gesperrt === 5, `Sun Odyssey 349: ${gesperrt} Übungen wegen Doppelruder gesperrt`);
    await page.evaluate(() => { document.querySelector<HTMLElement>('#startdock .los')!.click(); });
    const neigung: number[] = [];
    for (let i = 0; i < 8; i++) { neigung.push(await page.evaluate(() => (window as any).__hafen.nachbarNeigung)); await sleep(150); }
    ok(Math.max(...neigung) > 0.02 && Math.max(...neigung) < 1, `Nachbarboote wiegen sich unter 1° (${Math.max(...neigung).toFixed(2)}°)`);
    await page.close();
  },

  /** Hafenkino, Darstellungsstufen (ADR 0025): jede Stufe zeichnet ohne Shader- und GL-Fehler ein brauchbares Bild, der
   *  Knopf schaltet reihum, die Wahl bleibt gespeichert, bei Ruckeln sinkt erst die Auflösung, dann die Stufe */
  async hafenStufen() {
    const STUFEN = ['einfach', 'normal', 'hoch'];
    const oeffne = async (ziel: string, mobil: boolean) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport(mobil ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1200, height: 760 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      // „GPU stall“ meldet Chrome, weil der Test das Bild ausliest
      page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && /THREE|WebGL|shader/i.test(m.text()) && !/GPU stall/.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
      await lade(page, ziel);
      return { page, errors };
    };
    // Bildratenmessung abklemmen: Auf einem langsamen Rechner sänke die Stufe sonst mitten im Test
    const lade = async (page: Page, ziel: string) => {
      await page.goto(`${base}hafenkino/?boot=vindo50ketch&hafen=${ziel}`, { waitUntil: 'load', timeout: 120_000 });
      await page.waitForFunction(() => (window as any).__hafen?.mooring, { timeout: 60_000 });
      await page.evaluate(() => { (window as any).__rate = (window as any).__hafen.stage.onRawFrame.splice(0); });
    };
    const stand = (page: Page) => page.evaluate(() => ({ stufe: (window as any).__hafen.stage.qualitaet as string, knopf: document.getElementById('qualbtn')!.textContent!.trim(), gemerkt: localStorage.getItem('hafen.qualitaet') }));
    /** drei Bilder abwarten, dann eines zeichnen und verkleinert auslesen (gleich danach, sonst ist der Puffer leer) */
    const bild = (page: Page) => page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
      const S = (window as any).__hafen.stage, gl = S.renderer.getContext() as WebGL2RenderingContext;
      S.composer.render();
      const c = document.createElement('canvas'); c.width = 96; c.height = 60;
      const x = c.getContext('2d')!; x.drawImage(S.renderer.domElement, 0, 0, 96, 60);
      const d = x.getImageData(0, 0, 96, 60).data, hell: number[] = [];
      for (let i = 0; i < d.length; i += 4) hell.push(0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]);
      const mittel = hell.reduce((a, b) => a + b, 0) / hell.length;
      return {
        mittel, streuung: Math.sqrt(hell.reduce((a, b) => a + (b - mittel) ** 2, 0) / hell.length),
        schwarz: hell.filter((h) => h < 6).length / hell.length, weiss: hell.filter((h) => h > 250).length / hell.length,
        gl: gl.getError(), verloren: gl.isContextLost(), kaputt: S.renderer.info.programs.filter((p: any) => p.diagnostics && !p.diagnostics.runnable).map((p: any) => p.name),
        durchgaenge: S.composer.passes.length as number, spiegel: !!S.water.uniforms.tSpiegel.value,
      };
    });
    await Promise.all(([['marstal', false], ['birkholm', false], ['marstal', true]] as [string, boolean][]).map(async ([ziel, mobil]) => {
      const wo = `${ziel}${mobil ? ' (Smartphone)' : ''}`, { page, errors } = await oeffne(ziel, mobil);
      const start = await stand(page), geraet = await page.evaluate(() => {
        const R = (window as any).__hafen.stage.renderer, gl = R.getContext() as WebGL2RenderingContext, e = gl.getExtension('WEBGL_debug_renderer_info');
        return { touch: matchMedia('(pointer: coarse)').matches, maxTextur: R.capabilities.maxTextureSize as number, grafik: String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), kerne: navigator.hardwareConcurrency };
      });
      ok(start.stufe === stufeFuer(geraet) && geraet.touch === mobil && start.gemerkt === null, `${wo}: Voreinstellung passt zum Gerät, nichts gespeichert (${JSON.stringify(start)})`);
      const durchgaenge: Record<string, number> = {};
      // vier Klicks: jede Stufe und zurück zum Anfang, denn beim zweiten Mal werden Durchgänge und Texturen wiederverwendet
      for (let i = 0, soll = start.stufe; i <= 3; i++) {
        if (i) { await page.evaluate(() => document.getElementById('qualbtn')!.click()); soll = STUFEN[(STUFEN.indexOf(soll) + 1) % 3]; }
        const s = await stand(page), b = await bild(page), was = `${wo}, ${soll}`;
        durchgaenge[soll] = b.durchgaenge;
        ok(s.stufe === soll && s.knopf.toLowerCase().endsWith(soll) && (!i || s.gemerkt === soll), `${was}: Knopf schaltet weiter und merkt sich die Wahl (${JSON.stringify(s)})`);
        ok(!errors.length && !b.gl && !b.verloren && !b.kaputt.length, `${was}: ohne Shader- und GL-Fehler (${errors[0] ?? ''} GL ${b.gl} ${b.kaputt})`);
        ok(b.mittel > 40 && b.mittel < 225 && b.streuung > 10 && b.schwarz < 0.05 && b.weiss < 0.2, `${was}: Bild weder schwarz noch überstrahlt noch leer (${JSON.stringify(b)})`);
        ok(b.spiegel === (soll === 'hoch'), `${was}: Spiegelbild im Wasser nur in „hoch“`);
        if (process.env.E2E_LOG) console.log(`  ${was}: ${JSON.stringify(b)}`);
        errors.length = 0;
      }
      ok(durchgaenge.einfach < durchgaenge.normal && durchgaenge.normal < durchgaenge.hoch, `${wo}: jede Stufe hat mehr Durchgänge (${JSON.stringify(durchgaenge)})`);

      if (ziel === 'marstal') {
        // gespeicherte Wahl gilt nach dem Neuladen
        await page.evaluate(() => localStorage.setItem('hafen.qualitaet', 'hoch'));
        await lade(page, ziel);
        ok((await stand(page)).stufe === 'hoch', `${wo}: gespeicherte Stufe gilt nach dem Neuladen`);
        // 30 Bilder/s (Safari im Stromsparmodus): nichts darf sinken, es würde auch nichts helfen
        const ruhig = await page.evaluate(() => { const S = (window as any).__hafen.stage; for (let i = 0; i < 3000; i++) for (const f of (window as any).__rate) f(1 / 30); return `${S.qualitaet} ${Math.round(S.aufloesung * 100)}`; });
        ok(ruhig === 'hoch 100', `${wo}: bei 30 Bildern/s bleibt die Stufe (${ruhig})`);
        // Ruckeln vorspielen: 18 Bilder/s senken schrittweise, 5 Bilder/s gleich Stufe und Auflösung
        const verlauf = (dt: number) => page.evaluate((d) => {
          const S = (window as any).__hafen.stage, w: string[] = [];
          for (let i = 0; i < 3000; i++) { for (const f of (window as any).__rate) f(d); const s = `${S.qualitaet} ${Math.round(S.aufloesung * 100)}${'OHNE_WOLKEN' in S.water.mesh.material.defines ? ' klar' : ''}`; if (w.at(-1) !== s) w.push(s); }
          return w.join(', ');
        }, dt);
        const stark = await verlauf(0.2);
        ok(stark === 'hoch 100, normal 70 klar, einfach 70', `${wo}: stockt es stark, sinken Stufe und Auflösung zusammen (${stark})`);
        await page.evaluate(() => document.getElementById('qualbtn')!.click()); await page.evaluate(() => document.getElementById('qualbtn')!.click());
        ok(await page.evaluate(() => localStorage.getItem('hafen.qualitaet.auto') === null), `${wo}: eigene Wahl löscht die gesunkene Stufe`);
        const weg = await verlauf(1 / 18);
        ok(weg === 'hoch 100, hoch 85, hoch 70, normal 100 klar, normal 85 klar, normal 70 klar, einfach 100, einfach 85, einfach 70', `${wo}: bei Ruckeln erst die Auflösung, dann die Stufe, in „normal“ ohne Wolken im Wasser („klar“) (${weg})`);
        // ohne eigene Wahl beginnt der nächste Besuch gleich in der gesunkenen Stufe
        const auto = await page.evaluate(() => (localStorage.getItem('hafen.qualitaet.auto') ?? '').split(' ')[0]);
        ok(auto === 'einfach', `${wo}: gesunkene Stufe gemerkt (${auto})`);
        const s = await stand(page), b = await bild(page);
        ok(s.gemerkt === 'hoch' && s.knopf.endsWith('Einfach'), `${wo}: Herunterschalten wird angezeigt, die eigene Wahl bleibt gespeichert (${JSON.stringify(s)})`);
        ok(!errors.length && !b.gl && b.streuung > 10, `${wo}: danach weiter ein Bild ohne Fehler (${errors[0] ?? ''})`);
      }
      await page.close();
    }));
  },

  async hafenDecksplan() {
    await Promise.all([[1440, 900], [1280, 680], [390, 844], [844, 390]].map(async ([w, h]) => {
      // eigenes Fenster je Größe: Hintergrund-Tabs bekommen keine Bilder und stünden still
      const page = await (await browser.createBrowserContext()).newPage();
      const mobile = w < 900, g = `${w}×${h}`;
      await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
      await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLButtonElement).click(); (window as any).__hafen.lesson('verholen'); });
      await page.waitForFunction(() => !document.body.classList.contains('leiste-fliegt'), { timeout: 20000 });
      await sleep(1200);
      const raus = () => page.evaluate(() => [...document.querySelectorAll('#helm > .panel, .hs-um')].flatMap((p) => { const a = p.getBoundingClientRect(); return [...p.querySelectorAll('button:not(.dk-punkt), .dk, .dk-punkt > i')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < a.left - 1 || q.right > a.right + 1 || q.top < a.top - 1 || q.bottom > a.bottom + 1 || a.left < 0 || a.right > innerWidth || a.top < 56 || a.bottom > innerHeight || (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1)); }).map((e) => e.className + e.textContent); }));
      const L = (id: string) => page.evaluate((i) => { const l = (window as any).__hafen.mooring.lines[i]; return { fest: !!l.att, len: l.att?.length ?? 0, dran: l.busy || !!l.queued, wer: l.who }; }, id);
      const knopf = (text: string) => page.evaluate((t) => { const b = [...document.querySelectorAll('.hs-leinen button, .hs-um button')].find((e) => e.textContent === t && e.getBoundingClientRect().width) as HTMLButtonElement | undefined; if (!b) return null; const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2] as [number, number]; }, text);
      const tippe = async (text: string) => { const q = await knopf(text); if (!q) { ok(false, `${g}: Knopf „${text}“ fehlt`); return; } await page.mouse.click(...q); };
      const punkt = (id: string) => page.click(`.dk-punkt[data-leine="${id}"]`);
      const halte = async (text: string) => { const q = await knopf(text); await page.mouse.move(...q!); await page.mouse.down(); await sleep(900); await page.mouse.up(); };
      ok(!(await raus()).length, `${g}: nichts ragt heraus (${(await raus()).join(', ')})`);
      ok(await page.evaluate(() => document.querySelector('.dk svg')!.getAttribute('data-land') === 'bb'), `${g}: Kai an Backbord`);
      ok(await page.evaluate(() => document.querySelector('[data-leine="vor-bb"]')!.classList.contains('z-fest') && document.querySelector('[data-leine="vor-stb"]')!.classList.contains('z-bord')), `${g}: Plan zeigt, welche Leine fest ist`);
      await punkt('vor-bb');
      ok(!(await raus()).length, `${g}: mit gewählter Leine im Rahmen (${(await raus()).join(', ')})`);
      const l0 = (await L('vor-bb')).len;
      await halte('fieren');
      const l1 = (await L('vor-bb')).len;
      ok(l1 > l0 + 0.05, `${g}: fieren verlängert die gewählte Leine`);
      await halte('dicht');
      const l2 = (await L('vor-bb')).len;
      ok(l2 < l1 - 0.03, `${g}: dicht verkürzt sie`);
      await sleep(300);
      ok((await L('vor-bb')).len === l2, `${g}: nach dem Loslassen bleibt die Länge`);
      // Person bestimmen: gilt für die nächste Leine, danach wieder frei
      await punkt('mittel-bb'); await tippe('Ben'); await sleep(200);
      ok(!!(await knopf('an Land')) && !(await raus()).length, `${g}: gewählte Person kann an Land gehen (${(await raus()).join(', ')})`);
      const eng = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ln-tat button')].filter((b) => b.scrollWidth > b.clientWidth || b.offsetHeight > 60).map((b) => `${b.textContent} ${b.scrollWidth}/${b.clientWidth}`));
      ok(!eng.length, `${g}: Beschriftung passt auf die Leinenknöpfe (${eng.join(', ')})`);
      if (process.env.BILD) await page.screenshot({ path: `${OUT}/leinen-${w}.png`, clip: { x: 0, y: h / 2 - 60, width: Math.min(w, 844), height: h / 2 + 60 } });
      await tippe('ausbringen');
      const m = await L('mittel-bb');
      ok(m.dran && m.wer === 1 && !(await page.evaluate(() => !!document.querySelector('.person.on'))), `${g}: Ben bringt die Mittelleine`);
      await sleep(200); await tippe('stopp');
      ok(!(await L('mittel-bb')).dran, `${g}: stopp bricht ab`);
      await tippe('Anna'); await sleep(200); await tippe('an Land');
      ok(await page.evaluate(() => !!(window as any).__hafen.mooring.crew[0].job), `${g}: Anna geht an Land`);
      await punkt('achter-bb'); await sleep(200); await tippe('Bucht');
      ok(await page.evaluate(() => /^Bucht/.test((document.querySelector('.ln-name') as HTMLElement).innerText)), `${g}: Bucht wählbar`);
      // Springs an beiden Seiten, jede für sich wählbar
      const springs = await page.evaluate(() => ['vorspring', 'vorspring2', 'achterspring', 'achterspring2'].map((id) => { const q = document.querySelector(`[data-leine="${id}"]`) as HTMLElement; return q.hidden ? 0 : parseFloat(q.style.top) < 50 ? 1 : -1; }));
      ok(springs[0] * springs[1] === -1 && springs[2] * springs[3] === -1, `${g}: Springs an Backbord und Steuerbord (${springs.join(', ')})`);
      for (const id of ['vorspring', 'vorspring2']) {
        await punkt(id); await sleep(150);
        const [n, soll] = await page.evaluate((i) => [(document.querySelector('.ln-name') as HTMLElement).innerText, parseFloat((document.querySelector(`[data-leine="${i}"]`) as HTMLElement).style.top) < 50 ? 'Vorspring Bb' : 'Vorspring Stb'], id);
        ok(n === soll, `${g}: ${soll} gewählt (${n})`);
      }
      // Info-Kasten
      await page.evaluate(() => ([...document.querySelectorAll('.infobtn')].find((e) => e.getBoundingClientRect().width) as HTMLElement).click());
      ok(await page.evaluate(() => { const q = document.querySelector('#right')!.getBoundingClientRect(); return q.width > 200 && q.height > 80 && /So arbeitet die Crew/.test((document.querySelector('#right') as HTMLElement).innerText); }), `${g}: Info-Kasten offen`);
      await page.click('.info-zu');
      ok(await page.evaluate(() => !document.querySelector('#right')!.getBoundingClientRect().width), `${g}: Info-Kasten zu`);
      await page.evaluate(() => (document.querySelector('[data-leine="vor-bb"]') as HTMLElement).click());
      await page.evaluate(() => { if (document.querySelector('.hs-leinen.wahl')) (document.querySelector('[data-leine="vor-bb"]') as HTMLElement).click(); });
      await sleep(200);
      ok(!!(await knopf('Alle los')), `${g}: ohne gewählte Leine „Alle los“`);
      if (mobile) {
        await tippe('Segel');
        ok(await page.evaluate(() => !!document.querySelector('.hs-sail')!.getBoundingClientRect().width && !document.querySelector('.hs-leinen')!.getBoundingClientRect().width), `${g}: Umschalter zeigt die Segel`);
      }
      // Kai an Steuerbord, dann Pinne, dann Motorboot
      await page.evaluate(() => { const s = (window as any).__hafen.sim; s.psi += Math.PI; }); await sleep(1000);
      ok(await page.evaluate(() => document.querySelector('.dk svg')!.getAttribute('data-land') === 'stb'), `${g}: gedreht liegt der Kai an Steuerbord`);
      await page.evaluate(() => (window as any).__hafen.setBoat('contessa32')); await sleep(600);
      ok(await page.evaluate(() => !!document.querySelector('.dk .mit-pinne')), `${g}: Pinne im Plan`);
      await page.evaluate(() => (window as any).__hafen.setBoat('motorkreuzer34')); await sleep(600);
      ok(await page.evaluate(() => !!document.querySelector('.dk .mit-motor') && !!document.querySelector('.hs-leinen')!.getBoundingClientRect().width), `${g}: Motorboot ohne Rigg, Leinen zu sehen`);
      ok(!(await raus()).length, `${g}: Motorboot im Rahmen (${(await raus()).join(', ')})`);
      ok(!errors.length, `${g}: keine Fehler (${errors[0] ?? ''})`);
      await page.browserContext().close();
    }));
  },

  /** Hafenkino, Startleiste: Vorgaben, Vorschau, Start, „↺ Neu“, Weiterfahren verwirft, Segeln/Maschine, Windlage, Lektion */
  async hafenStart() {
    for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
      const page = await browser.newPage();
      const mobile = w < 900;
      await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument('globalThis.__name = (f) => f;');
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=uebung`, { waitUntil: 'networkidle0' });
      const stand = () => page.evaluate(() => { const H = (window as any).__hafen, s = H.st; return { offen: document.body.classList.contains('einstellen'), pause: s.paused, task: s.task, hafen: s.harbor, boot: s.boat.id, wind: s.windFromDeg, kn: s.windKn, segel: s.up.main, crew: s.crew, x: H.sim.x, y: H.sim.y }; });
      const tu = (text: string) => click(page, text, '#startdock');
      /** Fenster der Leiste öffnen, falls es noch zu ist */
      const auf = (f: string) => page.evaluate((x) => { const b = document.querySelector<HTMLElement>(`[data-fenster=${x}]`)!; if (b.getAttribute('aria-expanded') !== 'true') b.click(); }, f);
      const aufgabe = async (id: string) => { await auf('aufgabe'); await page.evaluate((x) => { const t = (q: string) => document.querySelector<HTMLElement>(`#startbild ${q}`)!; if (x === 'frei') t('[data-ohne=frei]').click(); else { t(`[data-thema=${x}]`).click(); t(`[data-aufgabe=${x}]`)?.click(); } }, id); };
      const fensterOffen = () => page.evaluate(() => !document.getElementById('sd-fenster')!.hidden);
      const waehleBoot = (id: string) => page.evaluate((x) => (window as any).__hafen.leiste.aendere({ boot: x }), id);
      const waehleHafen = (id: string) => page.evaluate((x) => (window as any).__hafen.waehleHafen(x), id);
      let s = await stand();
      ok(s.offen && s.pause && s.task === 'frei' && s.segel && s.crew === 2, `${w}px: Vorgabe frei fahren unter Segeln, Spiel steht (${JSON.stringify(s)})`);
      ok(await page.evaluate(() => !/Crew außer|Pinne/.test((document.querySelector('#startdock') as HTMLElement).innerText)), `${w}px: Crew und Steuerung nicht wählbar`);
      // jedes Fenster der Leiste ganz im Bild, auch mit Tide und Belegung
      for (const id of ['uebung', 'norderney']) {
        await waehleHafen(id);
        await page.waitForFunction((x) => (window as any).__hafen.st.harbor === x && document.getElementById('wechselbild')!.hidden, { timeout: 20000 }, id);
        for (const f of id === 'uebung' ? ['boot', 'wind'] : ['ort', 'boot', 'wind']) {
          await auf(f);
          const raus = await page.evaluate(() => [...document.querySelectorAll('.sd-taste, #startdock .los, #sd-fenster, #topbar button')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < 0 || q.right > innerWidth || q.bottom > innerHeight || q.top < 0); }).map((e) => e.id || e.textContent)
            .concat([...document.querySelectorAll('#sd-fenster *')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && q.right > innerWidth + 1; }).map((e) => e.className)));
          ok(!raus.length, `${w}px, ${id}: Leiste mit Fenster „${f}“ im Bild (${raus.join(', ')})`);
        }
      }
      // Übungshafen: Zum Ort gibt es nichts einzustellen, die Taste führt gleich zur Hafenauswahl
      await waehleHafen('uebung'); await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'uebung' && document.getElementById('wechselbild')!.hidden, { timeout: 20000 });
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-fenster=ort]')!.click()); await sleep(200);
      ok(await page.evaluate(() => { const s = document.getElementById('startbild')!; return !s.hidden && s.dataset.seite === 'start' && document.getElementById('sd-fenster')!.hidden; }), `${w}px: im Übungshafen führt „Ort“ gleich zur Hafenauswahl`);
      await page.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-zu')!.click()); await sleep(200);
      // Vorschau vor dem ersten Start
      await waehleHafen('marstal');
      // Der Hafenplan wird erst jetzt geholt (ADR 0030)
      await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'marstal', { timeout: 10000 }).catch(() => {});
      ok((await stand()).hafen === 'marstal', `${w}px: Bild zeigt den gewählten Hafen noch vor dem Start`);
      await auf('boot'); await tu('Maschine');
      ok(!(await stand()).segel, `${w}px: unter Maschine sind die Segel geborgen`);
      // Propeller: gilt für das Boot, bleibt beim Bootswechsel und steht in der Adresse
      const prop = () => page.evaluate(() => { const b = (window as any).__hafen.st.boat; return `${b.id} ${b.hull.propHand} ${new URL(location.href).searchParams.get('propeller')}`; });
      const p0 = await prop(); await tu('links');
      const p1 = await prop(); await waehleBoot('contessa32');
      const p2 = await prop(); await waehleBoot('hr352'); await tu('rechts');
      ok(p0 === 'hr352 rechts null' && p1 === 'hr352 links links' && p2 === 'contessa32 links links' && (await prop()) === p0, `${w}px: Propeller wählbar (${p0} → ${p1} → ${p2})`);
      await tu('Segeln'); await auf('aufgabe');
      const wahl = await page.evaluate(() => { const l: string[] = []; for (const t of [...document.querySelectorAll<HTMLElement>('#startbild [data-thema]')].map((b) => b.dataset.thema!)) { document.querySelector<HTMLElement>(`#startbild [data-thema=${t}]`)!.click(); l.push(...[...document.querySelectorAll<HTMLElement>('#startbild [data-aufgabe]')].map((b) => b.dataset.aufgabe!)); [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click(); } return l.join(); });
      await page.keyboard.press('Escape'); await sleep(100); await auf('boot');
      ok(/ablegen/.test(wahl) && !/ankern/.test(wahl), `${w}px: in Marstal nur Aufgaben, die es dort gibt (${wahl})`);
      await page.keyboard.press('Escape');
      ok(!(await fensterOffen()) && (await stand()).offen, `${w}px: Escape schließt nur das Fenster`);
      // wie über einen Link: Aus der Auswahl ginge es sofort los (hafenLehrer)
      await page.evaluate(() => (window as any).__hafen.leiste.aendere({ modus: 'aufgabe', aufgabe: 'ablegen', lektion: null }));
      ok((await stand()).task === 'ablegen', `${w}px: Aufgabe gewählt`);
      await auf('wind');
      await tu('Auflandig');
      ok(await page.evaluate(() => /auflandig/.test(document.querySelector('.sl-wind')!.textContent!) && /nicht vom Kai weg/.test(document.querySelector('#sl-antriebhin')!.textContent!)), `${w}px: auflandig – Hinweis, dass Absegeln nicht geht`);
      ok(!(await stand()).segel, `${w}px: auflandig startet unter Maschine`);
      await tu('Ablandig');
      ok((await stand()).segel, `${w}px: ablandig startet unter Segeln`);
      // Start: Die Leiste fliegt zum Knopf „↺ Neu“ und ist dann weg
      await tu('Leinen los'); await sleep(400); await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.body.classList.contains('leiste-fliegt') && getComputedStyle(document.querySelector('#startdock')!).display === 'none', { timeout: 20000 });
      s = await stand();
      ok(!s.offen && !s.pause && s.task === 'ablegen', `${w}px: Spiel läuft`);
      ok(await page.evaluate(() => { const r = document.querySelector('#neubtn')!.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth && r.height < 44; }), `${w}px: Knopf „↺ Neu“ zu sehen`);
      ok(await page.evaluate(() => { const q = document.querySelector('#quelle') as HTMLElement; return !q.hidden && /OpenStreetMap/.test(q.innerText) && /nicht zur Navigation/.test(q.innerText); }), `${w}px: Quelle des Hafenplans im Bild`);
      ok(await page.evaluate(() => { const a = document.querySelector('#lehrstand')!.getBoundingClientRect(), b = document.querySelector('#windgauge')!.getBoundingClientRect(); return a.width > 0 && (a.right <= b.left || a.left >= b.right || a.bottom <= b.top); }), `${w}px: Der Stand der Übung lässt die Windanzeige frei`);
      if (!mobile) ok(await page.evaluate(() => document.querySelector('#lehrstand')!.getBoundingClientRect().right < innerWidth / 2 - 60 && document.querySelector('#windgauge')!.getBoundingClientRect().right < innerWidth / 4), `${w}px: Karte und Windanzeige links, der Weg voraus bleibt frei`);
      const leisteRaus = () => page.evaluate(() => { const t = document.getElementById('topbar')!, i = t.getBoundingClientRect(); return [...t.querySelectorAll(':scope > *, .viewbar button')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < i.left || q.right > i.right - 4); }).map((e) => (e.textContent ?? '').trim().slice(0, 12)); });
      if (mobile) {
        // Kopfleiste: alle Knöpfe ganz im Bild, auch auf schmalen Geräten (Pause war auf dem iPhone angeschnitten)
        for (const b of w < h ? [360, 375, 393] : [667]) {
          await page.setViewport({ width: b, height: w < h ? h : 375, isMobile: true, hasTouch: true });
          await sleep(200);
          const r = await leisteRaus();
          ok(!r.length && await page.evaluate(() => [...document.querySelectorAll('#topbar button')].some((x) => /Pause/.test(x.textContent!) && x.getBoundingClientRect().width > 0)), `${b}px: Kopfleiste samt Pause ganz im Bild (${r.join(', ')})`);
        }
        await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
        await sleep(200);
        // Instrumente: fünf Werte ohne Wischen im Bild, hochkant auch mit langen Werten
        for (const b of w < h ? [360, 393] : [w]) {
          await page.setViewport({ width: b, height: h, isMobile: true, hasTouch: true });
          await sleep(200);
          const r = await page.evaluate((hoch) => {
            const teile = [...document.querySelectorAll<HTMLElement>('#hud .metric')].filter((e) => e.offsetWidth);
            const lang = ['12,3', '12,3', '359', '12,3', '12:34'];
            const raus = teile.filter((e, i) => {
              if (e.getBoundingClientRect().right > innerWidth) return true;
              const k = e.cloneNode(true) as HTMLElement;
              if (hoch) k.querySelector('b')!.textContent = lang[i];
              e.replaceWith(k); const x = k.scrollWidth > k.clientWidth; k.replaceWith(e); return x;
            });
            return { namen: teile.map((e) => (e.querySelector('.ml') as HTMLElement).innerText).join(' '), raus: raus.map((e) => e.innerText) };
          }, w < h);
          ok(r.namen === 'FüG FdW rwK Tiefe' && !r.raus.length, `${b}px: Instrumente ganz im Bild (${JSON.stringify(r)})`);
        }
        await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
        await sleep(200);
        // Ansicht: ein Knopf, der reihum schaltet
        const ansicht: string[] = [];
        for (let i = 0; i < 4; i++) { ansicht.push(await page.evaluate(() => `${(window as any).__hafen.st.cam}:${document.querySelector('#cambtn')!.textContent}`)); await page.tap('#cambtn'); }
        ok(new Set(ansicht.slice(0, 3)).size === 3 && ansicht[3] === ansicht[0] && ansicht.every((x) => x.split(':')[1].toLowerCase().endsWith(x.split(':')[0])), `${w}px: Ansicht schaltet reihum (${ansicht.join(', ')})`);
        while (!(await page.evaluate(() => (window as any).__hafen.st.cam === 'achtern'))) await page.tap('#cambtn');
        // Windanzeige: klein, verstellt beim Antippen nichts, klappt auf und wieder zu
        const wg = () => page.evaluate(() => { const g = document.querySelector('#windgauge')!.getBoundingClientRect(), b = document.querySelector('.wg-btn')!.getBoundingClientRect(), a = document.querySelector('#lehrstand')!.getBoundingClientRect(); return { b: Math.round(g.width), h: Math.round(g.height), knopf: b.width > 0, frei: a.right <= g.left || a.bottom <= g.top, von: (window as any).__hafen.st.windFromDeg }; });
        // Ennos Blase liegt auf dem Telefon über der Windanzeige, bis man steuert
        await sleep(1100); await page.keyboard.press('ArrowLeft'); await sleep(200);
        const zu = await wg();
        ok(zu.b <= 86 && zu.h <= 96 && !zu.knopf, `${w}px: Windanzeige klein (${zu.b} × ${zu.h})`);
        await page.tap('#windgauge canvas');
        await sleep(200);
        const auf = await wg();
        ok(auf.knopf && auf.frei && auf.von === zu.von, `${w}px: Antippen klappt die Windanzeige auf, ohne den Wind zu drehen (${JSON.stringify(auf)})`);
        await page.touchscreen.tap(w / 2, h * 0.45);
        await sleep(200);
        ok(!(await wg()).knopf, `${w}px: daneben tippen klappt sie zu`);
      }
      // Wieder öffnen: Änderungen gelten erst mit „Neu starten“
      await page.evaluate(() => (document.querySelector('#neubtn') as HTMLElement).click());
      ok((await stand()).pause, `${w}px: „↺ Neu“ hält das Spiel an`);
      await waehleHafen('faaborg');
      ok((await stand()).hafen === 'marstal', `${w}px: im Spiel ändert der Entwurf nichts`);
      await page.evaluate(() => (document.querySelector('#weiterbtn') as HTMLElement).click());
      s = await stand();
      ok(!s.pause && s.hafen === 'marstal' && s.task === 'ablegen', `${w}px: Weiterfahren verwirft den Entwurf`);
      await page.evaluate(() => (document.querySelector('#neubtn') as HTMLElement).click());
      ok(await page.evaluate(() => document.querySelector('[data-fenster=ort]')!.textContent === 'Marstal'), `${w}px: Leiste zeigt wieder, was gefahren wird`);
      // Frei fahren: Enno schweigt (Rückmeldung des Eigners)
      await aufgabe('frei');
      await tu('Neu starten');
      await sleep(500); ok(await page.evaluate(() => document.getElementById('lehrer')!.hidden && document.getElementById('lehrstand')!.hidden && (document.querySelector('#aufgabe') as HTMLElement).hidden), `${w}px: beim freien Fahren keine Blase und keine Karte`);
      await page.evaluate(() => (document.querySelector('#neubtn') as HTMLElement).click());
      await auf('aufgabe');
      const ueb = await page.evaluate(() => { const n = { alle: 0, frei: 0, ohneText: 0, breit: true }, r = document.getElementById('startbild')!, themen = [...document.querySelectorAll<HTMLElement>('#startbild [data-thema]')].map((b) => b.dataset.thema!).filter((t) => t !== 'frei');
        for (const [i, t] of [...themen, 'laengsseits'].entries()) { n.breit &&= r.scrollWidth <= r.clientWidth; document.querySelector<HTMLElement>(`#startbild [data-thema=${t}]`)!.click(); n.breit &&= r.scrollWidth <= r.clientWidth; if (i === themen.length) { document.querySelector<HTMLElement>('#startbild [data-lektion=mittelklampe]')!.click(); break; }
          const l = [...document.querySelectorAll<HTMLButtonElement>('#startbild [data-lektion]')]; n.alle += l.length; n.frei += l.filter((b) => !b.disabled).length; n.ohneText += l.filter((b) => !b.querySelector('small')!.textContent || !b.querySelector('svg')).length; [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click(); } return n; });
      ok(ueb.alle === 45 && ueb.frei >= 43 && !ueb.ohneText && ueb.breit, `${w}px: alle Übungen wählbar, mit Skizze und Text (${JSON.stringify(ueb)})`);
      ok(await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }).then(() => page.evaluate(() => document.querySelector<HTMLElement>('#startbild')!.hidden && !document.getElementById('lehrer')!.hidden), () => false), `${w}px: die gewählte Übung beginnt ohne weiteren Dialog bei Enno`);
      s = await stand();
      ok(s.hafen === 'uebung' && s.crew === 1 && !s.pause && await page.evaluate(() => /Mittelleine/.test((document.querySelector('#lesson') as HTMLElement).innerText)), `${w}px: Lektion läuft im Übungshafen mit ihrer Crew`);
      await page.keyboard.press('r');
      ok(!errors.length, `${w}px: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  /** Hafenkino, Steuerstand: Gashebel senkrecht, Rad und Pinne ziehen, Segel wählen, Schot mit Knopf und im Bild */
  async hafenSchwell() {
    // Ein Boot fährt vorbei, seine Wellen kommen am Kai an: Boot, Nachbarn und Leinen rucken; mit „Bewegung reduzieren“
    // bleibt das Bild ruhig, die Leinen spüren die Wellen trotzdem. Je Darstellungsstufe, damit der Shader überall läuft.
    for (const [stufe, ruhig] of [['einfach', false], ['normal', true], ['hoch', false]] as const) {
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 600 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: ruhig ? 'reduce' : 'no-preference' }]);
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
      const r = await page.evaluate(async () => {
        (document.querySelector('#startdock .los') as HTMLButtonElement).click();
        const H = (window as any).__hafen;
        H.st.windKn = 0; H.setTask('ablegen'); H.setPaused(false);
        const miss = async (sekunden: number) => { // in Simulationszeit, unabhängig von der Bildrate
          let y = 0, n = 0, zug = 0; const t0 = H.zeit, ende = performance.now() + 25000;
          while (H.zeit - t0 < sekunden && performance.now() < ende) {
            await new Promise(requestAnimationFrame);
            y = Math.max(y, Math.abs(H.boot.position.y)); n = Math.max(n, H.nachbarNeigung);
            for (const l of Object.values(H.mooring.lines) as any[]) if (l.att) zug = Math.max(zug, l.att.tension);
          }
          return { y, n, zug };
        };
        H.test.warp = 6;
        await miss(8);
        const vorher = await miss(5);
        H.schwell({ boat: 'cruiser2005', from: [-58, -8], psi: 0, kn: 10, dodge: 0, over: 1, run: 108, welle: { hoehe: 0.5, kaiY: 30 } });
        // gut 37 s, bis die Wellen da sind: Vorbeifahrt und Laufzeit des Keils
        const nachher = await miss(55);
        H.restart();
        return { vorher, nachher, weg: H.wellen === undefined };
      });
      const txt = JSON.stringify(r, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
      ok(r.nachher.zug > r.vorher.zug + 500, `${stufe}: Leinen rucken (${txt})`);
      ok(ruhig ? r.nachher.y < 0.005 && r.nachher.n < 0.1 : r.nachher.y > 0.07 && r.nachher.n > 1.5, `${stufe}: Boot und Nachbarn ${ruhig ? 'bleiben im Bild ruhig' : 'bewegen sich mit'}`);
      ok(r.weg, `${stufe}: nach dem Neustart keine Wellen`);
      ok(!errors.length, `${stufe}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenSeegang() {
    // Seegang vor dem Übungshafen je Darstellungsstufe: Shader läuft, das Boot stampft draußen und liegt hinter der Mole ruhiger
    for (const [stufe, ruhig] of [['einfach', false], ['normal', true], ['hoch', false]] as const) {
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 600 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: ruhig ? 'reduce' : 'no-preference' }]);
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
      const r = await page.evaluate(async () => {
        (document.querySelector('#startdock .los') as HTMLButtonElement).click();
        const H = (window as any).__hafen;
        H.setTask('frei'); H.st.windKn = 0; H.setPaused(false); H.seegang(0.9, 20);
        const miss = async (x: number, y: number) => { // 12 s Simulationszeit an diesem Ort, größte Höhe des Boots über Ruhe
          let bild = 0, modell = 0; const t0 = H.zeit, ende = performance.now() + 15000;
          while (H.zeit - t0 < 12 && performance.now() < ende) {
            H.sim.x = x; H.sim.y = y; H.sim.psi = Math.PI / 2;
            await new Promise(requestAnimationFrame);
            bild = Math.max(bild, Math.abs(H.boot.position.y)); modell = Math.max(modell, Math.abs(H.wellen(x, y, 0).h));
          }
          return { bild, modell };
        };
        H.test.warp = 4;
        const draussen = await miss(0, -110), innen = await miss(-48, -20);
        H.restart();
        return { draussen, innen, weg: H.wellen === undefined };
      });
      const txt = JSON.stringify(r, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
      ok(r.draussen.modell > 0.3 && r.innen.modell < 0.1, `${stufe}: See draußen hoch, im Westbecken flach (${txt})`);
      ok(ruhig ? r.draussen.bild < 0.005 : r.draussen.bild > 0.15 && r.innen.bild < 0.1, `${stufe}: Boot im Bild ${ruhig ? 'ruhig' : 'bewegt sich mit'}`);
      ok(r.weg, `${stufe}: nach dem Neustart kein Seegang`);
      ok(!errors.length, `${stufe}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenAbend() {
    // Abend ohne weitere Angabe in allen Stufen: Sonne im Westen, Himmel und Wasser umgestellt, Boote und Kai werfen Schatten; der Link behält die Tageszeit
    await Promise.all((['einfach', 'normal', 'hoch'] as const).map(async (stufe) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1000, height: 640 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=korcula`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, S = H.stage, bilder = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
        const waehle = (z: string) => H.leiste.aendere({ zeit: z });
        const lage = () => ({ zeit: S.zeit, wahl: H.leiste.stand().zeit, ost: S.sonne.x, sued: S.sonne.z, hoch: S.sonne.y, schatten: S.sun.shadow.intensity > 0, abend: 'ABEND' in S.water.mesh.material.defines, dunkel: document.body.classList.contains('nacht'), adresse: new URL(location.href).searchParams.get('zeit') });
        await bilder(4); const abend = lage();
        waehle('tag'); await bilder(4); const tag = lage();
        waehle('abend'); await bilder(4); const wieder = lage();
        H.lesson('verholen'); await bilder(3);
        return { abend, tag, wieder, lektion: S.zeit };
      });
      const txt = JSON.stringify(r);
      for (const a of [r.abend, r.wieder]) ok(a.zeit === 'abend' && a.wahl === 'abend' && a.ost < -0.8 && a.hoch < 0.3 && a.schatten && a.abend && !a.dunkel && a.adresse === null, `${stufe}: Abend mit tiefer Sonne im Westen (${txt})`);
      ok(r.tag.zeit === 'tag' && r.tag.ost < 0 && r.tag.sued > 0.5 && !r.tag.abend && r.tag.adresse === 'tag', `${stufe}: am Tag steht die Sonne im Südwesten (${txt})`);
      ok(r.lektion === 'tag', `${stufe}: Lektionen bei Tag (${txt})`);
      ok(!errors.length, `${stufe}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenNacht() {
    // Nacht über die Startleiste in allen Stufen: Feuer und Laternen leuchten, auch in echten Häfen; Lektionen bleiben bei Tag
    await Promise.all((['einfach', 'normal', 'hoch'] as const).map(async (stufe) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1000, height: 640 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, q = (s: string) => document.querySelector(s) as HTMLElement;
        const bilder = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
        H.leiste.aendere({ zeit: 'nacht' });
        const taste = q('[data-fenster=tag]') as HTMLButtonElement, text = taste.textContent;
        H.waehleHafen('marstal'); while (H.st.harbor !== 'marstal') await bilder(1); await bilder(3);
        const quelle = () => q('#quelle').textContent!, see = H.leiste.teile.see as HTMLElement;
        const marstal = { nacht: H.stage.nacht, wahl: !taste.disabled && taste.textContent === 'Nacht', seeZu: see.hidden, feuer: H.lichter.feuer.length, quelle: /nicht zur Navigation.*unvollständig/.test(quelle()) };
        H.waehleHafen('birkholm'); while (H.st.harbor !== 'birkholm') await bilder(1); await bilder(3);
        const birkholm = H.stage.nacht && H.st.harbor === 'birkholm' && H.lichter.feuer.length > 0 && /Im Hafen ist kein Feuer verzeichnet/.test(quelle());
        H.waehleHafen('uebung'); await bilder(3);
        (q('#startdock .los') as HTMLButtonElement).click(); await bilder(5);
        const nacht = H.stage.nacht, schattenNachts = H.stage.sun.shadow.intensity > 0;
        // eigene Laternen: von achtern nur das Hecklicht, von voraus Rot und Grün
        const wert = H.lichter.wert, n = H.lichter.n, eigene = () => [0, 1, 2].map((i) => (wert.getX(n + i) > 0 ? 1 : 0)).join('');
        // Während der Blende und beim Übersetzen zeichnet die App nicht, die Laternen kennen dann die neue Kamera noch nicht: auf gezeichnete Bilder warten
        while (document.querySelector('#tagblende.an')) await bilder(1);
        const gezeichnet = async (n: number) => { const z = H.stage.renderer.info.render; for (let i = 0; i < n; i++) { const f = z.frame, t = performance.now(); while (z.frame === f && performance.now() - t < 10000) await bilder(1); } };
        H.setPaused(true); H.st.cam = 'frei'; H.stage.controls.enableDamping = false;
        const schau = async (vor: number, quer: number) => {
          const g = H.stage.controls.target.constructor, s = H.sim, c = Math.cos(s.psi), d = Math.sin(s.psi);
          H.stage.controls.target.set(s.x, 2, -s.y);
          H.stage.camera.position.copy(new g(s.x + vor * c + quer * d, 4, -(s.y + vor * d - quer * c))); await gezeichnet(4); return eigene();
        };
        const achtern = await schau(-40, 0), steuerbord = await schau(20, 25), backbord = await schau(20, -25);
        H.lesson('verholen'); await bilder(3);
        const lektion = H.stage.nacht, schattenTag = H.stage.sun.shadow.intensity > 0;
        ([...document.querySelectorAll('#lesson .lesson-head button')].at(-1) as HTMLElement).click(); await bilder(3);
        return { text, marstal, birkholm, schattenNachts, schattenTag, nacht, achtern, steuerbord, backbord, lektion, danach: H.stage.nacht, dunkel: document.body.classList.contains('nacht') };
      });
      const txt = JSON.stringify(r);
      ok(/Nacht/.test(r.text ?? '') && r.nacht && r.dunkel, `${stufe}: Nacht wählbar (${txt})`);
      ok(r.marstal.nacht && r.marstal.wahl && r.marstal.seeZu && r.marstal.feuer === 16 && /* 6 im Hafen, 10 in der Umgebung */ r.marstal.quelle, `${stufe}: Nacht in Marstal mit Feuern und Hinweis (${txt})`);
      ok(r.birkholm, `${stufe}: Birkholm ohne eigenes Feuer, mit Hinweis und fernen Feuern (${txt})`);
      ok(!r.schattenNachts && r.schattenTag, `${stufe}: Sonnenschatten nur bei Tag (${txt})`);
      ok(!r.lektion && r.danach, `${stufe}: Lektionen bei Tag, danach wieder Nacht (${txt})`);
      ok(r.achtern === '001' && r.steuerbord === '010' && r.backbord === '100', `${stufe}: Laternen nur im eigenen Sektor (${txt})`);
      ok(!errors.length, `${stufe}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenLaden() {
    // Hafenpläne kommen erst, wenn man den Hafen wählt (ADR 0030); ohne Verbindung bleibt der alte Hafen, und der Hinweis sagt, was zu tun ist
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setViewport({ width: 1100, height: 700 });
    const errors: string[] = [], plaene: string[] = []; let zu = false;
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.setRequestInterception(true);
    page.on('request', (q) => { const m = /hafen\/plans\/(\w+)\.json/.exec(q.url()); if (m) plaene.push(m[1]); if (m && zu) void q.abort(); else void q.continue(); });
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=uebung`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring);
    ok(plaene.length === 0, `Start im Übungshafen ohne Hafenpläne (${plaene.join()})`);
    const waehle = (id: string) => page.evaluate((h) => { (window as any).__hafen.waehleHafen(h); const l = document.querySelector<HTMLButtonElement>('#startdock .los')!; return `${l.disabled} ${l.textContent}`; }, id);
    const waehrend = await waehle('faaborg');
    // Zwischenbild: der neue Hafen steht sofort da, mit Lage und Plan, und verschwindet, wenn die Szene steht
    const zwischen = await page.evaluate(() => { const b = document.querySelector<HTMLElement>('#wechselbild')!; return !b.hidden && /Faaborg/.test(b.innerText); });
    await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'faaborg', { timeout: 20000 });
    ok(waehrend === 'true Hafen lädt …' && plaene.join() === 'faaborg', `nur Faaborg geladen (${waehrend}; ${plaene.join()})`);
    ok(zwischen, 'Zwischenbild zeigt sofort den neuen Hafen');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('#wechselbild')!.hidden, { timeout: 20000 });
    ok(await page.evaluate(() => { const f = document.querySelector<HTMLImageElement>('#wechselbild img')!; return /faaborg/.test(f.src) && f.naturalWidth > 300; }), 'davor stand das Foto des Hafens');
    ok(await page.evaluate(() => { const w = document.querySelector<HTMLElement>('#wechselbild')!; w.classList.remove('weg'); w.hidden = false; const l = document.querySelector('.sd-leiste')!, q = l.getBoundingClientRect(), oben = [0.1, 0.5, 0.9].every((u) => l.contains(document.elementFromPoint(q.left + q.width * u, q.top + 20))); w.hidden = true; return oben; }), 'die Startleiste liegt über dem Zwischenbild und bleibt bedienbar');
    zu = true; await waehle('lyoe');
    await page.waitForFunction(() => /ließ sich nicht laden/.test(document.querySelector<HTMLElement>('#startdock .sd-hinweise')!.innerText), { timeout: 20000 });
    ok(await page.evaluate(() => (window as any).__hafen.st.harbor === 'faaborg' && !document.querySelector<HTMLButtonElement>('#startdock .los')!.disabled && /Faaborg/.test(document.querySelector('[data-fenster=ort]')!.textContent!)), 'ohne Verbindung bleibt Faaborg');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('#wechselbild')!.hidden, { timeout: 20000 });
    const direkt = await (await browser.createBrowserContext()).newPage();
    await direkt.goto(`${base}hafenkino/?boot=hr352&hafen=lyoe`, { waitUntil: 'load' });
    await direkt.waitForFunction(() => (window as any).__hafen?.mooring);
    ok(await direkt.evaluate(() => (window as any).__hafen.st.harbor === 'lyoe'), 'Adresse mit Hafen startet dort');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close(); await direkt.close();
  },
  async hafenRueckblick() {
    // Rückblick (Taste 6): eigene Fahrt von oben mit Zeitleiste; das Spiel steht solange
    await Promise.all(([['Maus', 1280, 800], ['Finger', 390, 844]] as const).map(async ([art, w, h]) => {
      const finger = art === 'Finger', page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: w, height: h, isMobile: finger, hasTouch: finger });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click());
      await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 });
      // zwei Marken und gut 20 s Fahrt in vierfachem Tempo
      await page.evaluate(() => { const H = (window as any).__hafen; H.input.throttle = 0.5; H.test.warp = 4; });
      await page.waitForFunction(() => (window as any).__hafen.aufzeichnung.proben.length > 45, { timeout: 30000 });
      const st = () => page.evaluate(() => { const H = (window as any).__hafen, r = document.querySelector('#rueckblick') as HTMLElement, b = r.getBoundingClientRect(); return { zu: r.hidden, pause: H.st.paused as boolean, werte: r.querySelector('.rb-werte')!.textContent!, wert: Number((r.querySelector('input') as HTMLInputElement).value), raus: b.left < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1, marken: r.querySelectorAll('.rb-marken button').length, zeit: H.zeit as number }; });
      await page.evaluate(() => { const H = (window as any).__hafen; H.test.warp = 1; H.aufzeichnung.merke(8, 'stoss', 'Steg 0,9 kn', H.sim, true); });
      await page.keyboard.press('6');
      await sleep(300);
      const a = await st();
      ok(!a.zu && a.pause && a.wert === 1000 && a.marken >= 1 && !a.raus, `${art}: Taste 6 zeigt die Fahrt, das Spiel steht (${JSON.stringify(a)})`);
      ok(/U\/min/.test(a.werte) && /kn/.test(a.werte), `${art}: Fahrt und Drehzahl genannt (${a.werte})`);
      await page.evaluate(() => ([...document.querySelectorAll('.rb-marken button')].find((b) => /Steg/.test(b.textContent!)) as HTMLElement).click());
      const b = await st();
      ok(/0:08/.test(b.werte) && b.wert < 900, `${art}: Marke springt zu ihrem Zeitpunkt (${b.werte})`);
      await page.evaluate(() => (document.querySelector('.rb-spiel') as HTMLElement).click());
      await sleep(700);
      const c = await st();
      ok(c.wert > b.wert && c.zeit === a.zeit, `${art}: Abspielen läuft, das Spiel nicht (${b.wert} → ${c.wert})`);
      await page.screenshot({ path: `${OUT}/rueckblick-${art.toLowerCase()}.png` });
      await page.keyboard.press('Escape');
      await sleep(400);
      const d = await st();
      ok(d.zu && !d.pause && d.zeit > a.zeit, `${art}: Schließen fährt weiter`);
      // geschaffte Aufgabe: Sterne, Zeilen mit Messwerten und der Weg zum Rückblick
      await page.evaluate(() => {
        const H = (window as any).__hafen;
        H.setTask('laengsseits');
        const z = H.mooring.h.tasks.laengsseits.zone;
        Object.assign(H.sim, { x: z.x, y: z.y, psi: z.psi, u: 0, v: 0, r: 0, throttle: 0 }); H.input.throttle = 0;
        H.mooring.fastNow('vor-bb', 1); H.mooring.fastNow('achter-bb', 1);
      });
      await page.waitForFunction(() => document.querySelector('.bw-kopf'), { timeout: 20000 });
      const e = await page.evaluate(() => ({ sterne: document.querySelector('.bw-kopf')!.textContent!, zeilen: [...document.querySelectorAll('.bw-liste li')].map((l) => l.textContent!), breit: document.querySelector('.bw-liste')!.scrollWidth > innerWidth }));
      ok(/[★☆]{3}/.test(e.sterne) && e.zeilen.length >= 4 && !e.breit, `${art}: Bewertung nach geschaffter Aufgabe (${e.sterne}; ${e.zeilen.join(' | ')})`);
      await page.screenshot({ path: `${OUT}/bewertung-${art.toLowerCase()}.png` });
      ok(!errors.length, `${art}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenTide() {
    // Tide (ADR 0032): Lage beim Start wählen, Strom vor der Einfahrt, Wasserstand in Tiefe und Bild
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=vlieland`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
    const lage = (l: string) => page.evaluate(async (wert) => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
      const feld = H.leiste.teile.tide as HTMLElement, sel = feld.querySelector('select')!;
      sel.value = wert; sel.dispatchEvent(new Event('change', { bubbles: true }));
      await warte(0.3);
      (document.querySelector('#startdock .los') as HTMLElement).click();
      await warte(1.2);
      const x = H.sim.x, y = H.sim.y, tiefe = H.depthAt(x, y);
      // Höhe der Landfläche und eines Schwimmstegs im Bild
      let kai = -9, steg = -9;
      H.stage.scene.traverse((o: any) => { if (!o.isMesh || !o.receiveShadow) return; if (o.userData.schwimmt && steg === -9) steg = o.position.y; });
      H.harborView.group.children.forEach((o: any) => { if (o.isMesh && o.userData.schwimmt === false && kai === -9) kai = o.position.y; });
      H.sim.u = H.sim.v = H.sim.r = 0;
      const bank = H.zuschauer.group.position.y;
      const strom = H.environment().current as number[];
      return { sichtbar: !feld.hidden, tiefe, kai, steg, bank, strom: Math.hypot(strom[0], strom[1]) / 0.5144 };
    }, l);
    const flut = await lage('flut');
    await page.evaluate(() => (document.querySelector('#neubtn') as HTMLElement).click()); await sleep(700);
    const niedrig = await lage('niedrig');
    const txt = JSON.stringify({ flut, niedrig });
    ok(flut.sichtbar && Math.abs(flut.strom - 1.3) < 0.1 && niedrig.strom === 0, `Strom nur bei laufender Tide (${txt})`);
    ok(niedrig.kai > flut.kai + 0.5 && niedrig.steg === flut.steg, `Kai ragt bei Niedrigwasser höher auf, Schwimmstege nicht (${txt})`);
    ok(Math.abs(niedrig.bank - niedrig.kai - (flut.bank - flut.kai)) < 1e-6 && niedrig.bank > flut.bank, `Bank der Zuschauer steht bei jedem Wasserstand auf dem Kai (${txt})`);
    await page.evaluate(() => (document.querySelector('#neubtn') as HTMLElement).click()); await sleep(700);
    ok(await page.evaluate(async () => {
      (window as any).__hafen.waehleHafen('marstal');
      await new Promise((r) => setTimeout(r, 2500));
      return ((window as any).__hafen.leiste.teile.tide as HTMLElement).hidden;
    }), 'keine Tide in Marstal zur Wahl');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenSchleuse() {
    // Übungsschleuse (ADR 0033), in achtfachem Tempo
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
    // aufwärts mit einem Meter Hub fährt nur die Lektion
    await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLElement).click(); (window as any).__hafen.lesson('schleuse'); });
    await page.waitForFunction(() => (window as any).__hafen.schleuse);
    const stand = () => page.evaluate(() => {
      const H = (window as any).__hafen, k = H.schleuse, g = H.harborView.group.children as any[];
      const kai = g.find((o) => o.isMesh && !o.userData.schwimmt && o.castShadow), deck = (oben: boolean) => g.find((o) => o.userData.schwimmt && o.geometry?.parameters?.height === 0.18 && (o.position.z < 0) === oben);
      return { phase: k.phase as string, seite: k.seite as string, wasser: k.stand as number, kai: kai.position.y as number, stegUnten: deck(false).position.y as number, stegOben: deck(true).position.y as number, bank: H.zuschauer.group.position.y - H.harborView.group.children.find((o: any) => o.isMesh && !o.userData.schwimmt && o.castShadow).position.y, mauer: H.mooring.h.blocks[0].hoch as number, tore: k.hindernisse().length as number, wort: (['unten', 'oben'] as const).map((h) => k.signal(h, false)).join('/'), hoehe: H.mooring.lines['vor-stb'].att?.hoehe as number | undefined };
    });
    // Die blauen Ringe beim Zielen sitzen auf Pollern und Klampen, wie sie im Bild stehen (Kammer, Wartestege oben und unten)
    const ringe = async () => {
      await page.evaluate(() => (window as any).__hafen.waehleLeine('vor-bb'));
      await page.waitForFunction(() => (window as any).__hafen.zielRinge.length > 0);
      return page.evaluate(() => {
        const H = (window as any).__hafen, g = H.harborView.group.children as any[], kl = H.harborView.klampen, m = new (H.boot.matrix.constructor)(), aus: number[] = [];
        let poller = 0, klampe = 0;
        for (const { pt, y } of H.zielRinge) {
          let soll: number | null = null;
          if (pt.kind === 'poller') {
            const mesh = g.find((o) => o.isMesh && o.material.color?.getHexString() === '2a2d33' && (o.geometry.computeBoundingBox(), o.geometry.boundingBox.containsPoint({ x: pt.x, y: pt.z - 0.05, z: -pt.y })));
            if (mesh) { soll = mesh.position.y + pt.z - 0.05 + 0.1; poller++; }
          } else if (pt.kind === 'klampe') { kl.mesh.getMatrixAt(kl.pts.indexOf(pt), m); soll = m.elements[13] + 0.17; klampe++; }
          if (soll !== null) aus.push(Math.abs(y - soll));
        }
        H.waehleLeine(null);
        return { poller, klampe, fehler: Math.max(...aus) };
      });
    };
    const vorher = await stand();
    await page.evaluate(() => {
      const H = (window as any).__hafen;
      Object.assign(H.sim, { x: 2.5, y: 0, psi: Math.PI / 2, u: 0, v: 0, r: 0 });
      H.mooring.fastNow('vor-stb', -1, true); H.mooring.fastNow('achter-stb', -1, true);
      H.test.warp = 8;
    });
    await page.waitForFunction(() => { const k = (window as any).__hafen.schleuse; return k.phase === 'wasser' && k.stand > 0.3; }, { timeout: 40000 });
    const mitte = await stand(), ringMitte = await ringe();
    await page.waitForFunction(() => { const k = (window as any).__hafen.schleuse; return k.phase === 'offen' && k.seite === 'oben'; }, { timeout: 60000 });
    const oben = await stand(), ringOben = await ringe();
    ok([ringMitte, ringOben].every((r) => r.poller > 4 && r.klampe > 10 && r.fehler < 0.02), `Ringe sitzen auf Pollern und Klampen (${JSON.stringify({ ringMitte, ringOben })})`);
    await sleep(2500); // rund 20 s im Spiel: Das Tor bleibt offen, solange das Boot noch da liegt
    const danach = await stand(), txt = JSON.stringify({ vorher, mitte, oben, danach });
    ok(vorher.wort === 'gruen/rot' && vorher.tore === 2 && mitte.tore === 4 && oben.wort === 'rot/gruen', `Tore und Lichter (${txt})`);
    ok(Math.abs(oben.wasser - 1) < 1e-6 && Math.abs(vorher.kai - oben.kai - 1) < 0.01 && oben.stegOben === vorher.stegUnten && Math.abs(vorher.stegOben - vorher.stegUnten - 1) < 1e-6 && Math.abs(oben.stegUnten - oben.stegOben + 1) < 1e-6 && mitte.kai < vorher.kai - 0.25, `Mauer sinkt mit dem Wasserstand, Wartestege schwimmen auf ihrem Wasser (${txt})`);
    // Mitte der Mauer liegt auf halber Höhe zwischen Oberkante und Fuß (−3 m)
    ok([vorher, mitte, oben].every((q) => Math.abs(q.bank - (q.mauer - (q.mauer - 3) / 2 + 0.12)) < 0.05), `Bank der Zuschauer steht auf der Mauer (${[vorher, mitte, oben].map((q) => q.bank.toFixed(2))})`);
    ok(mitte.hoehe! > oben.hoehe! + 0.3, `Poller rückt an die Klampe heran (${mitte.hoehe?.toFixed(2)} → ${oben.hoehe?.toFixed(2)} m)`);
    ok(danach.phase === 'offen' && danach.seite === 'oben', 'schleust nicht gleich wieder zurück');
    // Stavoren (Johan Frisosluis): Vom IJsselmeer hinunter in den Kanal; die Klappbrücke über der Kammer geht mit dem Untertor auf, vorher wird es nicht grün
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=stavoren`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.schleuse && !document.getElementById('laden'));
    const st = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
      (document.querySelector('#startdock .los') as HTMLElement).click(); await warte(0.5);
      // erst jetzt: Der Start stellt die Schleuse neu
      const k = H.schleuse, c = Math.cos(k.k.psi), s = Math.sin(k.k.psi);
      const seite = k.seite; let frueh = false, zuBeiWasser = false;
      // an der Südmauer, Bug zum Kanal
      Object.assign(H.sim, { x: k.k.x - 2.5 * s, y: k.k.y + 2.5 * c, psi: k.k.psi - Math.PI, u: 0, v: 0, r: 0 });
      H.mooring.fastNow('vor-stb', -1, true); H.mooring.fastNow('achter-stb', -1, true); H.test.warp = 8;
      for (let i = 0; i < 900 && !(k.phase === 'offen' && k.seite === 'unten'); i++) { await warte(0.05); if (k.signal('unten', true) === 'gruen' && H.klapp[0].auf < 1) frueh = true; if (k.phase === 'wasser' && H.klapp[0].auf === 0) zuBeiWasser = true; }
      const r = { seite, danach: k.seite, phase: k.phase, stand: k.stand, klapp: H.klapp.map((b: any) => b.auf).join(), frueh, zuBeiWasser, licht: k.signal('unten', true), tore: H.klapp[0].hindernisse().length };
      H.test.warp = 1; return r;
    });
    ok(st.seite === 'oben' && st.danach === 'unten' && st.phase === 'offen' && st.stand === 0 && st.klapp === '1,0' && !st.frueh && st.zuBeiWasser && st.licht === 'gruen' && st.tore === 0, `Stavoren: hinunter in den Kanal, Brücke öffnet mit dem Tor, die der Südkammer bleibt zu (${JSON.stringify(st)})`);
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenSchleuseFoerdeby() {
    // Die Übungsschleuse liegt in Fördeby (ADR 0049); alte Links gelten, auch die Spielarten der Strom-Übungen
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    for (const hafen of ['schleuse', 'schleuse-auf', 'schleuse-ab-1', 'schleuse-auf-3']) {
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.schleuse && !document.getElementById('laden'));
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
        (document.querySelector('#startdock .los') as HTMLElement).click(); await warte(0.5);
        const h = H.mooring.h, ort = H.harborView.group.children.find((o: any) => o.name === 'foerdeby');
        const motor = H.st.antrieb === 'motor';
        H.lesson('schleuse'); await warte(0.5);
        const l = H.mooring.h;
        const stufen = H.stage.water.mesh.children.filter((c: any) => c.visible).length;
        return { motor, stufen, name: h.name, lage: !!h.ortLage, x: ort ? ort.position.x : null, kammer: [h.schleuse.x, h.schleuse.y], bezug: h.schleuse.bezug ?? 0, lektion: l.id, lektionOrt: !!l.ortLage, start: [H.sim.x, H.sim.y] };
      });
      const txt = JSON.stringify(r);
      ok(r.name === 'Fördeby – Schleuse' && r.lage && r.x === -115 && r.bezug === 0 && r.stufen >= 1, `${hafen}: in Fördeby (${txt})`);
      ok(r.motor, `${hafen}: Start unter Maschine (${txt})`);
      ok(r.kammer.join() === '0,0' && r.lektion === 'schleuse-auf' && r.lektionOrt && Math.hypot(r.start[0] - 2, r.start[1] + 58) < 2, `Lektion startet vor dem Unterhaupt (${txt})`);
    }
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenAufhaengen() {
    // Abwärts schleusen: Wer nicht fiert, hängt in den Leinen, und die Alten freuen sich; eine Leine genügt dem Wärter
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=schleuse`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.schleuse && !document.getElementById('laden'));
    const lauf = (art: 'haengt' | 'eine' | 'fiert' | 'quer') => page.evaluate(async (was) => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
      if (los.offsetParent) los.click();
      H.st.antrieb = 'motor'; H.setTask('frei'); await warte(0.3);
      const worte = new Set<string>(), k = H.schleuse, m = H.mooring; let heel = 0, zug = 0;
      Object.assign(H.sim, was === 'quer' ? { x: 0, y: 0, psi: -Math.PI / 2 + 0.7, u: 0, v: 0, r: 0 } : { x: -2.5, y: 0, psi: -Math.PI / 2, u: 0, v: 0, r: 0 });
      if (was !== 'quer') { m.fastNow('vor-stb', -1, true); if (was !== 'eine') m.fastNow('achter-stb', -1, true); }
      const start = k.seite; H.test.warp = was === 'quer' ? 1 : 6;
      for (let i = 0; i < (was === 'quer' ? 200 : 500) && !(k.phase === 'offen' && k.seite !== start) && !(was === 'quer' && worte.size); i++) {
        if (was === 'fiert' && k.steigt < 0) for (const id of ['vor-stb', 'achter-stb']) if (m.lines[id].att?.tension > 300) m.haul(id, 1, 0.3);
        const s = H.zuschauer.spricht; if (s) worte.add(s.join(' '));
        heel = Math.max(heel, Math.abs(H.boot.rotation.x) * 57.3); zug = Math.max(zug, m.hang().kraft);
        await warte(0.05);
      }
      H.test.warp = 1;
      return { phase: k.phase, seite: k.seite, start, heel: +heel.toFixed(1), zug: Math.round(zug), gerissen: ['vor-stb', 'achter-stb'].filter((id) => m.lines[id].broken).length, worte: [...worte] };
    }, art);
    // Einfahrt von oben: zu schnell fällt den Alten auf
    const schnell = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
      if (los.offsetParent) los.click();
      H.st.antrieb = 'motor'; H.setTask('frei'); await warte(0.3);
      Object.assign(H.sim, { x: 0, y: 34, psi: -Math.PI / 2, u: 2.2, v: 0, r: 0 });
      const worte = new Set<string>();
      for (let i = 0; i < 100 && !worte.size; i++) { const s = H.zuschauer.spricht; if (s) worte.add(s.join(' ')); await warte(0.05); }
      return [...worte];
    });
    ok(schnell.some((w) => /eilig|Bremst|durch|Mütze|Tempo/.test(w)), `zu schnelle Einfahrt wird kommentiert (${schnell.join(' / ')})`);
    const h = await lauf('haengt'), e = await lauf('eine'), f = await lauf('fiert'), q = await lauf('quer'), txt = JSON.stringify({ h, e, f, q });
    ok(e.start === 'oben' && e.seite === 'unten', `mit nur einer Leine geschleust (${txt})`);
    ok(h.heel > 4 && h.worte.some((w) => /Hähähä/.test(w)), `hängt in den Leinen, krängt, und die Alten feiern (${txt})`);
    ok(f.heel < h.heel / 2 && !f.worte.some((w) => /Hähähä/.test(w)), 'wer fiert, hängt sich nicht auf');
    ok(q.worte.some((w) => /quer|wenden|breit|Korken/.test(w)), 'quer in der Kammer wird kommentiert');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenBlasen() {
    // Hinnerk und Fiete verdecken weder die Blase des Skippers noch die der Crew, auch auf dem Telefon; die Bank liegt dabei hinter den Blasen
    await Promise.all(([[1280, 800], [820, 1180], [390, 844], [844, 390]] as const).map(async ([width, height]) => {
      const page = await (await browser.createBrowserContext()).newPage(), errors: string[] = [], wo = `${width}×${height}`;
      await page.setViewport({ width, height, hasTouch: width < 1000, isMobile: width < 1000 });
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=bagenkop`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
        (document.querySelector('#startdock .los') as HTMLElement).click(); H.st.antrieb = 'motor'; H.setTask('frei'); await warte(0.5);
        H.zuschauer.reagiere('krach'); H.skipperSagt('Das war die Kante, und zwar mit Ansage. Morgen kaufe ich größere Fender!'); H.crewSagt(H.mooring.crew[0].name, 'So schnell komme ich nicht hinüber.');
        const alle = () => [...document.querySelectorAll<HTMLElement>('.zuschauer')].filter((e) => !e.hidden), deckt: string[] = []; let zwei = 0, raus = 0;
        for (let i = 0; i < 60; i++) {
          await warte(0.05); const andere = [document.getElementById('fluch')!, ...document.querySelectorAll<HTMLElement>('#crewworte .sprechblase')]; if (alle().length === 2) zwei++;
          for (const z of alle()) { const a = z.getBoundingClientRect(); if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) raus++; for (const x of andere) { const b = x.getBoundingClientRect(); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) deckt.push(x.textContent!.slice(0, 20)); } }
        }
        return { zwei, raus, deckt: [...new Set(deckt)], n: deckt.length };
      });
      if (process.env.E2E_DUMP) await page.screenshot({ path: join(OUT, `blasen-${width}.png`) as `${string}.png` });
      ok(r.zwei > 5 && !r.n && !r.raus, `${wo}: Hinnerk und Fiete verdecken weder Skipper noch Crew (${JSON.stringify(r)})`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`); await page.close();
    }));
  },
  async hafenZuschauer() {
    // Hinnerk und Fiete sitzen ohne Schalter für alle auf der Bank, kommentieren eine zu schnelle Ankunft und fehlen in Lektionen
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=bagenkop`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
    const r = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
      (document.querySelector('#startdock .los') as HTMLElement).click();
      H.st.antrieb = 'motor'; H.setTask('frei'); await warte(0.5);
      const da = H.zuschauer.group.visible, z = Object.values(H.harbor.tasks).map((t: any) => t.zone).find((q: any) => q), psi = 0.3;
      const worte = new Set<string>();
      for (let i = 0; i < 80 && !worte.size; i++) {
        if (i < 20) Object.assign(H.sim, { x: z.x - 15 * Math.cos(psi), y: z.y - 15 * Math.sin(psi), psi, u: 1.8, v: 0, r: 0 });
        const s = H.zuschauer.spricht; if (s) worte.add(s.join(' ')); await warte(0.05);
      }
      H.lesson('vorspring'); await warte(0.5);
      return { da, worte: [...worte], inLektion: H.zuschauer.group.visible };
    });
    ok(r.da, 'die Bank steht ohne ?zuschauer');
    ok(r.worte.length > 0, `zu schnell zum Liegeplatz wird kommentiert (${r.worte.join(' / ')})`);
    ok(!r.inLektion, 'in Lektionen sitzt niemand auf der Bank');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenKlappbruecke() {
    // Lemmer (ADR 0033): Oude Sluisbrug öffnet für das wartende Boot, danach ist der Weg frei
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=lemmer`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.klapp?.length && !document.getElementById('laden'));
    const r = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
      (document.querySelector('#startdock .los') as HTMLElement).click();
      await warte(0.5);
      const weit = H.klapp.map((k: any) => k.auf).join(), hin = () => Object.assign(H.sim, { x: 396, y: 212, psi: (106 * Math.PI) / 180, u: 0, v: 0, r: 0 });
      // Wartezeit und Schlange sind ausgelost: hier fest
      H.klapp[0].warte = 5; H.stau.forEach((q: any) => q.boote.length = 0);
      hin(); H.test.warp = 4;
      for (let i = 0; i < 60 && H.klapp[0].auf < 1; i++) { await warte(0.2); hin(); }
      H.test.warp = 1;
      return { weit, nah: H.klapp.map((k: any) => k.auf).join(), schleuse: [H.schleuse.seite, H.schleuse.stand].join(), kammer: H.mooring.h.points.filter((p: any) => Math.hypot(p.x - 365.9, p.y - 52.2) < 34).length };
    });
    ok(r.weit === '0,0,0' && r.nah === '1,0,0', `nur die nahe Brücke öffnet (${JSON.stringify(r)})`);
    ok(r.kammer >= 20, `Poller an beiden Kammerwänden (${r.kammer})`);
    // knallvoll (ADR 0038): Boote in der Schleuse, bei jedem Start neu; danach sind die alten weg, und die Zahl der Zeichenaufrufe bleibt im Rahmen
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=lemmer-ort&belegung=knallvoll`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.kammer && !document.getElementById('laden'));
    const kn = await page.evaluate(async () => {
      const H = (window as any).__hafen, S = H.stage, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), h = H.mooring.h, klampen = () => h.points.filter((p: any) => p.boot && Math.hypot(p.x - 365.9, p.y - 52.2) < 34).length;
      // Hafenwechsel vor dem Start: Die Boote der Schleuse verschwinden mit
      const da = klampen(); H.waehleHafen('uebung'); await warte(0.4); const rest = klampen(), kammer = !!H.kammer; H.waehleHafen('lemmer-ort'); await warte(0.4);
      (document.querySelector('#startdock .los') as HTMLElement).click(); await warte(0.3);
      const lagen = new Set<string>(), stimmt: boolean[] = [];
      for (let i = 0; i < 5; i++) { H.setTask('frei'); await warte(0.1); const b = H.kammer.belegung; lagen.add(b.boote.map((q: any) => q.boat.id).join() + !!b.platz); stimmt.push(klampen() === 4 * b.boote.length && b.boote.length >= 5); }
      const miss = async (x: number, y: number, psi: number) => { Object.assign(H.sim, { x, y, psi, u: 0, v: 0, r: 0 }); await warte(1.2); const i = S.renderer.info; i.autoReset = false; i.reset(); S.renderer.render(S.scene, S.camera); const c = i.render.calls; i.autoReset = true; return c; };
      const aufrufe = [await miss(60, 392, 0), await miss(384, 118, (254 * Math.PI) / 180)], kanal = h.neighbors.filter((q: any) => q.x > -480 && q.x < 330 && q.y > 340 && q.y < 620).length;
      return { da, lagen: lagen.size, stimmt, aufrufe, kanal, rest, kammer };
    });
    // nach dem Schleusen laufen die anderen mit aus: Tor offen, eigenes Boot weit weg, dann legen sie nacheinander ab
    const au = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
      H.setTask('frei'); await warte(0.2);
      const a = H.auslauf, s = H.schleuse, h = H.mooring.h, zahl = () => h.points.filter((p: any) => p.boot && Math.hypot(p.x - 365.9, p.y - 52.2) < 34).length, vorher = zahl(), boote = a.boote.length;
      const zu = a.boote.some((b: any) => b.los);
      Object.assign(s, { phase: 'offen', seite: a.nach, stand: s.k.hub, tor: { unten: 0, oben: 1 } }); H.test.warp = 8;
      for (let i = 0; i < 150 && (a.boote.filter((b: any) => b.los).length < 3 || !a.boote.some((b: any) => b.weg > 5)); i++) await warte(0.1);
      const los = a.boote.filter((b: any) => b.los), r = { boote, vorher, zu, los: los.length, vorn: los.every((b: any) => a.boote.every((c: any) => c.los || c.s0 <= b.s0)), nachher: zahl(), besetzt: s.besetzt, bewegt: los.some((b: any) => b.weg > 5) };
      H.test.warp = 1; return r;
    });
    ok(!au.zu && au.los >= 3 && au.vorn && au.bewegt && au.besetzt && au.nachher === au.vorher - 4 * au.los, `Boote laufen mit aus, die vordersten zuerst (${JSON.stringify(au)})`);
    ok(kn.lagen >= 2 && kn.stimmt.every(Boolean) && kn.da >= 20 && kn.rest === 0 && !kn.kammer, `Schleuse knallvoll: jedes Mal andere Boote, danach wieder leer (${JSON.stringify(kn)})`);
    ok(kn.kanal >= 50 && kn.aufrufe.every((c: number) => c < 4000), `Kanal voll, Zeichenaufrufe ${kn.aufrufe.join(' und ')}`);
    // Sønderborg: Die große Brücke öffnet kurz nach Ankunft, davor liegt die Promenade am Stadtkai
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=soenderborg-stadt`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.klapp?.length === 1 && !document.getElementById('laden'));
    const so = await page.evaluate(async () => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), hin = () => Object.assign(H.sim, { x: -141, y: 390, psi: (-83 * Math.PI) / 180, u: 1, v: 0, r: 0 });
      (document.querySelector('#startdock .los') as HTMLElement).click();
      await warte(0.5);
      const vorher = H.klapp[0].auf; hin(); H.test.warp = 4;
      for (let i = 0; i < 60 && H.klapp[0].auf < 1; i++) { await warte(0.2); hin(); }
      H.test.warp = 1;
      return { vorher, auf: H.klapp[0].auf, promenade: !!H.stage.scene.getObjectByName('promenade') };
    });
    ok(so.vorher === 0 && so.auf === 1 && so.promenade, `Sønderborg: Brücke öffnet, Promenade steht (${JSON.stringify(so)})`);
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenVorhaben() {
    // Goldene Ringe zeigen beim freien Fahren vor dem Belegen, wohin die Crew will; die Auswahl „Ansage“ gibt es nicht mehr
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const page = await browser.newPage(), g = `${w}×${h}`;
      await page.setViewport({ width: w, height: h, isMobile: w < 900, hasTouch: w < 900 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
        (document.querySelector('#startdock .los') as HTMLElement).click();
        H.setTask('laengsseits'); H.setPaused(false); await warte(0.6);
        (document.querySelector('.hs-um button:nth-child(2)') as HTMLElement | null)?.click();
        H.setTask('frei'); await warte(0.5);
        (document.querySelector('.hs-um button:nth-child(2)') as HTMLElement | null)?.click(); // unter Segeln steht der Umschalter wieder auf „Segel“
        const z = H.mooring.h.tasks.laengsseits.zone, c = Math.cos(z.psi), s = Math.sin(z.psi), bb = H.mooring.h.points.filter((q: any) => q.kind === 'poller' && Math.hypot(q.x - z.x, q.y - z.y) < 8).some((q: any) => -(q.x - z.x) * s + (q.y - z.y) * c > 0);
        // 6 m vor dem Platz und 2 m vom Kai: übersteigen geht noch nicht, das Vorhaben steht schon
        const ab = bb ? -2 : 2;
        const id = bb ? 'vor-bb' : 'vor-stb'; H.mooring.command(id, 'fest');
        for (let i = 0; i < 25 && !H.mooring.lines[id].vorhaben; i++) { Object.assign(H.sim, { x: z.x - 3 * c - ab * s, y: z.y - 3 * s + ab * c, psi: z.psi, u: 0.3, v: 0, r: 0 }); await warte(0.1); }
        const l = H.mooring.lines[id], v = l.vorhaben;
        await warte(0.3);
        const ringe: any[] = []; H.stage.scene.traverse((o: any) => { if (o.geometry?.type === 'TorusGeometry' && o.visible && o.geometry.parameters.radius === 0.6) ringe.push(o.position); });
        const ring = !!l.vorhaben && ringe.some((q) => Math.hypot(q.x - l.vorhaben.x, -q.z - l.vorhaben.y) < 0.1);
        return { ring, auswahl: !!document.querySelector('.hs-leinen select'), vorhaben: v && { art: v.kind, boot: !!v.boot, vorn: (v.x - H.sim.x) * c + (v.y - H.sim.y) * s }, fest: !!l.att };
      });
      ok(!r.auswahl, `${g}: keine Auswahl im Leinenkasten`);
      ok(r.ring, `${g}: goldener Ring am Vorhaben`);
      ok(!!r.vorhaben && !r.vorhaben.boot && r.vorhaben.vorn > 3 && !r.fest, `${g}: Vorhaben am Kai vor dem Bug, bevor belegt ist (${JSON.stringify(r.vorhaben)})`);
      if (process.env.BILD) await page.screenshot({ path: `${OUT}/vorhaben-${w}.png` });
      ok(!errors.length, `${g}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenKuehe() {
    // Dyvig: drei Kühe auf der Landzunge käuen wieder, die stehende hebt den Kopf, wenn ein Boot kommt; bei „Bewegung reduzieren“ halten sie still
    for (const ruhig of [false, true]) {
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 600 });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: ruhig ? 'reduce' : 'no-preference' }]);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=dyvig`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), kuehe = H.stage.scene.getObjectByName('kuehe').children;
        (document.querySelector('#startdock .los') as HTMLElement).click();
        const kopf = kuehe[0].children[1], kiefer = kuehe[1].children[1].children[1], hin = (x: number, y: number) => Object.assign(H.sim, { x, y, u: 0, v: 0, r: 0 });
        hin(-440, -510); await warte(1.5);
        const fern = kopf.rotation.z, z: number[] = [];
        for (let i = 0; i < 15; i++) { await warte(0.1); z.push(kiefer.position.z); }
        hin(-325, -463);
        for (let i = 0; i < 40 && kopf.rotation.z - fern < 0.25; i++) await warte(0.2);
        return { zahl: kuehe.length, kaut: Math.max(...z) - Math.min(...z), hebt: kopf.rotation.z - fern };
      });
      ok(r.zahl === 3 && (ruhig ? r.kaut === 0 && r.hebt === 0 : r.kaut > 0.01 && r.hebt > 0.25), `${ruhig ? 'Bewegung reduziert' : 'bewegt'}: ${JSON.stringify(r)}`);
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenRad() {
    // Steuerrad: im Kreis drehen und seitlich ziehen, beides bis zum Anschlag, am Tablet, Handy und mit der Maus; die Pinne nur seitlich
    for (const [w, h] of [[1280, 800], [820, 1180], [390, 844], [844, 390]]) {
      const page = await browser.newPage(), errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: w < 1000, hasTouch: w < 1000 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.evaluate(async () => { (document.querySelector('#startdock .los') as HTMLElement).click(); await new Promise((f) => setTimeout(f, 1200)); });
      const m = await page.evaluate(() => { const r = document.querySelector('.rud-rad svg')!.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, k: Math.min(r.width, r.height) * 0.38 }; });
      const wert = () => page.evaluate(() => Number(document.querySelector('.rud-rad')!.getAttribute('aria-valuenow')));
      /** Weg in Radien um die Nabe; Ruder vorher mittschiffs */
      const zug = async (weg: [number, number][]) => {
        await page.keyboard.press('m');
        const p = weg.map(([x, y]) => [m.x + x * m.k, m.y + y * m.k] as const), t = w < 1000 ? await page.touchscreen.touchStart(p[0][0], p[0][1]) : null;
        if (!t) { await page.mouse.move(p[0][0], p[0][1]); await page.mouse.down(); }
        for (const q of p.slice(1)) await (t ? t.move(q[0], q[1]) : page.mouse.move(q[0], q[1]));
        // Berührungen kommen erst mit dem nächsten Bild an
        await page.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))));
        const v = await wert(); if (t) await t.end(); else await page.mouse.up();
        return v;
      };
      const kreis = (von: number, um: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const a = (von + (um * i) / 12) * Math.PI / 180; return [Math.sin(a), -Math.cos(a)]; });
      const gerade = (x0: number, y0: number, dx: number): [number, number][] => Array.from({ length: 9 }, (_, i) => [x0 + (dx * i) / 8, y0]);
      const r: Record<string, number> = {
        obenRechts: await zug(kreis(0, 160)), obenLinks: await zug(kreis(0, -160)), seiteRechts: await zug(kreis(90, 160)), untenLinks: await zug(kreis(180, -160)), halb: await zug(kreis(-60, 80)),
        zurueck: await zug([...kreis(0, 200), ...kreis(200, -40)]), ziehRechts: await zug(gerade(0, -1, 2.5)), ziehLinks: await zug(gerade(0, -1, -2.5)), ziehUnten: await zug(gerade(0, 1, 2.5)), nabe: await zug(gerade(0, 0, 1.2)), quer: await zug(gerade(-1, 0, 2)),
      };
      const nah = (v: number, s: number, t = 2) => Math.abs(v - s) <= t;
      ok(r.obenRechts === 35 && r.obenLinks === -35 && r.seiteRechts === 35 && r.untenLinks === -35, `${w}px: im Kreis bis zum Anschlag, oben, seitlich und unten angefasst (${JSON.stringify(r)})`);
      ok(nah(r.halb, 20) && nah(r.zurueck, 25), `${w}px: Rad folgt dem Finger, vom Anschlag ohne Leerweg zurück (${r.halb}, ${r.zurueck})`);
      ok(r.ziehRechts === 35 && r.ziehLinks === -35 && r.ziehUnten === 35 && nah(r.nabe, 18) && nah(r.quer, 30), `${w}px: seitlich ziehen wie bisher (${JSON.stringify(r)})`);
      ok(!errors.length, `${w}px: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },
  async hafenSchalter() {
    // Schalter (ADR 0042): Ein alter Probe-Link, die alte Einstellung im Browser oder eine kaputte Datei stören nicht.
    // Beide Stellungen eines Schalters prüft sein eigener Test (hafenReffen)
    for (const [was, such, datei] of [['Link von früher', '&probe=rad', '{"rad":false}'], ['kaputte Datei, unbekannter Schalter', '&probe=gibtsnicht,constructor', '<html>']]) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: 1280, height: 800 });
      await page.setRequestInterception(true);
      page.on('request', (q) => void (q.url().includes('schalter.json') ? q.respond({ contentType: 'application/json', body: datei }) : q.continue()));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); localStorage.setItem('schalter.probe', '{"rad":true}'); });
      await page.goto(`${base}hafenkino/?boot=hr352${such}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const adresse = await page.evaluate(() => location.search);
      ok(!adresse.includes('probe') && !errors.length, `${was}: startet, Probe aus der Adresse genommen (${adresse}, ${errors[0] ?? 'keine Fehler'})`);
      await ctx.close();
    }
    // interne Schalterseite: listet alle Schalter, legt sie auf diesem Gerät um, springt an die Stelle
    {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], ids = Object.keys(SCHALTER);
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}segelschule/schalter/`, { waitUntil: 'load' });
      await page.waitForFunction((n) => document.querySelectorAll('#schalter tbody tr').length === Math.max(1, n), {}, ids.length);
      const kopf = await page.evaluate(() => ({ robots: document.querySelector<HTMLMetaElement>('meta[name=robots]')?.content, zeilen: [...document.querySelectorAll<HTMLElement>('#schalter tr[data-schalter]')].map((t) => t.dataset.schalter).join() }));
      ok(kopf.robots === 'noindex, nofollow' && kopf.zeilen === ids.join(), `Schalterseite: alle Schalter, nicht für Suchmaschinen (${JSON.stringify(kopf)})`);
      if (ids.length) {
        const id = ids[0];
        await Promise.all([page.waitForNavigation(), page.evaluate((id) => { const s = document.querySelector<HTMLSelectElement>(`tr[data-schalter="${id}"] select`)!; s.value = 'an'; s.dispatchEvent(new Event('change')); }, id)]);
        await page.waitForSelector(`tr[data-schalter="${id}"]`);
        const stand = await page.evaluate((id) => ({ gilt: document.querySelector(`tr[data-schalter="${id}"] td:nth-child(3)`)?.textContent, gespeichert: localStorage.getItem('schalter.probe') }), id);
        ok(stand.gilt === 'an' && stand.gespeichert === JSON.stringify({ [id]: true }), `Schalterseite: ${id} auf diesem Gerät an (${JSON.stringify(stand)})`);
      }
      await Promise.all([page.waitForNavigation(), page.evaluate(() => { const f = document.querySelector<HTMLFormElement>('#springen')!; (f.elements.namedItem('hafen') as HTMLSelectElement).value = 'flensburg'; (f.elements.namedItem('mehr') as HTMLInputElement).value = 'belegung=voll'; f.requestSubmit(); })]);
      const ziel = await page.evaluate(() => location.pathname + location.search);
      ok(ziel === '/hafenkino/?hafen=flensburg&belegung=voll', `Schalterseite: springt nach Flensburg (${ziel})`);
      ok(!errors.length, `Schalterseite: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenBootreihe() {
    // Reihe „Dein Boot“: Das gewählte Boot steht vorn, Antippen wählt und bleibt auf der Startseite, „Alle“ führt zur Bootsseite
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    const auf = async () => {
      await page.goto(`${base}hafenkino/`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden') && !!document.querySelector('#startbild .sb-revier'), { timeout: 60000, polling: 200 });
    };
    await auf();
    const lies = () => page.evaluate(() => { const r = document.querySelector<HTMLElement>('.sb-bootreihe')!, k = [...r.querySelectorAll<HTMLElement>('[data-boot]')];
      return { boote: k.map((x) => x.dataset.boot!), an: k.filter((x) => x.classList.contains('an')).map((x) => x.dataset.boot!), wahl: (window as any).__hafen.leiste.wahl.boot as string, offen: !document.getElementById('startbild')!.hidden, oben: document.getElementById('startbild')!.scrollTop, breiter: document.documentElement.scrollWidth - innerWidth }; });
    const vor = await lies();
    ok(vor.boote.length === 8 && vor.an.join() === vor.boote[0] && vor.an[0] === vor.wahl && vor.breiter <= 0, `acht Boote, das gewählte vorn (${JSON.stringify(vor)})`);
    await page.evaluate(() => { document.querySelector('.sb-bootreihe')!.scrollIntoView({ block: 'center' }); });
    const oben = (await lies()).oben;
    await page.evaluate(() => document.querySelector<HTMLElement>('.sb-bootreihe [data-boot=motorkreuzer34]')!.click());
    const nach = await lies();
    ok(nach.wahl === 'motorkreuzer34' && nach.an.join() === 'motorkreuzer34' && nach.boote.join() === vor.boote.join() && nach.offen && Math.abs(nach.oben - oben) < 3, `Antippen wählt, Reihe und Seite bleiben stehen (${JSON.stringify(nach)})`);
    await page.evaluate(() => document.querySelector<HTMLElement>('.sb-bootreihe')!.previousElementSibling!.querySelector('button')!.click());
    ok(await page.evaluate(() => document.getElementById('startbild')!.dataset.seite === 'boote' && !!document.querySelector('#startbild [data-boot=motorkreuzer34].an')), '„Alle“ zeigt alle Boote mit der neuen Wahl');
    await page.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-zurueck')!.click()); await sleep(300);
    const mehr = await page.evaluate(() => [...document.querySelectorAll('.sb-reihe:not(.sb-neues)')].map((r) => r.lastElementChild?.hasAttribute('data-mehr') ? 1 : 0).join(''));
    ok(mehr === '1111', `Reihen enden mit einer Mehr-Kachel (${mehr})`);
    const vorher = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sb-toerns [data-toern]')].map((k) => k.dataset.toern).join());
    await page.evaluate(() => document.querySelector<HTMLElement>('.sb-toerns [data-mehr]')!.click());
    ok(await page.evaluate((v) => [...document.querySelectorAll<HTMLElement>('.sb-toerns [data-toern]')].map((k) => k.dataset.toern).join() !== v && !!document.querySelector('.sb-toerns > :last-child[data-mehr]'), vorher), '„Andere zeigen“ mischt die Törns neu');
    await page.evaluate(() => document.querySelector<HTMLElement>('.sb-bootreihe [data-mehr]')!.click());
    ok(await page.evaluate(() => document.getElementById('startbild')!.dataset.seite === 'boote'), 'Mehr-Kachel „Alle Boote“ führt zur Bootsseite');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await ctx.close();
  },
  async hafenStartseiteNeu() {
    // Leiste der Segelschule (ohne Hilfe, mit Spende), Neuigkeiten als Reihe bzw. Kachel mit Blatt, Übungen und Törns in Reihen. 820 px (Tablet hochkant): Namen der Apps ganz zu lesen.
    // Das Logo im Spiel führt auf die Startseite
    for (const [w, h] of [[1280, 800], [820, 1180], [390, 844]] as const) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = `Startseite ${w}px`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.waitForSelector('#startbild .sb-revier');
      const s = await page.evaluate(() => {
        const r = document.getElementById('startbild')!, sicht = (e: Element | null) => !!e && (e as HTMLElement).offsetHeight > 0;
        const apps = [...r.querySelectorAll<HTMLAnchorElement>('.sb-schule .sb-app')].map((a) => new URL(a.href).pathname);
        const spende = r.querySelector<HTMLAnchorElement>('.sb-schule [data-spende]');
        return { leiste: sicht(r.querySelector('.sb-schule')), apps, hilfe: !!r.querySelector('.sb-schule a[href*="hilfe"]'), spende: spende ? `${spende.target}|${spende.rel}|${spende.href.includes('paypal')}` : '',
          logo: r.querySelector<HTMLAnchorElement>('h1 .sb-logo')?.getAttribute('href') ?? '', reihe: r.querySelectorAll('.sb-neues .sb-neu').length, reiheSicht: sicht(r.querySelector('.sb-neues')),
          kachel: sicht(r.querySelector('.sb-neukachel')), erste: r.querySelector('.sb-uebreihe .sb-k.erste b')?.textContent ?? '', toerns: [...r.querySelectorAll<HTMLElement>('.sb-toerns .sb-marke')].every((m) => m.textContent === 'Törn'),
          breiter: r.scrollWidth - r.clientWidth, ragt: [...r.querySelectorAll<HTMLElement>('.sb-app')].filter((k) => [...k.querySelectorAll('b, small')].some((t) => t.getBoundingClientRect().right > k.getBoundingClientRect().right)).length, gekuerzt: [...r.querySelectorAll<HTMLElement>('.sb-app b')].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent).join(),
          enno: r.querySelectorAll('.sb-uebreihe .sb-k.enno[data-lektion]').length, hafenreihe: [...r.querySelectorAll<HTMLElement>('.sb-hafenreihe .sb-marke')].every((m) => m.textContent === 'Im Hafen') && r.querySelectorAll('.sb-hafenreihe .sb-k').length >= 8,
          zumUeben: [...r.querySelectorAll('h2')].some((h) => h.textContent === 'Zum Üben'), foerdeby: r.querySelector('.sb-reviere .sb-foerdeby b')?.textContent ?? '', plaetze: [...r.querySelectorAll('.sb-reviere .sb-platz')].map((b) => b.textContent).join(),
          neuLink: r.querySelector<HTMLAnchorElement>('.sb-neubereich .sb-h a')?.getAttribute('href') ?? '' };
      });
      ok(s.leiste && s.apps.join() === '/segelschule/,/segelplan/,/kartentisch/' && !s.hilfe && s.spende === '_blank|noopener|true', `${wo}: Leiste mit drei Apps, ohne Hilfe, Spende im neuen Tab (${JSON.stringify(s.apps)}, ${s.spende})`);
      ok(s.enno >= 10 && s.hafenreihe && !s.zumUeben && s.foerdeby === 'Segelschule Auguste\nFördeby' && s.plaetze === 'Übungshafen,Schleuse' && s.neuLink.endsWith('segelschule/?von=hafenkino#neues-liste'), `${wo}: Reihen „Lernen mit Enno“ und „Üben in echten Häfen“, Fördeby bei den Revieren, ohne „Zum Üben“ (${JSON.stringify({ enno: s.enno, hafenreihe: s.hafenreihe, zumUeben: s.zumUeben, foerdeby: s.foerdeby, plaetze: s.plaetze, neuLink: s.neuLink })})`);
      ok(s.logo === '/hafenkino/' && s.erste === 'Erste Fahrt im Übungshafen' && s.toerns && s.breiter <= 0 && !s.ragt && !s.gekuerzt, `${wo}: Logo, Übungen mit erster Fahrt, nur Törns in der Törnreihe, nichts ragt hinaus oder ist gekürzt (${s.gekuerzt})`);
      const hk = NEUES.filter((n) => n.app.startsWith('Hafenkino') && n.bild).length;
      ok(w < 500 ? s.kachel && !s.reiheSicht : s.reiheSicht && s.reihe === Math.min(6, hk) && !s.kachel, `${wo}: Neuigkeiten als ${w < 500 ? 'Kachel' : `Reihe (${s.reihe})`}`);
      if (w < 500) {
        await page.click('.sb-neukachel'); await sleep(300);
        const b = await page.evaluate(() => { const sh = document.querySelector<HTMLElement>('.sb-sheet')!; return { auf: !sh.hidden && sh.offsetHeight > 200, n: sh.querySelectorAll('li').length, fokus: sh.contains(document.activeElement), fremd: [...sh.querySelectorAll<HTMLElement>('li')].filter((l) => !l.dataset.app!.startsWith('Hafenkino')).length, weitere: document.querySelector('.sb-neukachel small')?.textContent }; });
        ok(b.auf && b.n === Math.min(5, hk) && !b.fremd && b.fokus && b.weitere === `und ${Math.min(5, hk) - 1} weitere`, `${wo}: Blatt mit den letzten 5, Fokus darin, Zahl stimmig (${JSON.stringify(b)})`);
        await page.keyboard.press('Escape'); await sleep(200);
        ok(await page.evaluate(() => document.querySelector<HTMLElement>('.sb-sheet')!.hidden && document.activeElement?.classList.contains('sb-neukachel') && !document.getElementById('startbild')!.hidden), `${wo}: Escape schließt das Blatt, Fokus zurück, Überblick bleibt`);
      }
      // Logo im Spiel: Überblick über den Hafen, „Zum Hafen ›“ wieder zurück
      await page.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-reviere [data-hafen=uebung]')!.click());
      await page.waitForFunction(() => { const b = document.querySelector<HTMLButtonElement>('#startdock .los'); return b && !b.disabled && document.getElementById('wechselbild')!.hidden; }, { timeout: 60000 });
      await page.evaluate(() => document.querySelector<HTMLElement>('#startdock .los')!.click());
      await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }); await sleep(500);
      const marke = await page.evaluate(() => { const a = document.querySelector<HTMLAnchorElement>('#topbar a.brand')!; a.click(); return a.getAttribute('href'); }); await sleep(300);
      ok(marke === '/hafenkino/' && await page.evaluate(() => !document.getElementById('startbild')!.hidden && location.pathname === '/hafenkino/'), `${wo}: Logo im Spiel öffnet die Startseite`);
      await page.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-zu')!.click()); await sleep(300);
      ok(await page.evaluate(() => document.getElementById('startbild')!.hidden && document.body.classList.contains('einstellen')), `${wo}: „Zum Hafen ›“ führt zurück in den Hafen`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
    // „Was üben wir?“: Enno stellt sich vor, Themen zählen Häfen, Schleusen führen in echte Schleusen; Neuigkeiten mit Rückweg
    {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Themen neu';
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: 1280, height: 800 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.waitForSelector('#startbild .sb-ennokopf .sb-mehr');
      await page.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-ennokopf .sb-mehr')!.click());
      await page.waitForSelector('#startbild [data-thema=schleusen]');
      const t = await page.evaluate(() => ({ intro: document.querySelector('#startbild .sb-ennointro h2')?.textContent ?? '', schleusen: document.querySelector('#startbild [data-thema=schleusen] small')?.textContent ?? '' }));
      ok(t.intro === 'Segellehrer Enno' && /4 mit Enno · \d+ Häfen/.test(t.schleusen), `${wo}: Enno erklärt, Themen zählen Häfen (${JSON.stringify(t)})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('#startbild [data-thema=schleusen]')!.click()); await sleep(300);
      const echt = await page.evaluate(() => [...document.querySelectorAll('#startbild .sb-echt .sb-k b')].map((b) => b.textContent));
      ok(echt.length >= 5 && echt.some((x) => /Lemmer|Schleuse in den Ort/.test(x!)) && echt.some((x) => /Enkhuizen/.test(x!)), `${wo}: Schleusen in echten Häfen (${echt.join(' | ')})`);
      await page.goto(`${base}segelschule/?von=hafenkino#neues-liste`, { waitUntil: 'load' });
      const z = await page.evaluate(() => { const a = document.querySelector<HTMLAnchorElement>('.zurueck-app'); return a ? `${a.getAttribute('href')}|${a.getBoundingClientRect().top < innerHeight}` : ''; });
      ok(z === '/hafenkino/|true', `${wo}: Segelschule zeigt den Rückweg zum Hafenkino (${z})`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenSchleusenStrom() {
    // Kräftiger Strom beim Schleusen: Schützstrahl und Ausstrom, drei Schleusenübungen mehr
    {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Schleusenstrom';
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: 1280, height: 800 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const da = await page.evaluate(() => { document.querySelector<HTMLElement>('[data-fenster=aufgabe]')!.click(); document.querySelector<HTMLElement>('#startbild [data-thema=schleusen]')!.click(); return ['schleuse', 'schleuse-auf-strom', 'schleuse-ab-strom', 'schleuse-ab-wenig'].map((i) => !!document.querySelector(`#startbild [data-lektion=${i}]`)); });
      ok(da.every((x) => x), `${wo}: Übungen in der Auswahl (${da.join()})`);
      await page.evaluate((id) => { (document.querySelector('#startdock .los') as HTMLElement).click(); (window as any).__hafen.lesson(id); }, 'schleuse-ab-strom');
      await page.waitForFunction(() => (window as any).__hafen.schleuse);
      // ins Boot an die Mauer legen, festmachen und schleusen lassen; gemessen wird vor dem Tor, durch das das Wasser hinausläuft
      await page.evaluate((ab) => {
        const H = (window as any).__hafen, x = ab ? -2.5 : 2.5;
        Object.assign(H.sim, { x, y: 0, psi: ab ? -Math.PI / 2 : Math.PI / 2, u: 0, v: 0, r: 0 });
        H.mooring.fastNow('vor-stb', -1, true); H.mooring.fastNow('achter-stb', -1, true);
        H.test.warp = 8;
      }, true);
      await page.waitForFunction(() => { const k = (window as any).__hafen.schleuse; return k.phase === 'wasser' && Math.abs(k.steigt) > 0.005; }, { timeout: 40000 });
      const r = await page.evaluate(() => { const k = (window as any).__hafen.schleuse, h = k.k.l / 2, tor = k.steigt > 0 ? h - 3 : -h + 3, aus = -h - 15; return { tor: Math.hypot(...k.strom(...k.welt(tor, 0))), aus: Math.hypot(...k.strom(...k.welt(aus, 0))) }; });
      ok(r.tor > 0.5 && r.aus > 0.3, `${wo}: Strom am Tor ${r.tor.toFixed(2)} m/s, unter dem Unterhaupt ${r.aus.toFixed(2)} m/s`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenWasser() {
    // Wasser mit Wellenbild nur in „normal“ und „hoch“, bei jeder Tageszeit, mit Seegang und
    // Schwell ohne Shader-Fehler; „einfach“ ohne Wellenbild. Bildmaße wie in hafenStufen
    for (const stufe of ['normal', 'hoch', 'einfach']) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = `Wasser ${stufe}`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && /THREE|WebGL|shader/i.test(m.text()) && !/GPU stall|parallel_shader_compile/.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.setViewport({ width: 800, height: 500 });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load', timeout: 120_000 });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 120_000 });
      await page.evaluate(() => { const H = (window as any).__hafen; H.stage.onRawFrame.splice(0); document.querySelector<HTMLElement>('#startdock .los')!.click(); H.setTask('frei'); H.st.windKn = 18; H.setPaused(false); });
      for (const [zeit, see] of [['tag', 0], ['tag', 0.9], ['abend', 0], ['nacht', 0]] as [string, number][]) {
        const b = await page.evaluate(async (zeit, see) => {
          const H = (window as any).__hafen, S = H.stage;
          H.stelleZeit(zeit); H.seegang(see, 20);
          for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r));
          S.composer.render();
          const c = document.createElement('canvas'); c.width = 96; c.height = 60;
          const x = c.getContext('2d')!; x.drawImage(S.renderer.domElement, 0, 0, 96, 60);
          const d = x.getImageData(0, 0, 96, 60).data, hell: number[] = [];
          for (let i = 0; i < d.length; i += 4) hell.push(0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]);
          const D = S.water.mesh.material.defines;
          return { stufe: S.qualitaet as string, neu: 'FOTOREAL' in D, see: 'SEEGANG' in D, bild: !!S.water.uniforms.tWellen.value, gl: S.renderer.getContext().getError() as number, mittel: hell.reduce((a, h) => a + h, 0) / hell.length, weiss: hell.filter((h) => h > 250).length / hell.length };
        }, zeit, see);
        const soll = stufe !== 'einfach', was = `${wo}, ${zeit}${see ? ' mit Seegang' : ''}`;
        ok(b.stufe === stufe && b.neu === soll && (!soll || b.bild) && b.see === !!see, `${was}: ${soll ? 'neues' : 'bisheriges'} Wasser (${JSON.stringify(b)})`);
        ok(!errors.length && !b.gl, `${was}: ohne Shader- und GL-Fehler (${errors[0] ?? ''} GL ${b.gl})`);
        ok(b.weiss < 0.2 && (zeit === 'nacht' ? b.mittel > 1 && b.mittel < 90 : b.mittel > 40 && b.mittel < 225), `${was}: Bild weder schwarz noch überstrahlt (${b.mittel.toFixed(0)}, ${b.weiss.toFixed(2)})`);
        errors.length = 0;
      }
      await ctx.close();
    }
  },
  async hafenAusleger() {
    // Schmale Ausleger (ADR 0045): Die Lektion steht in der Auswahl, ihre Vorführung kommt im Browser durch
    {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Ausleger';
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.vorfuehrung.halt', 'aus'); localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const da = await page.evaluate(() => { document.querySelector<HTMLElement>('[data-fenster=aufgabe]')!.click(); document.querySelector<HTMLElement>('#startbild [data-thema=box]')!.click(); return !!document.querySelector('#startbild [data-lektion=box-ausleger]'); });
      ok(da, `${wo}: Lektion steht in der Auswahl`);
      {
        await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLElement).click(); (window as any).__hafen.lesson('box-ausleger', true); }); await sleep(500);
        await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent!.trim() === '4×') b.click(); });
        const fest = await page.waitForFunction(() => (window as any).__hafen.lessonApi.mooring.isFast('mittel-bb'), { timeout: 90000 }).then(() => true, () => false);
        ok(fest, `${wo}: Vorführung macht die Mittelleine am Ausleger fest`);
        ok(await page.evaluate(() => (window as any).__hafen.lessonApi.harbor.id === 'schwimmsteg'), `${wo}: spielt am Übungssteg`);
      }
      // echter Hafen: Ausleger statt Dalben
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=bockholmwik`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const b = await page.evaluate(() => { const h = (window as any).__hafen.lessonApi.harbor; return { id: h.id, arme: h.ausleger?.length ?? 0, dalben: h.piles.length }; });
      ok(b.id === 'bockholmwik' && b.arme > 5 && b.dalben === 0, `${wo}: Bockholmwik mit ${b.arme} Auslegern und ${b.dalben} Dalben`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenVerkehr() {
    // Schiffe kommen beim freien Fahren vorbei, tags und nachts mit Lichtern, hupen vor dem eigenen Boot und halten.
    // In Aufgaben, Lektionen und Törns fährt keins
    {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Verkehr';
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.setViewport({ width: 900, height: 600 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=vegesack`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
      const r = await page.evaluate(async () => {
        (document.querySelector('#startdock .los') as HTMLButtonElement).click();
        const H = (window as any).__hafen, bild = () => new Promise(requestAnimationFrame), bis = async (s: number) => { const t0 = H.zeit, ende = performance.now() + 20000; while (H.zeit - t0 < s && performance.now() < ende) await bild(); };
        H.setTask('frei'); H.st.windKn = 0; H.setPaused(false);
        const v = () => H.verkehr as any, weg = v()?.fahrten.map((f: any) => [f.x, f.y]);
        await bis(3);
        if (!v()) return { schiffe: 0, wellen: H.wellen !== undefined, frei: false, faehrt: 0, licht: 0, sektoren: [] as string[], hupt: false, naehe: 0, aufgabe: false, lektion: false };
        const schiffe = v().fahrten.filter((f: any) => f.aktiv).length, faehrt = Math.max(...v().fahrten.map((f: any, i: number) => Math.hypot(f.x - weg[i][0], f.y - weg[i][1])));
        H.stelleZeit('nacht'); await bis(1);
        const licht = H.verkehrsbild.fahrzeuge.reduce((s: number, f: any) => s + f.laternen.length, 0);
        // Sektoren nach KVR: von vorn beide Seiten- und das Topplicht, von achtern nur das Hecklicht, querab eine Farbe
        const sicht = (f: any, um: number, peil: number) => f.laternen.filter((l: any) => ((((peil + um - l.von) % 360) + 360) % 360) <= l.bis - l.von).map((l: any) => l.farbe).sort().join('');
        const sektoren = H.verkehrsbild.fahrzeuge.map((f: any) => { const um = f.laternen.some((l: any) => l.farbe === 'G' && l.von === 180) ? 180 : 0; return [0, 60, -60, 180].map((q) => sicht(f, um, q).replace('WW', 'W')).join(' '); });
        H.stelleZeit('tag');
        // eigenes Boot dem Schiff 70 m vor den Bug legen
        const s = v().fahrten[1], d = s.t.bau.l / 2 + 70; let naehe = 1e9, hupt = false;
        H.test.warp = 6; H.sim.x = s.x + Math.cos(s.psi) * d; H.sim.y = s.y + Math.sin(s.psi) * d; H.sim.psi = s.psi + 1.5; H.sim.u = 0;
        const t0 = H.zeit, ende = performance.now() + 25000;
        while (H.zeit - t0 < 45 && performance.now() < ende) { await bild(); naehe = Math.min(naehe, Math.hypot(H.sim.x - s.x, H.sim.y - s.y) - s.t.bau.l / 2); hupt ||= s.hornZahl > 0; }
        H.setTask('laengsseits'); const aufgabe = !!v();
        H.setTask('frei'); const frei = !!v();
        H.lesson('ablandig'); const lektion = !!v();
        return { schiffe, wellen: H.wellen !== undefined, frei, faehrt, licht, sektoren, hupt, naehe, aufgabe, lektion };
      });
      const txt = JSON.stringify(r, (_, w) => (typeof w === 'number' ? Math.round(w * 10) / 10 : w));
      {
        ok(r.schiffe >= 1 && r.schiffe <= 2 && r.faehrt > 3 && r.frei, `${wo}: Schiffe fahren (${txt})`);
        ok(r.licht >= 8, `${wo}: nachts mit ${r.licht} Laternen`);
        ok(r.sektoren.every((s: string) => s === 'GRW GW RW W'), `${wo}: Sektoren der Lichter ${r.sektoren.join(' | ')}`);
        ok(r.hupt && r.naehe > 1, `${wo}: Warnsignal, und es hält ${r.naehe.toFixed(0)} m vor dem eigenen Boot`);
        ok(!r.aufgabe && !r.lektion, `${wo}: keins in Aufgabe und Lektion`);
        const toern = await page.evaluate(async () => { const H = (window as any).__hafen; H.leiste.aendere({ toern: true, modus: 'frei', hafen: 'vegesack' }); await new Promise((r) => setTimeout(r, 1500)); (document.querySelector('#startdock .los') as HTMLButtonElement).click(); await new Promise((r) => setTimeout(r, 500)); return !!H.verkehr; });
        ok(!toern, `${wo}: keins im Törn`);
      }
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenDampfer() {
    // Flensburg: Die Alexandra fährt mit Rauchfahne, ihr Platz am Kai ist dann leer; in Aufgaben liegt sie dort. In Lee flucht der Skipper über den Ruß, und am Steg erkennt er die Lille Svea
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Dampfer';
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.setViewport({ width: 900, height: 600 });
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=flensburg`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
    const r = await page.evaluate(async () => {
      (document.querySelector('#startdock .los') as HTMLButtonElement).click();
      const H = (window as any).__hafen, bild = () => new Promise(requestAnimationFrame), blase = document.getElementById('fluch')!, amKai = () => H.harborView.ausflug.visible as boolean;
      H.setTask('frei'); H.st.windKn = 10; H.st.windFromDeg = 90; H.setPaused(false); H.test.warp = 3;
      const f = H.verkehr.fahrten[0], typ = f.typ, frei = amKai(), X = f.x - 38, Y = f.y + 45, t0 = performance.now(); let russ = '';
      while (!russ && performance.now() - t0 < 110000) { H.sim.x = X; H.sim.y = Y; H.sim.u = H.sim.v = H.sim.r = 0; if (blase.className === 'on') russ = blase.textContent!; await bild(); }
      const ballen = H.verkehrsbild.rauch.zahl; H.test.warp = 1;
      H.setTask('laengsseits'); const aufgabe = amKai(); blase.className = '';
      H.setTask('frei'); H.sim.x = 30; H.sim.y = -215; H.sim.psi = -1.5; H.sim.u = 1.2;
      const t1 = performance.now(); let svea = ''; while (!svea && performance.now() - t1 < 6000) { if (blase.className === 'on') svea = blase.textContent!; await bild(); }
      return { typ, frei, aufgabe, russ, ballen, svea };
    });
    ok(r.typ === 'dampfer' && r.ballen > 40, `${wo}: fährt mit Rauchfahne (${r.ballen} Ballen)`);
    ok(!r.frei && r.aufgabe, `${wo}: Platz am Kai unterwegs leer, in der Aufgabe belegt`);
    ok(/Skipper/.test(r.russ), `${wo}: in Lee flucht der Skipper (${r.russ})`);
    ok(/Lille Svea|Fellowship 28/.test(r.svea), `${wo}: Skipper erkennt das Boot (${r.svea})`);
    ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
    await ctx.close();
  },
  async hafenBier() {
    // Manöverschluck unterwegs: Die Crew nimmt keine Kommandos an und sagt es. Vor Annies Kiosk holt jemand Hot Dogs: So lange kein Ablegen, danach Bier dazu und ein Kameraschwenk
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = 'Bier';
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.setViewport({ width: 1200, height: 800 });
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.segelzeit', 'aus'); localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=ochseninseln`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
    const r = await page.evaluate(async () => {
      (document.querySelector('#startdock .los') as HTMLButtonElement).click();
      const H = (window as any).__hafen, warte = async (f: () => unknown, ms: number) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await new Promise(requestAnimationFrame); return !!f(); };
      const bier = document.querySelector('.hs-leinen .bier') as HTMLButtonElement, worte = () => [...document.querySelectorAll('.sprechblase')].map((e) => e.textContent).join(' '), skipper = () => document.getElementById('fluch')!.textContent!;
      const taste = (key: string) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true })); };
      H.setTask('frei'); H.st.windKn = 0; H.setPaused(false);
      const da = !bier.hidden; bier.click();
      const segel = JSON.stringify(H.st.up); taste('h');
      const nein = worte(), blieb = JSON.stringify(H.st.up) === segel; taste('j'); const rollt = JSON.stringify(H.st.up) !== segel; taste('j');
      const prost = await warte(() => /Skipper/.test(skipper()), 20000), spruch = skipper();
      bier.click(); const aus = !H.mooring.gather; taste('j'); const geht = JSON.stringify(H.st.up) !== segel;
      // längsseits am mittleren Steg
      H.setTask('frei'); const psi = Math.atan2(32, -15), m = H.mooring;
      H.sim.x = -389.5 - 2.9 * Math.sin(psi) * -1 * -1; H.sim.y = 212 + 2.9 * Math.cos(psi); H.sim.psi = psi; H.sim.u = H.sim.v = H.sim.r = 0;
      for (const id of ['vor-bb', 'achter-bb', 'vor-stb', 'achter-stb']) if (Object.values(m.lines).filter((l: any) => l.att).length < 2) m.fastNow(id, id.endsWith('bb') ? 1 : -1);
      const los = await warte(() => m.amKiosk && /Kiosk/.test(worte()), 25000), ruf = worte();
      (document.querySelector('.hs-leinen .alle') as HTMLButtonElement).click(); const halt = worte(), fest = m.anyFast();
      const vorher = H.stage.camera.position.clone();
      const zurueck = await warte(() => !m.amKiosk && m.gather, 60000), bringt = worte();
      await warte(() => false, 2500); const schwenk = vorher.distanceTo(H.stage.camera.position);
      return { da, nein, blieb, rollt, prost, spruch, aus, geht, los, ruf, halt, fest, zurueck, bringt, schwenk };
    });
    ok(r.rollt && r.da && /Bier|trink|Flasche|Schluck|Meuterei|Rasmus/.test(r.nein) && r.blieb, `${wo}: Manöverschluck, Crew verweigert das Groß, die Rollfock geht ohne sie (${r.nein})`);
    ok(r.prost, `${wo}: Trinkspruch (${r.spruch})`);
    ok(r.aus && r.geht, `${wo}: Pause beendet, Kommando wird ausgeführt`);
    ok(r.los && /Annies Kiosk/.test(r.ruf) && /Hot Dogs/.test(r.ruf), `${wo}: am Steg geht jemand los (${r.ruf})`);
    ok(r.fest && /Kiosk|Hot Dogs/.test(r.halt), `${wo}: so lange kein Ablegen (${r.halt})`);
    ok(r.zurueck && r.schwenk > 5, `${wo}: Hot Dogs an Bord, Kamera schwenkt ${r.schwenk.toFixed(0)} m (${r.bringt})`);
    ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
    await ctx.close();
  },
  async hafenScherze() {
    // Scherze werden erst vor Ort geladen: Begrüßung am Willkomm-Höft (Wedel), Geisterhäuser vor Anker (Ochseninseln), Fox & Hounds im Stadthafen Sønderborg
    const lauf = async (hafen: string, tu: string) => {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], geladen: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e))); page.on('request', (r) => { if (/\/scherze\/(?!satt|speisen)/.test(r.url())) geladen.push(r.url()); });
      await page.setViewport({ width: 900, height: 600 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}&zeit=tag`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
      await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLButtonElement).click(); const H = (window as any).__hafen; H.setTask('frei'); H.st.windKn = 3; H.setPaused(false); });
      await sleep(1500); const vorher = geladen.length;
      await page.evaluate(tu);
      const worte = await page.waitForFunction(() => { const t = [...document.querySelectorAll('.sprechblase, #fluch.on')].map((e) => e.textContent).join(' '); return /Willkommen in Hamburg|Wirtschaft|Fox & Hounds|Black Bird|Kro|Obmand/.test(t) && t; }, { timeout: 30000 }).then((h) => h.jsonValue(), () => '');
      const bild = await page.evaluate(() => !!document.querySelector('#fluch.on img')); await ctx.close();
      ok(!errors.length, `Scherz ${hafen}: keine Fehler (${errors[0] ?? ''})`);
      return { vorher, worte: String(worte), bild };
    };
    const w = await lauf('wedel', "{ const s = window.__hafen.sim; s.x = 1150; s.y = -520; s.psi = 0; s.u = 1; }");
    ok(w.vorher === 0 && /„Möwe“/.test(w.worte), `Willkomm-Höft begrüßt das eigene Boot, geladen erst vor Ort (${w.worte})`);
    const o = await lauf('ochseninseln', "{ const H = window.__hafen, s = H.sim; s.x = 215; s.y = 60; s.psi = 1.5; s.u = 0; H.mooring.command('anker', 'fest'); setTimeout(() => H.mooring.belay('anker'), 800); }");
    ok(o.vorher === 0 && /Werft/.test(o.worte), `Store Okseø: Geisterhäuser vor Anker (${o.worte})`);
    const fest = "{ const H = window.__hafen, m = H.mooring; H.setTask('ablegen'); const s = { ...H.sim }, l = Object.values(m.lines).filter((q) => q.att).map((q) => [q.def.id, q.side]); H.setTask('frei'); Object.assign(H.sim, s, { u: 0, v: 0, r: 0 }); for (const [i, d] of l) m.fastNow(i, d); }";
    const f = await lauf('soenderborg-stadt', fest);
    ok(f.bild && /Fox/.test(f.worte), `Sønderborg: Erinnerung mit Foto (${f.worte})`);
    for (const [h, wort] of [['soenderborg', /Black Bird/], ['lyoe', /Obmand/], ['femoe', /Femø Kro/]] as const) { const r = await lauf(h, fest); ok(wort.test(r.worte), `${h}: Erinnerung nach dem Festmachen (${r.worte})`); }
  },
  async hafenSzenen() {
    // ?scherz=kennung stellt das Boot an Ort und Stelle; dazu das Essen auf Klick aufs Bier: Hot Dogs in Dänemark, Fischbrötchen in Deutschland, sonst nur Bier, je Hafen einmal
    for (const [h, id, wort] of [['aeroeskoebing', 'vindoe', /Vindö/], ['femoe', 'femoe', /Jazz/], ['stoncica', 'grill', /Grill/]] as const) { const r = await szene(h, id, wort); ok(!r.errors.length, `${h}: keine Fehler (${r.errors[0] ?? ''})`); await r.ende(); }
  },
  async hafenEssen() {
    // Zweite Hälfte von hafenSzenen, eigener Test, damit beide nebeneinander laufen.
    // Eine unbekannte Kennung stellt nur das Boot nicht um: hier selbst festmachen
    for (const [h, wort] of [['svendborg', /Hot Dogs|Pølser/], ['langballigau', /Fischbrötchen/], ['medemblik', null]] as const) {
      const r = await szene(h, 'keiner', null), klick = () => r.page.evaluate(() => (document.querySelector('.hs-leinen .bier') as HTMLElement).click()), stand = () => r.page.evaluate(() => { const m = (window as any).__hafen.mooring; return { weg: !!m.amKiosk, bier: !!m.gather }; });
      await r.page.evaluate(() => { document.querySelector<HTMLElement>('#startdock .los')?.click(); const H = (window as any).__hafen, m = H.mooring; H.setTask('ablegen'); const s = { ...H.sim }, l = Object.values(m.lines).filter((q: any) => q.att).map((q: any) => [q.def.id, q.side]); H.setTask('frei'); Object.assign(H.sim, s, { u: 0, v: 0, r: 0 }); for (const [id, side] of l) m.fastNow(id, side); H.st.windKn = 3; H.setPaused(false); });
      await sleep(2500); ok(!(await stand()).weg, `${h}: Von selbst holt niemand etwas`);
      await klick();
      if (wort) {
        await r.page.waitForFunction((q) => new RegExp(q).test([...document.querySelectorAll('.sprechblase, #fluch.on')].map((e) => e.textContent).join(' ')), { timeout: 15000 }, wort.source).catch(() => 0);
        const w = await r.worte(); ok(wort.test(w), `${h}: Klick aufs Bier, jemand holt etwas dazu (${w})`);
        await r.page.waitForFunction(() => (window as any).__hafen.mooring.gather, { timeout: 60000 }).catch(() => 0); ok((await stand()).bier, `${h}: zurück mit Essen und Bier`);
        await klick(); await sleep(300); await klick(); await sleep(1500); const z = await stand(); ok(z.bier && !z.weg, `${h}: beim zweiten Mal nur Bier (${JSON.stringify(z)})`);
      } else { await sleep(1500); const z = await stand(); ok(z.bier && !z.weg, `${h}: nur Bier (${JSON.stringify(z)})`); }
      if (!wort) { // Taste 5 sagt, warum der Zeitraffer hier nicht geht
        await r.page.evaluate(() => (window as any).__hafen.setTask('ablegen')); await r.page.keyboard.press('5'); await sleep(300);
        const t = await r.page.evaluate(() => document.querySelector('#toast')!.textContent ?? ''); ok(/nur im freien Fahren/.test(t), `Taste 5 in einer Aufgabe meldet sich (${t})`);
      }
      ok(!r.errors.length, `${h}: keine Fehler (${r.errors[0] ?? ''})`); await r.ende();
    }
  },
  async hafenLehrer() {
    mkdirSync('.cache', { recursive: true }); // dorthin kommen Bilder zum Ansehen; auf einem frischen Rechner fehlt der Ordner
    // Erst die Aufgabe, die Welt wartet; dann der Schritt, der dem ersten Griff nach einer Sekunde weicht. Auswahl: erst das Manöver, dann hier oder mit Enno
    for (const [w, h] of [[390, 844], [844, 390], [1280, 720]] as const) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], mobil = w < 1000, wo = `${w}px`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: mobil, hasTouch: mobil });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=marstal`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLElement).click(); (window as any).__hafen.lesson('vorspring', false, true); }); await sleep(900);
      const lage = () => page.evaluate(() => { const l = document.getElementById('lehrer') as HTMLElement, s = document.getElementById('lehrstand') as HTMLElement, k = document.getElementById('lesson')!; return { blase: l.hidden ? '' : l.innerText, stand: s.hidden ? '' : s.innerText, karte: k.checkVisibility(), zeit: Math.hypot((window as any).__hafen.sim.x - 28, 0) }; });
      let q = await lage();
      ok(/ich bin Enno/.test(q.blase) && /rückwärts heraus/.test(q.blase) && !/Vorleine/.test(q.blase) && !q.karte, `${wo}: stellt sich vor und nennt nur die Aufgabe`);
      const s0 = await page.evaluate(() => JSON.stringify([(window as any).__hafen.sim.x, (window as any).__hafen.sim.y, (window as any).__hafen.sim.psi])); await sleep(1200);
      ok(s0 === await page.evaluate(() => JSON.stringify([(window as any).__hafen.sim.x, (window as any).__hafen.sim.y, (window as any).__hafen.sim.psi])) && (await lage()).blase === q.blase, `${wo}: bleibt stehen, das Boot wartet`);
      await page.keyboard.press('ArrowLeft'); await sleep(200); q = await lage(); ok(/Vorleine/.test(q.blase) && !/Enno, dein/.test(q.blase), `${wo}: nach dem Loslegen der erste Schritt`);
      await page.keyboard.press('ArrowLeft'); await sleep(100); ok((await lage()).blase, `${wo}: ein Griff in der ersten Sekunde schließt nicht`);
      await sleep(w === 390 ? 9000 : 1100); ok((await lage()).blase, `${wo}: bleibt offen, solange man nichts tut`); await page.keyboard.press('2'); await sleep(100); ok((await lage()).blase, `${wo}: Kamera umstellen schließt nicht`);
      await page.keyboard.press('ArrowLeft'); await sleep(100); q = await lage(); ok(!q.blase && /1 von 4/.test(q.stand), `${wo}: steuern schließt sie, der Stand bleibt`);
      await page.evaluate(() => (document.querySelector('.ls-stand') as HTMLElement).click()); ok(/Vorleine/.test((await lage()).blase), `${wo}: Antippen holt sie zurück`);
      await page.evaluate(() => (document.querySelector('.ls-mehr') as HTMLElement).click()); ok((await lage()).karte, `${wo}: ⋯ zeigt die Karte`);
      // Frage: bleibt stehen, bis sie beantwortet ist, und ist ganz im Bild
      await page.evaluate(() => (window as any).__hafen.lesson('liegeplatz', false, true)); await sleep(500); q = await lage(); ok(!/ich bin Enno/.test(q.blase), `${wo}: stellt sich nur einmal vor`);
      await page.keyboard.press('Enter'); await sleep(1300); await page.keyboard.press('ArrowLeft'); await sleep(100);
      const f = await page.evaluate(() => { const r = document.getElementById('lehrer')!.getBoundingClientRect(); return { n: document.querySelectorAll('#lehrer .ls-fragen button').length, drin: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }); ok(f.n === 4 && f.drin, `${wo}: Frage mit vier Antworten bleibt und passt ins Bild`);
      await page.evaluate(() => ([...document.querySelectorAll('#lehrer .ls-fragen button')][0] as HTMLElement).click()); ok(/✗/.test((await lage()).blase), `${wo}: falsche Antwort mit Begründung`);
      // Geschafft: Er schlägt die nächste Übung vor, die noch fehlt, oder freies Fahren
      await page.evaluate(() => { const H = (window as any).__hafen; localStorage.setItem('hafen.lektionen.geschafft', '["aufstoppen"]'); H.lesson('radeffekt', false, true); }); await sleep(500); await page.keyboard.press('Enter'); await sleep(200);
      await page.evaluate(() => (window as any).__hafen.uebungGeschafft()); const ende = (await lage()).blase;
      ok(/Nächste Übung: Wenden auf engem Raum/.test(ende) && /Frei fahren/.test(ende) && /Noch einmal/.test(ende), `${wo}: am Ende die nächste offene Übung oder frei fahren`); if (w === 390) await page.screenshot({ path: '.cache/lehrer-ende.png' });
      await page.evaluate(() => ([...document.querySelectorAll('#lehrer button')].find((b) => /Nächste Übung/.test(b.textContent!)) as HTMLElement).click()); await sleep(400); ok(/Dreh das Boot hier um/.test((await lage()).blase), `${wo}: und sie beginnt mit ihrer Aufgabe`);
      // Aufgabe im Hafen über „↺ Neu“ und freies Fahren: dieselbe Blase, nie die Karte (Rückmeldung des Eigners)
      const laeuft = () => page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }), knoepfe = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#lehrer .ls-knoepfe button')].map((b) => b.innerText).join('|'));
      const los = async (was: string) => { await page.evaluate(() => (document.getElementById('neubtn') as HTMLElement).click()); await sleep(900);
        await page.evaluate((q) => { const da = (x: string) => document.querySelector<HTMLElement>(x); da('[data-fenster=aufgabe]')!.click();
          if (q === 'frei') return da('#startbild [data-ohne=frei]')!.click(); da(`#startbild [data-thema=${q}]`)!.click(); da(`#startbild [data-aufgabe=${q}]`)!.click(); }, was); await sleep(300);
        // frei fahren wartet in der Leiste, eine Übung beginnt gleich
        if (was === 'frei') await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click()); else await laeuft(); await sleep(1300); };
      const karten = () => page.evaluate(() => ['lesson', 'aufgabe'].filter((i) => document.getElementById(i)!.checkVisibility()).join());
      await los('ablegen'); q = await lage(); ok(/Leg ab, ohne die Nachbarn/.test(q.blase) && /Ablegen vom Kai/.test(q.stand) && !await karten(), `${wo}: „Hier ablegen“ sagt Enno an, ohne Karte (${await karten()})`);
      ok(await knoepfe() === 'Selbst fahren|▶ Im Übungshafen zeigen', `${wo}: im Hafen selbst fahren oder im Übungshafen zeigen lassen (${await knoepfe()})`);
      await page.keyboard.press('Enter'); await sleep(200); ok(/längsseits zwischen zwei Booten/.test((await lage()).blase), `${wo}: dann die Einzelheiten zum Platz`);
      await sleep(1000); await page.keyboard.press('ArrowLeft'); await sleep(100); ok(!(await lage()).blase, `${wo}: steuern schließt auch hier`);
      await page.evaluate(() => (window as any).__hafen.aufgabeGeschafft()); ok(/Geschafft, in 2:30[\s\S]*Nächste Übung: Mensch über Bord/.test((await lage()).blase), `${wo}: am Ende die nächste Aufgabe`); if (w === 390) await page.screenshot({ path: '.cache/lehrer-aufgabe.png' });
      await page.evaluate(() => ([...document.querySelectorAll('#lehrer button')].find((b) => /Frei fahren/.test(b.textContent!)) as HTMLElement).click()); await sleep(200); q = await lage(); ok(!q.blase && !q.stand && !await karten(), `${wo}: frei fahren räumt alles weg`);
      await los('frei'); q = await lage(); ok(!q.blase && !q.stand && !await karten(), `${wo}: beim freien Fahren ist er still`);
      // Eine Übung über die Auswahl, danach dasselbe im gewählten Hafen. Die Sterne stehen auf der Kachel
      await page.evaluate(() => (document.getElementById('neubtn') as HTMLElement).click()); await sleep(900);
      const seite = async (x: string) => { await page.evaluate((q) => document.querySelector<HTMLElement>(q)!.click(), x); await sleep(300); };
      await seite('[data-fenster=aufgabe]'); await seite('#startbild [data-thema=ablegen]');
      const wind = await page.evaluate(() => { const L = (window as any).__hafen.leiste, k = document.querySelector<HTMLElement>('#startbild [data-aufgabe=ablegen]')!; return { text: k.innerText, von: L.wahl.windFromDeg }; });
      ok(/Hier in Marstal ablegen/.test(wind.text) && /Bft aus/.test(wind.text), `${wo}: das Manöver im gewählten Hafen, mit Wind (${wind.text.replace(/\n/g, ' ')})`);
      await seite('#startbild [data-aufgabe=ablegen]'); ok(await page.evaluate(() => (window as any).__hafen.leiste.wahl.windFromDeg) === wind.von, `${wo}: und genau dieser Wind gilt dann auch`);
      await laeuft(); await sleep(1300); await seite('#neubtn'); await sleep(900);
      await seite('[data-fenster=aufgabe]'); await seite('#startbild [data-thema=ablegen]'); await seite('#startbild [data-lektion=vorspring]'); await laeuft(); await sleep(1300);
      ok(await knoepfe() === 'Selbst fahren|▶ Erst zeigen', `${wo}: Enno fragt, ob man selbst fährt (${await knoepfe()})`);
      // echter Klick: Die Blase darf beim Drücken nicht verschwinden, sonst träfe er ins Leere
      const druecke = async (t: string) => { const p = await page.evaluate((x) => { const b = [...document.querySelectorAll('#lehrer button')].find((q) => q.textContent!.includes(x))!.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, t); await page.mouse.click(p[0], p[1]); await sleep(300); };
      await druecke('Erst zeigen'); q = await lage(); ok(/Vorführung/.test(q.stand) && await page.evaluate(() => !/Tippe, dann/.test(document.getElementById('lehrer')!.innerText)), `${wo}: „Erst zeigen“ fährt gleich vor (${q.stand.replace(/\n/g, ' ')})`);
      await page.evaluate(() => (window as any).__hafen.lesson('vorspring', false, true)); await sleep(500); await druecke('Selbst fahren'); ok(/Vorleine/.test((await lage()).blase), `${wo}: „Selbst fahren“ nennt den ersten Schritt`); await sleep(200); await page.evaluate(() => (window as any).__hafen.uebungGeschafft()); await sleep(200);
      await page.evaluate(() => ([...document.querySelectorAll('#lehrer button')].find((x) => /Jetzt in Marstal ablegen/.test(x.textContent!)) as HTMLElement).click()); await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'marstal', { timeout: 20000 }).catch(() => {}); await sleep(400);
      ok(await page.evaluate(() => (window as any).__hafen.st.harbor === 'marstal' && (window as any).__hafen.st.task === 'ablegen') && /Leg ab, ohne die Nachbarn/.test((await lage()).blase), `${wo}: nach der Übung gleich in Marstal ablegen`);
      // Vorführung: hält nach dem Schritt an, „weiter“ steht in der Blase
      await page.evaluate(() => (window as any).__hafen.lesson('vorspring', true, true)); await sleep(500); await page.keyboard.press('Enter');
      ok(await page.waitForFunction(() => [...document.querySelectorAll('#lehrer button')].some((b) => /weiter/.test(b.textContent!)), { timeout: 40000 }).then(() => true, () => false), `${wo}: Vorführung wartet auf „weiter“`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`); await ctx.close();
    }
  },
  async hafenUeberall() {
    // „Anker auf“ und „Mensch über Bord“ mit der Übungsboje: gibt es in den echten Häfen, von der Auswahl bis zur Bewertung
    await Promise.all((['krivica', 'marstal'] as const).map(async (hafen) => {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], bucht = hafen === 'krivica';
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}&aufgabe=${bucht ? 'ankerauf' : 'mob'}&wind=8`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.evaluate((a) => { (document.querySelector('#startdock .los') as HTMLElement).click(); (window as any).__hafen.st.antrieb = 'motor'; (window as any).__hafen.setTask(a); }, bucht ? 'ankerauf' : 'mob'); await sleep(1500);
      if (bucht) {
        const s = await page.evaluate(() => { const h = (window as any).__hafen, l = h.mooring.lines.anker, q = { fest: !!l.att, kette: l.att?.length ?? 0, x: h.sim.x, y: h.sim.y }; return q; });
        await sleep(2500);
        ok(s.fest && s.kette >= 12 && s.kette <= 30 && await page.evaluate((x, y) => { const h = (window as any).__hafen; return !h.mooring.dragging && Math.hypot(h.sim.x - x, h.sim.y - y) < 3; }, s.x, s.y), `Anker auf: liegt zu Beginn ruhig vor ${s.kette.toFixed(0)} m Kette`);
        // Bug über den Anker setzen und die Kette kürzen, sonst dauert das Aufholen über eine Minute
        await page.evaluate(() => { const h = (window as any).__hafen, a = h.mooring.lines.anker.att, L = 5.3; Object.assign(h.sim, { x: a.ax - Math.cos(h.sim.psi) * L, y: a.ay - Math.sin(h.sim.psi) * L, u: 0, v: 0, r: 0 }); a.length = h.mooring.depth + 2; h.mooring.command('anker', 'los'); });
        await page.waitForFunction(() => !(window as any).__hafen.mooring.lines.anker.att && !(window as any).__hafen.mooring.lines.anker.busy, { timeout: 60000 });
        ok(!await page.evaluate(() => /Geschafft/.test(document.getElementById('lehrer')!.innerText)), 'Anker auf: oben allein genügt nicht, das Boot muss weg');
        await page.evaluate(() => { (window as any).__hafen.sim.y += 90; }); await sleep(800);
      } else {
        const f = await page.evaluate(() => { const h = (window as any).__hafen, q = h.mooring.h.tasks.mob.freiwasser; return { r: q.r, weg: Math.hypot(h.sim.x - q.x, h.sim.y - q.y) }; });
        ok(f.r >= 70 && f.weg < f.r, `Mensch über Bord: beginnt draußen auf freiem Wasser (${f.weg.toFixed(0)} m neben der Mitte, Platz ${f.r} m)`);
        await sleep(2500); await page.evaluate(() => { (window as any).__hafen.sim.u = 0; }); await sleep(300);
        ok(!await page.evaluate(() => (window as any).__hafen.mob.inWater), 'Mensch über Bord: ohne Fahrt fällt nichts');
        for (let i = 0; i < 40 && !await page.evaluate(() => { const h = (window as any).__hafen; if (!h.mob.inWater) h.sim.u = 2.2; return h.mob.inWater; }); i++) await sleep(300);
        const da = await page.evaluate(() => { const h = (window as any).__hafen; h.throwRing(); return { faellt: h.mob.inWater, taste: (document.getElementById('mobbtn') as HTMLElement).innerText }; });
        ok(da.faellt, 'Mensch über Bord: mit Fahrt fällt die Boje'); 
        await page.evaluate(() => { const h = (window as any).__hafen, m = h.mob; Object.assign(h.sim, { x: m.x + 2.6 * Math.sin(h.sim.psi), y: m.y - 2.6 * Math.cos(h.sim.psi), u: 0, v: 0, r: 0 }); });
        await page.waitForFunction(() => /Geschafft/.test(document.getElementById('lehrer')!.innerText), { timeout: 15000 }).catch(() => {});
      }
      const e = await page.evaluate(() => (document.getElementById('lehrer') as HTMLElement).innerText);
      ok(/Geschafft/.test(e) && (bucht ? !/Fahrt vor dem Platz/.test(e) : /Bei der Boje/.test(e) && /Rettungsring: lag bei ihr/.test(e)) && !/Fest/.test(e), `${bucht ? 'Anker auf' : 'Mensch über Bord'}: geschafft und bewertet (${e.slice(0, 60).replace(/\n/g, ' ')})`);
      if (!bucht) {
        await page.goto(`${base}hafenkino/?boot=hr352&hafen=stade`, { waitUntil: 'load' }); await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
        const da = await page.evaluate(() => { document.querySelector<HTMLElement>('[data-fenster=aufgabe]')!.click(); document.querySelector<HTMLElement>('#startbild [data-thema=mob]')!.click(); return [document.querySelectorAll('#startbild [data-aufgabe=mob]').length, document.querySelectorAll('#startbild [data-lektion]').length].join(); });
        ok(da === '0,8', `Mensch über Bord: in Stade ist kein Platz, dort nur die Übungen mit Enno (${da})`);
      }
      ok(!errors.length, `${hafen}: keine Fehler ${errors.join()}`);
      await ctx.close();
    }));
  },
  async hafenBucht() {
    // Die Bucht folgt Ende und Seite der gewählten Leine. Sie hat draußen einen Punkt im Plan und lässt sich fieren, dichtholen und loswerfen. Kai am Desktop an Steuerbord, am Smartphone an Backbord
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], mobil = w < 800, wo = `${w}px`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: mobil, hasTouch: mobil });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.evaluate((m) => { (document.querySelector('#startdock .los') as HTMLElement).click(); const H = (window as any).__hafen; if (m) H.lesson('verholen'); else H.setTask('ablegen'); H.setPaused(false); }, mobil);
      await page.waitForFunction(() => !document.body.classList.contains('leiste-fliegt'), { timeout: 20000 });
      // erst tippen, wenn der Leinenkasten steht: Er fliegt nach dem Start herein
      await page.waitForFunction(() => { const y = document.querySelector('.hs-leinen')!.getBoundingClientRect().top, W = window as any; W.__ruhig = y && y === W.__y ? (W.__ruhig ?? 0) + 1 : 0; W.__y = y; return W.__ruhig > 5; }, { polling: 150, timeout: 20000 });
      const knopf = (text: string) => page.evaluate((t) => { const b = [...document.querySelectorAll('.hs-leinen button')].find((e) => e.textContent === t && e.getBoundingClientRect().width); if (!b) return null; const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2] as [number, number]; }, text);
      const tippe = async (text: string) => { const q = await knopf(text); ok(q, `${wo}: Knopf „${text}“ da`); if (q) await page.mouse.click(...q); await sleep(200); };
      const halte = async (text: string) => { const q = await knopf(text); ok(q, `${wo}: Knopf „${text}“ da`); if (!q) return; await page.mouse.move(...q); await page.mouse.down(); await sleep(1200); await page.mouse.up(); await sleep(100); };
      const punkt = async (id: string) => { await page.click(`.dk-punkt[data-leine="${id}"]`); await sleep(200); };
      const name = () => page.evaluate(() => (document.querySelector('.ln-name') as HTMLElement).innerText);
      const laenge = (id: string) => page.evaluate((i) => (window as any).__hafen.mooring.lines[i].att?.length ?? 0, id);
      const passt = () => page.evaluate(() => { const n = document.querySelector('.ln-name')!.getBoundingClientRect(), k = document.querySelector('.ln-titel')!.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.querySelector('.ln-name')!); return n.width > 0 && r.getBoundingClientRect().right <= k.right + 1; });
      const kai = mobil ? 'bb' : 'stb', K = mobil ? 'Bb' : 'Stb', gegen = mobil ? 'stb' : 'bb', G = mobil ? 'Stb' : 'Bb';
      const tempo = (n: number) => page.evaluate((v) => { (window as any).__hafen.test.warp = v; }, n);
      // alle vier Lagen wählen und wieder abwählen (am Smartphone macht der Knopf dem Namen Platz)
      for (const [ende, text] of [['achter', 'Heck'], ['vor', 'Bug']]) for (const [seite, S] of [[gegen, G], [kai, K]]) {
        await punkt(`${ende}-${seite}`); await tippe('Bucht');
        const soll = `Bucht ${text}–Mitte ${S}`, n = await name();
        ok(n === soll && await passt(), `${wo}: ${ende}-${seite}, dann „Bucht“: ${soll} (${n})`);
        if (mobil) { await punkt('mittel-bb'); await punkt('mittel-bb'); } else await tippe('Bucht');
      }
      for (const ende of ['achter', 'vor']) {
        await punkt(`${ende}-${kai}`); await tippe('Bucht'); await tippe('ausbringen'); await tempo(4);
        const id = await page.waitForFunction((v) => Object.values((window as any).__hafen.mooring.lines as Record<string, any>).find((l) => l.def.back && l.att && l.def.cleat === v)?.def.id, { timeout: 60000 }, ende === 'vor' ? 'bug' : 'heck').then((x) => x.jsonValue() as Promise<string>, () => '');
        await tempo(1);
        ok(id, `${wo}: ${ende}, Bucht fest`); if (!id) continue;
        ok(await page.evaluate((i, s) => (window as any).__hafen.mooring.lines[i].side === s, id, mobil ? 1 : -1), `${wo}: ${id} auf der Seite des Kais`);
        // andere Leine wählen und über den Punkt im Plan zurück
        await punkt(`mittel-${kai}`); ok(/^Mittelleine/.test(await name()), `${wo}: Mittelleine neben der Bucht antippbar`);
        await punkt(id); ok(/^Bucht/.test(await name()), `${wo}: feste Bucht über ihren Punkt wählbar`);
        const l0 = await laenge(id); await halte('fieren'); const l1 = await laenge(id); await halte('dicht'); const l2 = await laenge(id);
        ok(l1 > l0 + 0.2 && l2 < l1 - 0.2, `${wo}: ${id} fieren und dichtholen (${[l0, l1, l2].map((v) => v.toFixed(2)).join(' → ')} m)`);
        if (process.env.BILD) { mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: `${OUT}/bucht-${w}-${ende}.png` }); }
        // zu viel Zug: Die Crew sagt es in einer Sprechblase, einmal und ganz im Bild
        const blase = await page.evaluate((i) => { const m = (window as any).__hafen.mooring; for (let n = 0; n < 20; n++) { m.lines[i].att.tension = 2000; m.haul(i, -1, 0.001); } return new Promise<{ texte: string[]; drin: boolean }>((f) => setTimeout(() => { const b = [...document.querySelectorAll('#crewworte .sprechblase')], r = document.getElementById('crewworte')!.getBoundingClientRect(); f({ texte: b.map((e) => e.textContent ?? ''), drin: r.width > 0 && r.left >= 0 && r.right <= innerWidth }); }, 300)); }, id);
        ok(blase.drin && blase.texte.filter((t) => /^(Anna|Ben|Carla) „.*nicht dichter/.test(t)).length === 1, `${wo}: Crew sagt, dass sie die Leine nicht dichter bekommt (${blase.texte.join(' | ')})`);
        if (process.env.BILD) await page.screenshot({ path: `${OUT}/crewwort-${w}-${ende}.png` });
        await tippe('los'); await tempo(4);
        ok(await page.waitForFunction((i) => { const l = (window as any).__hafen.mooring.lines[i]; return !l.att && !l.wet && !l.busy; }, { timeout: 40000 }, id).then(() => true, () => false), `${wo}: ${id} los und wieder an Bord`);
        await sleep(200);
        ok(!(await page.evaluate((i) => (document.querySelector(`.dk-punkt[data-leine="${i}"]`) as HTMLElement).offsetWidth, id)), `${wo}: ohne feste Bucht kein Punkt`);
        await tempo(1);
        if (mobil) { await punkt('mittel-bb'); await punkt('mittel-bb'); } else await tippe('Bucht');
      }
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenStartbild() {
    // Startbildschirm (ADR 0046): der Weg über Kacheln, Suche, Revier und Leiste bis ins Fahren
    for (const [w, h] of [[1280, 800], [390, 844]] as const) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = `${w}px`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      const auf = async (frage = '') => { await page.goto(`${base}hafenkino/?${frage}`, { waitUntil: 'load' }); await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden')); };
      const klick = (sel: string) => page.evaluate((s) => { const e = document.querySelector<HTMLElement>(s); if (!e) throw new Error(`fehlt: ${s}`); e.click(); }, sel);
      const spiel = () => page.evaluate(() => { const H = (window as any).__hafen, b = document.body.classList; return { hafen: H.st.harbor, boot: H.st.boat.id, aufgabe: H.st.task, wind: H.st.windKn, faehrt: !b.contains('einstellen'), offen: !!document.querySelector('#startbild:not([hidden])') }; });
      const bereit = () => page.waitForFunction(() => { const b = document.querySelector<HTMLButtonElement>('#startdock .los'); return b && !b.disabled && document.getElementById('wechselbild')!.hidden; }, { timeout: 60000 });
      await auf();
      ok(await page.evaluate(() => !!document.querySelector('#startbild:not([hidden])')), `${wo}: Der Überblick steht schon im ersten Bild`);
      await page.waitForSelector('#startbild .sb-revier');
      const lies = () => page.evaluate(() => { const r = document.getElementById('startbild')!, t = [...r.querySelectorAll<HTMLElement>('.toern')].filter((e) => e.offsetHeight); return { reviere: r.querySelectorAll('.sb-revier').length, toerns: t.map((e) => e.dataset.toern!), breiter: r.scrollWidth - r.clientWidth }; });
      const reihe = (r: string) => page.evaluate((r) => [...document.querySelectorAll<HTMLElement>(`#startbild ${r} .toern`)].map((e) => e.dataset.toern!), r);
      const a = await lies(), vor = [await reihe('.sb-hafenreihe'), await reihe('.sb-toerns')];
      await page.evaluate(() => document.querySelectorAll<HTMLElement>('#startbild .sb-mischen').forEach((m) => m.click()));
      const nach = [await reihe('.sb-hafenreihe'), await reihe('.sb-toerns')];
      ok(a.reviere >= 10 && a.breiter <= 0, `${wo}: ${a.reviere} Reviere, nichts ragt hinaus`);
      ok(vor.map((v) => v.length).join() === '10,8' && nach.map((v) => v.length).join() === '10,8' && nach.every((v, i) => v.some((t) => !vor[i].includes(t))), `${wo}: 10 Aufgaben und 8 Törns, „Neu mischen“ zeigt andere (${JSON.stringify({ vor, nach })})`);
      const suche = (t: string) => page.evaluate((t) => { const f = document.querySelector<HTMLInputElement>('.sb-suche')!; f.value = t; f.dispatchEvent(new Event('input')); return [...document.querySelectorAll<HTMLElement>('#startbild .sb-raster')].filter((e) => e.offsetHeight).flatMap((e) => [...e.querySelectorAll<HTMLElement>('[data-hafen]')].map((k) => k.dataset.hafen!)); }, t);
      const funde = [await suche('Korcula'), await suche('Aeroe'), await suche('sonderborg')];
      ok(funde[0].join() === 'korcula' && funde[1].includes('aeroeskoebing') && funde[2].includes('soenderborg-stadt'), `${wo}: Suche ohne Sonderzeichen (${funde.map((f) => f.length).join(', ')} Orte)`);
      await suche('');
      await klick('[data-revier=suedsee]');
      await page.waitForSelector('.sb-grosskarte .rk-punkt');
      const r = await page.evaluate(() => ({ punkte: document.querySelectorAll('.sb-grosskarte .rk-punkt').length, bilder: [...document.querySelectorAll<HTMLElement>('#startbild .sb-raster .sb-k')].filter((k) => k.querySelector('img')).length, plaetze: document.querySelectorAll('.sb-blatt .sb-platz').length, mehrere: document.querySelectorAll('.sb-blatt .sb-plaetze').length }));
      // Orte mit mehreren Kais stehen einmal da, ohne Knöpfe je Liegeplatz (die Kais zeigt hafenKais); Knöpfe nur, wo ein Ort getrennte Liegeplätze hat
      ok(r.punkte >= 15 && r.bilder === r.punkte && r.plaetze >= 2 * r.mehrere, `${wo}: Revier mit ${r.punkte} Punkten, ${r.bilder} Bildern und ${r.plaetze} Liegeplätzen an ${r.mehrere} Orten`);
      await klick('#startbild .sb-raster [data-hafen=birkholm]'); await bereit();
      const imHafen = await spiel();
      ok(imHafen.hafen === 'birkholm' && !imHafen.offen && !imHafen.faehrt, `${wo}: Hafen gewählt, Leiste wartet`);
      await klick('[data-fenster=wind]');
      await page.evaluate(() => { const s = document.querySelector<HTMLInputElement>('#sd-fenster input[type=range]')!; s.value = '17'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
      await klick('[data-fenster=boot]'); await klick('#sd-fenster .sb-mischen'); await klick('#startbild [data-boot=folkeboot]');
      ok(await page.evaluate(() => document.querySelectorAll('.sb-note .voll').length) >= 3, `${wo}: Bootsseite mit Balken`);
      await klick('.sb-nimm'); await klick('[data-fenster=aufgabe]');
      await klick('#startbild [data-thema=laengsseits]'); await klick('#startbild [data-aufgabe=laengsseits]');
      await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }); await sleep(900);
      const f = await spiel();
      ok(f.faehrt && f.boot === 'folkeboot' && f.wind === 17 && f.aufgabe === 'laengsseits', `${wo}: gleich los mit gewähltem Boot, Wind und Aufgabe (${JSON.stringify(f)})`);
      await klick('#neubtn'); await sleep(500);
      ok(await page.evaluate(() => document.getElementById('startdock')!.offsetHeight > 80 && document.querySelector<HTMLElement>('#startbild')!.hidden), `${wo}: „Neu“ öffnet die Leiste, nicht den Überblick`);
      const geholt = new Set<string>(); page.on('request', (r) => { if (/birkholm[^/]*\.(json|js|webp)/.test(r.url()) && !/bilder\/haefen|[?&]import&.*url/.test(r.url())) geholt.add(r.url()); });
      await auf();
      // im Bau kommt die Kachel aus demselben Ordner: dort drei Dateien, auf dem Entwicklungsserver zwei
      const soll = await page.evaluate(() => !!document.querySelector('script[src*="/src/"]')) ? 2 : 3;
      let vorab = false; for (let i = 0; i < 100 && !vorab; i++) { vorab = geholt.size >= soll; if (!vorab) await sleep(100); }
      ok(vorab, `${wo}: Daten und Foto des letzten Hafens kommen schon im Überblick`);
      await klick('#startbild .sb-k.gross'); await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 60000 });
      const g = await spiel();
      ok(g.hafen === 'birkholm' && g.boot === 'folkeboot' && g.wind === 17, `${wo}: „Weiter in Birkholm“ fährt sofort los wie zuletzt`);
      // Zurück-Taste des Browsers: eine Ebene zurück, ohne die Seite zu verlassen
      await auf(); await klick('[data-revier=suedsee]'); await page.waitForSelector('.sb-grosskarte .rk-punkt');
      await page.goBack(); await sleep(300);
      ok(await page.evaluate(() => document.querySelector<HTMLElement>('#startbild')?.dataset.seite === 'start' && !document.querySelector<HTMLElement>('#startbild')!.hidden), `${wo}: Zurück-Taste führt vom Revier in den Überblick`);
      // … und schließt auf dem Handy das Blatt „Neu im Hafenkino“, statt die Seite zu verlassen
      { const vp = page.viewport()!; await page.setViewport({ width: 400, height: 800 }); await sleep(400);
        await klick('#startbild .sb-neukachel'); await page.goBack(); await sleep(300);
        ok(await page.evaluate(() => location.pathname.startsWith('/hafenkino') && document.querySelector<HTMLElement>('.sb-sheet')!.hidden && document.querySelector<HTMLElement>('#startbild')?.dataset.seite === 'start'), `${wo}: Zurück-Taste schließt das Blatt „Neu“`);
        await page.setViewport(vp); await sleep(300); }
      // aus dem Hafen zurück in die Auswahl, aus der man losgefahren ist
      {
        await auf(); await klick('[data-revier=suedsee]'); await page.waitForSelector('.sb-raster [data-hafen=birkholm]'); await klick('.sb-raster [data-hafen=birkholm]');
        await page.waitForFunction(() => document.querySelector<HTMLElement>('#startbild')!.hidden, { timeout: 60000 }); await sleep(500);
        await page.goBack(); await sleep(500);
        const da = await page.evaluate(() => `${location.pathname} ${document.querySelector<HTMLElement>('#startbild')?.hidden ? 'zu' : document.querySelector<HTMLElement>('#startbild')?.dataset.seite}`);
        ok(da === '/hafenkino/ revier', `${wo}: Zurück aus dem Hafen führt ins Revier (${da})`);
      }
      // Aufgabe beenden: an Ort und Stelle frei weiter. Übung beenden: zurück in den gewählten Hafen, an den Ort von vorhin
      await auf('hafen=bagenkop&'); await klick('[data-fenster=aufgabe]'); await klick('#startbild [data-thema=laengsseits]'); await klick('#startbild [data-aufgabe=laengsseits]'); await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }); await sleep(900); await page.keyboard.press('Enter');
      const ort = () => page.evaluate(() => { const H = (window as any).__hafen; return { hafen: H.st.harbor, aufgabe: H.st.task, x: H.sim.x, y: H.sim.y }; }), fern = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
      const mitA = await ort(); await page.evaluate(() => { [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.title.startsWith('Übung beenden, von hier aus'))!.click(); }); const ohneA = await ort();
      ok(mitA.aufgabe === 'laengsseits' && ohneA.aufgabe === 'frei' && ohneA.hafen === 'bagenkop' && fern(mitA, ohneA) < 5, `${wo}: Aufgabe beendet, frei weiter an derselben Stelle (${fern(mitA, ohneA).toFixed(1)} m)`);
      await klick('#neubtn'); await sleep(500); await klick('[data-fenster=aufgabe]');
      await klick('#startbild [data-thema=ablegen]'); const vorher = await ort(); await klick('#startbild [data-lektion=vorspring]'); await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 }); await sleep(900);
      const inUebung = await ort();
      // „↺ Neu“ aus der Übung: „Übung“ und „Ort“ führen ohne Fenster dazwischen zur Auswahl (Rückmeldung des Eigners)
      await klick('#neubtn'); await sleep(900);
      for (const [f, seite] of [['aufgabe', 'themen'], ['ort', 'start']]) {
        await klick(`[data-fenster=${f}]`); await sleep(200);
        const da = await page.evaluate(() => { const s = document.getElementById('startbild')!; return `${s.hidden ? 'zu' : s.dataset.seite} ${document.getElementById('sd-fenster')!.hidden}`; });
        ok(da === `${seite} true`, `${wo}: aus der Übung mit „${f}“ gleich zur Auswahl (${da})`);
        await page.evaluate((x) => [...document.querySelectorAll<HTMLElement>(x)].find((y) => y.offsetHeight)!.click(), f === 'ort' ? '#startbild .sb-zu' : '.sb-zurueck'); await sleep(200);
      }
      await klick('#weiterbtn'); await sleep(500);
      await page.evaluate(() => { [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Beenden')!.click(); }); await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'bagenkop', { timeout: 20000 }).catch(() => {}); await sleep(300);
      const zurueck = await ort();
      ok(inUebung.hafen === 'uebung' && zurueck.hafen === 'bagenkop' && zurueck.aufgabe === 'frei' && fern(vorher, zurueck) < 12, `${wo}: Übung beendet, wieder in Bagenkop am Ort von vorhin (${fern(vorher, zurueck).toFixed(1)} m)`);
      // Aus dem Hafen geöffnete Seiten führen in den Hafen zurück, nicht in den Überblick
      await auf('hafen=bagenkop&');
      for (const [f, text] of [['boot', 'alle'], ['aufgabe', ''], ['ort', 'Häfen in der Nähe']]) {
        await klick(`[data-fenster=${f}]`);
        if (text) await page.evaluate((t) => { [...document.querySelectorAll<HTMLElement>('#sd-fenster button')].find((b) => b.textContent!.startsWith(t))!.click(); }, text);
        const auf1 = (await spiel()).offen; await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click());
        ok(auf1 && !(await spiel()).offen, `${wo}: „Zurück“ aus „${text || 'Was üben wir?'}“ führt in den Hafen`);
        if (text) await klick(`[data-fenster=${f}]`);
      }
      for (const [zeit, name] of [['nacht', 'Nacht'], ['tag', 'Tag'], ['abend', 'Abend']]) {
        const vorher = await page.evaluate(() => (window as any).__hafen.sim.x);
        await klick('[data-fenster=tag]');
        const sofort = await page.evaluate(() => ({ text: document.querySelector('[data-fenster=tag]')!.textContent, fenster: !document.getElementById('sd-fenster')!.hidden, blende: document.getElementById('tagblende')!.classList.contains('an') }));
        await page.waitForFunction((n) => (window as any).__hafen.st.zeit === n && !document.getElementById('tagblende')!.classList.contains('an'), { timeout: 20000 }, zeit);
        ok(sofort.text === name && !sofort.fenster && sofort.blende && vorher === await page.evaluate(() => (window as any).__hafen.sim.x), `${wo}: Taste schaltet auf ${name}, mit Blende und ohne Fenster`);
      }
      const l = await spiel();
      ok(l.hafen === 'bagenkop' && !l.offen, `${wo}: Link zu einem Hafen führt gleich dorthin`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenReffen() {
    // Reffen (ADR 0044): Knopf und gereffter Start; Segel brauchen Zeit, in den Einstellungen auf „sofort“ umzustellen
    for (const [w, h, an] of [[1280, 800, false], [1280, 800, true], [390, 844, true]] as const) {
      const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors: string[] = [], wo = `${w}px, ${an ? 'dauert' : 'sofort'}`;
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&stelle=0,-600,45,5&wind=24,45&segel=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      if (!an) { // im Menü ☰ umstellen
        const t = await page.evaluate(() => { (document.querySelector('.sitenav-btn') as HTMLElement).click(); const b = document.getElementById('einst-segelzeit')!; b.click(); const r = b.getBoundingClientRect(), t = b.textContent; (document.querySelector('.sitenav-btn') as HTMLElement).click(); return [t, r.width > 0, localStorage.getItem('hafen.segelzeit')].join(); });
        ok(/sofort,true,aus$/.test(t), `${wo}: im Menü umgestellt (${t})`);
      }
      await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click()); await sleep(500);
      const stand = () => page.evaluate(() => { const b = document.querySelector('.reffbtn') as HTMLElement, H = (window as any).__hafen, k = document.querySelector('.hs-sail')!.getBoundingClientRect(); return { knopf: !b.hidden && b.offsetWidth > 0, text: b.textContent, up: H.st.up.main as boolean, arbeit: H.arbeit.laeufe[0]?.was ?? null, reff: { ...H.arbeit.reff }, raus: [...document.querySelectorAll('.sailacts button')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.bottom > k.bottom || r.right > k.right); }) }; });
      let s = await stand();
      ok(s.knopf && s.reff.main > 0 && !s.raus, `${wo}: Knopf ${s.knopf}, Start im ${s.reff.main}. Reff, Knöpfe im Kasten`);
      // im Wind bergen: sofort oder mit Zeit
      await page.evaluate(() => { (window as any).__imWind = setInterval(() => { const H = (window as any).__hafen; H.sim.psi = Math.PI / 4; H.sim.u = H.sim.v = H.sim.r = 0; }, 5); });
      await page.waitForFunction(() => (window as any).__hafen.lastForces?.sail?.luff > 0.5, { timeout: 10000 }).catch(() => {}); await sleep(300);
      await page.evaluate(() => (window as any).__hafen.toggleSail('main'));
      s = await stand();
      ok(an ? s.up && s.arbeit === 'bergen' : !s.up && !s.arbeit, `${wo}: Groß bergen ${an ? 'dauert' : 'wirkt sofort'}`);
      if (an) {
        // der Knopf füllt sich, der Text passt hinein
        await sleep(2500);
        const f = await page.evaluate(() => { const r = document.querySelector('.sailrow.arbeit') as HTMLElement | null; return r && { anteil: parseFloat(r.style.getPropertyValue('--anteil')), bild: getComputedStyle(r).backgroundImage.includes('gradient'), passt: r.scrollWidth <= r.clientWidth + 1, text: r.innerText.replace(/\s+/g, ' ') }; });
        ok(!!f && f.anteil > 3 && f.anteil < 100 && f.bild && f.passt, `${wo}: Knopf füllt sich beim Bergen (${JSON.stringify(f)})`);
        if (process.env.BILD) { mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: `${OUT}/bergen-${w}.png` }); }
        // Rollfock: der Skipper allein, auch während die Crew am Groß ist
        const fock = await page.evaluate(() => { const H = (window as any).__hafen; H.toggleSail('head'); return H.arbeit.laeufe.map((l: any) => [l.g, Math.round(l.dauer)]); });
        ok(fock.length === 2 && fock[1][0] === 'head' && fock[1][1] < fock[0][1], `${wo}: Fock rollt ein, während die Crew das Groß birgt (${JSON.stringify(fock)})`);
        await page.evaluate(() => { (window as any).__hafen.test.warp = 20; });
        await page.waitForFunction(() => { const H = (window as any).__hafen; return !H.st.up.main && !H.arbeit.laeufe.length; }, { timeout: 20000 });
        await page.keyboard.press('8'); s = await stand();
        ok(s.reff.main === 0 && !s.arbeit, `${wo}: am geborgenen Groß lässt sich das Reff vorbereiten (${s.reff.main})`);
      }
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`);
      await ctx.close();
    }
  },
  async hafenStelle() {
    // Stelle merken und als Link teilen: Start dort, Hinweis bei Land, fremde Werte schaden nicht, Dialog am Rechner und auf dem Handy
    const seite = async (such: string, w = 1280, h = 800) => {
      const page = await browser.newPage(), errors: string[] = [];
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?${such}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      return { page, errors };
    };
    const lage = () => { const H = (window as any).__hafen, z = document.querySelector<HTMLElement>('.sl-stelle')!; return { x: H.sim.x, y: H.sim.y, kurs: (450 - H.sim.psi * 180 / Math.PI) % 360, u: H.sim.u, wind: H.st.windKn, aus: H.st.windFromDeg, zeile: z.hidden ? '' : z.firstElementChild!.textContent!, fremd: z.querySelectorAll('img').length }; };
    const ort = 'boot=hr352&hafen=korcula&stelle=-60,-190,280,1.5&wind=14,45&name=';
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const { page, errors } = await seite(`${ort}Vor%20der%20Gasse%3Cimg%20src%3Dx%3E`, w, h);
      const v = await page.evaluate(lage);
      ok(Math.hypot(v.x + 60, v.y + 190) < 1 && Math.abs(v.kurs - 280) < 1 && Math.abs(v.u - 0.77) < 0.05 && v.wind === 14 && v.aus === 45, `${w}px: Boot liegt an der Stelle aus dem Link (${JSON.stringify(v)})`);
      ok(/Vor der Gasse<img src=x>/.test(v.zeile) && !v.fremd, `${w}px: Name steht als Text in der Startleiste`);
      await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click());
      await page.waitForFunction(() => !document.body.classList.contains('einstellen'));
      const n = await page.evaluate(lage);
      ok(Math.hypot(n.x + 60, n.y + 190) < 5, `${w}px: Start dort, nicht am üblichen Ort (${n.x.toFixed(0)}, ${n.y.toFixed(0)})`);
      const d = await page.evaluate(async () => {
        const warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)); await warte(1.2);
        const k = document.querySelector<HTMLElement>('#stellebtn')!, r = k.getBoundingClientRect(), frei = r.width > 0 && r.left >= 0 && r.right <= innerWidth && k.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        k.click(); await warte(0.2);
        const q = document.querySelector<HTMLDialogElement>('.stelle-dialog')!, b = q.getBoundingClientRect(), name = q.querySelector<HTMLInputElement>('#stelle-name')!;
        name.value = 'Meine Stelle'; name.dispatchEvent(new Event('input'));
        const link = q.querySelector<HTMLInputElement>('.stelle-link')!.value, pause = (window as any).__hafen.st.paused;
        [...q.querySelectorAll('button')].find((x) => x.textContent === 'Merken')!.click();
        const eintrag = q.querySelector<HTMLAnchorElement>('li a')?.href; [...q.querySelectorAll('button')].find((x) => x.textContent === 'Schließen')!.click(); await warte(0.1);
        return { frei, passt: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, link, eintrag, pause, weiter: !(window as any).__hafen.st.paused };
      });
      const p = new URL(d.link).searchParams, xy = p.get('stelle')!.split(',').map(Number);
      ok(d.frei && d.passt && d.pause && d.weiter, `${w}px: Knopf frei, Dialog im Bild, Spiel hält an und fährt weiter (${JSON.stringify(d)})`);
      ok(p.get('hafen') === 'korcula' && p.get('boot') === 'hr352' && Math.hypot(xy[0] + 60, xy[1] + 190) < 8 && p.get('name') === 'Meine Stelle' && d.eintrag === d.link, `${w}px: Link mit Ort und Namen, Stelle gemerkt`);
      ok(!errors.length, `${w}px: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
    {
      // mehrere Stellen in verschiedenen Häfen: bleiben nach dem Neuladen, stehen auch vor dem Start bereit, einzeln löschbar
      const { page } = await seite('boot=hr352&hafen=korcula');
      await page.evaluate(() => localStorage.removeItem('hafen.stellen'));
      const merke = (name: string) => page.evaluate(async (n) => {
        (document.querySelector('#startdock .los') as HTMLElement).click(); await new Promise((f) => setTimeout(f, 1200));
        document.querySelector<HTMLElement>('#stellebtn')!.click(); const q = document.querySelector('.stelle-dialog')!; q.querySelector<HTMLInputElement>('#stelle-name')!.value = n;
        [...q.querySelectorAll('button')].find((x) => x.textContent === 'Merken')!.click();
      }, name);
      for (const [hafen, name] of [['korcula', 'Eins'], ['trogir', 'Zwei'], ['hvar', 'Drei']]) {
        await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}`, { waitUntil: 'load' });
        await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
        await merke(name);
      }
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      const l = await page.evaluate(() => {
        document.querySelector<HTMLElement>('#stellebtn')!.click(); const q = document.querySelector('.stelle-dialog')!, namen = () => [...q.querySelectorAll('li a')].map((x) => x.textContent);
        const alle = namen(), ziel = q.querySelectorAll<HTMLAnchorElement>('li a')[1].href; q.querySelectorAll<HTMLElement>('li button')[0].click(); return { alle, ziel, rest: namen() };
      });
      ok(l.alle.join() === 'DreiHvar,ZweiTrogir,EinsKorčula' && l.rest.join() === 'ZweiTrogir,EinsKorčula', `mehrere Stellen gemerkt, vor dem Start wählbar, einzeln gelöscht (${JSON.stringify(l)})`);
      await page.goto(l.ziel, { waitUntil: 'load' }); await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      ok(await page.evaluate(() => (window as any).__hafen.st.harbor === 'trogir' && !document.querySelector<HTMLElement>('.sl-stelle')!.hidden), 'gemerkte Stelle in einem anderen Hafen lädt');
      await page.close();
    }
    const land = await seite('boot=hr352&hafen=korcula&stelle=-100,40,0,0&name=Kirche'), l = await land.page.evaluate(lage);
    ok(Math.hypot(l.x + 100, l.y - 40) > 50 && /an Land/.test(l.zeile), `Stelle an Land: üblicher Start mit Hinweis (${JSON.stringify(l)})`);
    await land.page.evaluate(() => (document.querySelector('.sl-stelle button') as HTMLElement).click());
    ok(await land.page.evaluate(() => document.querySelector<HTMLElement>('.sl-stelle')!.hidden && !location.search.includes('stelle')), '„Normaler Start“ nimmt die Stelle aus Leiste und Adresse');
    await land.page.close();
    for (const wert of ['abc', '1,2', '1e99,0,0,0', ',,,']) { const q = await seite(`boot=hr352&hafen=korcula&stelle=${wert}`), z = await q.page.evaluate(lage); ok(!z.zeile && Number.isFinite(z.x) && !q.errors.length, `unsinnige Stelle „${wert}“: normaler Start`); await q.page.close(); }
  },
  async hafenRevierkarte() {
    // Revierkarte (ADR 0034): Hafen auf der Karte wählen; Lemmer im Ort, Boote warten vor der Brücke
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const page = await browser.newPage();
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); Math.random = () => 0.7; });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.waitForSelector('[data-revier=ijsselmeer]');
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-revier=ijsselmeer]')!.click());
      await page.waitForSelector('.sb-grosskarte .rk-punkt'); await sleep(300);
      const k = await page.evaluate(() => {
        const q = document.querySelector('.sb-grosskarte')!.getBoundingClientRect(), p = document.querySelector<HTMLElement>('.rk-punkt[data-hafen=lemmer]')!, i = p.querySelector('i')!.getBoundingClientRect();
        const da = q.left >= 0 && q.right <= innerWidth && q.top >= 0, oben = p.contains(document.elementFromPoint(i.x + 6, i.y + 6)), quelle = /OpenStreetMap.*Nicht zur Navigation/.test(document.querySelector('#startbild .sb-quelle')!.textContent!);
        p.click();
        // Lemmer hat zwei Liegeplätze: Der Punkt zeigt sie, erst die Wahl führt in den Ort
        document.querySelector<HTMLElement>('.rk-plaetze .sb-platz[data-platz=lemmer-ort]')!.click();
        return { da, oben, quelle, zu: document.querySelector<HTMLElement>('#startbild')!.hidden };
      });
      ok(k.da && k.oben && k.quelle && k.zu, `${w}px: Karte im Bild, Punkt anklickbar, Quelle da (${JSON.stringify(k)})`);
      await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'lemmer-ort', { timeout: 30000 });
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000));
        const wahl = document.querySelector('[data-fenster=ort]')!.textContent;
        (document.querySelector('#startdock .los') as HTMLElement).click(); await warte(0.5);
        const start = [Math.round(H.sim.x), Math.round(H.sim.y)], boote = H.stau.map((q: any) => q.boote.length).join(), segel = H.st.up.main;
        const l = H.stau[0].boote.at(-1), hin = () => Object.assign(H.sim, { x: l0.x, y: l0.y, psi: l0.psi, u: 0, v: 0, r: 0 }), l0 = { x: l.x - 20 * Math.cos(l.psi), y: l.y - 20 * Math.sin(l.psi), psi: l.psi };
        hin(); H.test.warp = 6; await warte(0.4); const rot = H.klapp[1].auf;
        for (let i = 0; i < 200 && !H.stau[0].boote.every((b: any) => b.da); i++) { await warte(0.2); hin(); }
        H.test.warp = 1;
        return { wahl, start, boote, segel, rot, durch: H.stau[0].boote.every((b: any) => b.da), adresse: location.search };
      });
      ok(r.wahl === 'Lemmer' && r.start.join() === '-95,449' && !r.segel && /hafen=lemmer-ort/.test(r.adresse), `${w}px: Start im Ort, unter Maschine (${JSON.stringify(r)})`);
      ok(r.boote === '2,2' && r.rot === 0 && r.durch, `${w}px: Boote warten vor der Brücke und fahren dann durch`);
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenLiegeplaetze() {
    // Ein Hafen, mehrere Liegeplätze: Bremerhaven steht einmal in Suche, Revier und Karte, der Liegeplatz ist auf Kachel und Kartenpunkt wählbar
    {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1280, height: 800 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.waitForSelector('[data-revier=elbe]');
      const treffer = await page.evaluate(() => { const f = document.querySelector<HTMLInputElement>('.sb-suche')!; f.value = 'Bremerhaven'; f.dispatchEvent(new Event('input')); const l = [...document.querySelectorAll<HTMLElement>('#startbild .sb-raster .sb-k[data-hafen^=bremerhaven], #startbild .sb-raster .sb-k[data-hafen=stromkaje]')].filter((k) => k.offsetHeight).map((k) => k.dataset.hafen).join(); f.value = ''; f.dispatchEvent(new Event('input')); return l; });
      ok(treffer === 'bremerhaven', `Suche nennt Bremerhaven einmal (${treffer})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-revier=elbe]')!.click());
      await page.waitForSelector('.sb-grosskarte .rk-punkt'); await sleep(300);
      const s = await page.evaluate(() => ({
        kacheln: [...document.querySelectorAll<HTMLElement>('.sb-blatt .sb-k[data-hafen^=bremerhaven]')].map((k) => k.dataset.hafen).join(),
        punkte: document.querySelectorAll('.rk-punkt[data-hafen^=bremerhaven]').length,
        plaetze: [...document.querySelectorAll('.sb-blatt .sb-platz')].map((b) => b.textContent).join(),
      }));
      ok(s.kacheln === 'bremerhaven' && s.punkte === 1 && s.plaetze === 'Neuer Hafen,Stromkaje', `ein Hafen mit zwei Liegeplätzen (${JSON.stringify(s)})`);
      const menue = await page.evaluate(() => { document.querySelector<HTMLElement>('.rk-punkt[data-hafen=bremerhaven]')!.click(); return [...document.querySelectorAll('.rk-plaetze .sb-platz')].map((b) => b.textContent).join(); });
      ok(menue === 'Neuer Hafen,Stromkaje', `Kartenpunkt zeigt die Liegeplätze (${menue})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('.sb-blatt .sb-platz[data-platz=stromkaje]')!.click());
      await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'stromkaje', { timeout: 30000 });
      ok(true, 'Liegeplatz auf der Kachel führt an die Stromkaje');
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenKais() {
    // Keine Wahl des Liegeplatzes in Flensburg: unter „Üben“ stehen beide Kais nebeneinander, die Kachel führt an den richtigen
    {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1280, height: 800 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?hafen=flensburg-museum&boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden') && (window as any).__hafen.st.harbor === 'flensburg-museum', { timeout: 30000 });
      const wahl = await page.evaluate(() => { document.querySelector<HTMLElement>('[data-fenster=ort]')!.click(); const s = document.querySelector<HTMLElement>('.sl-liegeplatz'); return !!s && !s.hidden; });
      await page.evaluate(() => { const b = document.querySelector<HTMLElement>('[data-fenster=aufgabe]')!; if (b.getAttribute('aria-expanded') !== 'true') b.click(); document.querySelector<HTMLElement>('#startbild [data-thema=ablegen]')!.click(); });
      await page.waitForSelector('.hier[data-aufgabe=ablegen]', { timeout: 30000 }); await sleep(300);
      const kacheln = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.hier[data-aufgabe=ablegen]')].map((k) => `${k.dataset.platz ?? ''}:${k.querySelector('.sb-text small')?.textContent?.split(' · ')[0] ?? ''}`));
      ok(!wahl && kacheln.length === 2 && /Schiffbrücke/.test(kacheln[0]) && /Bohlwerk/.test(kacheln[1]), `keine Wahl, beide Kais (${kacheln.join(' | ')})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('.hier[data-platz=flensburg]')!.click());
      await page.waitForFunction(() => (window as any).__hafen.st.harbor === 'flensburg', { timeout: 30000 });
      ok(true, 'Kachel an der Schiffbrücke führt zur Hafenspitze');
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }
  },
  async hafenKaisMehr() {
    // Die übrigen Häfen mit mehreren Kais: jede Aufgabe an jedem Platz, mit Namen des Kais; „Mensch über Bord“ einmal. Lemmer und Bremerhaven behalten die Wahl
    await Promise.all(([['middelfart', 2, 1], ['svendborg', 2, 2], ['lemmer', 0, 0], ['bremerhaven', 0, 0]] as const).map(async ([hafen, kais, boxen]) => {
      const page = await (await browser.createBrowserContext()).newPage(), errors: string[] = [];
      await page.setViewport({ width: 1280, height: 800 });
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?hafen=${hafen}&boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      const wahl = await page.evaluate(() => { document.querySelector<HTMLElement>('[data-fenster=ort]')!.click(); const s = document.querySelector<HTMLElement>('.sl-liegeplatz'); return !!s && !s.hidden; });
      if (!kais) { ok(wahl, `${hafen}: Wahl des Liegeplatzes bleibt`); await page.close(); return; }
      const zeilen = async (thema: string, aufgabe: string, n: number) => {
        await page.evaluate((t) => { const b = document.querySelector<HTMLElement>('[data-fenster=aufgabe]')!; b.click(); if (!document.querySelector('#startbild [data-thema]')) b.click(); document.querySelector<HTMLElement>(`#startbild [data-thema=${t}]`)!.click(); }, thema);
        await page.waitForFunction((a, k) => document.querySelectorAll(`.hier[data-aufgabe=${a}]`).length === k, { timeout: 15000, polling: 200 }, aufgabe, n).catch(() => {});
        return page.evaluate((a) => [...document.querySelectorAll<HTMLElement>(`.hier[data-aufgabe=${a}]`)].map((k) => k.querySelector('.sb-text small')!.textContent!.split(' · ')[0]), aufgabe);
      };
      const a = await zeilen('ablegen', 'ablegen', kais), b = await zeilen('box', 'box', boxen), m = await zeilen('mob', 'mob', 1);
      ok(!wahl && a.length === kais && new Set(a).size === kais, `${hafen}: ohne Wahl, Ablegen an ${kais} Kais (${a.join(' | ')})`);
      ok(b.length === boxen && new Set(b).size === boxen && m.length === 1, `${hafen}: ${boxen} Boxen mit Namen (${b.join(' | ')}), Mensch über Bord einmal`);
      ok(!errors.length, `${hafen}: keine Fehler (${errors[0] ?? ''})`); await page.close();
    }));
  },
  async hafenEnno() {
    // Die Stelle zum Antippen leuchtet, und nach einem Fehler geht es ab dem letzten Schritt weiter
    await Promise.all(([[390, 844], [1280, 800]] as const).map(async ([w, h]) => {
      const page = await (await browser.createBrowserContext()).newPage(), errors: string[] = [], wo = `${w}px`;
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      await page.evaluate(() => document.querySelector<HTMLElement>('#startdock .los')!.click()); await sleep(1300);
      const zeig = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-zeig]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.leine ?? e.textContent).join('|'));
      const bis = async (w: string) => { for (let i = 0; i < 40 && await zeig() !== w; i++) await sleep(150); return zeig(); };
      const fehler = () => page.evaluate(() => [...document.querySelectorAll('#lehrer button')].map((b) => b.textContent).join('|'));
      // Ablegen von der Muring: eingekuppelt, solange sie sinkt, gibt den Fehler mit den Knöpfen
      await page.evaluate(() => (window as any).__hafen.lesson('muring-ab')); await sleep(500);
      ok(await bis('muring') === 'muring', `${wo}: erst leuchtet die Muringleine im Decksplan (${await zeig()})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('.dk-punkt[data-leine=muring]')!.click());
      ok(await bis('los') === 'los', `${wo}: dann ihr Knopf (${await zeig()})`);
      await page.evaluate(() => document.querySelector<HTMLElement>('.tat')!.click());
      ok(await page.waitForFunction(() => /2 von 3/.test(document.getElementById('lehrstand')!.innerText), { timeout: 15000, polling: 200 }).then(() => true, () => false), `${wo}: Schritt 2`);
      await page.evaluate(() => (window as any).__hafen.uebungFehler('Probe')); await sleep(200);
      ok(/Ab Schritt 2\|Von vorn/.test(await fehler()), `${wo}: nach einem Fehler ab Schritt 2 oder von vorn (${await fehler()})`);
      await page.evaluate(() => ([...document.querySelectorAll('#lehrer button')].find((b) => /Ab Schritt/.test(b.textContent!)) as HTMLElement).click());
      ok(await page.waitForFunction(() => /bis Schritt 2 gebracht/.test(document.getElementById('lehrer')!.innerText), { timeout: 20000, polling: 100 }).then(() => true, () => false), `${wo}: Enno fährt bis Schritt 2 vor und übergibt`);
      await sleep(600); await page.keyboard.press('Enter'); await bis('achter-bb');
      ok(/Achterleinen los/.test(await page.evaluate(() => document.getElementById('lehrer')!.innerText)) && !!(await zeig()), `${wo}: dann geht es dort weiter (${await zeig()})`);
      ok(!errors.length, `${wo}: keine Fehler (${errors[0] ?? ''})`); await page.close();
    }));
  },
  async hafenBelegung() {
    // Belegung (ADR 0035): neben dem Hafen wählen, mehr Boote im Bild, andere Aufgaben; steht in der Adresse
    await Promise.all([[1280, 800], [390, 844]].map(async ([w, h]) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=lyoe`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-fenster=ort]')!.click());
      const vor = await page.evaluate(async () => { const sel = document.querySelector<HTMLSelectElement>('.sl-belegung select')!, name = sel.selectedOptions[0].textContent, ohne = location.search; sel.value = 'normal'; sel.dispatchEvent(new Event('change')); await new Promise((f) => setTimeout(f, 500)); return { name, ohne, leer: location.search }; });
      ok(vor.name === 'normal' && !vor.ohne.includes('belegung') && vor.leer.includes('belegung=leer'), `${w}px: Voreinstellung normal, „leer“ steht in der Adresse (${JSON.stringify(vor)})`);
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), sel = document.querySelector<HTMLSelectElement>('.sl-belegung select')!;
        const zahl = () => H.mooring.h.neighbors.length, stand = [zahl()], q = sel.getBoundingClientRect();
        const da = q.width > 60 && q.right <= innerWidth;
        for (const v of ['voll', 'knallvoll']) { sel.value = v; sel.dispatchEvent(new Event('change')); await warte(0.5); stand.push(zahl()); }
        const adresse = location.search, aufgaben = H.mooring.h.available.join();
        H.waehleHafen('uebung'); await warte(0.5); const uebung = !sel.offsetWidth;
        H.waehleHafen('lyoe'); await warte(0.5);
        H.setTask('quer'); await warte(0.2);
        // von Hand an den Platz gesetzt und festgemacht: Vor- und Achterleine an die Dalben
        const z = H.mooring.h.tasks.quer.zone; Object.assign(H.sim, { x: z.x, y: z.y, psi: z.psi, u: 0, v: 0, r: 0 });
        return { da, stand, adresse, aufgaben, uebung, titel: H.mooring.h.tasks.quer.title, wieder: H.mooring.h.neighbors.length };
      });
      // im Übungshafen geht das Fenster „Ort“ zu, dort gibt es nichts einzustellen
      await page.evaluate(() => { if (document.getElementById('sd-fenster')!.hidden) document.querySelector<HTMLElement>('[data-fenster=ort]')!.click(); });
      ok(await page.evaluate(() => [...document.querySelectorAll('.sl-belegung option')].map((x) => x.textContent).join() === 'leer,normal,voll'), `${w}px: Stufen heißen leer, normal, voll`);
      ok(r.da && r.stand[0] < r.stand[1] && r.stand[1] < r.stand[2], `${w}px: Belegung wählbar, mehr Boote (${JSON.stringify(r)})`);
      ok(/belegung=knallvoll/.test(r.adresse) && /quer/.test(r.aufgaben) && !/box|laengsseits/.test(r.aufgaben) && r.uebung && r.wieder === r.stand[2], `${w}px: knallvoll mit eigenen Aufgaben, im Übungshafen ohne Auswahl`);
      ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenAnkern() {
    // Dyvig: Aufgabe „Ankern in der Bucht“ von Hand gelöst; zu wenig Kette zählt nicht
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
    await page.goto(`${base}hafenkino/?boot=hr352&hafen=dyvig&belegung=leer`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'));
    const anker = (kette: number) => page.evaluate(async (soll) => {
      const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
      if (los.offsetParent) los.click();
      H.st.antrieb = 'motor'; H.setTask('ankern'); await warte(0.3);
      const m = H.mooring, h = m.h, wind = ((90 - h.ankerWind) * Math.PI) / 180, { x, y } = h.tasks.ankern.zone;
      Object.assign(H.sim, { x, y, psi: wind, u: 0, v: 0, r: 0 });
      m.command('anker', 'fest'); H.input.throttle = -0.4; H.test.warp = 4;
      for (let i = 0; i < 360 && !(m.lines.anker.att?.length >= soll); i++) await warte(0.05);
      m.belay('anker'); const laenge = m.lines.anker.att?.length, tiefe = m.depth;
      await warte(2); H.input.throttle = 0; await warte(6); H.test.warp = 1;
      return { laenge, tiefe, lieger: h.neighbors.filter((n: any) => n.anker).length, fertig: !!document.querySelector('.bw-kopf') };
    }, kette);
    const kurz = await anker(9), lang = await anker(24), txt = JSON.stringify({ kurz, lang });
    ok(!kurz.fertig && lang.fertig, `erst mit genug Kette geschafft (${txt})`);
    ok(lang.lieger === 8, `Ankerlieger in der Bucht (${lang.lieger})`);
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenHeckanker() {
    // Schalter „fels“ (ADR 0051): an gibt es im Decksplan den Heckanker, er fällt und läuft aus bis „belegen“; aus fehlt er
    await Promise.all((['fels', '-fels'] as const).map(async (probe) => {
      const page = await (await browser.createBrowserContext()).newPage(), errors: string[] = [];
      await page.setViewport({ width: 1280, height: 800 });
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=dyvig&belegung=leer&probe=${probe}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
        if (los.offsetParent) los.click();
        H.st.antrieb = 'motor'; H.setTask('frei'); await warte(0.5);
        const { x, y } = H.mooring.h.tasks.ankern.zone;
        Object.assign(H.sim, { x, y, psi: 0, u: 0.6, v: 0, r: 0 }); await warte(0.5);
        const punkt = document.querySelector<HTMLElement>('.dk-punkt[data-leine=heckanker]'), da = !!punkt && !punkt.hidden;
        if (!da) return { da };
        punkt!.click(); await warte(0.3);
        const tat = document.querySelector<HTMLElement>('.tat')!, knopf = tat.textContent;
        tat.click(); H.input.throttle = 0.15; await warte(3);
        const l = H.mooring.lines.heckanker, laeuft = !!l.att && l.running;
        document.querySelector<HTMLElement>('.tat')!.click(); await warte(0.3); H.input.throttle = 0;
        return { da, knopf, laeuft, fest: !!l.att && !l.running, bug: !!H.mooring.lines.anker.att };
      });
      if (probe === '-fels') ok(!r.da, `Heckanker aus: nicht im Decksplan (${JSON.stringify(r)})`);
      else ok(r.da && r.knopf === 'fallen' && r.laeuft && r.fest && !r.bug, `Heckanker an: fällt, läuft aus, belegt (${JSON.stringify(r)})`);
      // Übungsschäre: nur mit Schalter, sonst der Übungshafen
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=schaere`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      const fels = await page.evaluate(() => { const H = (window as any).__hafen; return { id: H.mooring.h.id, fels: !!H.stage.scene.getObjectByName('fels') }; });
      ok(probe === 'fels' ? fels.id === 'schaere' && fels.fels : fels.id === 'uebung' && !fels.fels, `Übungsschäre ${probe}: ${JSON.stringify(fels)}`);
      // Swede 55: nur mit Schalter wählbar, sonst führt ihre Adresse zum ersten Boot
      await page.goto(`${base}hafenkino/?boot=swede55&hafen=uebung`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      const swede = await page.evaluate(() => (window as any).__hafen.st.boat.id);
      ok(probe === 'fels' ? swede === 'swede55' : swede !== 'swede55', `Swede 55 ${probe}: ${swede}`);
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=schaere`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 60000, polling: 300 });
      if (probe === 'fels') {
        // Aufgabe „Mit dem Bug an den Fels“ bis zur Bewertung: Heckanker werfen, an den Fels, Vorleinen, Anker dichtholen, Crew an Bord
        const a = await page.evaluate(async () => {
          const H = (window as any).__hafen, m = H.mooring, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
          if (los.offsetParent) los.click();
          H.st.antrieb = 'motor'; H.st.windKn = 3; H.setTask('fels'); H.setPaused(false); await warte(0.5);
          const z = m.h.tasks.fels.zone, L = H.st.boat.hull.loa;
          Object.assign(H.sim, { x: 0, y: z.y + 1.6 * L, psi: z.psi, u: 0.5, v: 0, r: 0 }); await warte(0.2);
          m.command('heckanker', 'fest'); H.test.warp = 4;
          // langsam heran, bis der Bug knapp einen Meter vor dem Fels liegt
          while (m.nearestLand(...m.toWorld(L / 2, 0)).d > 0.8) { Object.assign(H.sim, { y: H.sim.y - 0.05, u: 0, v: 0, r: 0 }); await new Promise(requestAnimationFrame); }
          const y = H.sim.y; m.belay('heckanker'); m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest');
          for (let i = 0; i < 300 && !(m.lines['vor-bb'].att && m.lines['vor-stb'].att); i++) { Object.assign(H.sim, { y, u: 0, v: 0, r: 0 }); await warte(0.05); }
          m.crew.forEach((c: any, i: number) => { if (!c.aboard) m.crewCommand(i); });
          for (let i = 0; i < 300 && !m.allAboard(); i++) { Object.assign(H.sim, { y, u: 0, v: 0, r: 0 }); await warte(0.05); }
          for (let i = 0; i < 400 && !document.querySelector('.bw-kopf'); i++) await warte(0.05);
          H.test.warp = 1;
          return { fest: !!m.lines['vor-bb'].att && !!m.lines['vor-stb'].att, bord: m.allAboard(), bewertung: document.querySelector('.bw-kopf')?.parentElement?.innerText.replace(/\s+/g, ' ').slice(0, 300) ?? '' };
        });
        ok(a.fest && a.bord && /Heckanker/.test(a.bewertung) && /Bug am Fels/.test(a.bewertung), `Bug am Fels: geschafft und bewertet (${JSON.stringify(a)})`);
        // Vom Fels ablegen: Vorleinen auf Slip an den Haken, Heckanker fest; loswerfen, Anker auf, weg vom Fels
        const b = await page.evaluate(async () => {
          const H = (window as any).__hafen, m = H.mooring, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), L = H.st.boat.hull.loa;
          H.setTask('ablegen'); await warte(0.5);
          const l = m.lines, start = { bb: l['vor-bb'].anchor?.kind, stb: l['vor-stb'].anchor?.kind, slip: l['vor-bb'].slip && l['vor-stb'].slip, heck: !!l.heckanker.att, bug: m.nearestLand(...m.toWorld(L / 2, 0)).d };
          H.test.warp = 4;
          m.command('vor-bb', 'los'); m.command('vor-stb', 'los');
          for (let i = 0; i < 300 && (l['vor-bb'].att || l['vor-stb'].att || l['vor-bb'].wet || l['vor-stb'].wet); i++) await warte(0.05);
          m.command('heckanker', 'los');
          for (let i = 0; i < 600 && (l.heckanker.att || l.heckanker.busy); i++) await warte(0.05);
          Object.assign(H.sim, { y: H.sim.y + 4 * L, u: 0, v: 0, r: 0 });
          for (let i = 0; i < 200 && !document.querySelector('.bw-kopf'); i++) await warte(0.05);
          H.test.warp = 1;
          return { start, frei: !m.anyFast(), bewertet: !!document.querySelector('.bw-kopf') };
        });
        ok(b.start.bb === 'haken' && b.start.stb === 'haken' && b.start.slip && b.start.heck && b.start.bug < 1.2 && b.frei && b.bewertet, `Vom Fels ablegen: Startlage und bis zur Bewertung (${JSON.stringify(b)})`);
        // dasselbe an den Felsstellen von Käringön und Roparen (echte Häfen, Fels nur an dieser Stelle)
        for (const ort of ['karingon', 'roparen']) {
        await page.goto(`${base}hafenkino/?boot=hr352&hafen=${ort}&belegung=leer`, { waitUntil: 'load' });
        await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 90000, polling: 300 });
        const k = await page.evaluate(async () => {
          const H = (window as any).__hafen, m = H.mooring, warte = (s: number) => new Promise((f) => setTimeout(f, s * 1000)), los = document.querySelector('#startdock .los') as HTMLElement;
          if (los.offsetParent) los.click();
          H.st.antrieb = 'motor'; H.st.windKn = 3; H.setTask('fels'); H.setPaused(false); await warte(0.5);
          const z = m.h.tasks.fels.zone, L = H.st.boat.hull.loa, c = Math.cos(z.psi), s = Math.sin(z.psi);
          Object.assign(H.sim, { x: z.x - c * 1.6 * L, y: z.y - s * 1.6 * L, psi: z.psi, u: 0.5, v: 0, r: 0 }); await warte(0.2);
          m.command('heckanker', 'fest'); H.test.warp = 4;
          for (let i = 0; i < 2000 && m.nearestLand(...m.toWorld(L / 2, 0)).d > 0.8; i++) { Object.assign(H.sim, { x: H.sim.x + c * 0.05, y: H.sim.y + s * 0.05, u: 0, v: 0, r: 0 }); await new Promise(requestAnimationFrame); }
          const p = { x: H.sim.x, y: H.sim.y }; m.belay('heckanker'); m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest');
          for (let i = 0; i < 300 && !(m.lines['vor-bb'].att && m.lines['vor-stb'].att); i++) { Object.assign(H.sim, { ...p, u: 0, v: 0, r: 0 }); await warte(0.05); }
          H.test.warp = 1;
          return { haken: [m.lines['vor-bb'].anchor?.kind, m.lines['vor-stb'].anchor?.kind], verfuegbar: m.h.available.includes('fels') };
        });
        ok(k.verfuegbar && k.haken[0] === 'haken' && k.haken[1] === 'haken', `${ort}: Vorleinen an Schärenhaken an der Felsstelle (${JSON.stringify(k)})`);
        }
      }
      ok(!errors.length, `Heckanker ${probe}: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenHaeuser() {
    // Stufe „hoch“: Die Umgebungsverdeckung darf den Himmel über landestypischen Häusern nicht verdunkeln (Shaderprogramm mit falscher Seite, 2026-12-28). In Hoorn trat es auf
    {
      const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width: 600, height: 400 });
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'hoch'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=hoorn&zeit=tag`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.stage.scene.getObjectByName('haeuser') && !document.getElementById('laden'), { timeout: 40000 });
      const himmel = await page.evaluate(async () => {
        const st = (window as any).__hafen.stage, r = st.renderer, z = r.render.bind(r), c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 60; c.height = 40;
        r.render = (s: unknown, k: any) => { if (k === st.camera) { k.position.set(0, 12, 120); k.lookAt(-60, 16, -60); k.updateMatrixWorld(); } z(s, k); };
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        st.composer.render(); x.drawImage(r.domElement, 0, 0, 60, 40);
        const d = x.getImageData(0, 0, 60, 5).data; let q = 0; for (let i = 1; i < d.length; i += 4) q += d[i]; return q / (d.length / 4);
      });
      ok(himmel > 150, `Hoorn, Stufe „hoch“: Himmel am Tag hell (${himmel.toFixed(0)})`);
      await page.close();
    }
    // Landestypische Häuser (ADR 0029): je Land ein Hafen ohne Shaderfehler; 3DBAG mit Quellenangabe; lassen sich die gemessenen Formen nicht laden, stehen dort Umrisse
    await Promise.all(([['aeroeskoebing', false, 'umriss'], ['losinj', false, 'umriss'], ['vlieland', true, 'gemessen'], ['vlieland', true, 'ersatz']] as const).map(async ([hafen, quelle, weg]) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 900, height: 600 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      if (weg === 'ersatz') { await page.setRequestInterception(true); page.on('request', (q) => { if (q.url().includes('/hafen/haeuser/')) void q.abort(); else void q.continue(); }); }
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'normal'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.stage.scene.getObjectByName('haeuser'), { timeout: 40000 }).catch(() => {});
      const r = await page.evaluate(async () => {
        (document.querySelector('#startdock .los') as HTMLButtonElement).click();
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
        const g = (window as any).__hafen.stage.scene.getObjectByName('haeuser'), q = document.querySelector('#quelle') as HTMLElement;
        return { zeilen: (window as any).__hafen.mooring.h.hauszeilen?.length ?? 0, netze: g?.children.length ?? 0, ecken: (g?.children ?? []).map((m: any) => m.geometry.getAttribute('position').count), quelle: q.innerText };
      });
      // Häuserzeilen, Häuserblocks und einzelne große Bauten sind ein eigenes, drittes Netz; das darf klein sein
      ok(r.netze === (r.zeilen ? 3 : 2) && r.ecken.filter((n: number) => n > 500).length >= 2, `${hafen} (${weg}): Wände und Dächer in zwei Netzen, Häuserzeilen in einem dritten (${JSON.stringify(r)})`);
      ok(/3DBAG.*CC BY 4\.0/.test(r.quelle) === quelle && /nicht zur Navigation/.test(r.quelle), `${hafen} (${weg}): Quellen (${r.quelle})`);
      ok(!errors.length, `${hafen} (${weg}): keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenNachtLektion() {
    // Vorführung „Einlaufen bei Nacht“ im Zeitraffer bis zum Ende: dunkel, Lampe findet den Dalben, danach wieder Tag
    const page = await browser.newPage();
    await page.setViewport({ width: 900, height: 600 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); localStorage.setItem('hafen.vorfuehrung.halt', 'aus'); });
    await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
    const r = await page.evaluate(async () => {
      (document.querySelector('#startdock .los') as HTMLButtonElement).click();
      const H = (window as any).__hafen;
      H.lesson('einlaufen-nacht', true); H.setPaused(false);
      const nacht = H.stage.nacht;
      ([...document.querySelectorAll('.lesson-head button')].find((b) => b.textContent === '4×') as HTMLButtonElement).click();
      const ende = performance.now() + 110000;
      let karte = '', lampe = false;
      while (performance.now() < ende) {
        await new Promise(requestAnimationFrame);
        lampe ||= H.lampe.an;
        karte = document.querySelector('#lesson')?.textContent ?? '';
        const opt = [...document.querySelectorAll('#lesson .askopt:not([disabled])')] as HTMLButtonElement[];
        if (opt.length) opt[opt.findIndex((b) => /kurz ausgehen|80 m|Kaikante/.test(b.textContent!))].click();
        if (karte.includes('Fertig') || document.querySelector('#lesson > .fail')) break;
      }
      const link = !!document.querySelector('a[href$="#lektion-einlaufen-nacht"]');
      ([...document.querySelectorAll('#lesson .lesson-head button')].at(-1) as HTMLButtonElement).click();
      await new Promise(requestAnimationFrame);
      return { nacht, lampe, link, karte: karte.slice(-700), danach: H.stage.nacht, schritt: H.ls.step };
    });
    ok(r.nacht && r.lampe, `dunkel, die Lampe wird benutzt (${JSON.stringify(r)})`);
    ok(r.karte.includes('Fertig') && !/noch \d+ m weg|zu schnell/.test(r.karte), `Vorführung bis zum Ende (${r.karte})`);
    ok(r.link && !r.danach, 'Erklärung verlinkt, danach wieder Tag');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenGross() {
    // Rovinj, Mali Lošinj, Oudeschild, Vlieland, Terschelling, Enkhuizen, Medemblik (Stadthafen und Marina) Lemmer und Stavoren bei Tag und Nacht: volle Marina als Bootsfeld (sonst lädt die Seite über 30 s), Seezeichen und Feuerträger, Liegeplatz in der Marina
    const haefen = [{ id: 'rovinj', name: 'Rovinj', tonnen: 6, feuer: 7, ort: [130, -395] }, { id: 'losinj', name: 'Mali Lošinj', tonnen: 0, feuer: 7, ort: [315, -500] }, { id: 'oudeschild', name: 'Oudeschild', tonnen: 11, feuer: 4, ort: [205, 335] }, { id: 'vlieland', name: 'Vlieland', tonnen: 26, feuer: 11, ort: [40, 138] }, { id: 'terschelling', name: 'Terschelling', tonnen: 23, feuer: 13, ort: [325, 745] }, { id: 'enkhuizen', name: 'Enkhuizen', tonnen: 24, feuer: 15, ort: [83, 245] }, { id: 'medemblik', name: 'Medemblik (Stadthafen)', tonnen: 13, feuer: 6, ort: [-110, -140] }, { id: 'medemblik-marina', name: 'Medemblik (Marina)', tonnen: 13, feuer: 6, ort: [430, -290] }, { id: 'lemmer', name: 'Lemmer', tonnen: 13, feuer: 4, ort: [140, -430] }, { id: 'stavoren', name: 'Stavoren', tonnen: 14, feuer: 5, ort: [250, -640] }, { id: 'cadzand', name: 'Cadzand-Bad', tonnen: 7, feuer: 3, traeger: 0, ort: [250, -60] }, { id: 'cuxhaven', name: 'Cuxhaven', tonnen: 2, feuer: 9, ort: [-60, 60] }, { id: 'borkum', name: 'Borkum', tonnen: 4, feuer: 6, ort: [30, 100] }, { id: 'helgoland', name: 'Helgoland', tonnen: 25, feuer: 14, ort: [60, 130] }];
    for (const hafen of haefen) await Promise.all((['einfach', 'normal'] as const).map(async (stufe) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1000, height: 640 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=so349&hafen=${hafen.id}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const r = await page.evaluate(async ([bx, by]) => {
        const H = (window as any).__hafen, bilder = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
        const info = H.stage.renderer.info; info.autoReset = false;
        const aufrufe = async () => { await bilder(2); info.reset(); await bilder(4); return Math.round(info.render.calls / 4); };
        const zeichen = () => { let tonnen = 0, traeger = 0; H.stage.scene.traverseVisible((o: any) => { if (o.name === 'seezeichen') tonnen++; if (o.name === 'feuertraeger') traeger = o.children.length; }); return [tonnen, traeger].join('/'); };
        const start = await aufrufe();
        H.nacht(false); await bilder(3); const tags = zeichen();
        H.nacht(true); await bilder(3); const nachts = zeichen(), feuer = H.lichter.feuer.length; H.nacht(false);
        H.setTask('box'); H.sim.x = bx; H.sim.y = by; await bilder(60);
        const plan = H.mooring.h.feuer ?? [];
        return { start, marina: await aufrufe(), feuer, eigene: plan.filter((f: any) => !f.fern).length, alle: plan.length, tags, nachts };
      }, hafen.ort);
      // traeger: 0, wo alle Feuer auf Baken und Tonnen sitzen (Cadzand)
      ok(r.tags === r.nachts && new RegExp(`^${hafen.tonnen}/${(hafen as { traeger?: number }).traeger ?? '[1-9]'}`).test(r.tags), `${hafen.name} ${stufe}: Seezeichen/Feuerträger bei Tag ${r.tags}, bei Nacht ${r.nachts}`);
      ok(r.eigene === hafen.feuer && r.feuer === r.alle, `${hafen.name} ${stufe}: ${hafen.feuer} eigene Feuer (${r.eigene}), alle ${r.alle} mit denen der Umgebung leuchten (${r.feuer})`);
      ok(r.start < 2500 && r.marina < 4000, `${hafen.name} ${stufe}: Zeichenaufrufe je Bild ${r.start} am Start, ${r.marina} in der Marina`);
      ok(!errors.length, `${hafen.name} ${stufe}: keine Fehler ${errors.slice(0, 2).join(' | ')}`);
      await page.close();
    }));
  },
  async hafenBootsfeld() {
    // Auf dem Weg an den Kai von Faaborg werden Boote ausgearbeitet, ohne dass unterwegs neue Netze entstehen (sonst hakt es, ADR 0040)
    for (const stufe of ['einfach', 'hoch'] as const) {
      const page = await browser.newPage();
      await page.setViewport({ width: 900, height: 600 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); localStorage.setItem('hafen.verkehr', 'aus'); }, stufe); // keine vorbeifahrenden Schiffe: Sie kommen zufällig ins Bild und bringen eigene Netze mit
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=faaborg-stadt`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring && !document.getElementById('laden'), { timeout: 45000 });
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, f = H.harborView.feld, info = H.stage.renderer.info, bild = () => new Promise(requestAnimationFrame);
        H.stage.scene.remove(H.zuschauer.group); // Hinnerk und Fiete mit Bank geraten je nach Zufall ins Bild, allein 34 Netze
        H.stage.onRawFrame.splice(0); // ohne Grafikkarte schaltete die Stufe sonst zurück
        (document.querySelector('#startdock .los') as HTMLButtonElement).click(); H.setPaused(false);
        for (let i = 0; i < 90 && f.zahl.offen; i++) await bild();
        const weg = [[250, -200], [258, -155], [286, -98], [316, -58]], hin = async (n: number) => { let mitte = 0, voll = 0; for (let i = 0; i < n; i++) { const t = (i / n) * 3, k = Math.floor(t), [ax, ay] = weg[k], [bx, by] = weg[k + 1]; Object.assign(H.sim, { x: ax + (bx - ax) * (t - k), y: ay + (by - ay) * (t - k), psi: Math.atan2(by - ay, bx - ax), u: 0, v: 0, r: 0 }); await bild(); mitte = Math.max(mitte, f.zahl.mitte); voll = Math.max(voll, f.zahl.voll); } return { mitte, voll }; };
        await hin(1);
        const form = new Set(f.typen.map((t: any) => t.mitte?.geometry)), vorher = info.memory.geometries, z = await hin(45);
        return { offen: f.zahl.offen, typen: form.size, gleich: f.typen.every((t: any) => t.mitte && form.has(t.mitte.geometry)), neu: info.memory.geometries - vorher, ...z };
      });
      ok(!r.offen && r.gleich, `${stufe}: alle ${r.typen} Muster stehen vor der Fahrt`);
      ok(r.mitte > 5 && (stufe === 'einfach' ? r.voll === 0 && r.mitte <= 16 : r.voll > 0 && r.voll <= 5), `${stufe}: bis zu ${r.mitte} Boote in der Mittelform, ${r.voll} voll`);
      // ein paar Netze kommen aus anderen Gründen dazu (Häuser und Pfähle, die ins Bild rücken); ein volles Boot allein hätte rund 20
      ok(r.neu < 40, `${stufe}: ${r.neu} neue Netze unterwegs`);
      ok(!errors.length, `${stufe}: keine Fehler ${errors.slice(0, 2).join(' | ')}`);
      await page.close();
    }
  },
  async hafenNeue() {
    await neueHaefen(0);
  },
  async hafenNeue2() {
    await neueHaefen(1);
  },
  async hafenPula() {
    // Pula bei Tag und Nacht: große Marina aus einfachen und ausgearbeiteten Booten, Flaggen, Wahrzeichen, Stadtlichter, Muringplatz
    await Promise.all((['einfach', 'normal'] as const).map(async (stufe) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: 1000, height: 640 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      page.on('console', (m) => { if (/THREE\.WebGLProgram|shader error/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.evaluateOnNewDocument((q) => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', q); }, stufe);
      await page.goto(`${base}hafenkino/?boot=so349&hafen=pula`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, bilder = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
        const info = H.stage.renderer.info; info.autoReset = false;
        const aufrufe = async () => { await bilder(2); info.reset(); await bilder(4); return Math.round(info.render.calls / 4); };
        const ort = document.querySelector('[data-fenster=ort]')!.textContent!, quelle = document.querySelector('#startdock .sd-quellen')!.textContent!;
        const start = await aufrufe();
        // bei Tag zu sehen: Tonnen, Baken und die Träger der Leuchtfeuer
        const zeichen = () => { let tonnen = 0, traeger = 0; H.stage.scene.traverseVisible((o: any) => { if (o.name === 'seezeichen') tonnen++; if (o.name === 'feuertraeger') traeger = o.children.length; }); return [tonnen, traeger].join('/'); };
        H.nacht(false); await bilder(3); const tags = zeichen();
        H.nacht(true); await bilder(3); const nachts = zeichen();
        const feuer = H.lichter.feuer.length; H.nacht(false);
        H.setTask('box');
        H.sim.x = 590; H.sim.y = -150; await bilder(60);
        return { ort: ort === 'Pula', quelle: /OpenStreetMap/.test(quelle) && /geschätzt/.test(quelle) && /nicht zur Navigation/.test(quelle), start, marina: await aufrufe(), feuer, eigene: (H.mooring.h.feuer ?? []).filter((f: any) => !f.fern).length, alle: H.mooring.h.feuer.length, tags, nachts };
      });
      ok(r.ort && r.quelle, `Pula ${stufe}: Name in der Leiste, Quellen und Geschätztes genannt`);
      ok(r.tags === '6/7' && r.nachts === r.tags, `Pula ${stufe}: Seezeichen/Feuerträger bei Tag ${r.tags}, bei Nacht ${r.nachts}`);
      ok(r.eigene === 9 && r.feuer === r.alle, `Pula ${stufe}: 9 eigene Feuer (${r.eigene}), alle ${r.alle} mit denen der Umgebung leuchten (${r.feuer})`);
      ok(r.start < 2500 && r.marina < 4000, `Pula ${stufe}: Zeichenaufrufe je Bild ${r.start} am Start, ${r.marina} in der Marina`);
      // Zeitraffer: viermal so schnell, aus an der Untiefe, in der Marina und bei „Neu starten“
      const z = await page.evaluate(async () => {
        const H = (window as any).__hafen, knopf = document.querySelector('#rafferbtn') as HTMLButtonElement;
        const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));
        H.setTask('frei'); (document.querySelector('#startdock .los') as HTMLElement).click(); await warte(600);
        const tempo = async () => { const a = performance.now(), b = H.zeit; await warte(1500); return (H.zeit - b) / ((performance.now() - a) / 1000); };
        H.sim.x = -400; H.sim.y = 130;
        const eins = await tempo(); knopf.click(); await warte(50);
        const an = H.raffer, vier = await tempo();
        H.sim.x = 355; H.sim.y = -35; await warte(500); const flach = H.raffer;
        H.sim.x = -400; H.sim.y = 130; knopf.click(); await warte(50); const wieder = H.raffer;
        H.sim.x = 600; H.sim.y = -165; await warte(500); const eng = H.raffer;
        knopf.click(); const gesperrt = !H.raffer;
        return { sichtbar: knopf.offsetWidth > 0, eins, vier, an, flach, wieder, eng, gesperrt };
      });
      ok(z.sichtbar && z.an && z.vier / z.eins > 3 && z.vier / z.eins < 5, `Pula ${stufe}: Zeitraffer an, ${(z.vier / z.eins).toFixed(1)}-mal so schnell`);
      ok(!z.flach && z.wieder && !z.eng && z.gesperrt, `Pula ${stufe}: Zeitraffer aus an der Untiefe (${!z.flach}) und in der Marina (${!z.eng}), dort gesperrt (${z.gesperrt})`);
      if (stufe === 'einfach') {
        await page.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true });
        await page.goto(`${base}hafenkino/?boot=so349&hafen=pula`, { waitUntil: 'load' });
        await page.waitForFunction(() => (window as any).__hafen?.mooring);
        await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click());
        await new Promise((r) => setTimeout(r, 1500));
        ok(await page.evaluate(() => (document.querySelector('#rafferbtn') as HTMLElement).offsetWidth > 0), 'Pula Smartphone 360 px: Zeitraffer-Knopf zu sehen');
        const ueber = await page.evaluate(() => [...document.querySelectorAll('#topbar button, #topbar a')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.right > innerWidth + 1 || q.left < -1); }).map((e) => e.id || e.textContent));
        ok(!ueber.length, `Pula Smartphone 360 px: Kopfleiste ganz im Bild ${ueber.join(', ')}`);
      }
      ok(!errors.length, `Pula ${stufe}: keine Fehler ${errors.slice(0, 2).join(' | ')}`);
      await page.close();
    }));
  },
  async hafenPlan() {
    // Hafenplan: Taste 4 und Knopf öffnen ihn, Esc schließt; das eigene Boot (rot) fährt mit; Smartphone über die ganze Breite
    await Promise.all(([['Maus', 1280, 800, 'marstal'], ['Finger', 390, 844, 'uebung']] as const).map(async ([art, w, h, hafen]) => {
      const finger = art === 'Finger', page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: w, height: h, isMobile: finger, hasTouch: finger });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=${hafen}`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      await page.evaluate(() => (document.querySelector('#startdock .los') as HTMLElement).click());
      await page.waitForFunction(() => !document.body.classList.contains('einstellen'), { timeout: 20000 });
      const zu = () => page.evaluate(() => (document.querySelector('#hafenplan') as HTMLElement).hidden);
      ok(await zu(), `${art}: Plan anfangs zu`);
      // Feststelltaste unter Windows: dieselbe Taste meldet „$“ statt „4“
      const mitFeststell = async () => { await page.evaluate(() => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { key: '$', code: 'Digit4', bubbles: true })); }); return zu(); };
      ok(!(await mitFeststell()) && await mitFeststell(), 'Taste 4 öffnet und schließt den Plan auch mit Feststelltaste');
      await page.keyboard.press('4');
      await new Promise((r) => setTimeout(r, 300));
      const rot = () => page.evaluate(() => {
        const c = document.querySelector('#hafenplan canvas') as HTMLCanvasElement, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0, sx = 0, sy = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] < 90 && d[i + 2] > 70 && d[i + 2] < 120) { n++; sx += (i / 4) % c.width; sy += Math.floor(i / 4 / c.width); }
        const r = document.querySelector('#hafenplan')!.getBoundingClientRect();
        return { n, x: sx / n, y: sy / n, w: c.width, breite: r.width, rechts: innerWidth - r.right };
      });
      const a = await rot();
      ok(!(await zu()) && a.w > 150 && a.n > 10, `${art}: Taste 4 öffnet den Plan, eigenes Boot zu sehen (${a.n} Punkte, ${a.w} px breit)`);
      if (finger) ok(a.breite > w - 20, `${art}: Plan über die ganze Breite (${Math.round(a.breite)} px)`);
      await page.evaluate(() => { const H = (window as any).__hafen; H.setPaused(true); H.sim.x += 25; });
      await new Promise((r) => setTimeout(r, 300));
      const b = await rot();
      ok(b.x - a.x > 3 && Math.abs(b.y - a.y) < 2, `${art}: Boot fährt im Plan mit nach Osten (${(b.x - a.x).toFixed(1)} px)`);
      await page.screenshot({ path: `${OUT}/hafenplan-${art.toLowerCase()}.png` });
      // Vergrößern: Der Ausschnitt folgt dem Boot, nach dem Ziehen bleibt er liegen, ⌖ holt das Boot zurück
      if (!finger) {
        const knopf = (n: string) => page.evaluate((t) => ([...document.querySelectorAll('#hafenplan .hp-kopf button')].find((q) => q.textContent === t) as HTMLElement).click(), n);
        const lose = () => page.evaluate(() => !([...document.querySelectorAll('#hafenplan .hp-kopf button')].find((q) => q.textContent === '⌖') as HTMLElement).hidden);
        const warte = () => new Promise((r) => setTimeout(r, 300));
        for (let i = 0; i < 3; i++) await knopf('+');
        await warte();
        const v0 = await rot();
        await page.evaluate(() => { (window as any).__hafen.sim.x += 5; }); await warte();
        const v1 = await rot();
        ok(v0.n > 10 && v1.x - v0.x > 2 * (b.x - a.x) / 5, `${art}: vergrößert bewegt sich das Boot weiter (${(v1.x - v0.x).toFixed(1)} px je 5 m statt ${((b.x - a.x) / 5).toFixed(1)})`);
        const k = (await (await page.$('#hafenplan canvas'))!.boundingBox())!;
        await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2); await page.mouse.down(); await page.mouse.move(k.x + k.width / 2 - 60, k.y + k.height / 2, { steps: 4 }); await page.mouse.up(); await warte();
        ok(await lose(), `${art}: Karte lässt sich verschieben`);
        await knopf('⌖'); await warte();
        ok(!(await lose()) && (await rot()).n > 10, `${art}: ⌖ zeigt wieder das Boot`);
        for (let i = 0; i < 4; i++) await knopf('−');
        await page.mouse.wheel({ deltaY: -100 }); await warte();
        ok(await lose(), `${art}: Mausrad vergrößert unter dem Zeiger`);
      }
      await page.keyboard.press('Escape');
      ok(await zu(), `${art}: Esc schließt den Plan`);
      if (!finger) {
        await page.click('#planbtn');
        ok(!(await zu()), `${art}: Knopf 🗺 Plan öffnet ihn`);
        await page.keyboard.press('4');
        ok(await zu(), `${art}: Taste 4 schließt ihn wieder`);
      }
      ok(!errors.length, `${art}: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }));
  },
  async hafenLampe() {
    // Handlampe: nur nachts, Maus und Antippen treffen den angezeigten Dalben, er wird sichtbar heller
    await Promise.all(([['Maus', 1200, 760], ['Finger', 390, 844]] as const).map(async ([art, w, h]) => {
      const finger = art === 'Finger', page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: w, height: h, isMobile: finger, hasTouch: finger });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const tags = await page.evaluate(() => {
        const H = (window as any).__hafen;
        (document.querySelector('#startdock .los') as HTMLElement).click();
        const weg = (document.querySelector('#lampbtn') as HTMLElement).hidden;
        // einzelner Dalben im Westbecken, eigenes Boot 20 m davor, Kamera fest
        H.nacht(true); H.sim.x = -60; H.sim.y = -32; H.sim.psi = 0; H.sim.u = 0; H.st.cam = 'frei'; H.setPaused(true);
        const c = H.stage.controls; c.enableDamping = false;
        return weg;
      });
      // erst wenn die Startleiste weggeflogen und die Blende zur Nacht vorbei ist: Sonst liegt noch Abendlicht über dem Dalben
      await page.waitForFunction(() => !document.body.classList.contains('leiste-fliegt') && getComputedStyle(document.querySelector('#startdock')!).display === 'none' && !document.querySelector('#tagblende.an'), { timeout: 20000 });
      await new Promise((r) => setTimeout(r, 700));
      const ort = await page.evaluate(async () => {
        const H = (window as any).__hafen, c = H.stage.controls, V = c.target.constructor;
        c.target.set(-38, 1, 32); H.stage.camera.position.set(-52, 9, 44); c.update();
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        const r = H.stage.renderer.domElement.getBoundingClientRect(), p = new V(-38, 2, 32).project(H.stage.camera);
        return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height] as [number, number];
      });
      const hell = async () => {
        const bild = await page.screenshot({ encoding: 'base64', clip: { x: ort[0] - 2, y: ort[1] - 4, width: 4, height: 8 } });
        return page.evaluate(async (b) => {
          const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
          const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
          const x = c.getContext('2d')!; x.drawImage(i, 0, 0);
          const d = x.getImageData(0, 0, i.width, i.height).data; let s = 0;
          for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2];
          return s / (d.length / 4) / 3;
        }, bild as string);
      };
      const dunkel = await hell();
      await page.evaluate(() => (document.querySelector('#lampbtn') as HTMLElement).click());
      if (finger) await page.touchscreen.tap(...ort); else await page.mouse.move(...ort);
      await new Promise((r) => setTimeout(r, 1500));
      const an = await hell();
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, l = H.lampe.licht, V = l.position.constructor;
        const fehler = () => l.target.position.clone().sub(l.position).angleTo(new V(-38, 1.5, 32).sub(l.position)) * 57.3;
        const vorher = fehler();
        H.sim.y = -26; await new Promise((f) => setTimeout(f, 1200)); // Boot versetzt: Licht bleibt am Ziel
        const nachher = fehler(), knopf = document.querySelector('#lampbtn') as HTMLElement, text = knopf.textContent;
        H.lesson('verholen'); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        return { vorher, nachher, text, lektion: knopf.hidden, aus: !H.lampe.an };
      });
      const txt = JSON.stringify({ tags, dunkel, an, ...r });
      ok(tags && r.lektion && r.aus, `${art}: Lampe nur bei Nacht (${txt})`);
      // angetippt bleibt das Licht am Dalben; mit der Maus folgt es dem Zeiger, und die Kamera wandert mit dem Boot
      ok(r.vorher < 5 && (!finger || r.nachher < 5), `${art}: Licht trifft den Dalben${finger ? ' und bleibt darauf' : ''} (${txt})`);
      ok(an > 40 && an > 2.5 * dunkel, `${art}: Dalben wird sichtbar (${dunkel.toFixed(0)} → ${an.toFixed(0)} von 255)`);
      ok(!errors.length, `${art}: keine Fehler (${errors.join('; ')})`);
      console.log(`  ${art}: Dalben ${dunkel.toFixed(0)} → ${an.toFixed(0)}, daneben ${r.vorher.toFixed(1)}° / ${r.nachher.toFixed(1)}°`);
      await page.close();
    }));
  },
  async hafenFreieWellen() {
    // Seegang und Schwell über die Startleiste im freien Fahren: wirken, gelten nicht in Lektionen und nur im Übungshafen
    await Promise.all(([[1200, 800], [390, 844], [844, 390]] as const).map(async ([w, h]) => {
      const page = await (await browser.createBrowserContext()).newPage();
      await page.setViewport({ width: w, height: h });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); });
      await page.goto(`${base}hafenkino/?boot=hr352&hafen=uebung`, { waitUntil: 'load' });
      await page.waitForFunction(() => (window as any).__hafen?.mooring);
      const r = await page.evaluate(async () => {
        const H = (window as any).__hafen, q = (s: string) => document.querySelector(s) as HTMLElement;
        q('[data-fenster=wind]').click();
        const feld = q('#sd-fenster').getBoundingClientRect(), passt = feld.top >= 0 && feld.left >= 0 && feld.right <= innerWidth && feld.height > 80;
        const see0 = (H.leiste.teile.see as HTMLElement).querySelector('select')!; see0.value = '0.9'; see0.dispatchEvent(new Event('change'));
        const verkehr = /Motorboot/.test(q('#sd-fenster').textContent!);
        H.waehleHafen('marstal'); while (H.st.harbor !== 'marstal') await new Promise(requestAnimationFrame);
        const marstal = { felder: see0.disabled && see0.value === '0', wellen: H.wellen !== undefined };
        H.waehleHafen('uebung');
        (q('#startdock .los') as HTMLButtonElement).click();
        H.test.warp = 8;
        const hoehe = () => Math.max(...[0, 4, 8, 12, 16, 20].map((x) => Math.abs(H.wellen?.(x, -110, 0).h ?? 0)));
        const see = hoehe(), ende = performance.now() + 40000; let boot = 0, ok = true;
        H.sim.x = 28; H.sim.y = 24; H.sim.u = 0; H.sim.psi = 0; H.st.windKn = 0; H.toggleSail?.('main');
        while (performance.now() < ende && H.zeit < 100) { await new Promise(requestAnimationFrame); boot = Math.max(boot, Math.abs(H.wellen(28, 24, 0).h)); ok &&= Number.isFinite(H.sim.x + H.sim.y + H.sim.psi); }
        H.lesson('verholen');
        const lektion = H.wellen !== undefined;
        ([...document.querySelectorAll('#lesson .lesson-head button')].at(-1) as HTMLElement).click();
        return { passt, verkehr, marstal, see, boot, ok, lektion, danach: hoehe() };
      });
      const txt = JSON.stringify(r);
      ok(r.passt, `${w}px: Feld ganz im Bild (${txt})`);
      ok(!r.verkehr, `${w}px: „Verkehr im Hafen“ vorerst nicht wählbar`);
      ok(r.marstal.felder && !r.marstal.wellen, `${w}px: in Marstal nicht wählbar und keine Wellen`);
      ok(r.see > 0.1 && r.ok, `${w}px: See draußen (${txt})`);
      ok(!r.lektion && r.danach > 0.05, `${w}px: in der Lektion aus, danach wieder da (${txt})`);
      ok(!errors.length, `${w}px: keine Fehler (${errors.join('; ')})`);
      await page.close();
    }));
  },
  async hafenEinfahrtLektion() {
    // Vorführung der Lektion „Einfahrt bei Seegang“ im Zeitraffer bis zum Ende; danach ist der Seegang wieder weg
    const page = await browser.newPage();
    await page.setViewport({ width: 900, height: 600 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument(() => { (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach'); localStorage.setItem('hafen.vorfuehrung.halt', 'aus'); });
    await page.goto(`${base}hafenkino/?boot=hr352`, { waitUntil: 'networkidle0' });
    const r = await page.evaluate(async () => {
      (document.querySelector('#startdock .los') as HTMLButtonElement).click();
      const H = (window as any).__hafen;
      H.lesson('einfahrt-seegang', true); H.setPaused(false);
      const see = Math.max(...[0, 5, 10, 15].map((x) => Math.abs(H.wellen(x, -110, 0).h)));
      ([...document.querySelectorAll('.lesson-head button')].find((b) => b.textContent === '4×') as HTMLButtonElement).click();
      const texte = new Set<string>(), ende = performance.now() + 60000;
      const antworten: string[] = [];
      let karte = '';
      while (performance.now() < ende) {
        await new Promise(requestAnimationFrame);
        const t = document.querySelector('.steps li.now')?.textContent; if (t) texte.add(t);
        karte = document.querySelector('#lesson')?.textContent ?? '';
        // die Frage selbst beantworten, erst falsch, dann richtig: Das geht auch in der Vorführung
        const opt = [...document.querySelectorAll('#lesson .askopt')] as HTMLButtonElement[];
        if (opt.length && !antworten.length) { opt[1].click(); antworten.push(document.querySelector('#lesson .fail')?.textContent ?? ''); (document.querySelectorAll('#lesson .askopt')[0] as HTMLButtonElement).click(); antworten.push(document.querySelector('#lesson .outro')?.textContent ?? ''); }
        if (karte.includes('Fertig')) break;
      }
      const lauf = H.lessonApi.lauf as { gier: number; hub: number; kn: number }[], link = !!document.querySelector('a[href$="#lektion-einfahrt-seegang"]');
      ([...document.querySelectorAll('#lesson .lesson-head button')].at(-1) as HTMLButtonElement).click(); // ✕ beendet die Lektion
      return { see, antworten, texte: texte.size, lauf, link, karte: karte.slice(-900), weg: H.wellen === undefined };
    });
    ok(r.see > 0.05, `Seegang läuft mit der Lektion (${r.see.toFixed(2)} m)`);
    ok(r.karte.includes('Fertig') && !r.karte.includes('zu langsam'), `Vorführung bis zum Ende, kein Fahrthinweis mehr (${r.karte})`);
    ok(r.texte > 5, `der Schritt nennt laufende Werte (${r.texte} Texte)`);
    ok(r.lauf[2]?.hub < r.lauf[1]?.hub, `hinter der Mole flachere Wellen (${JSON.stringify(r.lauf)})`);
    ok(r.antworten[0]?.startsWith('✗') && r.antworten[1]?.startsWith('✓'), `Antworten in der Vorführung wirken (${r.antworten.map((x) => x.slice(0, 30)).join(' | ')})`);
    ok(r.link, 'Link zur Kurzerklärung');
    ok(r.weg, 'danach kein Seegang mehr');
    ok(!errors.length, `keine Fehler (${errors.join('; ')})`);
    await page.close();
  },
  async hafenSteuerstand() {
    for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
      const page = await browser.newPage();
      const mobile = w < 900;
      await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      await page.evaluateOnNewDocument("globalThis.__name = (f) => f; localStorage.setItem('hafen.segelzeit', 'aus');"); // Segel ohne Wartezeit, die prüft hafenReffen
      await page.goto(`${base}hafenkino/?boot=auguste`, { waitUntil: 'networkidle0' });
      // Wind ist beim Öffnen ausgelost – hier fest aus West, damit die Segel immer gleich stehen
      await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLButtonElement).click(); const H = (window as any).__hafen; H.st.windFromDeg = 270; H.restart(); });
      await sleep(1500);
      const raus = () => page.evaluate(() => [...document.querySelectorAll('#helm > .panel')].flatMap((p) => { const a = p.getBoundingClientRect(); return [...p.querySelectorAll('button:not(.dk-punkt), .gas, .rud, .segelbild')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < a.left || q.right > a.right || q.top < a.top || q.bottom > a.bottom || a.left < 0 || a.right > innerWidth || a.bottom > innerHeight); }).map((e) => e.className + e.textContent); }));
      ok(!(await raus()).length, `${w}px: alles im Rahmen (${(await raus()).join(', ')})`);
      const box = (sel: string) => page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
      const stand = () => page.evaluate(() => { const H = (window as any).__hafen; return { gas: H.input.throttle, ruder: H.input.rudder, sheet: { ...H.st.sheet }, up: { ...H.st.up } }; });
      const ziehe = async (x0: number, y0: number, x1: number, y1: number) => { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); };
      const g = await box('.gas'), gx = g.x + g.w / 2, gm = g.y + g.h / 2;
      await ziehe(gx, gm, gx, g.y + g.h * 0.2);
      ok((await stand()).gas > 0.4, `${w}px: Gashebel nach oben = voraus`);
      await ziehe(gx, g.y + g.h * 0.2, gx, g.y + g.h * 0.8);
      ok((await stand()).gas < -0.4, `${w}px: Gashebel nach unten = zurück`);
      await page.click('#helm .neutral');
      ok((await stand()).gas === 0, `${w}px: N stellt auf Neutral`);
      // Rad nach Stb → Bug nach Stb (Ruderlage negativ), Pinne nach Stb → Bug nach Bb
      const rad = async () => { const r = await box('.rud'); await ziehe(r.x + r.w / 2, r.y + r.h / 2, r.x + r.w / 2 + r.w * 0.3, r.y + r.h / 2); return (await stand()).ruder; };
      ok(await rad() < -0.1, `${w}px: Rad nach rechts dreht den Bug nach Stb`);
      await page.click('#helm .mid');
      ok(Math.abs((await stand()).ruder) < 1e-6, `${w}px: mittschiffs`);
// Rad oder Pinne kommt vom Boot
      await page.evaluate(() => (window as any).__hafen.setBoat('contessa32')); await sleep(600);
      ok(await page.evaluate(() => !!document.querySelector('.rud-pinne') && !document.querySelector('.rud-rad')), `${w}px: Pinne statt Rad`);
      ok(await rad() > 0.1, `${w}px: Pinne nach rechts dreht den Bug nach Bb`);
      await page.evaluate(() => (window as any).__hafen.setBoat('auguste')); await sleep(1000);
      // Schot: wählen, fieren (gedrückt halten), zurück an die Crew
      const knopf = async (text: string) => { const q = await page.evaluate((t) => { const b = [...document.querySelectorAll('#helm button')].find((e) => e.textContent === t)!.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, text); return q as [number, number]; };
      await page.click('.sailrow:last-child');
      await page.mouse.move(...await knopf('fieren')); await page.mouse.down(); await sleep(500); await page.mouse.up();
      let s = await stand();
      ok(s.sheet.head !== null && s.sheet.main === null, `${w}px: fieren wirkt auf die gewählte Fock`);
      const vor = s.sheet.head; await sleep(300);
      ok((await stand()).sheet.head === vor, `${w}px: nach dem Loslassen bleibt die Schot stehen`);
      await page.mouse.click(...await knopf('auto'));
      ok((await stand()).sheet.head === null, `${w}px: auto gibt die Schot zurück`);
      await page.mouse.click(...await knopf('bergen'));
      ok(!(await stand()).up.head, `${w}px: bergen rollt die Fock ein`);
      // Bild von oben: Großbaum ziehen (Maus), mit dem Finger nur wählen
      const enden = () => page.evaluate(() => { const svg = document.querySelector('.segelbild') as SVGSVGElement, p = svg.querySelector('.sb-segel.on') as SVGPathElement; const e = p.getPointAtLength(p.getTotalLength()), m = svg.getScreenCTM()!; const q = new DOMPoint(e.x, e.y).matrixTransform(m); return [q.x, q.y] as [number, number]; });
      // Fock back: einmal tippen hält sie, noch einmal lässt sie über – auch bei gewähltem Groß und ohne Gedrückthalten
      const fock = () => page.evaluate(() => { const b = document.querySelector('.backbtn') as HTMLElement; return { text: b.innerText, an: b.getAttribute('aria-pressed'), da: b.offsetWidth > 0, passt: b.scrollWidth <= b.clientWidth, hold: !!(window as any).__hafen.sim.jibHold }; });
      await sleep(400);
      ok(!(await fock()).da, `${w}px: eingerollt gibt es kein „Fock back“`);
      await page.mouse.click(...await knopf('setzen')); await sleep(400);
      await page.click('.sailrow:first-child'); await sleep(200);
      const tippe = () => (mobile ? page.tap('.backbtn') : page.click('.backbtn'));
      const f0 = await fock();
      await tippe(); await sleep(500);
      const f1 = await fock();
      await tippe(); await sleep(500);
      const f2 = await fock();
      ok(f0.da && f0.passt && f1.passt && f0.text.replace(/\s+/g, ' ') === 'Fock back' && !f0.hold && f1.text.replace(/\s+/g, ' ') === 'Fock über' && f1.an === 'true' && f1.hold && f2.text.replace(/\s+/g, ' ') === 'Fock back' && !f2.hold, `${w}px: Fock back und über je ein Tipp (${JSON.stringify([f0, f1, f2])})`);
      const e = await enden();
      if (mobile) { await page.touchscreen.tap(...e); ok((await stand()).sheet.main === null, `${w}px: Antippen im Bild verstellt nichts`); }
      else {
        await ziehe(e[0], e[1], e[0] + 12, e[1] - 22);
        s = await stand();
        ok(s.sheet.main !== null && s.sheet.main > 45, `${w}px: Groß im Bild gefiert (${s.sheet.main?.toFixed(0)}°)`);
      }
      // Motorboot: kein Segelrahmen
      await page.evaluate(() => (window as any).__hafen.setBoat('motorkreuzer34')); await sleep(600);
      ok(await page.evaluate(() => (document.querySelector('.hs-sail') as HTMLElement).hidden), `${w}px: Motorboot ohne Segelrahmen`);
      ok(!(await raus()).length, `${w}px: Motorboot im Rahmen`);
      ok(!errors.length, `${w}px: keine Fehler (${errors[0] ?? ''})`);
      await page.close();
    }
  },

  // Hafenkino, Ton: Zündfolge je Motor, keine Übersteuerung, Stummschalten; im Spiel ist der Motor zu hören und mit T alles still
  async hafenTon() {
    const page = await browser.newPage();
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "einfach");');
    // am Ausgang mithören
    await page.evaluateOnNewDocument(() => { const c = AudioNode.prototype.connect as any; (AudioNode.prototype as any).connect = function (z: any, ...r: any[]) { if (z === this.context.destination && this.context instanceof AudioContext) { const a = this.context.createAnalyser(); a.fftSize = 32768; c.call(this, a); (window as any).__ohr = a; } return c.call(this, z, ...r); }; });
    await page.goto(`${base}hafenkino/?boot=fellowship28`, { waitUntil: 'networkidle0' });
    // Klang ohne Lautsprecher durchrechnen: Schläge, Stummschalten, Spitzen
    const r = await page.evaluate(async (pfad) => {
      const K = await import(`${pfad}src/hafen/klangMotor.ts`), T = await import(`${pfad}src/hafen/sound.ts`), B = await import(`${pfad}src/model/boats.ts`);
      const schleifen = Object.entries<any>(K.MOTOREN).map(([name, m]) => { const d = K.motorSchleife(m, 0), s = d.length / K.RATE; let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); return { name, hz: (K.SPIELE * m.winkel.length) / s, soll: K.zuendfrequenz(m, m.drehzahl[0]), p }; });
      const spitze = async (an: boolean) => {
        const off = new OfflineAudioContext(1, 5 * 44100, 44100), echt = window.AudioContext; (window as any).AudioContext = function () { return off; };
        const ton = new T.HarborSound(an); ton.start(); (window as any).AudioContext = echt;
        const lage = () => ton.update({ boot: B.findBoat('schoner'), throttle: -1, engineOn: true, speed: 3, aws: 14, flog: 1, bow: 1, paused: false, schaben: { kn: 1.6, druck: 1, woran: 'kai' } });
        lage(); while (ton.arbeitet) await new Promise((f) => setTimeout(f, 20));
        for (let t = 0.1; t < 4.9; t += 0.1) void off.suspend(t).then(() => { lage(); if (Math.abs(off.currentTime - 3) < 0.05) { ton.krach('kai', 2); ton.bang(); } void off.resume(); });
        let p = 0; for (const v of (await off.startRendering()).getChannelData(0)) p = Math.max(p, Math.abs(v)); return p;
      };
      // an der Mauer entlang, sonst alles aus: Effektivwert der letzten Sekunde
      const schaben = async (kn: number, woran: string) => {
        const off = new OfflineAudioContext(1, 2 * 44100, 44100), echt = window.AudioContext; (window as any).AudioContext = function () { return off; };
        const ton = new T.HarborSound(true); ton.start(); (window as any).AudioContext = echt;
        const lage = () => ton.update({ boot: B.findBoat('so349'), throttle: 0, engineOn: false, speed: 0, aws: 0, flog: 0, bow: 0, paused: false, schaben: { kn, druck: 1, woran } });
        lage(); while (ton.arbeitet) await new Promise((f) => setTimeout(f, 20));
        for (let t = 0.1; t < 1.9; t += 0.1) void off.suspend(t).then(() => { lage(); void off.resume(); });
        const d = (await off.startRendering()).getChannelData(0).subarray(44100); return Math.sqrt(d.reduce((a: number, v: number) => a + v * v, 0) / d.length);
      };
      return { schleifen, laut: await spitze(true), stumm: await spitze(false), ruht: await schaben(0.05, 'kai'), mauer: await schaben(1, 'kai'), steg: await schaben(1, 'steg'), boot: await schaben(1, 'boot') };
    }, new URL(base).pathname);
    for (const s of r.schleifen) ok(Math.abs(s.hz / s.soll - 1) < 0.01 && s.p > 0.2 && s.p <= 0.6, `${s.name}: ${s.hz.toFixed(1)} statt ${s.soll.toFixed(1)} Zündungen je Sekunde, Spitze ${s.p.toFixed(2)}`);
    ok(r.laut > 0.3 && r.laut < 0.98, `alles zugleich übersteuert nicht (Spitze ${r.laut.toFixed(2)})`);
    ok(r.stumm === 0, `stumm ist still (${r.stumm})`);
    for (const w of ['mauer', 'steg', 'boot'] as const) ok(r[w] > 0.01 && r[w] > 5 * r.ruht, `Schaben (${w}) ist zu hören, ruhiges Anliegen nicht (${r[w].toFixed(4)} gegen ${r.ruht.toFixed(4)})`);
    // im Spiel: Der Motor ist zu hören, Taste T schaltet alles ab
    await page.mouse.click(5, 400); // Browser erlauben Ton erst nach einer Bedienung
    await page.evaluate(() => { (document.querySelector('#startdock .los') as HTMLElement).click(); const H = (window as any).__hafen; H.setTask('ablegen'); H.setPaused(false); });
    const pegel = () => page.evaluate(() => { const a = (window as any).__ohr; if (!a) return -1; const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); });
    let p = 0; for (let i = 0; i < 40 && p < 0.002; i++) { await page.evaluate(() => { (window as any).__hafen.input.throttle = 0.3; }); await sleep(250); p = await pegel(); }
    ok(p >= 0.002, `Motor läuft hörbar (${p}, ${await page.evaluate(() => { const H = (window as any).__hafen; return JSON.stringify([H.st.paused, H.input.throttle, document.body.className]); })})`);
    await page.keyboard.press('t'); await sleep(2500);
    const still = await pegel(); ok(still >= 0 && still < 1e-5, `Taste T: still (${still})`);
    ok(!errors.length, `Ton: keine Fehler (${errors[0] ?? ''})`);
    await page.close();
    // iPhone nachgestellt: Ton nur aus einer gültigen Bedienung (beim Finger erst das Loslassen), nach einem Anruf heißt der Zustand „interrupted“
    const ctx = await browser.createBrowserContext(), tel = await ctx.newPage();
    await tel.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await tel.evaluateOnNewDocument(() => {
      (globalThis as any).__name = (f: unknown) => f; localStorage.setItem('hafen.qualitaet', 'einfach');
      const W = window as any; W.__ton = 'suspended'; W.__erlaubt = false;
      for (const e of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(e, () => { W.__erlaubt = true; setTimeout(() => { W.__erlaubt = false; }); }, { capture: true });
      Object.defineProperty(AudioContext.prototype, 'state', { get: () => W.__ton });
      const echt = AudioContext.prototype.resume; AudioContext.prototype.resume = function () { if (!W.__erlaubt) return new Promise(() => {}); W.__ton = 'running'; return echt.call(this); };
    });
    await tel.goto(`${base}hafenkino/`, { waitUntil: 'load' });
    await tel.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'));
    const zustand = () => tel.evaluate(() => (window as any).__ton as string);
    await tel.touchscreen.tap(195, 300); ok(await zustand() === 'running', `iPhone: ein Antippen schaltet den Ton frei (${await zustand()})`);
    await tel.evaluate(() => { (window as any).__ton = 'interrupted'; });
    await tel.touchscreen.tap(195, 300); ok(await zustand() === 'running', `iPhone: nach einer Unterbrechung geht der Ton wieder an (${await zustand()})`);
    await ctx.close();
  },

  /** Segelplan, Reiter „Aufgaben“: Lage laden, Ziele live, Abgabe mit Bewertung, „Perfekter Trimm“ zählt wie alle Hinweise */
  async segelplanAufgaben() {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
    await page.evaluateOnNewDocument('globalThis.__name = (f) => f; if (!sessionStorage.getItem("e2e")) { localStorage.clear(); sessionStorage.setItem("e2e", "1"); }');
    await page.goto(base + 'segelplan/', { waitUntil: 'networkidle0' });
    await page.evaluate(() => (document.querySelector('#dock button[data-id="aufgaben"]') as HTMLButtonElement).click());
    ok(await page.evaluate(() => document.querySelectorAll('.aufgaben .lesson').length >= 6), 'Aufgabenliste mit mindestens sechs Aufgaben');
    const ziele = () => page.evaluate(() => [...document.querySelectorAll('.auf-ziele .goal')].map((g) => ({ ok: g.classList.contains('ok'), text: (g.textContent ?? '').trim() })));
    // Bestwert (Optimierung im Worker) abwarten: dann steht beim Fahrt-Ziel ein Prozentwert statt „wird berechnet“
    const bereit = () => page.waitForFunction(() => [...document.querySelectorAll('.auf-ziele .goal')].some((g) => /Fahrt.*jetzt \d+ %/.test(g.textContent ?? '')), { timeout: 90000 });

    await click(page, 'Vorsegel nach Telltales', '.aufgaben .lesson-list');
    await bereit();
    // die Optimierung vom Seitenstart darf den falschen Trimm der Aufgabe nicht überschreiben
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent ?? '').startsWith('✦ Perfekter Trimm') && !(b as HTMLButtonElement).disabled), { timeout: 90000 });
    await sleep(1500);
    let z = await ziele();
    ok(z.length === 2 && z.every((x) => !x.ok), `Genua: Startlage verfehlt die Ziele (${z.map((x) => x.text).join(' | ')})`);
    ok(await page.evaluate(() => new URL(location.href).searchParams.get('boot') === 'cruiser2022'), 'Genua: Boot der Aufgabe geladen');
    ok(await page.evaluate(() => { const l = document.querySelector('.auf-leiste') as HTMLElement; return !l.hidden && l.querySelectorAll('.auf-l-ziel').length === 2 && /Abgeben/.test(l.textContent ?? ''); }), 'Zielleiste über der Szene mit zwei Zielen und Abgeben');
    ok(await page.evaluate(() => /Fock/.test(document.querySelector('.auf-ziele')?.textContent ?? '') && !/Genua/.test(document.querySelector('.auf-ziele')?.textContent ?? '')), 'Ziel nennt das Segel wie das Boot (Fock)');
    await click(page, 'Abgeben', '.aufgaben');
    await sleep(200);
    ok(await page.evaluate(() => (document.querySelector('.auf-ergebnis .auf-sterne')?.textContent ?? '') === '☆☆☆'), 'Abgabe ohne Trimmen: keine Sterne');
    ok(await page.evaluate(() => document.querySelectorAll('.auf-ergebnis table tr').length >= 5), 'Ergebnis mit Vergleichstabelle');

    // Nochmal, diesmal „Perfekter Trimm“: Ziele erreicht, aber höchstens ein Stern
    await click(page, 'Nochmal', '.aufgaben');
    await bereit();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => (b.textContent ?? '').startsWith('✦ Perfekter Trimm') && !(b as HTMLButtonElement).disabled), { timeout: 90000 });
    await click(page, '✦ Perfekter Trimm');
    await page.waitForFunction(() => [...document.querySelectorAll('.auf-ziele .goal')].every((g) => g.classList.contains('ok')), { timeout: 90000 });
    z = await ziele();
    ok(z.every((x) => x.ok), 'Perfekter Trimm erreicht alle Ziele');
    ok(await page.evaluate(() => /Perfekter Trimm benutzt/.test(document.querySelector('.auf-hinweise')?.textContent ?? '')), 'Perfekter Trimm wird als Hilfe vermerkt');
    await click(page, 'Abgeben', '.aufgaben');
    await sleep(200);
    ok(await page.evaluate(() => (document.querySelector('.auf-ergebnis .auf-sterne')?.textContent ?? '') === '★☆☆'), 'Perfekter Trimm: höchstens ein Stern');
    const f = await page.evaluate(() => JSON.parse(localStorage.getItem('segelschule.fortschritt.segelplan') ?? '{}'));
    ok(f?.aufgaben?.['a-genua']?.sterne === 1 && f.aufgaben['a-genua'].versuche === 2, `Fortschritt gespeichert (${JSON.stringify(f?.aufgaben?.['a-genua'])})`);
    ok(await page.evaluate(() => /★☆☆/.test(document.querySelector('.aufgaben .lesson.on')?.textContent ?? '')), 'Liste zeigt die Sterne');

    // Lage verlassen: Kurs ändern → Hinweis, Abgabe gesperrt
    await click(page, 'Nochmal', '.aufgaben');
    await bereit();
    await page.evaluate(() => { const s = [...document.querySelectorAll('.slider')].find((x) => /Wahrer Windwinkel/.test(x.textContent ?? '')); const i = s?.querySelector('input') as HTMLInputElement; i.value = '70'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => /Kurs verändert/.test(document.querySelector('.auf-warn')?.textContent ?? ''), { timeout: 30000 });
    await click(page, 'Abgeben', '.aufgaben');
    await sleep(200);
    ok(await page.evaluate(() => !document.querySelector('.auf-ergebnis')), 'Abgabe nach verändertem Kurs gesperrt');
    ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
    await page.close();

    // Kreuzen: Kurs gehört zur Lösung – Kurs ändern ist erlaubt, der Trimm folgt automatisch, VMG wird bewertet
    {
      const p2 = await browser.newPage();
      await p2.setViewport({ width: 1600, height: 1000 });
      const err2: string[] = [];
      p2.on('pageerror', (e) => err2.push(String((e as Error).message ?? e)));
      await p2.evaluateOnNewDocument('globalThis.__name = (f) => f;');
      await p2.goto(base + 'segelplan/', { waitUntil: 'networkidle0' });
      await p2.evaluate(() => (document.querySelector('#dock button[data-id="aufgaben"]') as HTMLButtonElement).click());
      await click(p2, 'Kreuzen', '.aufgaben .lesson-list');
      await p2.waitForFunction(() => /VMG.*jetzt \d+ %/.test(document.querySelector('.auf-ziele')?.textContent ?? ''), { timeout: 120000 });
      const vmg = () => p2.evaluate(() => Number(/VMG.*jetzt (\d+) %/.exec(document.querySelector('.auf-ziele')?.textContent ?? '')?.[1] ?? 0));
      const v0 = await vmg();
      ok(v0 < 70, `Kreuzen: Start bei 75° weit unter der besten VMG (${v0} %)`);
      const trimVorher = await p2.evaluate(() => document.querySelector('.cockpit')?.textContent ?? '');
      await p2.evaluate(() => { const s = [...document.querySelectorAll('.slider')].find((x) => /Wahrer Windwinkel/.test(x.textContent ?? '')); const i = s?.querySelector('input') as HTMLInputElement; i.value = '45'; i.dispatchEvent(new Event('input', { bubbles: true })); });
      // automatischer Trimm: Schotwinkel im Cockpit ändern sich, VMG steigt deutlich
      await p2.waitForFunction((vor) => (document.querySelector('.cockpit')?.textContent ?? '') !== vor, { timeout: 60000 }, trimVorher);
      const t1 = Date.now();
      await p2.waitForFunction(() => Number(/VMG.*jetzt (\d+) %/.exec(document.querySelector('.auf-ziele')?.textContent ?? '')?.[1] ?? 0) >= 90, { timeout: 90000 }).catch(() => {});
      console.log(`  automatischer Trimm nach ${((Date.now() - t1) / 1000).toFixed(1)} s`);
      const v1 = await vmg();
      ok(v1 >= 90, `Kreuzen: nach Anluven auf 45° und automatischem Trimm VMG ${v1} %`);
      ok(await p2.evaluate(() => !(document.querySelector('.auf-warn')?.textContent ?? '').trim()), 'Kreuzen: Kursänderung ist erlaubt');
      await click(p2, 'Abgeben', '.aufgaben');
      await sleep(200);
      ok(await p2.evaluate(() => /Kurs zum wahren Wind/.test(document.querySelector('.auf-ergebnis')?.textContent ?? '')), 'Kreuzen: Ergebnis zeigt den besten Kurs');
      // Pinne: Ausschlag und Farbe folgen der Ruderlage
      const pinne = await p2.evaluate(() => { const s = document.querySelector('#m-helm .pinne') as SVGElement | null; return { da: !!s, rot: s?.querySelector('.p-arm')?.getAttribute('transform') ?? '', stufe: s?.dataset.stufe ?? '' }; });
      ok(pinne.da && /rotate\(-?\d/.test(pinne.rot) && ['gut', 'mittel', 'hoch'].includes(pinne.stufe), `Pinne in der Ruderanzeige (${JSON.stringify(pinne)})`);
      ok(!err2.length, `Kreuzen: keine Fehler (${err2[0] ?? ''})`);
      await p2.close();
    }

    // Smartphone: eigener Eintrag „Aufgaben“ in der Leiste unten, Zielleiste unter den Messwerten
    const handy = await browser.newPage();
    await handy.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await handy.evaluateOnNewDocument('globalThis.__name = (f) => f;');
    await handy.goto(base + 'segelplan/', { waitUntil: 'networkidle0' });
    await click(handy, '🎯', '#tabbar');
    await sleep(300);
    ok(await handy.evaluate(() => (document.querySelector('.aufgaben') as HTMLElement).getBoundingClientRect().height > 100), 'Handy: 🎯 öffnet die Aufgaben');
    await click(handy, 'Luvgierig', '.aufgaben .lesson-list');
    await sleep(800);
    const lage = await handy.evaluate(() => { const l = (document.querySelector('.auf-leiste') as HTMLElement).getBoundingClientRect(); const h = document.getElementById('hud')!.getBoundingClientRect(); return { sichtbar: l.height > 0, unterHud: l.top >= h.bottom - 1, imBild: l.right <= 390 }; });
    ok(lage.sichtbar && lage.unterHud && lage.imBild, `Handy: Zielleiste unter den Messwerten (${JSON.stringify(lage)})`);
    ok(await handy.evaluate(() => /unten auf „⛵ Segel“/.test(document.querySelector('.auf-wie')?.textContent ?? '')), 'Handy: Hinweis, wo getrimmt wird');
    await handy.close();
  },

  /** Segelplan, „Was stimmt nicht?“: Regler und Werte verdeckt, Ursache wählen (Maus, Tastatur, Smartphone), dann beheben und abgeben */
  async segelplanDiagnose() {
    const errors: string[] = [];
    const seite = async (breite: number, hoehe: number, handy = false) => {
      const p = await browser.newPage();
      await p.setViewport({ width: breite, height: hoehe, isMobile: handy, hasTouch: handy });
      p.on('pageerror', (e) => errors.push(String((e as Error).message ?? e)));
      p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
      await p.evaluateOnNewDocument('globalThis.__name = (f) => f; if (!sessionStorage.getItem("e2e")) { localStorage.clear(); sessionStorage.setItem("e2e", "1"); }');
      await p.goto(base + 'segelplan/' + (handy ? '' : '?pro=1'), { waitUntil: 'networkidle0' });
      return p;
    };
    const bereit = (p: Page) => p.waitForFunction(() => { const b = [...document.querySelectorAll<HTMLButtonElement>('.auf-antworten button')]; return b.length >= 3 && b.every((x) => !x.disabled); }, { timeout: 90000 });
    const trimm = (p: Page) => p.evaluate(() => { const s = (window as any).segelplan.state; return JSON.stringify([s.trims, s.boat.rig, s.wind]); });
    // Vorlesern bleibt verborgen, was `hidden`, `inert` oder `display: none` ist – der Rest zählt als sichtbar
    const offen = (p: Page) => p.evaluate(() => {
      const da = (e: Element) => !e.closest('[hidden], [inert]') && e.getClientRects().length > 0;
      return {
        werte: [...document.querySelectorAll('.ck-val, .ck-btn, .trim-card input')].filter(da).length,
        regler: [...document.querySelectorAll('input[type=range]')].filter((e) => da(e) && !e.closest('#displaybar')).length,
        tipps: (document.querySelector('.insights')?.textContent ?? '').trim(), ziele: document.querySelectorAll('.auf-ziele .goal').length,
        flaeche: /Segelfläche \(gesetzt\)\s*verdeckt/.test(document.querySelector('.boat-info')?.textContent ?? ''),
        leiste: document.querySelector('.auf-leiste')?.textContent ?? '',
      };
    });
    const fertig = (p: Page) => p.waitForFunction(() => { const z = [...document.querySelectorAll('.auf-ziele .goal')]; return z.length > 0 && z.every((g) => g.classList.contains('ok')); }, { timeout: 30000 });

    // Rechner, „Pro“ mit allen Panels, nur mit der Tastatur
    const page = await seite(1600, 1000);
    await page.evaluate(() => { (document.querySelector('#dock button[data-id="aufgaben"]') as HTMLButtonElement).click(); if (document.body.classList.contains('no-left')) (document.querySelector('.panel-btn') as HTMLButtonElement).click(); });
    await click(page, 'Kaum Fahrt', '.aufgaben .lesson-list');
    const v0 = await offen(page);
    ok(!v0.werte && !v0.regler, `Diagnose: von Anfang an keine Werte und Regler offen (${JSON.stringify(v0)})`);
    await bereit(page);
    await page.waitForFunction(() => !document.querySelector('#busy.on'), { timeout: 30000 });
    await sleep(500);
    const v = await offen(page);
    ok(!v.werte && !v.regler && !v.ziele && v.flaeche && /verdeckt/.test(v.tipps) && !/Fock|Groß/.test(v.leiste), `Diagnose: Werte, Regler, Ziele und Tipps verdeckt (${JSON.stringify(v)})`);
    ok(await page.evaluate(() => /Regler verdeckt/.test(document.querySelector('.cockpit')?.textContent ?? '') && /% /.test(document.querySelector('.ck-status')?.textContent ?? '')), 'Diagnose: Cockpit nennt die Sperre, die Fäden bleiben ablesbar');
    const vorher = await trimm(page);
    for (const k of ['w', 's', 'e', 'd', 'r', 'f', 'ArrowLeft', 'ArrowRight'] as const) await page.keyboard.press(k);
    await click(page, '✦ Perfekter Trimm');
    await sleep(1500);
    ok(await trimm(page) === vorher, 'Diagnose: Tasten und „Perfekter Trimm“ verstellen nichts');
    ok(await page.evaluate(() => document.activeElement?.id === 'auf-frage'), 'Diagnose: Fokus steht auf der Frage');
    await page.keyboard.press('Tab');
    ok(await page.evaluate(() => document.activeElement === document.querySelector('.auf-antworten button')), 'Diagnose: Tab führt zur ersten Antwort');
    await page.keyboard.press('Enter');
    const f1 = await page.evaluate(() => ({ text: document.querySelector('.auf-meldung[role=status]')?.textContent ?? '', zu: !document.querySelector('.ck-btn'), aus: document.activeElement?.getAttribute('aria-disabled') }));
    ok(/Das ist es nicht/.test(f1.text) && f1.zu && f1.aus === 'true', `Diagnose: falsche Antwort mit Begründung, Regler bleiben zu (${JSON.stringify(f1)})`);
    await page.keyboard.press('Enter'); // dieselbe noch einmal zählt nicht doppelt
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const g = await page.evaluate(() => ({ text: document.querySelector('.auf-gefunden')?.textContent ?? '', knoepfe: document.querySelectorAll('.ck-btn').length, segel: document.querySelector('.ck-chip.on')?.textContent, ziele: document.querySelectorAll('.auf-ziele .goal').length, regler: [...document.querySelectorAll('.trim-card input')].filter((e) => e.getClientRects().length && !e.closest('[hidden], [inert]')).length }));
    ok(/^✓/.test(g.text) && g.knoepfe > 0 && g.segel === 'Fock' && g.ziele === 2 && g.regler > 0, `Diagnose: Ursache gefunden, Regler frei, Segel gewählt (${JSON.stringify(g)})`);
    // beheben: Vorsegelschot dicht, bis beide Ziele erfüllt sind
    for (let i = 0; i < 4; i++) await page.keyboard.press('w');
    await fertig(page).catch(() => {});
    for (let i = 0; i < 6 && !(await page.evaluate(() => /Abgeben/.test(document.activeElement?.textContent ?? '') && document.activeElement?.tagName === 'BUTTON')); i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await sleep(200);
    const e = await page.evaluate(() => ({ sterne: document.querySelector('.auf-ergebnis .auf-sterne')?.textContent, text: document.querySelector('.auf-ergebnis p')?.textContent ?? '', f: JSON.parse(localStorage.getItem('segelschule.fortschritt.segelplan') ?? '{}') }));
    ok(e.sterne === '★★☆' && /1 falsche Antwort/.test(e.text), `Diagnose: von Hand behoben, eine falsche Antwort kostet einen Stern (${e.sterne} ${e.text})`);
    ok(e.f.v === 1 && e.f.aufgaben?.['d-vorsegel']?.sterne === 2, 'Diagnose: Fortschritt im vorhandenen Schema');
    // mittendrin ein anderes Boot: Diagnose beendet, Regler wieder da
    await click(page, 'Langsam trotz', '.aufgaben .lesson-list');
    await bereit(page);
    await page.evaluate(() => (document.querySelector('.boat-card[data-id="folkeboot"]') as HTMLButtonElement).click());
    ok(await page.evaluate(() => document.querySelectorAll('.ck-btn').length > 0 && (document.querySelector('.auf-leiste') as HTMLElement).hidden), 'Diagnose: anderes Boot beendet sie, Regler frei');
    await page.close();

    // Smartphone: Reff-Frage, danach Reff direkt in der Aufgabe wählen (den Regler am Rigg gibt es nur in „Pro“)
    const handy = await seite(390, 844, true);
    // Startfenster wirklich schließen: Hier wird echt getippt, es läge sonst über den Antworten
    await handy.evaluate(() => (document.querySelector('#intro button') as HTMLButtonElement | null)?.click());
    await handy.waitForFunction(() => !document.getElementById('intro'), { timeout: 5000 });
    await click(handy, '🎯', '#tabbar');
    await click(handy, 'Reffen – ja', '.aufgaben .lesson-list');
    await bereit(handy);
    const masse = await handy.evaluate(() => [...document.querySelectorAll('.auf-antworten button')].map((b) => { const r = b.getBoundingClientRect(); return { h: Math.round(r.height), l: r.left, r: r.right }; }));
    ok(masse.length === 4 && masse.every((m) => m.h >= 44 && m.l >= 0 && m.r <= 390), `Handy: Antworten groß genug und im Bild (${JSON.stringify(masse)})`);
    await click(handy, '⛵', '#tabbar');
    await sleep(300);
    const h = await offen(handy);
    ok(!h.werte && !h.regler && /Ursache wählen/.test(h.leiste), 'Handy: Blatt „Segel“ ohne Werte, Zielleiste führt zur Frage');
    await click(handy, 'Ursache wählen', '.auf-leiste');
    await sleep(300);
    const tippe = async (text: string) => { const b = await handy.evaluateHandle((t) => [...document.querySelectorAll('.auf-antworten button')].find((x) => (x.textContent ?? '').includes(t)) as HTMLElement, text); await (b.asElement() as any).tap(); };
    await tippe('zu flach');
    await handy.waitForSelector('.auf-falsch', { timeout: 5000 });
    await sleep(200);
    const m = await handy.evaluate(() => { const r = document.querySelector('.auf-falsch')!.getBoundingClientRect(), t = document.getElementById('tabbar')!.getBoundingClientRect(); return { oben: Math.round(r.top), unten: Math.round(r.bottom), rand: Math.round(t.top) }; });
    ok(m.oben > 0 && m.unten <= m.rand, `Handy: Begründung zur falschen Antwort im Bild (${JSON.stringify(m)})`);
    await tippe('Segelfläche');
    await handy.waitForSelector('.auf-gefunden', { timeout: 5000 });
    await click(handy, '2. Reff', '.auf-reff');
    await fertig(handy).catch(() => {});
    await click(handy, 'Abgeben', '.aufgaben');
    await sleep(200);
    ok(await handy.evaluate(() => document.querySelector('.auf-ergebnis .auf-sterne')?.textContent === '★★☆'), 'Handy: Ursache im zweiten Anlauf, gerefft, zwei Sterne');
    await handy.close();
    ok(!errors.length, `keine Fehler (${errors[0] ?? ''})`);
  },
};

// ── Lauf ──
// Feedback im Test an eine Adresse, die es nicht gibt; der Test „feedback“ fängt sie ab
process.env.VITE_FEEDBACK_URL = 'https://feedback.test/s/pruefung';
// ── Verteilen (ADR 0043): Dieser Prozess startet mehrere Kopien von sich, jede mit eigenem Vite und Chrome, und reicht ihnen die Tests ──
if (!PLATZ) {
  const wert = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), [ri, rn] = (wert('rechner') ?? '0/1').split('/').map(Number);
  const fremd = (ONLY ?? []).filter((n) => !(n in TESTS));
  if (fremd.length) { console.log(`Unbekannter Test: ${fremd.join(', ')}`); process.exit(1); }
  // 3D-Bild und Referenzläufe nur auf dem eigenen Rechner (ADR 0022, scripts/testplan.ts)
  const alle = Object.keys(TESTS).filter((n) => !ONLY || ONLY.includes(n)), namen = process.env.E2E_NUR_LOKALE ? alle.filter((n) => NUR_LOKAL.includes(n)) : process.env.CI ? alle.filter((n) => !NUR_LOKAL.includes(n)) : alle; // E2E_NUR_LOKALE: nachts auf einem Mac von GitHub (alles-nacht.yml)
  if (namen.length < alle.length) console.log(`Nur lokal, hier übersprungen: ${alle.filter((n) => !namen.includes(n)).join(', ')}`);
  const anfang = process.env.CI ? '' : stand(), gemessen = dauer(), lang = (n: string) => gemessen[n] ?? E2E_DAUER[n] ?? 10, meine = namen.sort((a, b) => lang(b) - lang(a)).filter((_, i) => i % rn === ri);
  const plaetze = UPDATE ? 1 : +(wert('plaetze') ?? process.env.E2E_PLAETZE ?? (process.env.CI ? 2 : 4));
  process.exit(await nebeneinander(import.meta.filename, meine, E2E_ALLEIN, plaetze, UPDATE ? ['--update'] : [], (e) => { if (!UPDATE) notiere(anfang, e); }) ? 0 : 1);
}

// Eigener Zwischenspeicher je Prozess, sonst überschreiben sie sich die vorbereiteten Pakete
const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), cacheDir: join(ROOT, `node_modules/.vite-e2e-${PLATZ}`), server: { port: 0, host: '127.0.0.1', open: false }, logLevel: 'error' });
await server.listen();
base = server.resolvedUrls!.local[0];
browser = await starteChrome({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--window-size=1600,1000', '--enable-unsafe-swiftshader'] });
// der CI-Rechner übersetzt beim ersten Aufruf einer Seite (three.js) deutlich langsamer als 30 s – mehr Zeit geben
{
  const neu = browser.newPage.bind(browser);
  browser.newPage = async (...a: Parameters<Browser['newPage']>) => {
    const p = await neu(...a); p.setDefaultNavigationTimeout(120_000);
    // hängt ein Aufruf, die offenen Anfragen nennen (Fehlersuche in der CI)
    const offen = new Set<string>();
    p.on('request', (r) => offen.add(r.url())); p.on('requestfinished', (r) => offen.delete(r.url())); p.on('requestfailed', (r) => offen.delete(r.url()));
    const konsole: string[] = [];
    p.on('console', (m) => { konsole.push(`[${m.type()}] ${m.text()}`.slice(0, 200)); if (konsole.length > 8) konsole.shift(); });
    const goto = p.goto.bind(p);
    p.goto = async (...g: Parameters<Page['goto']>) => {
      try {
        // networkidle0 wird in der CI auf den three.js-Seiten nie erreicht, obwohl die Seite fertig geladen ist –
        // darum auf „load“ warten und danach höchstens 3 s auf Ruhe im Netz
        const [url, opt] = g;
        if (opt?.waitUntil === 'networkidle0') {
          const res = await goto(url, { ...opt, waitUntil: 'load' });
          await p.waitForNetworkIdle({ idleTime: 500, timeout: 3_000 }).catch(() => {});
          return res;
        }
        return await goto(...g);
      } catch (e) {
        const zustand = await Promise.race([p.evaluate(() => document.readyState).catch((x) => `Fehler ${x}`), sleep(5000).then(() => 'Seite antwortet nicht')]);
        console.log(`  offene Anfragen bei ${g[0]}: ${[...offen].slice(0, 10).join(' | ')} · readyState: ${zustand} · Konsole: ${konsole.join(' ‖ ')}`);
        throw e;
      }
    };
    return p;
  };
}
// Aufträge kommen einzeln vom verteilenden Prozess; „ende“ oder dessen Ende schließt den Browser
const zu = async (code: number) => { await browser.close().catch(() => {}); await server.close().catch(() => {}); process.exit(code); };
process.on('disconnect', () => void zu(1));
process.on('message', async (name: string) => {
  if (name === 'ende') return zu(0);
  const t = Date.now(), f0 = fails, c0 = checks;
  try { await TESTS[name](); } catch (e) { ok(false, `${name}: ${(e as Error).message}`); }
  // Liegen gebliebene Seiten rechnen weiter und bremsen den nächsten Test
  for (const p of (await browser.pages()).slice(1)) await p.close().catch(() => {});
  process.send!({ name, fails: fails - f0, checks: checks - c0, sek: (Date.now() - t) / 1000 });
});
process.send!('bereit');
