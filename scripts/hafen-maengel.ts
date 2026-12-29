// Was sieht in einem Hafen falsch aus? Sucht in allen Häfen nach Mängeln, die schon mehrfach durchgerutscht sind (docs/haefen-ausbauen.md).
// Aufruf: npx tsx scripts/hafen-maengel.ts [--kurz] [--streng] [--merken] [<hafen> …]   (ohne Namen: alle; --kurz: nur die Tabelle)
//   --streng  Teil von `npm test`: Neue Häfen müssen die Grenzen unten einhalten. Was am 2026-12-28 schon schlecht war, steht in
//             scripts/data/hafen-maengel.json und darf nicht schlimmer werden
//   --merken  nach einer Verbesserung: senkt die Werte in dieser Datei. Erhöhen oder ergänzen nur von Hand, mit `grund` (z. B. „Dalbensteg, liegt laut Foto frei“)
//   Dächer    Häuser von 30 bis 1200 m², die im Bild flach sind, ohne dass die Karte ein Flachdach nennt. Rechnet wie src/view/haeuser.ts und harborView.ts
//   Stege     Stege, die weder selbst noch über andere Stege Land oder Mole erreichen. Manche liegen wirklich frei (Dalbenstege, Pontons): am Foto prüfen
//   Hochbau   Häuser, die ganz im Wasser oder auf einem Steg stehen und höher als 6 m sind
//   Wirkungslos  Einträge in plans/index.ts, die in diesem Hafen nichts bewirken

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ladePlan, PLANS } from '../src/hafen/plans';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { HARBOR_BOATS } from '../src/model/boats';
import { satteldach } from '../src/view/mauerwerk';
import { neubau, walmFuer } from '../src/view/haeuser';

type P = [number, number];
const flaeche = (p: P[]) => p.reduce((s, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return s + ax * by - bx * ay; }, 0) / 2;
const innen = (p: P[], x: number, y: number) => p.reduce((c, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
const abstand = (p: P[], x: number, y: number) => innen(p, x, y) ? 0 : Math.min(...p.map(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)); return Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y); }));
/** Umriss mit einem Punkt alle 2 m */
const dicht = (p: P[]) => p.flatMap(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2)); return Array.from({ length: n }, (_, k): P => [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]); });
const kasten = (p: P[]) => [Math.min(...p.map((v) => v[0])), Math.min(...p.map((v) => v[1])), Math.max(...p.map((v) => v[0])), Math.max(...p.map((v) => v[1]))];
const mitte = (p: P[]): P => [p.reduce((s, v) => s + v[0], 0) / p.length, p.reduce((s, v) => s + v[1], 0) / p.length];
/** So nah (m) gelten zwei Flächen als verbunden */
const NAH = 1.5;
/** Grenzen für neue Häfen: Anteil flacher Dächer (%), Stege ohne Land, hohe Häuser im Wasser */
const GRENZE = [10, 0, 0] as const, WAS = ['% flache Dächer', 'Stege ohne Land', 'hohe Häuser im Wasser'];
interface Altlast { dach?: number; stege?: number; hoch?: number; ohne?: string[]; grund?: string }
const DATEI = join(import.meta.dirname, 'data/hafen-maengel.json'), ART = ['dach', 'stege', 'hoch'] as const;

