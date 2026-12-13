// Ausliefern in einem Schritt (ADR 0022): prüfen, was die Änderung braucht, pushen, und im Hintergrund
// verfolgen, bis der Stand auf auguste-von-orust.de live ist (Mitteilung am Mac, Protokoll siehe unten).
//
//   npm run ausliefern              Commits seit origin/main prüfen und pushen
//   npm run ausliefern -- --alles   vorher alles prüfen

import { execFileSync, spawn } from 'node:child_process';
import { openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pruefe } from './pruefen';
import { alles, plane } from './testplan';

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const stop = (msg: string) => { console.log(msg); process.exit(1); };

if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') stop('Nicht auf main.');
if (git('status', '--porcelain')) stop('Es gibt nicht committete Änderungen – erst committen (oder stashen).');
git('fetch', '-q', 'origin', 'main');
if (+git('rev-list', '--count', 'HEAD..origin/main') > 0) stop('origin/main ist weiter – erst `git pull --rebase`.');
const n = +git('rev-list', '--count', 'origin/main..HEAD');
if (!n) stop('Nichts zu pushen.');

const files = git('diff', '--name-only', 'origin/main..HEAD').split('\n').filter(Boolean);
const plan = process.argv.includes('--alles') ? alles() : plane(files);
console.log(`${n} Commit(s), ${files.length} Dateien geändert.`);
for (const g of plan.grund.slice(0, 12)) console.log(`  ${g}`);
if (!pruefe(plan)) stop('\nNicht grün – nicht gepusht.');

const sha = git('rev-parse', 'HEAD');
execFileSync('git', ['push', '-q', 'origin', 'main'], { stdio: 'inherit', env: { ...process.env, SEGELPLAN_GEPRUEFT: sha } });
console.log(`\nGepusht: ${sha.slice(0, 7)}.`);

const log = join(tmpdir(), 'segelplan-live.log');
const kind = spawn('npx', ['tsx', 'scripts/live-warten.ts', sha], { detached: true, stdio: ['ignore', openSync(log, 'w'), openSync(log, 'a')] });
kind.unref();
console.log(`Im Hintergrund: warten auf CI und Webseite – Mitteilung, sobald live oder etwas hängt. Protokoll: ${log}`);
