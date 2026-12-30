// Passen die Texte? (Paket N1) Öffnet Seiten, Startauswahl und alle Übungen des Hafenkinos auf Telefon, Tablet und Rechner und meldet Text, der abgeschnitten ist, aus
// dem Bild ragt oder von einem anderen Feld verdeckt wird. Dazu je Bildgröße, wie viel vom Bild die Übungskarte im Mittel und höchstens verdeckt.
//
// Aufruf: npx tsx scripts/textpruefung.ts [--groesse=hoch|quer|tablet|rechner] [--laenger] [--bilder=<Ordner>]
// --laenger: alle Texte um rund 30 % verlängert, als Vorgriff auf Übersetzungen.

import type { Page } from 'puppeteer-core';
import { baue, chrome } from './hafen-chrome';

const wert = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), laenger = process.argv.includes('--laenger'), bilder = wert('bilder');
const GROESSEN = { hoch: [390, 844, true], quer: [844, 390, true], tablet: [820, 1180, true], rechner: [1280, 720, false] } as const;
const SEITEN = ['segelschule/', 'segelschule/hilfe/', 'segelplan/', 'segelplan/hilfe/', 'kartentisch/', 'kartentisch/hilfe/', 'hafenkino/hilfe/', 'hafenkino/haefen/'];

/** läuft in der Seite: Mängel (breite: die des Geräts, denn ragt etwas heraus, wächst innerWidth auf Mobilgeräten mit) unter `wurzel` */
function messen(wurzel: string, lang: boolean, breite: number): string[] {
  const W = document.querySelector<HTMLElement>(wurzel); if (!W) return [];
  if (lang) { const w = document.createTreeWalker(W, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.nodeValue!; if (/[a-zäöü]{3}/i.test(t) && !t.includes('\u2060')) n.nodeValue = `${t}${' lang'.repeat(Math.ceil((t.trim().length * 0.3) / 5))}\u2060`; } }
  const aus = new Set<string>(), kurz = (e: Element) => `${e.tagName.toLowerCase()} „${(e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 45)}“`;
  const rollt = (e: Element, k: 'overflowX' | 'overflowY') => { for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q)[k])) return true; return false; };
  for (const e of W.querySelectorAll<HTMLElement>('button, a, label, select, h1, h2, h3, p, li, span, b, td, th')) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || s.visibility === 'hidden' || !e.checkVisibility({ opacityProperty: true }) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim())) continue;
    if (!rollt(e, 'overflowX') && (r.left < -1 || r.right > breite + 1)) aus.add(`ragt heraus: ${kurz(e)}`);
    else if (e.clientWidth && s.overflowX !== 'visible' && !/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) aus.add(`abgeschnitten: ${kurz(e)}`);
    else if (r.top >= 0 && r.bottom <= innerHeight && !rollt(e, 'overflowY')) {
      const o = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (o && o !== document.documentElement && s.pointerEvents !== 'none' && !e.contains(o) && !o.contains(e) && o.closest('.toast, .panel, #lesson, #aufgabe, #hud, #windgauge, #topbar')) aus.add(`verdeckt: ${kurz(e)} von ${o.id || o.className || o.tagName}`);
    }
  }
  return [...aus];
}

