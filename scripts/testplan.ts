// Welche Tests braucht eine Änderung? Aus den geänderten Dateien und den Importen die Testgruppen ableiten (ADR 0022, 0043).
// Genutzt von `npm run pruefen`, dem Git-Hook vor dem Push, `npm run ausliefern` und der CI (scripts/ci-plan.ts).
// Im Zweifel lieber zu viel: unbekannte Pfade lösen alles aus.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';

/** Teile von `npm test` (Node) – Name wie in scripts/test.ts, Fahrkern je Revier */
export type NodeTeil = 'physik' | 'hafen' | 'belegung' | 'leinen' | 'aufgaben' | 'fahrt';

/** Browser-Tests aus scripts/test-e2e.ts, nach Seite gruppiert */
export const E2E = {
  karte: ['toernSuedsee', 'toernDeutscheBucht', 'toernOstfriesland', 'toernKanalinseln', 'demo', 'demoReviere', 'demoNavigation', 'willkommen', 'trainer', 'aufgaben', 'rauten', 'scheine', 'buecher', 'planpruefung', 'kartenZoom', 'szenarien', 'zurueck', 'radar', 'ansteuerung', 'frei', 'maus'],
  seiten: ['neues', 'verlinkung', 'feedback', 'ladeanzeige'],
  hafen: ['hafenStart', 'hafenStartbild', 'hafenStartseiteNeu', 'hafenBootreihe', 'hafenLeinen', 'hafenCrew', 'hafenDecksplan', 'hafenBucht', 'hafenLehrer', 'hafenEnno', 'hafenKaisMehr', 'hafenBlasen', 'hafenUeberall', 'hafenBier', 'hafenScherze', 'hafenSzenen', 'hafenEssen', 'hafenDampfer', 'hafenBoote', 'hafenStufen', 'hafenHaeuser', 'hafenLaden', 'hafenRueckblick', 'hafenTide', 'hafenSchleuse', 'hafenSchleusenStrom', 'hafenSchleuseFoerdeby', 'hafenKlappbruecke', 'hafenRevierkarte', 'hafenLiegeplaetze', 'hafenKais', 'hafenStelle', 'hafenReffen', 'hafenAusleger', 'hafenVerkehr', 'hafenRad', 'hafenSchalter', 'hafenWasser', 'hafenKuehe', 'hafenVorhaben', 'hafenBelegung', 'hafenNeue', 'hafenNeue2', 'hafenAnkern', 'hafenHeckanker', 'hafenAufhaengen', 'hafenZuschauer', 'hafenSteuerstand', 'hafenSchwell', 'hafenSeegang', 'hafenEinfahrtLektion', 'hafenFreieWellen', 'hafenAbend', 'hafenNacht', 'hafenLampe', 'hafenNachtLektion', 'hafenPlan', 'hafenPula', 'hafenGross', 'hafenBootsfeld', 'hafenTon'],
  segelplan: ['segelplanAufgaben', 'segelplanDiagnose'],
} as const;
const ALLE_E2E: string[] = Object.values(E2E).flat();

/** Browser-Tests, die nur auf dem eigenen Rechner laufen, nicht in der CI: 3D-Bild (dort ohne Grafikkarte zu
 *  langsam und unzuverlässig) und Referenzläufe, deren Kartenebene je Prozessor in der letzten Stelle abweicht */
export const NUR_LOKAL = ['toernSuedsee', 'toernDeutscheBucht', 'toernOstfriesland', 'toernKanalinseln', 'hafenStart', 'hafenStartbild', 'hafenStartseiteNeu', 'hafenBootreihe', 'hafenLeinen', 'hafenCrew', 'hafenDecksplan', 'hafenBucht', 'hafenLehrer', 'hafenEnno', 'hafenKaisMehr', 'hafenBlasen', 'hafenUeberall', 'hafenBier', 'hafenScherze', 'hafenSzenen', 'hafenEssen', 'hafenBoote', 'hafenStufen', 'hafenHaeuser', 'hafenLaden', 'hafenRueckblick', 'hafenTide', 'hafenSchleuse', 'hafenSchleusenStrom', 'hafenSchleuseFoerdeby', 'hafenKlappbruecke', 'hafenRevierkarte', 'hafenLiegeplaetze', 'hafenKais', 'hafenStelle', 'hafenReffen', 'hafenRad', 'hafenSchalter', 'hafenWasser', 'hafenKuehe', 'hafenVorhaben', 'hafenBelegung', 'hafenNeue', 'hafenNeue2', 'hafenAnkern', 'hafenHeckanker', 'hafenAufhaengen', 'hafenZuschauer', 'hafenSteuerstand', 'hafenSchwell', 'hafenSeegang', 'hafenEinfahrtLektion', 'hafenFreieWellen', 'hafenAbend', 'hafenNacht', 'hafenLampe', 'hafenNachtLektion', 'hafenPlan', 'hafenPula', 'hafenGross', 'hafenBootsfeld', 'hafenTon', 'segelplanAufgaben', 'segelplanDiagnose'];

