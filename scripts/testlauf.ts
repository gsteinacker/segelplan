// Gedächtnis der Tests auf diesem Rechner: welcher Test an welchem Stand grün war und wie lange er gebraucht hat (ADR 0050).
// Liegt unter .git/tests/ und wird nicht eingecheckt.
//   npm run testzeiten   langsamste Tests und was gegenüber früher langsamer geworden ist

import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { altAus, plane, type Plan } from './testplan';

/** ein Ergebnis; Node-Teile heißen „node:physik“, ihre Prozesse „node:physik/Physik 1/8“ */
export interface Lauf { zeit: string; test: string; ok: boolean; sek: number; stand: string; node: string }
const ROOT = resolve(import.meta.dirname, '..');
const git = (a: string[], env = {}) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, ...env } }).trim();
const ort = () => resolve(ROOT, git(['rev-parse', '--git-common-dir']), 'tests');
const datei = () => join(ort(), 'laeufe.jsonl');

/** Stand des Projektordners samt ungespeicherter und neuer Dateien als Git-Baum, ohne den Index anzufassen */
export function stand(): string {
  const tmp = mkdtempSync(join(tmpdir(), 'segelplan-index-')), index = join(tmp, 'index');
  try {
    const echt = resolve(ROOT, git(['rev-parse', '--git-path', 'index']));
    if (existsSync(echt)) copyFileSync(echt, index);
    git(['add', '-A'], { GIT_INDEX_FILE: index });
    return git(['write-tree'], { GIT_INDEX_FILE: index });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

export function laeufe(): Lauf[] {
  try { return readFileSync(datei(), 'utf8').split('\n').filter(Boolean).flatMap((z) => { try { return [JSON.parse(z) as Lauf]; } catch { return []; } }); } catch { return []; }
}
/** Ergebnisse anhängen. Gemerkt wird der Stand vom Beginn des Laufs; ändert sich währenddessen etwas, gilt keiner („“) */
export function notiere(anfang: string, ergebnisse: { test: string; ok: boolean; sek: number }[]) {
  if (process.env.CI || !ergebnisse.length) return;
  const gilt = anfang && stand() === anfang ? anfang : '', zeit = new Date().toISOString();
  mkdirSync(ort(), { recursive: true });
  appendFileSync(datei(), ergebnisse.map((e) => `${JSON.stringify({ zeit, ...e, sek: Math.round(e.sek * 10) / 10, stand: gilt, node: process.version })}\n`).join(''));
}

/** So lange zählt ein grünes Ergebnis: Browser und Rechner ändern sich auch ohne uns */
const TAGE = 3;
/** Aus dem Plan nehmen, was schon grün war und seitdem von keiner Änderung betroffen ist: dieselbe Auswahl wie sonst gegenüber GitHub */
export function ohneGruenes(plan: Plan): { plan: Plan; gespart: string[] } {
  const jetzt = stand(), ab = new Date(Date.now() - TAGE * 864e5).toISOString(), letzter = new Map<string, Lauf>();
  for (const l of laeufe()) letzter.set(l.test, l);
  const betroffen = new Map<string, Plan | null>(), gespart: string[] = [];
  const seit = (baum: string) => {
    if (!betroffen.has(baum)) {
      try { betroffen.set(baum, plane(git(['diff', '--name-only', baum, jetzt]).split('\n').filter(Boolean), altAus(baum))); } catch { betroffen.set(baum, null); } // von Git aufgeräumt
    }
    return betroffen.get(baum)!;
  };
  const gruen = (test: string, drin: (p: Plan) => boolean) => {
    const l = letzter.get(test); if (!l?.ok || !l.stand || l.zeit < ab || l.node !== process.version) return false;
    const p = seit(l.stand); if (!p || drin(p)) return false;
    gespart.push(test); return true;
  };
  return { gespart, plan: { grund: plan.grund, bau: plan.bau && !gruen('bau', (p) => p.bau), node: new Set([...plan.node].filter((n) => !gruen(`node:${n}`, (p) => p.node.has(n)))), e2e: new Set([...plan.e2e].filter((n) => !gruen(n, (p) => p.e2e.has(n)))) } };
}

const mitte = (z: number[]) => { const s = [...z].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
/** übliche Dauer je Test aus den letzten grünen Läufen */
export function dauer(): Record<string, number> {
  const je = new Map<string, number[]>();
  for (const l of laeufe()) if (l.ok) je.set(l.test, [...(je.get(l.test) ?? []), l.sek]);
  return Object.fromEntries([...je].map(([t, z]) => [t, mitte(z.slice(-5))]));
}
/** Schleichend langsamer: die letzten drei Läufe gegen die ersten fünf der letzten vierzig. Erst ab 8 Läufen, 30 % und 5 s: Der Rechner ist mal mehr, mal weniger beschäftigt */
export function langsamer(alle = laeufe()): { test: string; frueher: number; jetzt: number }[] {
  const je = new Map<string, number[]>();
  for (const l of alle) if (l.ok) je.set(l.test, [...(je.get(l.test) ?? []), l.sek]);
  return [...je].flatMap(([test, z]) => {
    const w = z.slice(-40); if (w.length < 8) return [];
    const frueher = mitte(w.slice(0, 5)), jetzt = mitte(w.slice(-3));
    return jetzt > frueher * 1.3 && jetzt - frueher > 5 ? [{ test, frueher, jetzt }] : [];
  }).sort((a, b) => b.jetzt - b.frueher - a.jetzt + a.frueher);
}
/** Obergrenze je Browser-Test in Sekunden. Wer darüber liegt, wird genannt, bis er gekürzt oder geteilt ist */
export const HOECHSTENS = 60;
export function bericht(): string[] {
  const d = dauer(), zuLang = Object.entries(d).filter(([t, s]) => !t.startsWith('node:') && s > HOECHSTENS).sort((a, b) => b[1] - a[1]);
  return [...langsamer().map((l) => `Langsamer geworden: ${l.test} ${l.frueher.toFixed(0)} → ${l.jetzt.toFixed(0)} s`),
    ...(zuLang.length ? [`Über ${HOECHSTENS} s, kürzen oder teilen: ${zuLang.map(([t, s]) => `${t} (${s.toFixed(0)} s)`).join(', ')}`] : [])];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const d = Object.entries(dauer()).sort((a, b) => b[1] - a[1]);
  if (!d.length) console.log('Noch keine Läufe aufgezeichnet.');
  for (const [art, liste] of [['Browser-Tests', d.filter(([t]) => !t.startsWith('node:'))], ['Selbsttests, einzelne Prozesse', d.filter(([t]) => t.includes('/'))]] as const) {
    console.log(`\n${art}: ${liste.length}, zusammen ${(liste.reduce((a, [, s]) => a + s, 0) / 60).toFixed(1)} min Rechenzeit. Die langsamsten:`);
    for (const [t, s] of liste.slice(0, 10)) console.log(`  ${s.toFixed(0).padStart(4)} s  ${t.replace('node:', '')}`);
  }
  console.log(`\n${bericht().join('\n') || 'Nichts ist auffällig langsamer geworden.'}`);
}