/** Menüs und Dialoge: erst `auf` drücken, dann alles unter `wurzel` messen, danach schließen */
const HAFEN = 'hafenkino/?hafen=uebung&boot=hr352&zeit=tag';
const FENSTER: { seite: string; wo: string; auf: string; wurzel: string }[] = [
  ...['segelplan/', 'kartentisch/', HAFEN].map((seite) => ({ seite, wo: `Menü ${seite.split('/')[0]}`, auf: '.sitenav-btn', wurzel: '.sitenav' })),
  ...['segelplan/', 'kartentisch/'].map((seite) => ({ seite, wo: `Feedback ${seite.split('/')[0]}`, auf: '.fb-knopf', wurzel: 'dialog.fb' })),
  // auf kleinen Geräten öffnet die untere Leiste das Dock (6 = Tipps, 5 = Aufgaben)
  ...([['insights', 6], ['lessons', 6], ['aufgaben', 5]] as const).map(([id, n]) => ({ seite: 'segelplan/', wo: `Segelplan ${id}`, auf: `#dock button[data-id="${id}"], #tabbar button:nth-child(${n})`, wurzel: '#dock' })),
  { seite: HAFEN, wo: 'Hafenplan', auf: '#planbtn', wurzel: '#hafenplan' }, { seite: HAFEN, wo: 'Stelle merken', auf: '#stellebtn', wurzel: '.stelle-dialog' },
];
const app = await baue(process.cwd()), b = await chrome();
let maengel = 0;
const pruefe = async (name: keyof typeof GROESSEN) => {
  let geoeffnet = 0;
  const [width, height, mobil] = GROESSEN[name], funde = new Map<string, string[]>(), nimm = (wo: string, l: string[]) => l.forEach((x) => funde.set(x, [...(funde.get(x) ?? []), wo]));
  const neu = async (pfad: string): Promise<Page> => {
    const p = await b.newPage(); await p.setViewport({ width, height, isMobile: mobil, hasTouch: mobil, deviceScaleFactor: 1 });
    await p.evaluateOnNewDocument('globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "einfach")');
    await p.goto(app.url + pfad, { waitUntil: 'load' }); return p;
  };
  for (const s of SEITEN) { const p = await neu(s); await new Promise((f) => setTimeout(f, 300)); nimm(s, await p.evaluate(messen, 'body', laenger, width)); await p.close(); }
  for (const seite of new Set(FENSTER.map((f) => f.seite))) {
    const p = await neu(seite), hafen = seite.startsWith('hafen'); await new Promise((f) => setTimeout(f, 400));
    if (hafen) {
      await p.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'), { timeout: 40_000 });
      // die Knöpfe vor dem Start: Ort, Boot, Wind, Zeit, Aufgabe
      const n = await p.evaluate(() => document.querySelectorAll('.sd-leiste button').length);
      for (let i = 0; i < n; i++) {
        const name = await p.evaluate((k) => { const x = document.querySelectorAll<HTMLElement>('.sd-leiste button')[k]; if (/Leinen los/.test(x.textContent!)) return ''; x.click(); return x.textContent!.trim(); }, i); if (!name) continue;
        await new Promise((f) => setTimeout(f, 350));
        const ort = await p.evaluate(() => (document.querySelector('#sd-fenster:not([hidden])') ? '#sd-fenster' : '#startbild'));
        geoeffnet++; nimm(`Vor dem Start: ${name}`, await p.evaluate(messen, ort, laenger, width));
        if (bilder) await p.screenshot({ path: `${bilder}/${width}-vorher-${i}.png` });
        await p.keyboard.press('Escape'); await new Promise((f) => setTimeout(f, 200));
      }
      await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('button')].find((x) => x.checkVisibility() && x.textContent!.trim() === 'Leinen los')?.click()); await new Promise((f) => setTimeout(f, 700));
    }
    // Begrüßung erst selbst messen, dann schließen: sie liegt sonst über allem
    if (await p.evaluate(() => !!document.querySelector('#intro'))) { geoeffnet++; nimm('Begrüßung Segelplan', await p.evaluate(messen, '#intro', laenger, width)); await p.evaluate(() => document.querySelector('#intro')?.remove()); }
    for (const f of FENSTER.filter((x) => x.seite === seite)) {
      const da = await p.evaluate((a) => { const k = [...document.querySelectorAll<HTMLElement>(a)].find((x) => x.checkVisibility()); k?.click(); return !!k; }, f.auf); await new Promise((r) => setTimeout(r, 300));
      const zu = await p.evaluate((w) => !document.querySelector(w)?.checkVisibility(), f.wurzel);
      if (!da || zu) { nimm(f.wo, ['Fenster geht nicht auf']); continue; }
      const davor = await p.evaluate((w) => { const k = document.querySelector(w)!, r = k.getBoundingClientRect(), o = document.elementFromPoint((Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2); return o && !k.contains(o) && !o.contains(k) ? o.id || o.className || o.tagName : ''; }, f.wurzel);
      if (davor && f.wurzel !== '.sitenav') nimm(f.wo, [`Fenster liegt unter ${davor}`]);
      if (await p.evaluate((w) => { const k = document.querySelector(w)!; return /auto|scroll/.test(getComputedStyle(k).overflowX) && k.scrollWidth > k.clientWidth + 1; }, f.wurzel)) nimm(f.wo, ['Fenster rollt waagerecht']);
      geoeffnet++; nimm(f.wo, await p.evaluate(messen, f.wurzel, laenger, width)); if (bilder) await p.screenshot({ path: `${bilder}/${width}-${f.wo.replace(/ /g, '-')}.png` });
      await p.evaluate(() => { document.querySelector<HTMLDialogElement>('dialog[open]')?.close(); document.querySelector<HTMLElement>('.sitenav.open .sitenav-btn')?.click(); });
    }
    await p.close();
  }
  const p = await neu('hafenkino/'); await p.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'), { timeout: 40_000 });
  nimm('Startauswahl', await p.evaluate(messen, '#startbild', laenger, width));
  await p.evaluate(() => document.querySelector<HTMLElement>('#startbild .sb-k.lektionen')!.click()); await new Promise((f) => setTimeout(f, 200)); nimm('Was üben wir?', await p.evaluate(messen, '#startbild', laenger, width));
  for (const t of await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('#startbild [data-thema]')].map((b) => b.dataset.thema!).filter((x) => x !== 'frei'))) {
    await p.evaluate((x) => document.querySelector<HTMLElement>(`#startbild [data-thema=${x}]`)!.click(), t); await new Promise((f) => setTimeout(f, 200)); geoeffnet++; nimm(`Thema ${t}`, await p.evaluate(messen, '#startbild', laenger, width));
    await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sb-zurueck')].find((x) => x.offsetHeight)!.click());
  }
  await p.close();
  const q = await neu('hafenkino/?hafen=uebung&boot=hr352&zeit=tag'); await q.waitForFunction(() => (window as any).__hafen && !document.getElementById('laden'), { timeout: 40_000 });
  await q.evaluate(() => [...document.querySelectorAll<HTMLElement>('button')].find((x) => x.checkVisibility() && x.textContent!.trim() === 'Leinen los')?.click());
  const ids = await q.evaluate(() => (window as any).__hafen.lektionen as string[]), anteile: Record<string, [string, number][]> = { Übung: [], Vorführung: [] };
  for (const zeigen of [false, true]) for (const id of ids) {
    await q.evaluate((i, z) => { const H = (window as any).__hafen; H.lesson(i, z); document.body.classList.add('lehrer-karte'); }, id, zeigen);
    await new Promise((f) => setTimeout(f, 120));
    const art = zeigen ? 'Vorführung' : 'Übung', r = await q.evaluate(() => { const k = document.getElementById('lesson')!, a = k.getBoundingClientRect(); return { a: (a.width * a.height) / (innerWidth * innerHeight), roll: k.scrollHeight > k.clientHeight + 2, da: k.checkVisibility() }; });
    if (!r.da) { nimm(`${art} ${id}`, ['Karte nicht zu sehen']); continue; }
    anteile[art].push([id, r.a]); if (r.roll) nimm(`${art} ${id}`, ['Karte muss gerollt werden']);
    nimm(`${art} ${id}`, await q.evaluate(messen, '#lesson', laenger, width));
    // Sprechblase allein, ohne die Karte dahinter
    nimm(`${art} ${id}, Blase`, await q.evaluate(() => document.body.classList.remove('lehrer-karte')).then(() => q.evaluate(messen, '#lehrer', laenger, width)));
    if (bilder && (id === ids[0] || id === 'vorspring')) await q.screenshot({ path: `${bilder}/${name}-${art}-${id}.png` });
  }
  await q.close();
  const flaeche = Object.entries(anteile).map(([k, l]) => { const m = [...l].sort((x, y) => y[1] - x[1])[0]; return m ? `${k} im Mittel ${Math.round((100 * l.reduce((s, x) => s + x[1], 0)) / l.length)} %, höchstens ${Math.round(100 * m[1])} % (${m[0]})` : k; });
  console.log(`\n${name} (${width} × ${height}): ${funde.size ? `${funde.size} Befunde` : 'alles passt'}, ${geoeffnet} Fenster und Menüs geöffnet; Karte verdeckt: ${flaeche.join('; ')}`);
  for (const [k, wo] of [...funde].sort((x, y) => y[1].length - x[1].length)) console.log(`  ${k} – ${wo.length > 3 ? `${wo.length}-mal, z. B. ${wo[0]}` : wo.join(', ')}`);
  maengel += funde.size;
};
const namen = (wert('groesse')?.split(',') ?? Object.keys(GROESSEN)) as (keyof typeof GROESSEN)[];
for (let i = 0; i < namen.length; i += 2) await Promise.all(namen.slice(i, i + 2).map(pruefe));
await b.close(); await app.ende();
process.exit(maengel ? 1 : 0);
