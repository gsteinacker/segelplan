import * as THREE from 'three';
import { baueFelsband, baueUferfels, UFER_SCHRITT, type Felspunkt, type Uferpunkt } from './uferfels';
import { baueBildbaeume, type Bildbaum } from './baumbild';
import { buildPalmen } from './palmen';
import { buildAgaven, buildBluehend, buildSchafe } from './kuestenleben';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beweidet, hoeheAt, type Harbor } from '../hafen/harbor';
import { BESTELLT, bestelle, type Felder } from './felder';
import { buildNaturufer } from './naturufer';
import { bandHoehe, BOESCHUNG, buildUferband } from './uferband';
import { buildKleinteile, rettung } from './kleinteile';

// Landschaft im Hafenkino: Wo Pflaster, Sand und Gras liegen, wo flache Hügel und Bäume stehen. Alles erfunden
// (Faustregeln), aus den Daten kommen Uferlinie, Gebäude, Stege, Poller und – soweit in OpenStreetMap verzeichnet –
// einzelne Bäume, Wald, Gebüsch, Äcker und Strände (h.umgebung). Erfunden: Pflaster rund um Häuser, Poller und
// Stegwurzeln, Sand und Strandgras am Ufer, Hügel und Bäume nur weiter landeinwärts. Nur Darstellung, keine Physik.
// Häfen mit `details` im Import bekommen dazu Wege, Hecken, Deiche, Gräben, Teiche und Kleinteile aus der Karte; Breiten, Höhen und Gartenbäume sind geschätzt.

type P = [number, number];

function hash(x: number, y: number) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
function rauschen(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const glatt = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Abstand (m) jeder Zelle zur nächsten Startzelle, zwei Durchläufe (Chamfer 3-4) */
function abstand(start: Uint8Array, nx: number, ny: number, zelle: number): Float32Array {
  const d = new Float32Array(nx * ny).fill(1e9);
  for (let i = 0; i < d.length; i++) if (start[i]) d[i] = 0;
  const a = zelle, b = zelle * Math.SQRT2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + a);
    if (j > 0) { v = Math.min(v, d[k - nx] + a); if (i > 0) v = Math.min(v, d[k - nx - 1] + b); if (i < nx - 1) v = Math.min(v, d[k - nx + 1] + b); }
    d[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = d[k];
    if (i < nx - 1) v = Math.min(v, d[k + 1] + a);
    if (j < ny - 1) { v = Math.min(v, d[k + nx] + a); if (i < nx - 1) v = Math.min(v, d[k + nx + 1] + b); if (i > 0) v = Math.min(v, d[k + nx - 1] + b); }
    d[k] = v;
  }
  return d;
}

const inPoly = (p: P[], x: number, y: number) => { let r = false; p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) r = !r; }); return r; };

export interface Landschaft {
  /** Maske für landMaterial: Rot Pflaster, Grün Sand, Blau Acker */
  maske: THREE.Texture;
  rechteck: THREE.Vector4;
  /** bestellte Felder (Dänemark), sonst null */
  felder: Felder | null;
  /** Hügel und Bäume */
  group: THREE.Group;
  /** Hügel; bekommt das Material der Landflächen */
  huegel: THREE.Mesh | null;
  /** Schären: Felsband am Ufer, bekommt das Material des Lands */
  uferband: THREE.Group | null;
  /** Schären: Höhe des Bodens an Land (m), wie gezeichnet; für Crew, Haken und Leinen */
  boden: ((x: number, y: number) => number) | null;
}