/** Von NUR_LOKAL nachts auf den Macs von GitHub ausgenommen (alles-nacht.yml): Sie warten feste kurze Zeiten, in denen dort zu wenige Bilder entstehen
 *  (Lauf vom 2026-12-31). Wer auf ein Ergebnis statt auf Zeit wartet, darf wieder hinaus aus dieser Liste */
export const NACHTS_NICHT = ['hafenDecksplan', 'hafenWasser', 'hafenKlappbruecke', 'hafenPlan', 'hafenBoote', 'hafenPula'];
export const NACHTS = NUR_LOKAL.filter((t) => !NACHTS_NICHT.includes(t));

/** Tests, die Zeit oder Bilder je Sekunde messen: nie neben anderen (scripts/nebeneinander.ts) */
export const E2E_ALLEIN: readonly string[] = ['hafenStufen', 'hafenLaden', 'hafenGross', 'hafenBootsfeld'];

/** Dauer in Sekunden, nur zum Verteilen (lange zuerst); ohne Angabe 10 */
export const E2E_DAUER: Record<string, number> = { toernSuedsee: 35, toernDeutscheBucht: 35, toernOstfriesland: 35, toernKanalinseln: 35, verlinkung: 120, hafenBucht: 77, demoReviere: 112, hafenAufhaengen: 65, hafenNeue: 64, hafenNeue2: 64, hafenNachtLektion: 53, hafenRevierkarte: 44, hafenGross: 43,
  hafenStart: 40, hafenVerkehr: 35, hafenStartbild: 40, hafenReffen: 38, hafenSchwell: 37, hafenAnkern: 36, segelplanAufgaben: 30, segelplanDiagnose: 30, hafenKlappbruecke: 28, hafenLeinen: 25, hafenSteuerstand: 25, hafenStelle: 24, hafenEinfahrtLektion: 23, demo: 22, hafenSeegang: 21 };

/** Welche Seiten ein Browser-Test öffnet: Hängt eine Seite an der geänderten Datei, läuft er. Ohne Angabe die Seite seiner Gruppe */
const SEITE = { karte: ['kartentisch/index.html'], hafen: ['hafenkino/index.html'], segelplan: ['segelplan/index.html'], seiten: null } as const;
const SEITE_EINZELN: Record<string, string[]> = { neues: ['segelschule/index.html'] };
const NODE_DATEI: Record<NodeTeil, string> = { physik: 'scripts/test-physics.ts', hafen: 'scripts/test-hafen.ts', belegung: 'scripts/test-belegung.ts', leinen: 'scripts/test-leinen.ts', aufgaben: 'scripts/test-aufgaben.ts', fahrt: 'scripts/test-fahrt.ts' };

export interface Plan { node: Set<NodeTeil>; e2e: Set<string>; grund: string[]; /** auch den Bau prüfen (scripts/test-browser.ts): etwas, das in eine Seite eingeht, hat sich geändert */ bau: boolean }
/** Namen von Browser-Tests, Node-Teile mit vorangestelltem „node:“ (`aufgaben` gibt es in beiden) */
type Wahl = 'alles' | string[];

