// Ausliefern in einem Schritt (ADR 0022): prüfen, was die Änderung braucht, pushen, und im Hintergrund
// verfolgen, bis der Stand auf auguste-von-orust.de live ist (Mitteilung am Mac, Protokoll siehe unten).
//
//   npm run ausliefern              Commits seit origin/main prüfen und pushen
//   npm run ausliefern -- --alles   vorher alles prüfen
//   npm run ausliefern -- --hier    alles auf diesem Rechner prüfen, ohne Prüfzweig (wenn GitHub klemmt)
//
// Ohne --hier und --schalter prüfen zwei zugleich (ADR 0050): die CI auf dem Zweig pruef/<commit> alles, was dort laufen kann, dieser Rechner den
// Rest (3D-Bild und Referenzläufe, NUR_LOKAL). Erst wenn beide grün sind, geht genau dieser Commit auf main.
//   npm run ausliefern -- --schalter=rad   Neues steckt hinter diesem Schalter und ist für alle aus (ADR 0043): vorher nur der Kurztest,
//                                   der Rest läuft nach dem Push auf diesem Rechner (scripts/nachpruefen.ts, meldet sich)

import { execFileSync, spawn } from 'node:child_process';
import { openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pruefeNeues } from './neues-pruefen';
import { pruefe } from './pruefen';
import { SCHALTER } from '../src/ui/schalter';
import { alles, altAus, KURZTEST, NUR_LOKAL, plane, schaltbar } from './testplan';

/** wartet auf die CI des Prüfzweigs; true oder ein Hinweis, was los ist */
async function ciGruen(commit: string, zweig: string): Promise<true | string> {
  for (let t = Date.now(); Date.now() - t < 30 * 60_000; await new Promise((r) => setTimeout(r, 10_000))) {
    try {
      const l = JSON.parse(execFileSync('gh', ['run', 'list', '--commit', commit, '--branch', zweig, '--workflow', 'ci.yml', '--json', 'status,conclusion,url', '-L', '1'], { encoding: 'utf8' }))[0] as { status: string; conclusion: string; url: string } | undefined;
      if (l?.status === 'completed') { console.log(`CI: ${l.conclusion}`); return l.conclusion === 'success' || l.url; }
    } catch { /* kurz nicht erreichbar */ }
  }
  return 'Nach 30 Minuten nicht fertig.';
}
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
let pruefzweig = '';
/** Prüfzweig wieder entfernen, auch beim Abbruch: Er enthält nur Commits, die es auch hier gibt */
const loesche = () => { if (!pruefzweig) return; const z = pruefzweig; pruefzweig = ''; try { execFileSync('git', ['push', '-q', 'origin', '--delete', z], { stdio: 'ignore', env: { ...process.env, SEGELPLAN_GEPRUEFT: git('rev-parse', 'HEAD') } }); } catch { console.log(`Prüfzweig ${z} bitte von Hand löschen.`); } };
const stop = (msg: string): never => { loesche(); console.log(msg); process.exit(1); };

if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') stop('Nicht auf main.');
if (git('status', '--porcelain')) stop('Es gibt nicht committete Änderungen – erst committen (oder stashen).');
git('fetch', '-q', 'origin', 'main');
if (+git('rev-list', '--count', 'HEAD..origin/main') > 0) stop('origin/main ist weiter – erst `git pull --rebase`.');
const n = +git('rev-list', '--count', 'origin/main..HEAD');
if (!n) stop('Nichts zu pushen.');

