// Was muss die CI prüfen (ADR 0043)? Vergleicht mit dem letzten Stand auf main, dessen CI ganz grün war, nicht mit dem letzten Push:
// Sonst bliebe ungeprüft, was ein roter oder abgebrochener Lauf nicht geschafft hat. Findet sich keiner, läuft alles, ebenso nachts und
// beim Start von Hand. Ergebnis für die folgenden Aufträge in GITHUB_OUTPUT.

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { alles, altAus, NUR_LOKAL, plane, type Plan } from './testplan';

const { GITHUB_EVENT_NAME: ereignis = '', GITHUB_REPOSITORY: repo = '', GITHUB_OUTPUT: ziel, BASIS_PR: pr = '', NUR: nur = '' } = process.env;
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
function basis(): string | null {
  if (ereignis === 'pull_request') return pr || null;
  if (ereignis !== 'push') return null;
  try {
    // Läufe von Hand zählen nicht mit: Sie können auf einzelne Tests beschränkt gewesen sein
    const laeufe = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/workflows/ci.yml/runs?branch=main&status=success&per_page=30`], { encoding: 'utf8' })).workflow_runs as { head_sha: string; event: string }[];
    for (const l of laeufe) if (['push', 'schedule'].includes(l.event)) try { git('merge-base', '--is-ancestor', l.head_sha, 'HEAD'); return l.head_sha; } catch { /* umgeschriebene Geschichte */ }
  } catch (e) { console.log(`Kein früherer Lauf zu ermitteln: ${String(e).slice(0, 200)}`); }
  return null;
}
/** Genau dieser Commit ist auf dem Prüfzweig schon ganz grün gewesen (npm run ausliefern, ADR 0050): auf main nur noch die Webseite anstoßen */
function schonGruen(): boolean {
  if (ereignis !== 'push' || process.env.GITHUB_REF !== 'refs/heads/main') return false;
  try {
    const laeufe = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${git('rev-parse', 'HEAD')}&event=push&status=success`], { encoding: 'utf8' })).workflow_runs as { head_branch: string }[];
    return laeufe.some((l) => l.head_branch.startsWith('pruef/'));
  } catch (e) { console.log(`Prüfzweig nicht abzufragen: ${String(e).slice(0, 200)}`); return false; }
}
const schon = schonGruen(), b = schon ? null : basis(), plan: Plan = schon ? { node: new Set(), e2e: new Set(), grund: ['auf dem Prüfzweig schon grün'], bau: false } : b ? plane(git('diff', '--name-only', `${b}..HEAD`).split('\n').filter(Boolean), altAus(b)) : alles();
console.log(schon ? 'Nichts mehr zu prüfen' : b ? `Verglichen mit ${b.slice(0, 7)}` : 'Alles');
for (const g of plan.grund) console.log(`  ${g}`);
const e2e = nur ? nur.split(',') : [...plan.e2e].filter((t) => !NUR_LOKAL.includes(t)), node = nur ? [] : [...plan.node];
/** so viele Rechner, wie sich lohnen: je Rechner höchstens `je` Aufträge */
const rechner = (n: number, je: number, hoechstens: number) => JSON.stringify(Array.from({ length: Math.min(hoechstens, Math.ceil(n / je)) }, (_, i) => i));
// Physik, Hafen, Belegung und Leinen sind groß, die anderen beiden klein
const schwer = node.reduce((a, t) => a + (['aufgaben', 'fahrt'].includes(t) ? 0.5 : 1.25), 0);
const aus = { schon: String(schon), node: node.join(' '), node_rechner: rechner(schwer, 1, 5), e2e: e2e.join(','), e2e_rechner: rechner(e2e.length, 5, 3) };
for (const [k, v] of Object.entries(aus)) { console.log(`${k}=${v}`); if (ziel) appendFileSync(ziel, `${k}=${v}\n`); }