const arg = process.argv.slice(2), kurz = arg.includes('--kurz'), namen = arg.filter((a) => !a.startsWith('--'));
const boot = HARBOR_BOATS.find((b) => b.id === 'hr352')!, zeilen: { id: string; text: string; wert: [number, number, number]; ohne: string[]; schwere: number; mehr: string[] }[] = [];
for (const cfg of PLANS.filter((p) => !namen.length || namen.includes(p.id))) {
  await ladePlan(cfg.id);
  const h = buildPlanHarbor(boot, cfg), mehr: string[] = [], stil = h.haeuser, land = stil?.land;
  // Dächer
  let haeuser = 0, flach = 0; const orte: [number, string][] = [];
  if (!stil?.gemessen) for (const b of [...h.buildings, ...(h.stadt ?? [])]) {
    if (!b.pts) continue;
    const f = Math.abs(flaeche(b.pts)); if (f < 30 || f > 1200) continue;
    if (h.umgebung?.flach.some(([x, y]) => innen(b.pts!, x, y))) continue;
    haeuser++;
    const p = flaeche(b.pts) > 0 ? b.pts : [...b.pts].reverse();
    if (!b.zelt && satteldach(p, b.h)) continue;
    const hoch = b.h - (b.boden ?? 1.3); if (neubau(land, f, hoch, b.dach)) continue; // echtes Flachdach
    const w = walmFuer(land ?? 'dk', p, land ? f : Math.min(f, 2500), land ? hoch : 0, b.dach);
    if (w && (land !== 'hr' || Math.max(...w.flat().map((v) => v[2])) <= 5)) continue;
    flach++; const [x, y] = mitte(p); orte.push([f, `${x.toFixed(0)},${y.toFixed(0)} (${f.toFixed(0)} m²)`]);
  }
  const anteil = haeuser ? Math.round((100 * flach) / haeuser) : 0;
  if (flach) mehr.push(`flache Dächer, größte: ${orte.sort((a, b) => b[0] - a[0]).slice(0, 6).map((o) => o[1]).join(', ')}`);
  // Stege ohne Verbindung
  const fest = h.areas.filter((a) => a.kind !== 'steg').map((a) => a.pts), stege = h.areas.filter((a) => a.kind === 'steg').map((a) => ({ pts: a.pts, rand: dicht(a.pts), k: kasten(a.pts) }));
  const nah = (a: (typeof stege)[number], b: P[]) => { const k = kasten(b); return k[0] < a.k[2] + NAH && k[2] > a.k[0] - NAH && k[1] < a.k[3] + NAH && k[3] > a.k[1] - NAH && (a.rand.some(([x, y]) => abstand(b, x, y) < NAH) || dicht(b).some(([x, y]) => abstand(a.pts, x, y) < NAH)); };
  const los = new Set(stege.filter((s) => !fest.some((f) => nah(s, f))));
  for (let neu = true; neu;) { neu = false; for (const s of los) if (stege.some((t) => !los.has(t) && nah(s, t.pts))) { los.delete(s); neu = true; } }
  const gruppen: (typeof stege)[] = [], rest = new Set(los);
  for (const s of los) { if (!rest.delete(s)) continue; const g = [s]; for (const t of g) for (const u of rest) if (nah(t, u.pts)) { rest.delete(u); g.push(u); } gruppen.push(g); }
  // Was am Kartenrand liegt oder darüber hinausragt, hat sein Land außerhalb: zählt nicht
  const imBild = (g: { x: number; y: number }) => { const b = h.bounds; return g.x > b.x0 + 30 && g.x < b.x1 - 30 && g.y > b.y0 + 30 && g.y < b.y1 - 30; };
  const lose = gruppen.map((g) => { const alle = g.flatMap((s) => s.rand), weit = Math.min(...alle.map(([x, y]) => Math.min(...fest.map((f) => abstand(f, x, y))))), [x, y] = mitte(alle), k = kasten(alle); return { n: g.length, weit, x, y, l: Math.hypot(k[2] - k[0], k[3] - k[1]) }; }).filter((g) => g.l > 4 && imBild(g)).sort((a, b) => b.l - a.l);
  if (lose.length) mehr.push(`Stege ohne Land: ${lose.slice(0, 8).map((g) => `${g.x.toFixed(0)},${g.y.toFixed(0)} (${g.l.toFixed(0)} m lang, ${g.weit.toFixed(0)} m bis Land)`).join(', ')}${lose.length > 8 ? ` und ${lose.length - 8} weitere` : ''}`);
  // Hochbau im Wasser
  const hoch = stil?.gemessen ? [] : [...h.buildings, ...(h.stadt ?? [])].filter((b) => b.pts && b.h - (b.boden ?? 1.3) > 6 && !dicht(b.pts).concat([mitte(b.pts)]).some(([x, y]) => fest.some((f) => innen(f, x, y))) && !(h.wahrzeichen ?? []).some((w) => Math.hypot(w.x - mitte(b.pts!)[0], w.y - mitte(b.pts!)[1]) < 40));
  if (hoch.length) mehr.push(`hohe Häuser im Wasser oder auf Stegen: ${hoch.map((b) => `${mitte(b.pts!).map((v) => v.toFixed(0)).join(',')} (${(b.h - (b.boden ?? 1.3)).toFixed(0)} m hoch, ${Math.abs(flaeche(b.pts!)).toFixed(0)} m²)`).join(', ')}`);
  // Einträge ohne Wirkung
  const ohne = [cfg.fachwerk && land !== 'dk' && land !== 'de' && 'fachwerk', cfg.geschosse && !stil && !cfg.ferienhaeuser && 'geschosse'].filter(Boolean) as string[];
  if (ohne.length) mehr.push(`ohne Wirkung: ${ohne.join(', ')}`);
  zeilen.push({ id: cfg.id, wert: [anteil, lose.length, hoch.length], ohne, schwere: flach + 40 * lose.length + 100 * hoch.length, mehr,
    text: `${cfg.id.padEnd(20)} ${(cfg.land ?? 'DK').padEnd(3)} ${(stil?.gemessen ? 'vermessen' : land ?? 'keine').padEnd(9)} ${`${flach}/${haeuser}`.padStart(9)} ${`${anteil} %`.padStart(6)} ${String(lose.length).padStart(6)} ${String(hoch.length).padStart(8)}  ${ohne.join(', ')}` });
}
console.log(`${'Hafen'.padEnd(20)} Land Bauweise   flach/Häuser      Stege  Hochbau  ohne Wirkung`);
for (const z of zeilen.sort((a, b) => b.schwere - a.schwere)) { console.log(z.text); if (!kurz) for (const m of z.mehr) console.log(`    ${m}`); }