const files = git('diff', '--name-only', 'origin/main..HEAD').split('\n').filter(Boolean);
const plan = process.argv.includes('--alles') ? alles() : plane(files, altAus('origin/main'));
const schalter = process.argv.find((a) => a.startsWith('--schalter='))?.slice(11);
if (schalter !== undefined) {
  if (!Object.hasOwn(SCHALTER, schalter)) stop(`Schalter „${schalter}“ gibt es nicht (src/ui/schalter.ts).`);
  if ((SCHALTER as Record<string, { an: boolean }>)[schalter].an) stop(`Schalter „${schalter}“ ist als Voreinstellung an – dann gilt der volle Test.`);
  const web = await fetch(`https://auguste-von-orust.de/segelschule/schalter.json?t=${Date.now()}`).then((r) => r.json()).catch(() => null) as Record<string, boolean> | null;
  if (!web || web[schalter]) stop(`Schalter „${schalter}“ ist auf der Webseite an oder nicht abzufragen – dann gilt der volle Test.`);
  const fest = files.filter((f) => !schaltbar(f));
  if (fest.length) stop(`Das lässt sich nicht hinter einem Schalter verstecken: ${fest.slice(0, 8).join(', ')}. Ohne --schalter ausliefern.`);
}
const rest = schalter === undefined ? [] : [...[...plan.node].map((t) => `node:${t}`), ...plan.e2e].filter((t) => !KURZTEST.includes(t));
console.log(`${n} Commit(s), ${files.length} Dateien geändert.`);
for (const g of plan.grund.slice(0, 12)) console.log(`  ${g}`);
if (schalter !== undefined) { console.log(`Hinter dem Schalter „${schalter}“: jetzt nur der Kurztest, ${rest.length} Tests nach dem Push.`); plan.node.clear(); plan.e2e = new Set(KURZTEST); }
const sha = git('rev-parse', 'HEAD'), neu = process.argv.includes('--alles');
if (schalter !== undefined || process.argv.includes('--hier')) { if (!pruefe(plan, neu)) stop('\nNicht grün – nicht gepusht.'); }
else {
  const zweig = `pruef/${sha.slice(0, 12)}`, umgebung = { ...process.env, SEGELPLAN_GEPRUEFT: sha };
  if (!pruefeNeues()) stop('\nNicht gepusht.');
  execFileSync('git', ['push', '-q', 'origin', `${sha}:refs/heads/${zweig}`], { stdio: 'inherit', env: umgebung });
  pruefzweig = zweig;
  console.log(`\nDie CI prüft auf ${zweig}, dieser Rechner die übrigen Tests.`);
  const hier = pruefe({ grund: [], bau: plan.bau, node: new Set(), e2e: new Set([...plan.e2e].filter((t) => NUR_LOKAL.includes(t))) }, neu);
  if (!hier) stop('\nHier nicht grün – nicht auf main.');
  const url = await ciGruen(sha, zweig);
  if (url !== true) stop(`\nCI nicht grün – nicht auf main. ${url}`);
}

// Die Tests lesen den Projektordner: Hat er sich währenddessen geändert, ist nicht sicher, was geprüft wurde
if (git('rev-parse', 'HEAD') !== sha || git('status', '--porcelain')) stop('Während der Prüfung hat sich der Projektordner geändert – bitte noch einmal ausliefern (Grünes wird übersprungen).');

execFileSync('git', ['push', '-q', 'origin', `${sha}:refs/heads/main`], { stdio: 'inherit', env: { ...process.env, SEGELPLAN_GEPRUEFT: sha } });
loesche();
console.log(`\nGepusht: ${sha.slice(0, 7)}.`);

const log = join(tmpdir(), 'segelplan-live.log');
const kind = spawn('npx', ['tsx', 'scripts/live-warten.ts', sha], { detached: true, stdio: ['ignore', openSync(log, 'w'), openSync(log, 'a')] });
kind.unref();
console.log(`Im Hintergrund: warten auf CI und Webseite – Mitteilung, sobald live oder etwas hängt. Protokoll: ${log}`);
if (rest.length) {
  const danach = join(tmpdir(), 'segelplan-nachpruefen.log');
  spawn('npx', ['tsx', 'scripts/nachpruefen.ts', sha, ...rest], { detached: true, stdio: ['ignore', openSync(danach, 'w'), openSync(danach, 'a')] }).unref();
  console.log(`Die übrigen ${rest.length} Tests laufen jetzt hier im Hintergrund. Schalter erst umlegen, wenn sie grün gemeldet sind. Protokoll: ${danach}`);
}
