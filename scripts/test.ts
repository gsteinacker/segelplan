// Alle Selbsttests in Node (ohne Browser): Physik, Hafenkino, Aufgaben im Segelplan und Fahrkern je Revier. Jeder Teil läuft in einem eigenen Prozess,
// weil das Revier beim Import feststeht. Aufruf: `npm test`. Die Browser-Tests laufen getrennt: `npm run test:e2e`.

import { spawnSync } from 'node:child_process';

// reviere.ts liest beim Import Adresse und Speicher des Browsers – für die Liste genügt eine Attrappe
const g = globalThis as Record<string, unknown>;
g.location = { search: '', href: 'http://test/' };
g.localStorage = { getItem: () => null, setItem: () => {} };
const { REVIERE } = await import('../src/karte/reviere');

const parts: [string, string[]][] = [
  ['Physik', ['scripts/test-physics.ts']],
  ['Hafenkino', ['scripts/test-hafen.ts']],
  ['Aufgaben Segelplan', ['scripts/test-aufgaben.ts']],
  ...REVIERE.map((r): [string, string[]] => [`Fahrkern ${r.name}`, ['scripts/test-fahrt.ts', r.id]]),
];
const failed: string[] = [];
for (const [name, args] of parts) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--import', 'tsx', ...args], { stdio: 'inherit' });
  console.log(`── ${name}: ${r.status === 0 ? 'bestanden' : 'FEHLGESCHLAGEN'} (${((Date.now() - t0) / 1000).toFixed(1)} s)\n`);
  if (r.status !== 0) failed.push(name);
}
if (failed.length) { console.log(`Fehlgeschlagen: ${failed.join(', ')}`); process.exit(1); }
console.log('Alle Selbsttests bestanden.');
