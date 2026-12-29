// Berge am Horizont: Silhouette ringsum aus den Höhen von EMODnet (derselbe Dienst wie für Tiefen und Gelände), je Richtung der steilste Blickwinkel in
// drei Entfernungen. Schreibt src/hafen/berge.json. Aufruf: npx tsx scripts/import-berge.ts [hafen …] (ohne Angabe alle aus HAEFEN)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const HAEFEN = ['split', 'trogir', 'hvar', 'vis', 'komiza', 'milna', 'korcula', 'starigrad', 'vrboska', 'bol', 'maslinica',
  'palmizana', 'kongebro', 'dubrovnik', 'gruz', 'komolac', 'cavtat', 'sipan', 'lopud', 'polace', 'pomena', 'okuklje', 'skrivenaluka', 'zaklopatica', 'middelfart', 'middelfart-marina', 'flensburg', 'quellental', 'bockholmwik', 'langballigau', 'gelting', 'ochseninseln', 'egernsund', 'marinaminde', 'hoeruphav'];
/** wo das andere Ufer näher liegt: Beginn der ersten Kulisse (km) */
const NAH: Record<string, number> = { middelfart: 0.75, 'middelfart-marina': 0.8, kongebro: 0.75 };
const SCHRITT = 2.5, WEIT = 36, CACHE = '.cache/berge', ZIEL = 'src/hafen/berge.json';
/** Entfernungen der drei Kulissen (km); näher als 1,3 km steht das Gelände des Hafens selbst */
const LAGEN = [[1.3, 5], [5, 13], [13, WEIT]];
const wahl = process.argv.slice(2), alle = existsSync(ZIEL) ? JSON.parse(readFileSync(ZIEL, 'utf8')) : {};
mkdirSync(CACHE, { recursive: true });
for (const id of wahl.length ? wahl : HAEFEN) {
  const origin = JSON.parse(readFileSync(`src/hafen/plans/${id}.json`, 'utf8')).origin, lat = origin.lat ?? origin[0], lon = origin.lon ?? origin[1], datei = `${CACHE}/${id}.json`;
  const profile: Record<string, (number | null)[]> = existsSync(datei) ? JSON.parse(readFileSync(datei, 'utf8')) : {};
  const offen = Array.from({ length: 360 / SCHRITT }, (_, i) => i * SCHRITT).filter((w) => !profile[w]);
  // Einzeln und mit Pause: Bei drei Anfragen zugleich weist der Dienst ab (429, 2026-12-27)
  try {
    for (const w of offen) {
      const b = (w * Math.PI) / 180, la = lat + (WEIT * Math.cos(b)) / 110.54, lo = lon + (WEIT * Math.sin(b)) / (111.32 * Math.cos((lat * Math.PI) / 180));
      for (let v = 0; ; v++) {
        const r = await fetch(`https://rest.emodnet-bathymetry.eu/depth_profile?geom=LINESTRING(${lon.toFixed(5)}%20${lat.toFixed(5)},${lo.toFixed(5)}%20${la.toFixed(5)})`, { headers: { 'User-Agent': 'harbour-import' }, signal: AbortSignal.timeout(30_000) });
        if (r.status === 429 && v < 4) { await new Promise((q) => setTimeout(q, 1000 * Math.min(180, Number(r.headers.get('retry-after')) || 45))); continue; }
        if (!r.ok) throw new Error(`${id} ${w}°: ${r.status}`);
        profile[w] = ((await r.json()) as (number | null)[]).map((h) => (h === null ? null : Math.round(h))); break;
      }
      await new Promise((q) => setTimeout(q, 700));
    }
  } finally { writeFileSync(datei, JSON.stringify(profile)); }
  // Blickwinkel in Hundertstel Grad von 3 m Augenhöhe, mit Erdkrümmung (Strahlenbrechung 0,13)
  const lagen = LAGEN.map(([ab, bis], lage) => [lage ? ab : NAH[id] ?? ab, bis]).map(([von, bis]) => Array.from({ length: 360 / SCHRITT }, (_, i) => {
    const p = profile[i * SCHRITT]; let best = 0;
    p.forEach((h, k) => { const d = (k / (p.length - 1)) * WEIT * 1000; if (h === null || h < 5 || d < von * 1000 || d >= bis * 1000) return; best = Math.max(best, (Math.atan((h - 3 - (d * d * 0.87) / 12_742_000) / d) * 18000) / Math.PI); });
    return Math.round(best);
  }));
  alle[id] = { schritt: SCHRITT, lagen };
  console.log(`${id}: höchster Winkel je Kulisse ${lagen.map((l) => { const m = Math.max(...l); return `${(m / 100).toFixed(1)}° in ${l.indexOf(m) * SCHRITT}°`; }).join(', ')}`);
}
writeFileSync(ZIEL, JSON.stringify(alle));
