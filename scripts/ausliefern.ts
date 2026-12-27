// Ausliefern in einem Schritt (ADR 0022): prüfen, was die Änderung braucht, pushen, und im Hintergrund
// verfolgen, bis der Stand auf auguste-von-orust.de live ist (Mitteilung am Mac, Protokoll siehe unten).
//
//   npm run ausliefern              Commits seit origin/main prüfen und pushen
//   npm run ausliefern -- --alles   vorher alles prüfen
//   npm run ausliefern -- --schalter=rad   Neues steckt hinter diesem Schalter und ist für alle aus (ADR 0043): vorher nur der Kurztest,
//                                   der Rest läuft nach dem Push auf diesem Rechner (scripts/nachpruefen.ts, meldet sich)

import { execFileSync, spawn } from 'node:child_process';
import { openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pruefe } from './pruefen';
import { SCHALTER } from '../src/ui/schalter';
import { alles, altAus, KURZTEST, plane, schaltbar } from './testplan';

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const stop = (msg: string) => { console.log(msg); process.exit(1); };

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
if (!pruefe(plan)) stop('\nNicht grün – nicht gepusht.');

const sha = git('rev-parse', 'HEAD');
execFileSync('git', ['push', '-q', 'origin', 'main'], { stdio: 'inherit', env: { ...process.env, SEGELPLAN_GEPRUEFT: sha } });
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