/** Dateien, die nicht in die Seiten eingehen oder bei denen die Importe nicht genügen. Erster passender Ausdruck gilt, vor den Importen */
const REGELN: [RegExp, Wahl][] = [
  [/^docs\/|\.md$|^\.gitignore$|^\.github\/|^\.githooks\//, []],
  // Werkzeuge: Sie erzeugen Daten und Bilder oder steuern die Auslieferung. Was sie erzeugen, zählt über die erzeugte Datei
  [/^scripts\/(import-[a-z]+|ddm50|rws|worldcover|gelaende|hafen-(bilder|chrome|tempo)|screenshots|startbilder|schalter|ausliefern|live-warten|nachpruefen|pruefen|ci-plan|neues-pruefen|testplan|test-browser)\.ts$/, []],
  [/^scripts\/(hafen-maengel\.ts|data\/hafen-maengel\.json)$/, ['node:hafen']],
  [/^scripts\/(data\/|shot\.mjs$)/, []],
  [/^scripts\/golden\//, [...E2E.karte]],
  [/^(scripts\/(seo|haefenliste)|src\/ui\/neues)\.ts$/, [...E2E.seiten, 'hafenStartseiteNeu']], // beim Bau in die Seiten eingesetzt (vite.config.ts), dazu die Neuigkeiten im Hafenkino
  [/^segelschule\/bilder\/(haefen|boote)\/|^scripts\/data\/startbilder\.json$/, ['hafenStartbild']],
  [/^segelschule\/bilder\//, ['neues', 'verlinkung']],
  // interne Schalterseite, nicht verlinkt
  [/^(segelschule\/schalter\/index\.html|src\/segelschule\/schalter\.ts)$/, ['hafenSchalter']],
];

const ROOT = resolve(import.meta.dirname, '..');
/** direkte Importe einer Datei. Reine Typen (`import type`) ändern nichts am Verhalten, die prüft TypeScript */
function importe(datei: string): string[] {
  if (!/\.(ts|html|css|mjs)$/.test(datei) || !existsSync(join(ROOT, datei))) return [];
  const text = readFileSync(join(ROOT, datei), 'utf8').replace(/^\s*(import|export) type [^;]*;/gm, '');
  const wege = datei.endsWith('.html') ? [...text.matchAll(/(?:src|href)="\/(src\/[^"?]+)"/g)].map((m) => m[1])
    : [...text.matchAll(/(?:from|import|new URL|@import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((m) => normalize(join(dirname(datei), m[1])));
  return wege.flatMap((w) => [w, `${w}.ts`, `${w}/index.ts`].filter((x) => /\.[a-z]+$/.test(x) && existsSync(join(ROOT, x))).slice(0, 1));
}
const merk = new Map<string, Set<string>>();
/** alles, was eine Seite oder ein Test direkt oder über andere Dateien benutzt, sie selbst eingeschlossen */
export function haengtAn(start: string): Set<string> {
  const alt = merk.get(start); if (alt) return alt;
  const da = new Set([start]);
  for (const d of da) for (const i of importe(d)) da.add(i);
  merk.set(start, da);
  return da;
}

/** Browser-Tests einzeln vergleichen: Name → Text; `rest` ist alles davor und danach */
function zerlege(text: string) {
  const tests = new Map<string, string>(), a = text.indexOf('const TESTS'), e = text.indexOf('\n};', a);
  const teile = text.slice(a, e).split(/^  (?=async \w+\(\) \{$)/m);
  for (const t of teile.slice(1)) tests.set(t.match(/^async (\w+)/)![1], t);
  return { tests, rest: text.slice(0, a) + teile[0] + text.slice(e) };
}
/** Schalter, die sich zwischen zwei Ständen von schalter.ts unterscheiden; null: auch anderer Code hat sich geändert */
export function andereSchalter(a: string, b: string): string[] | null {
  const block = /export const SCHALTER = \{\n([\s\S]*?)\n\} as const/, x = a.match(block), y = b.match(block);
  if (!x || !y || a.replace(block, '') !== b.replace(block, '')) return null;
  const zeilen = (t: string) => new Map(t.split('\n').map((z) => [z.match(/^  '?([\w-]+)'?: \{.*\},$/)?.[1] ?? '', z])), p = zeilen(x[1]), q = zeilen(y[1]);
  if (p.has('') || q.has('')) return null; // anders geschrieben als erwartet: lieber alles
  return [...new Set([...p.keys(), ...q.keys()])].filter((k) => p.get(k) !== q.get(k));
}
/** Startpunkte aller Tests und des Baus: Woran keiner davon hängt, das kann kein Test merken */
const ANFANG = ['vite.config.ts', 'scripts/test.ts', 'scripts/test-e2e.ts', ...Object.values(NODE_DATEI)];
const ohneSkripte = (t: string) => { const { scripts: _, ...rest } = JSON.parse(t); return JSON.stringify(rest); };

/** `alt`: früherer Inhalt einer Datei, damit nicht jede neue Zeile in package.json oder test-e2e.ts alles auslöst; null: gab es nicht */
export function plane(dateien: string[], alt?: (datei: string) => string | null): Plan {
  const plan: Plan = { node: new Set(), e2e: new Set(), grund: [], bau: false }, seiten = ausGit('*.html');
  const nimm = (f: string, w: string[]) => {
    const node = w.filter((n) => n.startsWith('node:')).map((n) => n.slice(5) as NodeTeil), e2e = w.length - node.length;
    for (const n of node) plan.node.add(n);
    for (const n of w) if (!n.startsWith('node:')) plan.e2e.add(n);
    if (w.length) plan.grund.push(`${f} → ${[...node, ...(e2e ? [`${e2e} Browser-Test${e2e > 1 ? 's' : ''}`] : [])].join(', ')}`);
  };
  for (const f of dateien) {
    const regel = REGELN.find(([r]) => r.test(f))?.[1], jetzt = existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), 'utf8') : null, frueher = alt?.(f) ?? null;
    let w: Wahl | undefined = regel;
    if (!w && f === 'package.json' && jetzt && frueher && ohneSkripte(jetzt) === ohneSkripte(frueher)) w = [];
    if (!w && f === 'scripts/test-e2e.ts' && jetzt && frueher) {
      const a = zerlege(frueher), b = zerlege(jetzt);
      if (a.rest === b.rest) w = [...b.tests].filter(([n, t]) => a.tests.get(n) !== t).map(([n]) => n);
    }
    // Ein neuer oder umgelegter Schalter betrifft die Seiten, die nach ihm fragen, nicht alle, die schalter.ts laden
    const schalter = !w && f === 'src/ui/schalter.ts' && jetzt && frueher ? andereSchalter(frueher, jetzt) : null;
    if (schalter) {
      const fragt = (d: string) => d !== f && /\.ts$/.test(d) && schalter.some((id) => readFileSync(join(ROOT, d), 'utf8').includes(`'${id}'`));
      w = ['hafenSchalter', ...Object.entries(E2E).flatMap(([gruppe, tests]) => tests.filter((t) => (SEITE_EINZELN[t] ?? SEITE[gruppe as keyof typeof SEITE] ?? seiten).some((x) => [...haengtAn(x)].some(fragt))))];
    }
    // Hilfsskript, das weder ein Test noch der Bau benutzt
    if (!w && jetzt && /^scripts\/[\w-]+\.ts$/.test(f) && !ANFANG.some((a) => haengtAn(a).has(f) || readFileSync(join(ROOT, a), 'utf8').includes(f))) w = [];
    // Gelöschte Dateien hängen an keiner Seite mehr; dass nichts fehlt, prüft TypeScript. Welche Seite sie benutzt hat, sagt nur der alte Stand
    if (!w && !jetzt) w = 'alles';
    if (!w) {
      w = [];
      for (const [t, d] of Object.entries(NODE_DATEI)) if (haengtAn(d).has(f)) w.push(`node:${t}`);
      for (const [gruppe, tests] of Object.entries(E2E)) for (const t of tests) {
        const s = SEITE_EINZELN[t] ?? SEITE[gruppe as keyof typeof SEITE] ?? seiten;
        if (s.some((x) => haengtAn(x).has(f))) w.push(t);
      }
      // An keiner Seite und keinem Test: unbekannt, also alles (z. B. vite.config.ts, tsconfig.json, package-lock.json)
      if (!w.length) w = 'alles';
    }
    if (w === 'alles') { plan.grund.push(`${f} → alles`); return alles(plan.grund); }
    nimm(f, w);
  }
  plan.bau = plan.e2e.size > 0;
  return plan;
}
const ausGit = (muster: string) => execFileSync('git', ['ls-files', '--', muster], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
/** früherer Inhalt aus Git, für `plane` */
export const altAus = (ref: string) => (datei: string) => { try { return execFileSync('git', ['show', `${ref}:${datei}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

/** Browser-Tests ohne Gruppe liefen nur bei „alles“: lieber gleich melden */
export function ohneGruppe(): string[] {
  return [...zerlege(readFileSync(join(ROOT, 'scripts/test-e2e.ts'), 'utf8')).tests.keys()].filter((n) => !ALLE_E2E.includes(n));
}

export function alles(grund: string[] = ['alles verlangt']): Plan {
  return { node: new Set(Object.keys(NODE_DATEI) as NodeTeil[]), e2e: new Set(ALLE_E2E), grund, bau: true };
}

/** Vor dem Push, wenn Neues ausgeschaltet live geht (ADR 0043): Die Seiten bauen sich auf, das Hafenkino startet und spielt, die Schalter wirken */
export const KURZTEST = ['hafenSchalter', 'hafenWasser', 'hafenStart', 'ladeanzeige', 'neues'];
/** Physik, Boote, Häfen und Daten wirken auch bei ausgeschaltetem Schalter, die Auslieferung selbst sowieso */
export const schaltbar = (f: string) => !/^src\/(model|physics)\/|^src\/(hafen\/(plans|haeuser)|karte\/charts)\/|\.json$|^vite\.config|^tsconfig/.test(f) || f === 'package.json';
