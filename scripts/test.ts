// Alle Selbsttests in Node (ohne Browser): Physik, Hafenkino, Aufgaben im Segelplan und Fahrkern je Revier. Jeder Teil läuft in einem eigenen Prozess,
// weil das Revier beim Import feststeht, mehrere nebeneinander (ADR 0043). Aufruf: `npm test`, nur einzelne Teile: `npm test -- physik fahrt`
// (physik, hafen, belegung, leinen, aufgaben, fahrt). Mit `--rechner=i/n` nur der i-te von n Anteilen (CI).
// Die Browser-Tests laufen getrennt: `npm run test:e2e`.

import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { notiere, stand } from './testlauf';

// reviere.ts liest beim Import Adresse und Speicher des Browsers – für die Liste genügt eine Attrappe
const g = globalThis as Record<string, unknown>;
g.location = { search: '', href: 'http://test/' };
g.localStorage = { getItem: () => null, setItem: () => {} };
const { REVIERE } = await import('../src/karte/reviere');

const args = process.argv.slice(2), wahl = args.filter((a) => !a.startsWith('--'));
const [ri, rn] = (args.find((a) => a.startsWith('--rechner='))?.slice(10) ?? '0/1').split('/').map(Number);
type Teil = { id: string; name: string; args: string[] };
/** ein Test in n Prozessen (scripts/teilen.ts) */
const geteilt = (id: string, name: string, datei: string, n: number, ...dazu: string[]): Teil[] => Array.from({ length: n }, (_, i) => ({ id, name: `${name} ${i + 1}/${n}`, args: [datei, ...dazu, `--teil=${i}/${n}`] }));
const alle: Teil[] = [
  ...geteilt('physik', 'Physik', 'scripts/test-physics.ts', 8),
  ...geteilt('hafen', 'Hafenkino', 'scripts/test-hafen.ts', 4),
  { id: 'hafen', name: 'Hafenmängel', args: ['scripts/hafen-maengel.ts', '--streng', '--kurz'] },
  ...['hr352', 'contessa32', 'sunbeam40', 'folkeboot'].flatMap((b) => geteilt('belegung', `Hafenbelegung ${b}`, 'scripts/test-belegung.ts', 2, b)),
  ...geteilt('leinen', 'Leinen im Anlauf', 'scripts/test-leinen.ts', 4),
  ...geteilt('aufgaben', 'Aufgaben Segelplan', 'scripts/test-aufgaben.ts', 2),
  { id: 'belegung', name: 'Hafenbelegung Schleuse', args: ['scripts/test-belegung.ts', 'schleuse'] },
  ...REVIERE.map((r) => ({ id: 'fahrt', name: `Fahrkern ${r.name}`, args: ['scripts/test-fahrt.ts', r.id] })),
];
const fremd = wahl.filter((w) => !alle.some((t) => t.id === w));
if (fremd.length) { console.log(`Unbekannter Teil: ${fremd.join(', ')}`); process.exit(1); }
const teile = alle.filter((t) => !wahl.length || wahl.includes(t.id)).filter((_, i) => i % rn === ri);

// Zwei Kerne bleiben frei, damit der Rechner bedienbar bleibt
const plaetze = Math.max(1, Math.min(8, availableParallelism() - (process.env.CI ? 0 : 2)));
const anfang = process.env.CI ? '' : stand(), ergebnisse: { test: string; ok: boolean; sek: number }[] = [];
const gescheitert: string[] = [], start = Date.now(), offen = [...teile];
const eins = (t: Teil) => new Promise<void>((fertig) => {
  const t0 = Date.now(), aus: Buffer[] = [], p = spawn(process.execPath, ['--import', 'tsx', ...t.args], { stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', (d) => aus.push(d)); p.stderr.on('data', (d) => aus.push(d));
  p.on('close', (code) => {
    // Erst am Stück ausgeben, sonst mischen sich die Zeilen
    process.stdout.write(Buffer.concat(aus));
    console.log(`── ${t.name}: ${code === 0 ? 'bestanden' : 'FEHLGESCHLAGEN'} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
    ergebnisse.push({ test: `node:${t.id}/${t.name}`, ok: code === 0, sek: (Date.now() - t0) / 1000 });
    if (code !== 0) gescheitert.push(t.name);
    fertig();
  });
});
await Promise.all(Array.from({ length: plaetze }, async () => { for (let t = offen.shift(); t; t = offen.shift()) await eins(t); }));
// Ein Teil ist grün, wenn alle seine Prozesse gelaufen und grün sind
for (const id of new Set(teile.map((t) => t.id))) {
  const da = ergebnisse.filter((e) => e.test.startsWith(`node:${id}/`));
  if (da.length === alle.filter((t) => t.id === id).length) ergebnisse.push({ test: `node:${id}`, ok: da.every((e) => e.ok), sek: da.reduce((a, e) => a + e.sek, 0) });
}
notiere(anfang, ergebnisse);
if (gescheitert.length) { console.log(`Fehlgeschlagen: ${gescheitert.join(', ')}`); process.exit(1); }
console.log(`Alle Selbsttests bestanden (${teile.length} Teile, ${plaetze} nebeneinander, ${((Date.now() - start) / 1000).toFixed(0)} s).`);
