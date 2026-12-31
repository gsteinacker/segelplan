// Browser-Tests über Chrome hinaus (ADR 0022): jede Seite im gebauten Stand in Chromium, Firefox und WebKit
// (die Engine von Safari), dazu WebKit als iPhone. Kurz gehalten – lädt die Seite ohne Fehler, ist das Wichtigste
// da, reagiert sie auf die ersten Klicks. Die gründlichen Abläufe prüft scripts/test-e2e.ts mit Chrome.
// Läuft nächtlich in der CI (.github/workflows/browser-nacht.yml); lokal nach `npx playwright install`:
//   npm run test:browser                  alle
//   npm run test:browser -- webkit iphone nur diese Profile (chromium, firefox, webkit, iphone)

import { chromium, devices, firefox, webkit, type Browser, type BrowserType, type Page } from 'playwright';
import { build, preview } from 'vite';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(tmpdir(), 'segelplan-browser');
const PROFILE: Record<string, { typ: BrowserType; geraet?: (typeof devices)[string] }> = {
  chromium: { typ: chromium }, firefox: { typ: firefox }, webkit: { typ: webkit }, iphone: { typ: webkit, geraet: devices['iPhone 15'] },
};
const wahl = process.argv.slice(2).filter((a) => a in PROFILE);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let fails = 0, checks = 0;
const ok = (c: unknown, was: string) => { checks++; if (!c) { fails++; console.log(`  FEHLER: ${was}`); } };

/** Seite und was dort mindestens funktionieren muss */
const SEITEN: [string, (p: Page) => Promise<void>][] = [
  ['segelschule/', async (p) => ok(await p.locator('a.tile').count() === 4, 'Segelschule: vier Kacheln')],
  ['segelschule/hilfe/', async (p) => ok(await p.locator('a[href*="/kartentisch/"]').count() > 0, 'Hilfe verlinkt den Kartentisch')],
  ['hafenkino/hilfe/', async (p) => ok(await p.locator('#lektion-ankern').count() === 1, 'Hilfe zum Hafenkino erklärt das Ankern')],
  ['segelplan/hilfe/', async (p) => ok(await p.locator('kbd').count() > 10, 'Hilfe zum Segelplan zeigt Tasten')],
  ['kartentisch/hilfe/', async (p) => ok(await p.locator('kbd').count() > 20, 'Hilfe zum Kartentisch zeigt Tasten')],
  ['segelplan/', async (p) => {
    await p.locator('#intro button').first().click().catch(() => {});
    ok(await p.evaluate(() => { const c = document.querySelector('canvas'); return !!c && c.width > 0 && c.height > 0; }), 'Segelplan: 3D-Bild da');
  }],
  ['hafenkino/', async (p) => {
    // Ohne Hafen in der Adresse liegt erst die Startseite darüber: dort einen Hafen wählen, wie die Nutzer
    ok(await p.locator('#startbild .sb-revier').count() > 0, 'Hafenkino: Startseite zeigt die Reviere');
    await p.locator('#startbild [data-hafen=uebung]').first().click();
    await p.locator('#startbild').waitFor({ state: 'hidden' });
    await p.locator('#startdock .los').click();
    ok(await p.evaluate(() => !document.body.classList.contains('einstellen')), 'Hafenkino: „Leinen los“ startet');
    ok(await p.evaluate(() => { const c = document.querySelector('canvas'); return !!c && c.width > 0 && c.height > 0; }), 'Hafenkino: 3D-Bild da');
  }],
  ['kartentisch/?karte=suedsee', async (p) => {
    ok(await p.locator('svg').count() > 0, 'Kartentisch: Karte gezeichnet');
    await p.getByRole('button', { name: /Aufgaben/ }).first().click();
    await p.locator('.l-pickitem').first().click();
    await sleep(300);
    ok(await p.locator('.l-aufgabe').isVisible(), 'Kartentisch: Aufgabe öffnet');
    await p.getByRole('button', { name: /Szenario/ }).first().click();
    await sleep(300);
    ok(await p.locator('.sz-select, input[type=radio]').count() > 0, 'Kartentisch: Szenario-Auswahl öffnet');
  }],
];

console.log('Bauen …');
await build({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', build: { outDir: OUT, emptyOutDir: true } });
const server = await preview({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', build: { outDir: OUT }, preview: { port: 0, host: '127.0.0.1' } });
const base = server.resolvedUrls!.local[0];

for (const [name, { typ, geraet }] of Object.entries(PROFILE)) {
  if (wahl.length && !wahl.includes(name)) continue;
  const t0 = Date.now();
  console.log(`\n${name}`);
  let browser: Browser;
  try { browser = await typ.launch(); } catch (e) { ok(false, `${name}: Browser startet nicht (${String(e).split('\n')[0]})`); continue; }
  for (const [pfad, pruefe] of SEITEN) {
    const ctx = await browser.newContext({ ...(geraet ?? { viewport: { width: 1400, height: 900 } }) });
    // Willkommensfenster des Kartentischs nicht im Weg
    await ctx.addInitScript(() => localStorage.setItem('karte.willkommen', 'aus'));
    const p = await ctx.newPage(), fehler: string[] = [];
    p.on('pageerror', (e) => fehler.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|WebGL|GL Driver|GPU/i.test(m.text())) fehler.push(m.text()); });
    try {
      await p.goto(base + pfad, { waitUntil: 'load', timeout: 60_000 });
      await sleep(1500);
      await pruefe(p);
    } catch (e) { ok(false, `${name} ${pfad}: ${String(e).split('\n')[0]}`); }
    ok(!fehler.length, `${name} ${pfad}: keine Fehler auf der Seite (${fehler[0] ?? ''})`);
    await ctx.close();
  }
  await browser.close();
  console.log(`── ${name}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await server.close();
console.log(`\n${checks - fails}/${checks} Prüfungen bestanden`);
process.exit(fails ? 1 : 0);
