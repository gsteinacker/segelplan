// Vor dem Push prüfen, was die Änderung braucht (ADR 0022): TypeScript immer, dazu die Node-Teile und
// Browser-Tests, die zu den geänderten Dateien gehören (scripts/testplan.ts). Vorab: Ist zu jedem Commit entschieden, ob er
// in „Was ist neu?“ gehört (scripts/neues-pruefen.ts, ADR 0039)?
//
//   npm run pruefen                 Änderungen gegenüber dem Stand auf GitHub (origin/main), auch ungespeicherte
//   npm run pruefen -- --alles      alles
//   npm run pruefen -- --basis=REF  gegenüber REF
//   npm run pruefen -- --neu        auch wiederholen, was an diesem Stand schon grün war (sonst übersprungen, scripts/testlauf.ts)
//   npm run pruefen -- --plan       nur zeigen, was laufen würde
//   (Git-Hook vor dem Push)         --hook: liest die zu pushenden Commits von stdin
//
// Ist der Stand schon geprüft (`npm run ausliefern` setzt SEGELPLAN_GEPRUEFT auf den Commit), prüft der Hook nicht
// noch einmal.

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pruefeNeues } from './neues-pruefen';
import { bericht, notiere, ohneGruenes, stand } from './testlauf';
import { alles, altAus, ohneGruppe, plane, type Plan } from './testplan';

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const args = process.argv.slice(2);
const NULL = /^0+$/;

let vergleich = ''; // Stand, gegen den verglichen wird
/** geänderte Dateien; null: unbekannt (dann alles) */
function geaendert(): string[] | null {
  if (args.includes('--alles')) return null;
  if (args.includes('--hook')) {
    const zeilen = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean);
    const out = new Set<string>();
    for (const z of zeilen) {
      const [, lokal, , fern] = z.split(' ');
      if (NULL.test(lokal)) continue;                  // Zweig löschen
      if (NULL.test(fern)) return null;                // neuer Zweig: alles
      vergleich = fern;
      for (const f of git('diff', '--name-only', `${fern}..${lokal}`).split('\n').filter(Boolean)) out.add(f);
    }
    return [...out];
  }
  const basis = args.find((a) => a.startsWith('--basis='))?.slice(8) ?? (() => { try { return git('rev-parse', '--abbrev-ref', '@{u}'); } catch { return null; } })();
  if (!basis) return null;
  vergleich = basis;
  // gegen den Arbeitsstand: auch noch nicht committete Änderungen
  return [...new Set([...git('diff', '--name-only', basis).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean))];
}

/** Nur ein Lauf je Rechner: Mehrere Sessions nebeneinander legten sonst mit je 8 Node-Prozessen und 4 Chrome den Rechner lahm.
 *  Ein Verzeichnis als Sperre (mkdir ist atomar); gehört es einem Prozess, den es nicht mehr gibt, wird es übernommen */
const SPERRE = join(tmpdir(), 'segelplan-pruefen.lock');
let gesperrt = false;
function warteAufSperre() {
  if (gesperrt) return;
  let gemeldet = false;
  for (;;) {
    try { mkdirSync(SPERRE); writeFileSync(join(SPERRE, 'pid'), `${process.pid}\n${process.cwd()}\n${new Date().toISOString()}`); break; } catch { /* belegt */ }
    let pid = 0, wer = '';
    try { [pid, wer] = ((z) => [Number(z[0]), `${z[1] ?? ''}, seit ${z[2]?.slice(11, 16) ?? '?'}`])(readFileSync(join(SPERRE, 'pid'), 'utf8').split('\n')); } catch { /* wird gerade geschrieben */ }
    const lebt = (() => { if (!pid) return true; try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } })();
    if (!lebt) { rmSync(SPERRE, { recursive: true, force: true }); continue; }
    if (!gemeldet) { console.log(`Warte: Es prüft schon ein anderer Lauf (Prozess ${pid}, ${wer}) …`); gemeldet = true; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  }
  gesperrt = true;
  process.on('exit', () => { try { if (readFileSync(join(SPERRE, 'pid'), 'utf8').startsWith(`${process.pid}\n`)) rmSync(SPERRE, { recursive: true, force: true }); } catch { /* schon weg */ } });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(s, () => process.exit(130));
}

