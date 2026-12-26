// Alle Selbsttests in Node (ohne Browser): Physik, Hafenkino, Aufgaben im Segelplan und Fahrkern je Revier. Jeder Teil läuft in einem eigenen Prozess,
// weil das Revier beim Import feststeht. Aufruf: `npm test`, nur einzelne Teile: `npm test -- physik fahrt`
// (physik, hafen, belegung, leinen, aufgaben, fahrt). Die Browser-Tests laufen getrennt: `npm run test:e2e`.

import { spawnSync } from 'node:child_process';

// reviere.ts liest beim Import Adresse und Speicher des Browsers – für die Liste genügt eine Attrappe
const g = globalThis as Record<string, unknown>;
g.location = { search: '', href: 'http://test/' };
g.localStorage = { getItem: () => null, setItem: () => {} };
const { REVIERE } = await import('../src/karte/reviere');

const wahl = process.argv.slice(2);
const parts: [string, string[]][] = ([
  ['physik', 'Physik', ['scripts/test-physics.ts']],
  ['hafen', 'Hafenkino', ['scripts/test-hafen.ts']],
  ['belegung', 'Hafenbelegung', ['scripts/test-belegung.ts']],
  ...[0, 1, 2, 3].map((i): [string, string, string[]] => ['leinen', `Leinen im Anlauf ${i + 1}/4`, ['scripts/test-leinen.ts', `--teil=${i}/4`]]),
  ['aufgaben', 'Aufgaben Segelplan', ['scripts/test-aufgaben.ts']],
  ...REVIERE.map((r): [string, string, string[]] => ['fahrt', `Fahrkern ${r.name}`, ['scripts/test-fahrt.ts', r.id]]),
] as [string, string, string[]][]).filter(([id]) => !wahl.length || wahl.includes(id)).map(([, name, a]) => [name, a]);
const failed: string[] = [];
for (const [name, args] of parts) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--import', 'tsx', ...args], { stdio: 'inherit' });
  console.log(`── ${name}: ${r.status === 0 ? 'bestanden' : 'FEHLGESCHLAGEN'} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
  if (r.status !== 0) failed.push(name);
}
if (failed.length) { console.log(`Fehlgeschlagen: ${failed.join(', ')}`); process.exit(1); }
console.log('Alle Selbsttests bestanden.');