const altlasten: Record<string, Altlast> = JSON.parse(readFileSync(DATEI, 'utf8'));
if (arg.includes('--merken')) {
  for (const z of zeilen) { const a = altlasten[z.id]; if (!a) continue; ART.forEach((k, i) => { if (a[k] !== undefined && z.wert[i] < a[k]) { if (z.wert[i] > GRENZE[i]) a[k] = z.wert[i]; else delete a[k]; } }); if (a.ohne && !(a.ohne = a.ohne.filter((o) => z.ohne.includes(o))).length) delete a.ohne; if (!a.ohne && !ART.some((k) => a[k] !== undefined)) delete altlasten[z.id]; }
  writeFileSync(DATEI, `{\n${Object.entries(altlasten).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
}
if (arg.includes('--streng')) {
  const zuviel = zeilen.flatMap((z) => [...ART.flatMap((k, i) => { const darf = Math.max(GRENZE[i], altlasten[z.id]?.[k] ?? 0); return z.wert[i] > darf ? [`${z.id}: ${z.wert[i]} ${WAS[i]}, erlaubt ${darf}`] : []; }), ...z.ohne.filter((o) => !altlasten[z.id]?.ohne?.includes(o)).map((o) => `${z.id}: Eintrag \`${o}\` hat keine Wirkung`)]);
  for (const t of zuviel) console.log(`FEHLER  ${t}`);
  console.log(zuviel.length ? 'Abhilfe: docs/haefen-ausbauen.md, Abschnitt „Abnahme“' : `OK  Hafenmängel: ${zeilen.length} Häfen, ${Object.keys(altlasten).length} mit Altlasten`);
  if (zuviel.length) process.exitCode = 1;
}
