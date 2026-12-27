// Nach dem Push die Tests nachholen, die `npm run ausliefern -- --schalter=…` ausgelassen hat (ADR 0043). Läuft in einer eigenen Arbeitskopie
// (git worktree), damit man währenddessen weiterarbeiten kann. Meldet sich per Mitteilung (macOS) und im Protokoll.
// Aufruf: npx tsx scripts/nachpruefen.ts <commit> <test> … (Teile von `npm test` mit vorangestelltem „node:“)

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [sha, ...tests] = process.argv.slice(2);
if (!sha || !tests.length) { console.log('Aufruf: nachpruefen.ts <commit> <test> …'); process.exit(1); }
const ort = join(mkdtempSync(join(tmpdir(), 'segelplan-nach-')), 'stand');
execFileSync('git', ['worktree', 'add', '--detach', ort, sha], { stdio: 'inherit' });
let ok = true;
try {
  symlinkSync(resolve('node_modules'), join(ort, 'node_modules'));
  const lauf = (a: string[]) => spawnSync('npx', ['tsx', ...a], { cwd: ort, stdio: 'inherit' }).status === 0;
  const node = tests.filter((t) => t.startsWith('node:')).map((t) => t.slice(5)), e2e = tests.filter((t) => !t.startsWith('node:'));
  if (node.length) ok = lauf(['scripts/test.ts', ...node]) && ok;
  if (e2e.length) ok = lauf(['scripts/test-e2e.ts', `--only=${e2e.join(',')}`]) && ok;
} finally { execFileSync('git', ['worktree', 'remove', '--force', ort]); }
const text = ok ? `${sha.slice(0, 7)}: auch die nachgeholten Tests sind grün, der Schalter darf umgelegt werden.` : `${sha.slice(0, 7)}: nachgeholte Tests ROT. Schalter aus lassen.`;
console.log(text);
if (process.platform === 'darwin') try { execFileSync('osascript', ['-e', `display notification ${JSON.stringify(text)} with title "Segelplan${ok ? '' : ' – Problem'}"`]); } catch { /* dann nur im Protokoll */ }
process.exit(ok ? 0 : 1);