export function buildLandschaft(h: Harbor): Landschaft {
  const b = h.bounds, w = b.x1 - b.x0, hh = b.y1 - b.y0;
  const zelle = Math.max(2, Math.sqrt((w * hh) / 600000));
  const nx = Math.ceil(w / zelle), ny = Math.ceil(hh / zelle);
  // Polygone rastern: Canvas, Zeile 0 = Süden (y0)
  const cv = document.createElement('canvas');
  cv.width = nx; cv.height = ny;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const pfad = (pts: P[]) => { c.beginPath(); pts.forEach(([x, y], i) => { const px = (x - b.x0) / zelle, py = (y - b.y0) / zelle; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); };
  const lies = (): Uint8Array => { const d = c.getImageData(0, 0, nx, ny).data, r = new Uint8Array(nx * ny); for (let i = 0; i < r.length; i++) r[i] = d[i * 4] > 127 ? 1 : 0; return r; };
  c.fillStyle = '#fff';
  for (const a of h.areas) if (a.kind !== 'steg') { pfad(a.pts); c.fill(); }
  const land = lies();
  c.clearRect(0, 0, nx, ny);
  for (const g of [...h.buildings, ...(h.stadt ?? [])]) if (g.pts) { pfad(g.pts as P[]); c.fill(); }
  const haus = lies();
  c.clearRect(0, 0, nx, ny);
  // Asphalt und Pflaster ganzer Hafenviertel und ein Streifen an jedem Stadtkai (Poller alle 6 m; mit dem weichen Rand rund 12 m breit, geschätzt); eingetragene Grünflächen darin bleiben grün
  for (const p of [...(h.pflaster ?? []), ...(h.parkflaeche ?? [])]) { pfad(p); c.fill(); }
  for (const p of h.points) if (p.kai) { c.beginPath(); c.arc((p.x - b.x0) / zelle, (p.y - b.y0) / zelle, 9 / zelle, 0, 7); c.fill(); }
  c.globalCompositeOperation = 'destination-out'; for (const f of h.umgebung?.flaechen ?? []) if (f.art === 'gras') { pfad(f.pts); c.fill(); } c.globalCompositeOperation = 'source-over';
  for (const a of h.areas) if (a.kind === 'steg') { pfad(a.pts); c.fill(); }
  for (const p of h.points) if (p.kind === 'poller') { c.beginPath(); c.arc((p.x - b.x0) / zelle, (p.y - b.y0) / zelle, 1, 0, 7); c.fill(); }
  // Promenade: von der Kante bis vor die Häuser gepflastert, Land rechts der Linie
  c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, 3 / zelle);
  for (const line of h.promenade ?? []) for (const ab of [3, 12]) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], l = Math.hypot(bx - ax, by - ay), px = ((by - ay) / l) * ab, py = (-(bx - ax) / l) * ab;
    c.beginPath(); c.moveTo((ax + px - b.x0) / zelle, (ay + py - b.y0) / zelle); c.lineTo((bx + px - b.x0) / zelle, (by + py - b.y0) / zelle); c.stroke();
  }
  const hafenStart = lies();
  for (let i = 0; i < haus.length; i++) if (haus[i]) hafenStart[i] = 1;

  // Flächen aus OpenStreetMap: je Art ein Raster
  const flaeche = (...arten: string[]) => {
    c.clearRect(0, 0, nx, ny);
    for (const f of h.umgebung?.flaechen ?? []) if (arten.includes(f.art)) { pfad(f.pts); c.fill(); }
    return lies();
  };
  const wald = flaeche('wald'), busch = flaeche('busch'), acker = flaeche('acker'), strand = flaeche('sand');
  const erfasst = flaeche('wald', 'busch', 'gras', 'acker', 'sand', 'wein', 'hain');

  // Kartendetails: Wege, Deiche, Teiche und Grundstücke als Raster (Wege mit weichem Rand)
  const { linien = [], teiche = [], gaerten = [] } = h.umgebung ?? {}, dinge = [...h.umgebung?.dinge ?? []], detail = !!h.umgebung?.linien;
  const striche = (arten: string[], breit: number): Uint8ClampedArray => {
    c.clearRect(0, 0, nx, ny); c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, breit / zelle); c.lineCap = c.lineJoin = 'round';
    for (const l of linien) if (arten.includes(l.art)) { c.beginPath(); l.pts.forEach(([x, y], i) => { const px = (x - b.x0) / zelle, py = (y - b.y0) / zelle; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke(); }
    return c.getImageData(0, 0, nx, ny).data;
  };
  const umrisse = (l: P[][]) => { c.clearRect(0, 0, nx, ny); for (const p of l) { pfad(p); c.fill(); } return lies(); };
  const schotter = detail ? striche(['weg'], h.kueste ? 2.2 : 3.4) : null, strasse = detail ? striche(['weg'], 4.5) : null, spur = detail ? striche(['grasweg'], 2.6) : null, graben = detail ? striche(['graben'], 1.6) : null;
  const deich = detail ? striche(['deich'], 1) : null, teich = umrisse(teiche), garten = umrisse(gaerten);

  const wasser = new Uint8Array(nx * ny);
  for (let i = 0; i < land.length; i++) wasser[i] = land[i] ? 0 : 1;
  const dWasser = abstand(wasser, nx, ny, zelle), dHafen = abstand(hafenStart, nx, ny, zelle), dHaus = abstand(haus, nx, ny, zelle);
  // Mit Kartendetails liegt Pflaster nur am Hafen, um die Häuser wächst Gras bis an die Wand
  const dKai = detail ? abstand(hafenStart.map((v, i) => (v && !haus[i] ? 1 : 0)), nx, ny, zelle) : dHafen, dTeich = teiche.length ? abstand(teich, nx, ny, zelle) : null;
  // Dicht bebaut (Altstadt): dort ist zwischen den Häusern gepflastert wie ohne Kartendetails. Anteil der Hausflächen an der Landfläche im Umkreis von 40 m (Schwellen geschätzt)
  const dichte = new Float32Array(nx * ny);
  if (detail) {
    const summe = (f: Uint8Array) => { const q = new Float64Array((nx + 1) * (ny + 1)); for (let j = 0; j < ny; j++) for (let i = 0, z = 0; i < nx; i++) { z += f[j * nx + i] ? 1 : 0; q[(j + 1) * (nx + 1) + i + 1] = q[j * (nx + 1) + i + 1] + z; } return q; };
    const sh = summe(haus), sl = summe(land), R = Math.round(40 / zelle);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const i0 = Math.max(0, i - R), i1 = Math.min(nx, i + R + 1), j0 = Math.max(0, j - R) * (nx + 1), j1 = Math.min(ny, j + R + 1) * (nx + 1), in4 = (q: Float64Array) => q[j1 + i1] - q[j0 + i1] - q[j1 + i0] + q[j0 + i0];
      dichte[j * nx + i] = in4(sh) / Math.max(1, in4(sl));
    }
  }
  const gemauert = (x: number, y: number) => !!h.kaimauer?.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
  const dDeich = deich ? abstand(Uint8Array.from({ length: nx * ny }, (_, i) => (deich[i * 4 + 3] > 100 ? 1 : 0)), nx, ny, zelle) : null;

  const bebaut = flaeche(...BESTELLT), felder = bebaut.some(Boolean) ? bestelle(h, nx, ny, zelle, (k) => !!bebaut[k] && !!land[k] && !haus[k] && !teich[k] && !wald[k] && dWasser[k] > 9 && dHaus[k] > 8 && (schotter?.[k * 4 + 3] ?? 0) < 40 && (spur?.[k * 4 + 3] ?? 0) < 40, (k) => dWasser[k]) : null;

  // Maske: Pflaster bis ~7 m um Häuser, ~12 m um Poller und Stegwurzeln; Sand die ersten 2–8 m am Wasser
  const bild = c.createImageData(nx, ny);
  const huegel = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = b.x0 + (i + 0.5) * zelle, y = b.y0 + (j + 0.5) * zelle;
    const stoer = (rauschen(x / 9, y / 9) - 0.5) * 6;
    const stadt = 1 - glatt(5, 9, Math.min(dHaus[k] + stoer * 0.6, dHafen[k] + stoer - 5));
    // Straßen der Altstadt gepflastert statt Kies; schon bei lockererer Bebauung als die Höfe (Schwellen geschätzt, OSM-Beläge sind nicht eingelesen)
    const gasse = strasse ? (strasse[k * 4 + 3] / 255) * glatt(0.13, 0.2, dichte[k]) : 0;
    const pflaster = !detail ? stadt : Math.max(gasse, 1 - glatt(1.5, 4, dKai[k] + stoer * 0.4), stadt * glatt(0.24, 0.34, dichte[k]), gemauert(x, y) ? 1 - glatt(12, 15, dWasser[k]) : 0, h.riva && inPoly(h.riva, x, y) ? 1 : 0, h.parkflaeche?.some((p) => inPoly(p, x, y)) ? 1 : 0);
    let sand = (1 - glatt(1.5, 4 + rauschen(x / 25, y / 25) * 5, dWasser[k])) * (1 - pflaster);
    // Schotterweg hell wie Kies, Graswege, Grabenränder und Teichufer trocken und gelblich
    if (detail) sand = Math.max(sand, (schotter![k * 4 + 3] / 255) * (h.kueste ? 0.72 : 1) * (1 - pflaster), (spur![k * 4 + 3] / 255) * 0.62, (graben![k * 4 + 3] / 255) * 0.42, dTeich ? 0.45 * (1 - glatt(1, 5, dTeich[k])) : 0);
    bild.data[k * 4] = Math.round(pflaster * 255);
    // Unter Pflaster ist der Sandkanal frei: dort steht, wo eine Gasse verläuft
    bild.data[k * 4 + 1] = Math.round((pflaster > 0.6 ? gasse : strand[k] ? 1 : sand) * 255);
    bild.data[k * 4 + 2] = felder ? (felder.textur.image.data![k * 4 + 3] ? 255 : 0) : acker[k] && dWasser[k] > 6 ? 255 : 0;
    bild.data[k * 4 + 3] = 255;
    // Hügel: erst 20 m hinter dem Ufer und weg vom Hafen, bis gut 5 m hoch (Faustregel für flache Inseln)
    if (land[k]) huegel[k] = h.hoehen ? hoeheAt(h.hoehen, x, y) : glatt(18, 60, dWasser[k]) * glatt(18, 40, dHafen[k]) * glatt(6, 14, dHaus[k])
      * Math.max(0, rauschen(x / 70, y / 70) * 0.8 + rauschen(x / 23, y / 23) * 0.35 - 0.3) * 6;
  }
  // Schären: Das Laserscan-Gelände ist auf 6 m vergröbert und zu glatt; runde Buckel von 5 bis 12 m geben dem Fels Form (geschätzt, nur Bild und Crew)
  if (h.granit) for (let k = 0; k < huegel.length; k++) if (land[k]) {
    const x = b.x0 + ((k % nx) + 0.5) * zelle, y = b.y0 + (Math.floor(k / nx) + 0.5) * zelle;
    huegel[k] = Math.max(0, huegel[k] + (1.1 * (rauschen(x / 11, y / 11) - 0.5) + 0.5 * (rauschen(x / 5, y / 5) - 0.5)) * glatt(2, 8, dWasser[k]) * glatt(4, 10, dHaus[k]) * glatt(8, 20, dHafen[k]));
  }
  // Am Wasser läuft der Hang flach aus, sonst ragt das grobe Höhenfeld über die Uferkante
  const kante = Math.max(1, Math.round(4 / zelle)) * zelle * 2.5;
  if (h.hoehen) for (let k = 0; k < huegel.length; k++) if (huegel[k]) huegel[k] *= glatt(kante, kante + 6, dWasser[k]);
  // Felsküste: Gleich hinter dem Ufer liegt der Boden gut einen Meter höher (nach Foto geschätzt), davor das Felsband aus uferfels.ts
  if (h.kueste) for (let k = 0; k < huegel.length; k++) if (land[k] && !strand[k]) huegel[k] += (h.uferbaenke ? 0.35 : 1) * (0.9 + 1.4 * rauschen((k % nx) * zelle / 40, Math.floor(k / nx) * zelle / 40)) * glatt(3, 8, dWasser[k]) * glatt(30, 50, dHafen[k]) * glatt(5, 14, dHaus[k]);
  // Teiche liegen eben in der Wiese; Deiche sind auf Birkholm gut mannshoch (geschätzt), Krone etwa 2 m breit
  const teichHoehe = teiche.map((p) => { let m = Infinity; for (const [x, y] of p) { const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle); if (i >= 0 && j >= 0 && i < nx && j < ny) m = Math.min(m, huegel[j * nx + i]); } return isFinite(m) ? m : 0; });
  teiche.forEach((p, n) => {
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), r = 7, z = (v: number, o: number, max: number) => Math.max(0, Math.min(max, Math.floor((v - o) / zelle)));
    for (let j = z(Math.min(...ys) - r, b.y0, ny - 1); j <= z(Math.max(...ys) + r, b.y0, ny - 1); j++) for (let i = z(Math.min(...xs) - r, b.x0, nx - 1); i <= z(Math.max(...xs) + r, b.x0, nx - 1); i++) { const k = j * nx + i, t = glatt(3, r, dTeich![k]); huegel[k] = Math.min(huegel[k], teichHoehe[n]) * (1 - t) + huegel[k] * t; }
  });
  // Raps und Korn stehen gut kniehoch bis brusthoch: Vom Boot aus sieht man vor allem die Kante des Felds
  if (felder) for (let k = 0; k < huegel.length; k++) huegel[k] += felder.hoehe(k);
  if (dDeich) for (let k = 0; k < huegel.length; k++) if (land[k] && dDeich[k] < 5.5 && dWasser[k] > 2) huegel[k] += 1.5 * (1 - glatt(1, 5.5, dDeich[k])) * glatt(2, 7, dWasser[k]) * glatt(3, 8, dHaus[k]);
  // Das Netz unten hat 4-m-Felder: Was näher als eine Felddiagonale am Wasser höher liegt, ragte als Zacke über die Kante (Deich in Vlieland). An der Felsküste deckt das Felsband die Kante
  const diagonale = Math.max(1, Math.round(4 / zelle)) * zelle * Math.SQRT2 + zelle;
  if (!h.kueste) for (let k = 0; k < huegel.length; k++) if (huegel[k]) huegel[k] *= glatt(diagonale, diagonale + 4, dWasser[k]);
  // Steile Uferhänge (über 35°) sind hier abgebrochen und zeigen sandigen Lehm (Foto der Ochseninseln)
  if (h.fern) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i; if (!huegel[k] || dWasser[k] > 26) continue;
    const steil = Math.hypot(huegel[k + 1] - huegel[k - 1], huegel[k + nx] - huegel[k - nx]) / (2 * zelle);
    bild.data[k * 4 + 1] = Math.max(bild.data[k * 4 + 1], Math.round(255 * glatt(0.6, 0.85, steil + (rauschen(i / 9, j / 9) - 0.5) * 0.3)));
  }
  c.putImageData(bild, 0, 0);
  const maske = new THREE.CanvasTexture(cv);
  maske.flipY = false;
  maske.colorSpace = THREE.NoColorSpace;
  maske.minFilter = maske.magFilter = THREE.LinearFilter;
  maske.generateMipmaps = false;
  const rechteck = new THREE.Vector4(b.x0, b.y0, nx * zelle, ny * zelle);

  const group = new THREE.Group();
  const LAND_TOP = 1.3;
  // Hügel als Höhenfeld in 4-m-Schritten, nur wo es höher als die Landfläche ist
  const s = Math.max(1, Math.round(4 / zelle)), mx = Math.floor(nx / s), my = Math.floor(ny / s);
  const granit = !!h.granit;
  // Uferband der Schären: Gelände bilinear zwischen den Zellmitten, Abstand zum Wasser und Hafen aus den Rastern
  let uferband: THREE.Group | null = null, boden: ((x: number, y: number) => number) | null = null;
  if (granit) {
    const bil = (f: Float32Array, x: number, y: number) => { const u = (x - b.x0) / zelle - 0.5, v = (y - b.y0) / zelle - 0.5, i = Math.max(0, Math.min(nx - 2, Math.floor(u))), j = Math.max(0, Math.min(ny - 2, Math.floor(v))), fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j)), k = j * nx + i;
      return (f[k] * (1 - fu) + f[k + 1] * fu) * (1 - fv) + (f[k + nx] * (1 - fu) + f[k + nx + 1] * fu) * fv; };
    const gel = (x: number, y: number) => LAND_TOP + Math.max(0, bil(huegel, x, y)), kai = (x: number, y: number) => 1 - glatt(4, 10, Math.min(bil(dHafen, x, y), bil(dHaus, x, y) + 2));
    uferband = buildUferband(h.areas.filter((a) => a.kind === 'land').map((a) => a.pts), gel, (x, y) => bil(dWasser, x, y), kai, new THREE.MeshStandardMaterial());
    group.add(uferband);
    boden = (x, y) => { const d = bil(dWasser, x, y); return d < BOESCHUNG ? bandHoehe(d, gel(x, y), kai(x, y)) : gel(x, y); };
  }
  // Schären: die Netzpunkte liegen auf dem Boden samt Böschung (boden), damit zwischen Netz und Uferband keine Löcher bleiben
  const hoehe = (i: number, j: number) => (boden ? boden(b.x0 + i * s * zelle, b.y0 + j * s * zelle) - LAND_TOP - 0.02 : huegel[Math.min(ny - 1, j * s) * nx + Math.min(nx - 1, i * s)]);
  const pos: number[] = [], idx: number[] = [], nr = new Map<number, number>();
  const ecke = (i: number, j: number) => {
    const key = j * (mx + 1) + i; let n = nr.get(key);
    if (n === undefined) { n = pos.length / 3; nr.set(key, n); pos.push(b.x0 + i * s * zelle, LAND_TOP - 0.05 + hoehe(i, j), -(b.y0 + j * s * zelle)); }
    return n;
  };
  // Gleichmäßiges Gelände in größeren Feldern (bis 32 m): Wo kein Punkt um mehr als 4 cm abweicht, sieht man keinen Unterschied, spart aber die meisten
  // Dreiecke. Feine Spalten am Rand großer Felder fallen nicht auf, darunter liegt die Landfläche in derselben Farbe
  const erledigt = new Uint8Array(mx * my);
  // Schären: Das Gelände deckt alles Land bis auf das Uferband (uferband.ts), auch ebene Flächen; die Landfläche darunter liegt nur knapp über dem Wasser
  const drin = (i: number, j: number) => { const k = Math.min(ny - 1, j * s) * nx + Math.min(nx - 1, i * s); return !!land[k] && dWasser[k] >= 2; };
  const eben = (i: number, j: number, q: number) => {
    const a = hoehe(i, j), bb = hoehe(i + q, j), cc = hoehe(i + q, j + q), d = hoehe(i, j + q);
    if (granit ? ![[i, j], [i + q, j], [i + q, j + q], [i, j + q]].every(([u, v]) => drin(u, v)) : Math.min(a, bb, cc, d) < 0.1) return false;
    for (let v = 0; v <= q; v++) for (let u = 0; u <= q; u++) {
      if (u < q && v < q && erledigt[(j + v) * mx + i + u]) return false;
      const x = u / q, y = v / q, soll = x > y ? a + (bb - a) * x + (cc - bb) * y : a + (cc - d) * x + (d - a) * y;
      if (Math.abs(hoehe(i + u, j + v) - soll) > 0.04) return false;
    }
    return true;
  };
  for (const q of [8, 4, 2]) for (let j = 0; j + q <= my; j += q) for (let i = 0; i + q <= mx; i += q) if (eben(i, j, q)) {
    for (let v = 0; v < q; v++) erledigt.fill(1, (j + v) * mx + i, (j + v) * mx + i + q);
    const a = ecke(i, j), cc = ecke(i + q, j + q); idx.push(a, ecke(i + q, j), cc, a, cc, ecke(i, j + q));
  }
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    if (erledigt[j * mx + i] || (granit ? !(drin(i, j) && drin(i + 1, j) && drin(i, j + 1) && drin(i + 1, j + 1)) : Math.max(hoehe(i, j), hoehe(i + 1, j), hoehe(i, j + 1), hoehe(i + 1, j + 1)) < 0.06)) continue;
    const a = ecke(i, j), bb = ecke(i + 1, j), cc = ecke(i + 1, j + 1), d = ecke(i, j + 1);
    idx.push(a, bb, cc, a, cc, d);
  }
  let huegelMesh: THREE.Mesh | null = null;
  if (idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    huegelMesh = new THREE.Mesh(g);
    huegelMesh.receiveShadow = true;
    group.add(huegelMesh);
  }

  // Bäume: Gruppen auf Gras, nicht am Ufer, nicht im Hafen, nicht in Häusern
  // Wo Bäume oder Flächen eingetragen sind, wachsen erfundene nur in Wald und Gebüsch; abseits davon weiß OpenStreetMap nichts,
  // dort bleibt der erfundene Bewuchs in halber Dichte
  const baeume: { x: number; y: number; z: number; s: number; t: number }[] = [];
  const echte = h.umgebung?.baeume ?? [];
  for (const [x, y] of echte) { const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle); if (i >= 0 && j >= 0 && i < nx && j < ny) erfasst[j * nx + i] = 1; }
  const dErfasst = abstand(erfasst, nx, ny, zelle);
  for (const [x, y] of echte) {
    const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle), k = j * nx + i;
    if (i >= 0 && j >= 0 && i < nx && j < ny && land[k] && !haus[k]) baeume.push({ x, y, z: LAND_TOP + huegel[k], s: 0.6 + hash(x, y * 2) * 0.6, t: hash(x * 3, y) });
  }
  const imDichten = (x: number, y: number) => !!h.dichterWald?.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
  // Gehölze nach Satellitenkarte: Wo sie vorliegt, wachsen keine erfundenen Bäume. Am Wasser dicht, dahinter lichter, denn vom Boot aus sieht man die vorderen Reihen
  const bd = h.umgebung?.baumdecke, bits = bd && atob(bd.m), buschBits = bd?.b && atob(bd.b), decke = (x: number, y: number, bits: string | undefined) => {
    if (!bd || !bits) return false;
    const i = Math.floor((x - bd.x0) / bd.cell), j = Math.floor((y - bd.y0) / bd.cell), n = j * bd.nx + i;
    return i >= 0 && j >= 0 && i < bd.nx && j < bd.ny && !!((bits.charCodeAt(n >> 3) >> (n & 7)) & 1);
  };
  const pinien = h.kueste === 'pinien', raster = pinien ? 8 : bd ? 6.5 : 7;
  for (let y = b.y0; y < b.y1; y += raster) for (let x = b.x0; x < b.x1; x += raster) {
    const jx = x + (hash(x, y) - 0.5) * raster, jy = y + (hash(y, x) - 0.5) * raster;
    const i = Math.floor((jx - b.x0) / zelle), j = Math.floor((jy - b.y0) / zelle);
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
    const k = j * nx + i;
    if (wald[k] && imDichten(jx, jy)) continue;
    if (h.grund === 'karst' && felder?.frucht(k)) continue; // dort stehen Reben und Ölbäume in Reihen
    if (bd && !garten[k]) {
      const baum = decke(jx, jy, bits), strauch = !baum && (busch[k] || decke(jx, jy, buschBits || undefined));
      if ((!baum && !strauch) || !land[k] || haus[k] || dWasser[k] < 5 || dHafen[k] < 9 || dHaus[k] < 4 || strand[k] || teich[k] || (schotter?.[k * 4 + 3] ?? 0) > 40) continue;
      const vorn = dWasser[k] < 24;
      if (strauch) { if (hash(jx * 1.3, jy * 0.7) < (vorn ? 0.5 : 0.3)) baeume.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: 0, t: hash(jx * 3, jy) }); continue; }
      if (hash(jx * 1.3, jy * 0.7) < (vorn ? 0.95 : h.kueste ? 0.45 : 0.2)) baeume.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: 0.9 + hash(jx, jy * 2) * 1.1, t: hash(jx * 3, jy) });
      // Unterholz am Ufer: Sonst sähe man unter den Kronen hindurch
      // An der Adria Macchia bis auf den Boden (nach Foto), sonst auch kleine Bäume
      if (dWasser[k] < 22 && h.kueste) { for (const [q, r] of [[2.4, -1.6], [-2, 1.8]]) if (hash(jy + q, jx * 3) < 0.85) baeume.push({ x: jx + q, y: jy + r, z: LAND_TOP - 0.2 + huegel[k], s: 0.05, t: hash(jy * 3, jx + q) }); }
      else if (dWasser[k] < 18 && hash(jy, jx * 3) < 0.85) baeume.push({ x: jx + 3, y: jy - 2, z: LAND_TOP - 0.8 + huegel[k], s: 0.05 + hash(jx * 5, jy) * 0.4, t: hash(jy * 3, jx) });
      continue;
    }
    if (!land[k] || haus[k] || dWasser[k] < (pinien ? 5 : 9) || (garten[k] ? dKai[k] < 25 || (schotter?.[k * 4 + 3] ?? 0) > 40 : dHafen[k] < 14) || dHaus[k] < 4 || acker[k] || strand[k] || teich[k]) continue;
    const dichte = pinien && !strand[k] ? 0.88 : wald[k] ? 0.95 : busch[k] ? 0.6 : garten[k] ? 0.42 : dErfasst[k] < 40 ? 0 : (glatt(0.45, 0.75, rauschen(jx / 45, jy / 45)) * 0.9 + 0.04) * (dErfasst[k] < 1e8 ? 0.5 : 1);
    if (hash(jx * 1.3, jy * 0.7) > dichte) continue;
    baeume.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: busch[k] && !pinien ? 0 : (garten[k] ? 0.35 : 0.7) + hash(jx, jy * 2) * 0.7, t: hash(jx * 3, jy) });
  }
  const bodenAn = (x: number, y: number) => { const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
  // Hecken: Sträucher dicht an dicht
  for (const l of linien) if (l.art === 'hecke') for (let n = 0, rest = 0.5; n + 1 < l.pts.length; n++) {
    const [ax, ay] = l.pts[n], [bx, by] = l.pts[n + 1], lang = Math.hypot(bx - ax, by - ay);
    for (; rest <= lang; rest += 1.5) { const x = ax + ((bx - ax) * rest) / lang, y = ay + ((by - ay) * rest) / lang, k = bodenAn(x, y); if (k >= 0 && land[k] && !haus[k]) baeume.push({ x, y, z: LAND_TOP - 0.35 + huegel[k], s: 0, t: hash(x * 3, y) * 0.75 }); }
    rest -= lang;
  }
  // Obergrenze: Es bleiben vor allem die Bäume nahe am Startpunkt, zum Rand hin wird der Wald lichter statt an einer Kante zu enden. Vorher endete der Wald in großen Ausschnitten mitten im Süden
  // In der Ankerbucht zählt die Nähe zum Ankerplatz: Der Start liegt draußen
  const start = pinien || bd ? h.tasks.ankern?.zone ?? h.tasks.frei?.start : h.tasks.frei?.start;
  // Dichter Hochwald: hohe Bäume, deren Kronen sich berühren. Er zählt zur Obergrenze, fällt ihr aber nicht zum Opfer
  const hochwald: typeof baeume = [];
  const palmen = (h.umgebung?.palmen ?? []).flatMap(([x, y]) => { const k = bodenAn(x, y); return k >= 0 && land[k] && !haus[k] ? [{ x, y, z: LAND_TOP + huegel[k] }] : []; });
  if (palmen.length) group.add(buildPalmen(palmen));
  for (const [x0, y0, x1, y1] of h.dichterWald ?? []) for (let y = y0; y < y1; y += 6.5) for (let x = x0; x < x1; x += 6.5) {
    const jx = x + (hash(x, y) - 0.5) * 4, jy = y + (hash(y, x) - 0.5) * 4, i = Math.floor((jx - b.x0) / zelle), j = Math.floor((jy - b.y0) / zelle), k = j * nx + i;
    if (i < 0 || j < 0 || i >= nx || j >= ny || !wald[k] || !land[k] || dWasser[k] < 7 || dHaus[k] < 6 || dHafen[k] < 14) continue;
    hochwald.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: 2.1 + hash(jx, jy * 2) * 0.9, t: hash(jx * 3, jy) });
    // Unterholz, damit man nicht zwischen den Stämmen hindurchsieht
    if (hash(jx, jy) < 0.6) hochwald.push({ x: jx + 2.6, y: jy - 2, z: LAND_TOP + huegel[k], s: 0.12, t: hash(jy, jx) });
  }
  const hoechstens = (bd && h.kueste ? 6500 : pinien ? 4800 : bd && (!h.pflaster || h.gastro) /* kleiner Vorplatz statt Altstadt: Der Wald ringsum bleibt voll */ ? 4500 : 2500) - hochwald.length;
  if (h.kuehe) { const frei = baeume.filter((t) => !beweidet(h, t.x, t.y, 24)); baeume.splice(0, baeume.length, ...frei); }
  // Schären: Gebüsch in Gruppen zwischen den Felsen (nach Fotos aus Bohuslän, Mischung und Dichte geschätzt): dunkler, breiter Wacholder,
  // Heckenrosen und Schlehen in hellerem Grün, einzelne kleine Ebereschen und Birken dazwischen; eigene Tafeln mit Laub statt der Kiefern
  const gebuesch: Bildbaum[] = [];
  if (h.granit) for (let j = 0; j < ny; j += 3) for (let i = 0; i < nx; i += 3) {
    const k = j * nx + i, x0 = b.x0 + (i + 0.5) * zelle, y0 = b.y0 + (j + 0.5) * zelle;
    if (!land[k] || haus[k] || dWasser[k] < 4 || dHaus[k] < 5 || dHafen[k] < 8 || rauschen(x0 / 30 + 3, y0 / 30) < 0.52 || hash(x0 * 1.7, y0 * 2.3) > 0.3) continue;
    // in Mulden und Spalten, nicht auf den Kuppen
    const rings = [[6, 0], [-6, 0], [0, 6], [0, -6]].map(([u, v]) => { const q = bodenAn(x0 + u, y0 + v); return q < 0 ? huegel[k] : huegel[q]; });
    if (huegel[k] > rings.reduce((a, q) => a + q, 0) / 4 + 0.15) continue;
    const n = 3 + Math.floor(hash(y0 * 1.3, x0) * 5);
    for (let q = 0; q < n; q++) {
      const w = hash(x0 + q, y0 * 2) * 6.283, r = q ? 0.8 + hash(y0 + q * 3, x0) * 1.6 : 0, x = x0 + Math.cos(w) * r, y = y0 + Math.sin(w) * r, kk = bodenAn(x, y);
      if (kk < 0 || !land[kk] || haus[kk] || dWasser[kk] < 3) continue;
      const t = hash(x * 2.1, y * 1.7), art = hash(y * 3.7, x * 0.9), z = (boden ? boden(x, y) : LAND_TOP + huegel[kk]) - 0.08, farbe = new THREE.Color();
      if (art < 0.4) { farbe.setHSL(0.33 + t * 0.05, 0.3, 0.11 + t * 0.04); gebuesch.push({ x, y, z, t, strauch: true, form: 3, farbe, hoch: 0.9 + t * 0.6, breit: 1.6 + t * 1.0 }); }
      else if (art < 0.9) { farbe.setHSL(0.25 + t * 0.05, 0.38, 0.14 + t * 0.05); gebuesch.push({ x, y, z, t, strauch: true, form: 3, farbe, hoch: 1.4 + t * 1.0, breit: 1.8 + t * 1.2 }); }
      else { farbe.setHSL(0.26 + t * 0.04, 0.36, 0.15 + t * 0.04); gebuesch.push({ x, y, z, t, strauch: false, form: 1, farbe, hoch: 2.8 + t * 1.4, breit: 2.2 + t * 1.0 }); }
    }
  }
  if (baeume.length > hoechstens) { if (start) { const weit = (t: { x: number; y: number }) => Math.hypot(t.x - start.x, t.y - start.y) * (0.55 + 0.9 * hash(t.x * 7, t.y * 3)); baeume.sort((p, q) => weit(p) - weit(q)); } baeume.length = hoechstens; }
  baeume.push(...hochwald);
  // Bäume als gemalte Tafeln (baumbild.ts, ADR 0041); am Mittelmeer Kiefern mit hohem Stamm, einzelne Zypressen und Macchia (Mischung geschätzt)
  // Schären: niedrige, windzerzauste Kiefern und Wacholder, in Bläulichgrün statt Laub (nach Fotos, geschätzt)
  const sued = !!h.kueste || !!h.granit;
  // Haine und Reben (felder.ts): die nächsten am Startpunkt, sonst werden es zu viele
  const naechste = (l: Felder['pflanzen'], n: number) => (l.length <= n || !start ? l.slice(0, n) : [...l].sort((p, q) => Math.hypot(p.x - start.x, p.y - start.y) - Math.hypot(q.x - start.x, q.y - start.y)).slice(0, n));
  const gepflanzt = felder ? [...naechste(felder.pflanzen.filter((q) => !q.wein), 1500), ...naechste(felder.pflanzen.filter((q) => q.wein), 1200)].flatMap((q) => {
    const k = bodenAn(q.x, q.y), t = hash(q.x * 3, q.y); if (k < 0) return [];
    const farbe = new THREE.Color(); if (q.wein) farbe.setHSL(0.26, 0.5, 0.2 + t * 0.05); else farbe.setHSL(0.22, 0.17, 0.27 + t * 0.07); // Ölbaum silbrig graugrün
    return [{ x: q.x, y: q.y, z: LAND_TOP + huegel[k] - (q.wein ? 0.15 : 0.1), t, strauch: q.wein, ...(q.wein ? {} : { form: 1 }), farbe, hoch: q.wein ? 1.7 : 3.8 + t * 1.4, breit: q.wein ? 1.9 : 4.6 + t }];
  }) : [];
  if (gepflanzt.length) group.add(baueBildbaeume(gepflanzt, sued));
  if (baeume.length) group.add(baueBildbaeume(baeume.map((t) => {
    const hoch = t.s ? 5 + t.s * 5 : 1.8 + t.t, r = t.s ? 1.6 + t.s * 1.6 : 1.1 + t.t * 0.5, strauch = t.s < 0.12, farbe = new THREE.Color(), ort = { x: t.x, y: t.y, z: t.z - 0.25, t: t.t, strauch };
    if (h.granit && !strauch) {
      const form = t.t < 0.5 ? 0 : 1;
      farbe.setHSL(0.3 + t.t * 0.03, 0.32, 0.12 + t.t * 0.05);
      return { ...ort, form, farbe, hoch: hoch * 0.75, breit: r * 2.6 };
    }
    if (sued && !strauch) {
      const form = t.t < 0.07 ? 2 : t.t < (pinien ? 0.35 : 0.55) ? 0 : 1;
      farbe.setHSL(form === 2 ? 0.31 : 0.235 + t.t * 0.045, form === 2 ? 0.46 : 0.6, form === 2 ? 0.12 : 0.17 + t.t * 0.06); // Kiefern gelbgrün nach Foto, kräftiger als dort
      return { ...ort, form, farbe, hoch: hoch * (form === 2 ? 1.25 : 1.15), breit: form === 2 ? r * 1.7 : r * (pinien ? 3.4 : 3) };
    }
    // Das Bild ist oben und seitlich etwas größer als die Krone
    if (sued) farbe.setHSL(0.235 + t.t * 0.06, 0.48, 0.155 + t.t * 0.055); else farbe.setHSL(0.24 + t.t * 0.07, 0.45, t.t > 0.8 ? 0.17 : 0.24 + t.s * 0.05);
    return { ...ort, farbe, hoch: strauch ? hoch * 1.5 : hoch * 1.12, breit: strauch ? r * 2.3 : r * 2.9 };
  }), sued));
  if (gebuesch.length) group.add(baueBildbaeume(gebuesch));
  // Teiche: stehendes Wasser, kleine mit Entengrütze (nach Fotos vom Dorfteich)
  const teichNetze: THREE.BufferGeometry[] = [];
  teiche.forEach((p, n) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2).translate(0, LAND_TOP + teichHoehe[n] + 0.1, 0);
    const gross = Math.abs(p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0) / 2), f = new THREE.Color(gross < 900 && dHausAn(p) < 45 ? '#6f7f35' : '#4d6470');
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [f.r, f.g, f.b]).flat(), 3));
    teichNetze.push(g);
  });
  function dHausAn(p: P[]) { return Math.min(...p.map(([x, y]) => { const k = bodenAn(x, y); return k < 0 ? 1e9 : dHaus[k]; })); }
  if (teichNetze.length) {
    const m = new THREE.Mesh(mergeGeometries(teichNetze), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.name = 'teiche'; group.add(m); teichNetze.forEach((g) => g.dispose());
  }
  // Dänemark: Der Dannebrog weht in vielen Gärten. OpenStreetMap kennt die wenigsten Masten, hier kommen welche neben Häuser nahe am Wasser (Zahl und Orte erfunden)
  if ((h.nation ?? '') === 'DK') {
    let n = 0;
    for (const g of [...h.buildings, ...(h.stadt ?? [])]) {
      if (n >= 45 || !g.pts) continue;
      const q = g.pts as P[], mx = q.reduce((s, p) => s + p[0], 0) / q.length, my = q.reduce((s, p) => s + p[1], 0) / q.length;
      if (hash(mx, my) > 0.3 || Math.hypot(mx, my) > 650) continue;
      const w = hash(my, mx) * 6.28, x = mx + Math.cos(w) * 11, y = my + Math.sin(w) * 11, k = bodenAn(x, y);
      if (k < 0 || !land[k] || haus[k] || wald[k] || dHaus[k] < 2 || dWasser[k] < 3 || dWasser[k] > 140) continue;
      dinge.push({ art: 'mast', x, y }); n++;
    }
  }
  dinge.push(...rettung(h));
  if (dinge.length) {
    const fest = h.areas.filter((a) => a.kind === 'steg');
    // Was laut Karte neben dem Steg im Wasser steht (Bank am Museumshafen Flensburg), fällt weg, statt zu schweben
    const traegt = (d: (typeof dinge)[number]) => { const k = bodenAn(d.x, d.y); return k >= 0 && (d.art === 'ring' || 'z' in d || land[k] || h.areas.some((a) => inPoly(a.pts, d.x, d.y))); };
    const teile = buildKleinteile(dinge.filter(traegt), (x, y) => { const s = fest.find((a) => inPoly(a.pts, x, y)), k = bodenAn(x, y); return s ? s.top : LAND_TOP + (land[k] ? huegel[k] : 0); },
      // Kräne zeigen zum Wasser, alles andere steht, wie es will
      (art, x, y) => { if (art !== 'kran') return hash(x, y) * 6.28; let best = 0, tief = -1; for (let i = 0; i < 16; i++) { const w = (i * Math.PI) / 8, k = bodenAn(x + Math.cos(w) * 5, y + Math.sin(w) * 5); const v = k < 0 || land[k] ? 0 : 1 + dWasserInnen(x + Math.cos(w) * 5, y + Math.sin(w) * 5); if (v > tief) { tief = v; best = w; } } return best; }, h.nation);
    if (teile) group.add(teile);
  }
  function dWasserInnen(x: number, y: number) { let r = 0; while (r < 12) { const k = [0, 1, 2, 3, 4, 5].some((i) => { const q = bodenAn(x + Math.cos(i * 1.05) * r, y + Math.sin(i * 1.05) * r); return q >= 0 && land[q]; }); if (k) break; r += 1; } return r; }
  // Hohes, im Sommer gelbes Gras beiderseits der Schotterwege (nach Fotos vom Weg zwischen Hafen und Dorf); Obergrenzen siehe naturufer.ts
  // Nur im Umkreis des Hafens: Vom Wasser aus sieht man die Halme an den Wegen eines Dorfs im Inselinneren nicht, sie kosten aber Rechenzeit
  const saum = linien.filter((l) => l.art === 'weg' && l.pts.some(([x, y]) => Math.hypot(x, y) < 450) && !h.pflaster?.some((p) => l.pts.some(([x, y]) => inPoly(p, x, y)))).flatMap((l) => [3.2, 4.4, -3.2, -4.4].map((q): P[] => l.pts.map(([x, y], i) => {
    const [ax, ay] = l.pts[Math.max(0, i - 1)], [bx, by] = l.pts[Math.min(l.pts.length - 1, i + 1)], lang = Math.hypot(bx - ax, by - ay) || 1; return [x - ((by - ay) / lang) * q, y + ((bx - ax) / lang) * q];
  })));
  // Küstenleben: Zufallsorte, die zur Bedingung passen. Drei von vier liegen an der Strecke vom Start zum Liegeplatz, wo man sie vom Boot aus sieht, der Rest rund um den Hafen
  const strecke = [h.tasks.frei?.start, ...h.available.flatMap((t) => [h.tasks[t].start, h.tasks[t].zone])].filter((p) => !!p).map((p) => [p.x, p.y] as P);
  const zellhoehe = (x: number, y: number) => { const k = bodenAn(x, y); return LAND_TOP - 0.03 + (k < 0 ? 0 : huegel[k]); };
  const streue = (versuche: number, hoechst: number, weit: number, passt: (k: number, x: number, y: number) => boolean) => {
    const orte: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < versuche && orte.length < hoechst; i++) {
      const w = hash(i, 17.3) * 6.2832, nah = i % 4 && strecke.length > 1, n = Math.floor(hash(i, 5.5) * (strecke.length - 1)), u = hash(7.7, i);
      const [mx, my] = nah ? [0, 1].map((q) => strecke[n][q] + (strecke[n + 1][q] - strecke[n][q]) * u) : [0, 0], r = Math.sqrt(hash(29.1, i)) * (nah ? 170 : weit), x = mx + Math.cos(w) * r, y = my + Math.sin(w) * r, k = bodenAn(x, y);
      if (k >= 0 && land[k] && !haus[k] && !wald[k] && !teich[k] && (schotter?.[k * 4 + 3] ?? 0) < 40 && passt(k, x, y)) orte.push({ x, y, z: zellhoehe(x, y) });
    }
    return orte;
  };
  if (h.haeuser?.land === 'hr' || h.kueste) {
    // Oleander an Hauswänden, Agaven am felsigen Ufer
    group.add(buildBluehend(streue(9000, 170, 420, (k) => dHaus[k] > 0.8 && dHaus[k] < 3.6 && dWasser[k] > 5 && !acker[k]), 'oleander'));
    group.add(buildAgaven(streue(9000, 110, 420, (k) => dWasser[k] > 3 && dWasser[k] < 16 && dHaus[k] > 5 && dHafen[k] > 7)));
  } else if (h.tide) {
    // Kartoffelrosen am Rand von Strand und Dünen
    const dStrand = strand.some(Boolean) ? abstand(strand, nx, ny, zelle) : null;
    if (dStrand) group.add(buildBluehend(streue(14000, 260, 700, (k, x, y) => dStrand[k] < 22 && dWasser[k] > 9 && dHaus[k] > 4 && dHafen[k] > 6 && rauschen(x / 14, y / 14) > 0.52), 'rose'));
  }
  // Schafe auf den Deichen der Nordsee und am IJsselmeer: Gruppen auf Krone und Böschung, nicht in der Stadt
  if (dDeich && !h.pflaster && (h.tide || h.haeuser?.land === 'nl')) {
    const schafe = linien.filter((l) => l.art === 'deich').flatMap((l, n) => l.pts.slice(1).flatMap(([bx, by], i) => {
      const [ax, ay] = l.pts[i], lang = Math.hypot(bx - ax, by - ay), aus: { x: number; y: number; z: number; psi: number; liegt: boolean }[] = [];
      for (let s = hash(n, i) * 9; s < lang; s += 5 + hash(s, n) * 9) {
        const x0 = ax + ((bx - ax) * s) / lang, y0 = ay + ((by - ay) * s) / lang;
        if (Math.hypot(x0, y0) > 750 || rauschen(x0 / 60 + 4, y0 / 60) < 0.55) continue;
        const q = (hash(x0, y0) - 0.5) * 9, x = x0 - ((by - ay) / lang) * q, y = y0 + ((bx - ax) / lang) * q, k = bodenAn(x, y);
        if (k >= 0 && land[k] && !haus[k] && !wald[k] && dWasser[k] > 2.5 && dHaus[k] > 9 && dHafen[k] > 6 && (schotter?.[k * 4 + 3] ?? 0) < 40) aus.push({ x, y, z: zellhoehe(x, y), psi: hash(y0, x0) * 6.28, liegt: hash(x0 + 1, y0) < 0.35 });
      }
      return aus;
    })).slice(0, 140);
    // Herden auf den Salzwiesen und Grasufern an der Einfahrt
    for (const o of streue(16000, 110, 600, (k, x, y) => !strand[k] && !acker[k] && dWasser[k] > 5 && dWasser[k] < 60 && dHaus[k] > 14 && dHafen[k] > 9 && rauschen(x / 45 + 9, y / 45) > 0.6)) schafe.push({ ...o, psi: hash(o.y, o.x) * 6.28, liegt: hash(o.x + 1, o.y) < 0.35 });
    if (schafe.length) group.add(buildSchafe(schafe));
  }
  if (h.naturufer) {
    const an = (r: Uint8Array | Float32Array, x: number, y: number) => { const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle); return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : r[j * nx + i]; };
    group.add(buildNaturufer(h, { hash, rauschen, land: (x, y) => !!an(land, x, y), hafenFern: (x, y) => an(dHafen, x, y), strand: (x, y) => !!an(strand, x, y),
      // Schilf und hohes Gras auch an Gräben und Teichen
      binnen: [...linien.filter((l) => l.art === 'graben').map((l) => l.pts), ...teiche.map((p) => [...p, p[0]])], saum, hoehe: (x, y) => LAND_TOP - 0.15 + an(huegel, x, y) }));
  }
  if (h.kueste) {
    // Kalksteinufer am unbebauten Rand (uferfels.ts), verdeckt die gerade Uferkante
    const ufer: Uferpunkt[] = [], ketten: Felspunkt[][] = []; let kette: Felspunkt[] = [];
    for (const a of h.areas) if (a.kind !== 'steg') {
      const um = a.pts.reduce((q, [x, y], i) => { const [u, v] = a.pts[(i + 1) % a.pts.length]; return q + x * v - u * y; }, 0) > 0 ? 0 : Math.PI;
      for (let n = 0; n < a.pts.length; n++) {
        const [ax, ay] = a.pts[n], [bx, by] = a.pts[(n + 1) % a.pts.length], l = Math.hypot(bx - ax, by - ay);
        if (l < 0.5 || (Math.abs(ax - bx) < 0.1 && (Math.abs(ax - b.x0) < 1 || Math.abs(ax - b.x1) < 1)) || (Math.abs(ay - by) < 0.1 && (Math.abs(ay - b.y0) < 1 || Math.abs(ay - b.y1) < 1))) continue;
        for (let d = 0; d < l; d += UFER_SCHRITT) {
          const x = ax + ((bx - ax) * d) / l, y = ay + ((by - ay) * d) / l, i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle);
          if (i < 0 || j < 0 || i >= nx || j >= ny || dHafen[j * nx + i] < 30 || gemauert(x, y)) continue;
          // In kleinen Buchten und an Stränden loses Geröll, sonst das Felsband (Verteilung erfunden)
          const innen = um ? -1 : 1, lx = (-(by - ay) / l) * innen, ly = ((bx - ax) / l) * innen, k1 = bodenAn(x + lx * 8, y + ly * 8), k2 = bodenAn(x + lx * 4, y + ly * 4), landAn = (k: number) => k >= 0 && !!land[k];
          if (rauschen(x / 45, y / 45) > 0.66 || (k2 >= 0 && strand[k2])) { ufer.push({ x, y, w: Math.atan2(by - ay, bx - ax) + um, t: hash(x * 3, y * 5), u: hash(x, y) }); continue; }
          const vor = kette[kette.length - 1], fern = vor ? Math.hypot(vor.x - x, vor.y - y) : 99;
          if (fern < 1.2) continue;
          if (fern > 4) ketten.push(kette = []);
          const tief = landAn(k1) ? 1 : landAn(k2) ? 0.5 : 0.2, kh = tief === 1 ? k1 : k2;
          kette.push({ x, y, nx: -lx, ny: -ly, tief, oben: LAND_TOP + (landAn(kh) ? huegel[kh] : 0) });
        }
      }
    }
    if (ufer.length) group.add(baueUferfels(ufer));
    // Ecken der Karte glätten: Richtung über die Nachbarn mitteln
    const glatte = ketten.filter((q) => q.length > 2).map((q) => q.map((p, i) => { let ux = 0, uy = 0; for (let j = Math.max(0, i - 2); j <= Math.min(q.length - 1, i + 2); j++) { ux += q[j].nx; uy += q[j].ny; } const l = Math.hypot(ux, uy) || 1; return { ...p, nx: ux / l, ny: uy / l }; }));
    if (glatte.length) group.add(baueFelsband(glatte, !!h.uferbaenke));
  }
  return { maske, felder, rechteck, group, huegel: huegelMesh, uferband, boden };
}
