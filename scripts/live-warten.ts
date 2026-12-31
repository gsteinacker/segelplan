// Einen gepushten Commit bis auf die Webseite verfolgen (ADR 0022): erst die CI dieses Repositorys, dann den
// Neubau der Auguste-Webseite – fertig ist es, wenn segelschule/version.json dort diesen Commit nennt.
// Meldet sich per Mitteilung (macOS) und im Protokoll. Aufruf: `npx tsx scripts/live-warten.ts <commit>`
// (startet `npm run ausliefern` selbst im Hintergrund).

import { execFileSync } from 'node:child_process';

const sha = process.argv[2];
if (!sha) { console.log('Commit fehlt.'); process.exit(1); }
const kurz = sha.slice(0, 7);
const VERSION = 'https://auguste-von-orust.de/segelschule/version.json';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const zeit = () => new Date().toLocaleTimeString('de-DE');

function melde(text: string, fehler = false) {
  console.log(`${zeit()} ${text}`);
  if (process.platform === 'darwin') {
    try { execFileSync('osascript', ['-e', `display notification ${JSON.stringify(text)} with title "Segelplan${fehler ? ' – Problem' : ''}"${fehler ? ' sound name "Basso"' : ''}`]); } catch { /* ohne Mitteilung weiter */ }
  }
}

// 1) CI zu diesem Commit
let lauf: { status: string; conclusion: string; url: string } | undefined;
for (let t = Date.now(); Date.now() - t < 45 * 60_000; await sleep(20_000)) {
  try {
    lauf = JSON.parse(execFileSync('gh', ['run', 'list', '--commit', sha, '--branch', 'main', '--workflow', 'ci.yml', '--json', 'status,conclusion,url', '-L', '1'], { encoding: 'utf8' }))[0];
  } catch { lauf = undefined; }
  if (lauf?.status === 'completed') break;
  console.log(`${zeit()} CI: ${lauf?.status ?? 'noch nicht gestartet'}`);
}
if (lauf?.status !== 'completed') { melde(`${kurz}: CI nach 45 min nicht fertig.`, true); process.exit(1); }
if (lauf.conclusion !== 'success') { melde(`${kurz}: CI ${lauf.conclusion} – ${lauf.url}`, true); process.exit(1); }
console.log(`${zeit()} CI grün.`);

// 2) Webseite liefert diesen Commit aus
for (let t = Date.now(); Date.now() - t < 20 * 60_000; await sleep(20_000)) {
  try {
    const v = await (await fetch(`${VERSION}?t=${Date.now()}`, { cache: 'no-store' })).json() as { commit?: string };
    if (v.commit === sha) { melde(`${kurz} ist live auf auguste-von-orust.de.`); process.exit(0); }
    console.log(`${zeit()} Webseite: noch ${v.commit?.slice(0, 7) ?? '?'}`);
  } catch (e) { console.log(`${zeit()} Webseite: ${String(e)}`); }
}
melde(`${kurz}: CI grün, aber nach 20 min nicht auf der Webseite – Auguste-Action prüfen.`, true);
process.exit(1);