export function pruefe(ganz: Plan, neu = false): boolean {
  warteAufSperre();
  const { plan, gespart } = neu ? { plan: ganz, gespart: [] } : ohneGruenes(ganz);
  if (gespart.length) console.log(`Schon grün und seitdem nicht betroffen, übersprungen: ${gespart.length} (${gespart.slice(0, 8).join(', ')}${gespart.length > 8 ? ' …' : ''})`);
  if (!pruefeNeues()) return false;
  const verwaist = ohneGruppe();
  if (verwaist.length) { console.log(`Browser-Tests ohne Gruppe in scripts/testplan.ts: ${verwaist.join(', ')}`); return false; }
  const lauf = (name: string, cmd: string, a: string[]) => {
    const t0 = Date.now();
    console.log(`\n▶ ${name}`);
    const r = spawnSync(cmd, a, { stdio: 'inherit' });
    console.log(`${r.status === 0 ? '✓' : '✗'} ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    return r.status === 0;
  };
  if (!lauf('TypeScript', 'npx', ['tsc'])) return false;
  // Die Browser-Tests laufen auf dem Entwicklungsserver, der jede Datei findet. Live geht der Bau, in dem nur Eingebundenes landet: kurz selbst ansehen
  if (plan.bau) {
    const anfang = stand(), t0 = Date.now(), ok = lauf('Gebaute Seiten in Chromium', 'npx', ['tsx', 'scripts/test-browser.ts', 'chromium']);
    notiere(anfang, [{ test: 'bau', ok, sek: (Date.now() - t0) / 1000 }]);
    if (!ok) return false;
  }
  if (plan.node.size && !lauf(`Selbsttests: ${[...plan.node].join(', ')}`, 'npx', ['tsx', 'scripts/test.ts', ...plan.node])) return false;
  if (plan.e2e.size && !lauf(`Browser-Tests (${plan.e2e.size})`, 'npx', ['tsx', 'scripts/test-e2e.ts', `--only=${[...plan.e2e].join(',')}`])) return false;
  for (const z of bericht()) console.log(z);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fremd = args.filter((a) => !['--alles', '--neu', '--hook', '--plan', '--hilfe', '--help'].includes(a) && !a.startsWith('--basis='));
  if (fremd.length || args.includes('--hilfe') || args.includes('--help')) {
    if (fremd.length) console.log(`Unbekannt: ${fremd.join(', ')}`);
    console.log('npm run pruefen [-- --alles | --neu | --basis=REF | --plan]   --plan zeigt nur, was laufen würde');
    process.exit(fremd.length ? 2 : 0);
  }
  if (args.includes('--hook') && process.env.SEGELPLAN_GEPRUEFT === git('rev-parse', 'HEAD')) {
    console.log('Schon geprüft (npm run ausliefern).');
    process.exit(0);
  }
  const files = geaendert();
  const plan = files ? plane(files, altAus(vergleich)) : alles();
  console.log(files ? `Geändert: ${files.length} Dateien` : 'Prüfe alles.');
  for (const g of plan.grund.slice(0, 12)) console.log(`  ${g}`);
  if (plan.grund.length > 12) console.log(`  … und ${plan.grund.length - 12} weitere`);
  if (args.includes('--plan')) { console.log(`Selbsttests: ${[...plan.node].join(', ') || 'keine'}\nBrowser-Tests: ${[...plan.e2e].join(', ') || 'keine'}`); process.exit(0); }
  const ok = pruefe(plan, args.includes('--neu') || args.includes('--alles'));
  console.log(ok ? '\nAlles grün.' : '\nNicht grün – nicht pushen.');
  process.exit(ok ? 0 : 1);
}
