// Schalter zeigen und für alle umlegen (ADR 0042, docs/schalter.md):
//   npm run schalter              Stand auf der Webseite
//   npm run schalter -- rad an    für alle einschalten (oder: aus). Wirkt sofort öffentlich: nur auf ausdrückliche Bitte
// Ändert schalter.json im Repository der Auguste-Webseite über `gh`; das baut in rund 2 Minuten neu, ohne unsere Tests.
import { execFileSync } from 'node:child_process';
import { SCHALTER, lies, type SchalterId } from '../src/ui/schalter';

const REPO = 'gsteinacker/auguste-von-orust', PFAD = `repos/${REPO}/contents/segelschule/schalter.json`, WEB = 'https://auguste-von-orust.de/segelschule/';
const gh = (...a: string[]) => execFileSync('gh', ['api', ...a], { encoding: 'utf8' });
const holen = async (datei: string) => { const r = await fetch(`${WEB}${datei}?t=${Date.now()}`, { cache: 'no-store' }); return r.ok ? r.json() : null; };
const wort = (b: boolean) => (b ? 'an' : 'aus');

const [id, soll] = process.argv.slice(2);
const live = lies(await holen('schalter.json'));
if (!id) {
  if (!Object.keys(SCHALTER).length) console.log('Derzeit gibt es keinen Schalter (Anleitung: docs/schalter.md).');
  for (const [k, s] of Object.entries(SCHALTER)) {
    const tage = Math.floor((Date.now() - Date.parse(s.seit)) / 864e5);
    console.log(`${k}: ${wort(live[k as SchalterId] ?? s.an)} für alle (Voreinstellung ${wort(s.an)}) – ${s.name}, seit ${s.seit}${tage > 30 ? ` – ${tage} Tage alt: entscheiden und ausbauen` : ''}`);
  }
} else {
  if (!Object.hasOwn(SCHALTER, id) || !['an', 'aus'].includes(soll)) { console.error(`Aufruf: npm run schalter -- <${Object.keys(SCHALTER).join('|')}> <an|aus>`); process.exit(1); }
  // Der Neubau nimmt den neuesten Stand von main mit: Läuft noch eine Auslieferung, ginge sie vor dem Ende der CI live
  const main = JSON.parse(gh('repos/gsteinacker/segelplan/commits/main')).sha as string, version = await holen('version.json');
  if (version?.commit !== main && !process.argv.includes('--trotzdem')) {
    console.error(`Gerade läuft eine Auslieferung (main ${main.slice(0, 7)}, live ${String(version?.commit).slice(0, 7)}). Warte, bis sie live ist, oder hänge --trotzdem an.`); process.exit(1);
  }
  const alt = JSON.parse(gh(PFAD)) as { sha: string; content: string }, stand = JSON.parse(Buffer.from(alt.content, 'base64').toString('utf8')) as Record<string, boolean>;
  if (stand[id] === (soll === 'an')) { console.log(`${id} ist schon ${soll}.`); process.exit(0); }
  stand[id] = soll === 'an';
  gh('-X', 'PUT', PFAD, '-f', `message=Segelschule: Schalter ${id} ${soll}`, '-f', `sha=${alt.sha}`, '-f', `content=${Buffer.from(`${JSON.stringify(stand, null, 2)}\n`).toString('base64')}`);
  console.log(`${id} ist ${soll}. Die Webseite baut neu; in rund 2 Minuten, vereinzelt nach bis zu 10, gilt es für alle.`);
}
