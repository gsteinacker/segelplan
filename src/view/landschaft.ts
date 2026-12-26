import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beweidet, hoeheAt, type Harbor } from '../hafen/harbor';
import { buildNaturufer } from './naturufer';
import { mitSichtkegel } from './sichtkegel';

// Landschaft im Hafenkino: Wo Pflaster, Sand und Gras liegen, wo flache Hügel und Bäume stehen. Alles erfunden
// (Faustregeln), aus den Daten kommen Uferlinie, Gebäude, Stege, Poller und – soweit in OpenStreetMap verzeichnet –
// einzelne Bäume, Wald, Gebüsch, Äcker und Strände (h.umgebung). Erfunden: Pflaster rund um Häuser, Poller und
// Stegwurzeln, Sand und Strandgras am Ufer, Hügel und Bäume nur weiter landeinwärts. Nur Darstellung, keine Physik.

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

/** Baumkrone: fein aus vier ungleichen Ballen, sonst einer – bei vielen Bäumen zählt jede Fläche */
function kroneGeometrie(fein: boolean): THREE.BufferGeometry {
  if (!fein) return new THREE.IcosahedronGeometry(1, 1).scale(1, 1.15, 1);
  const g = mergeGeometries(([[0, 0.3, 0, 0.85], [0.42, -0.2, 0.2, 0.72], [-0.38, -0.12, 0.34, 0.7], [-0.12, -0.25, -0.42, 0.74]] as const)
    .map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)));
  // Ecken nach dem Ort verrücken (gleiche Orte gleich), damit der Umriss unruhig wird
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const q = 0.9 + 0.22 * hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 977)); p.setXYZ(i, p.getX(i) * q, p.getY(i) * q, p.getZ(i) * q); }
  // Lichtkante über die ganze Krone statt je Dreieck: Normalen zeigen von der Mitte weg
  const n = new THREE.Vector3(), nr = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).setY(p.getY(i) + 0.15).normalize(); nr.setXYZ(i, n.x, n.y, n.z); }
  return g;
}

export interface Landschaft {
  /** Maske für landMaterial: Rot Pflaster, Grün Sand, Blau Acker */
  maske: THREE.Texture;
  rechteck: THREE.Vector4;
  /** Hügel und Bäume */
  group: THREE.Group;
  /** Hügel; bekommt das Material der Landflächen */
  huegel: THREE.Mesh | null;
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
  const erfasst = flaeche('wald', 'busch', 'gras', 'acker', 'sand');

  const wasser = new Uint8Array(nx * ny);
  for (let i = 0; i < land.length; i++) wasser[i] = land[i] ? 0 : 1;
  const dWasser = abstand(wasser, nx, ny, zelle), dHafen = abstand(hafenStart, nx, ny, zelle), dHaus = abstand(haus, nx, ny, zelle);

  // Maske: Pflaster bis ~7 m um Häuser, ~12 m um Poller und Stegwurzeln; Sand die ersten 2–8 m am Wasser
  const bild = c.createImageData(nx, ny);
  const huegel = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = b.x0 + (i + 0.5) * zelle, y = b.y0 + (j + 0.5) * zelle;
    const stoer = (rauschen(x / 9, y / 9) - 0.5) * 6;
    const pflaster = 1 - glatt(5, 9, Math.min(dHaus[k] + stoer * 0.6, dHafen[k] + stoer - 5));
    const sand = (1 - glatt(1.5, 4 + rauschen(x / 25, y / 25) * 5, dWasser[k])) * (1 - pflaster);
    bild.data[k * 4] = Math.round(pflaster * 255);
    bild.data[k * 4 + 1] = strand[k] ? 255 : Math.round(sand * 255);
    bild.data[k * 4 + 2] = acker[k] && dWasser[k] > 6 ? 255 : 0;
    bild.data[k * 4 + 3] = 255;
    // Hügel: erst 20 m hinter dem Ufer und weg vom Hafen, bis gut 5 m hoch (Faustregel für flache Inseln)
    if (land[k]) huegel[k] = h.hoehen ? hoeheAt(h.hoehen, x, y) : glatt(18, 60, dWasser[k]) * glatt(18, 40, dHafen[k]) * glatt(6, 14, dHaus[k])
      * Math.max(0, rauschen(x / 70, y / 70) * 0.8 + rauschen(x / 23, y / 23) * 0.35 - 0.3) * 6;
  }
  // Am Wasser läuft der Hang flach aus, sonst ragt das grobe Höhenfeld über die Uferkante
  const kante = Math.max(1, Math.round(4 / zelle)) * zelle * 2.5;
  if (h.hoehen) for (let k = 0; k < huegel.length; k++) if (huegel[k]) huegel[k] *= glatt(kante, kante + 6, dWasser[k]);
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
  const hoehe = (i: number, j: number) => huegel[Math.min(ny - 1, j * s) * nx + Math.min(nx - 1, i * s)];
  const pos: number[] = [], idx: number[] = [], nr = new Map<number, number>();
  const ecke = (i: number, j: number) => {
    const key = j * (mx + 1) + i; let n = nr.get(key);
    if (n === undefined) { n = pos.length / 3; nr.set(key, n); pos.push(b.x0 + i * s * zelle, LAND_TOP - 0.05 + hoehe(i, j), -(b.y0 + j * s * zelle)); }
    return n;
  };
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
    if (Math.max(hoehe(i, j), hoehe(i + 1, j), hoehe(i, j + 1), hoehe(i + 1, j + 1)) < 0.06) continue;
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
  const pinien = h.kueste === 'pinien', raster = pinien ? 8 : 7;
  for (let y = b.y0; y < b.y1; y += raster) for (let x = b.x0; x < b.x1; x += raster) {
    const jx = x + (hash(x, y) - 0.5) * raster, jy = y + (hash(y, x) - 0.5) * raster;
    const i = Math.floor((jx - b.x0) / zelle), j = Math.floor((jy - b.y0) / zelle);
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
    const k = j * nx + i;
    if (wald[k] && imDichten(jx, jy)) continue;
    if (!land[k] || haus[k] || dWasser[k] < (pinien ? 5 : 9) || dHafen[k] < 14 || dHaus[k] < 4 || acker[k] || strand[k]) continue;
    const dichte = pinien && !strand[k] ? 0.88 : wald[k] ? 0.95 : busch[k] ? 0.6 : dErfasst[k] < 40 ? 0 : (glatt(0.45, 0.75, rauschen(jx / 45, jy / 45)) * 0.9 + 0.04) * (dErfasst[k] < 1e8 ? 0.5 : 1);
    if (hash(jx * 1.3, jy * 0.7) > dichte) continue;
    baeume.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: busch[k] && !pinien ? 0 : 0.7 + hash(jx, jy * 2) * 0.7, t: hash(jx * 3, jy) });
  }
  // Obergrenze: Es bleiben die Bäume, die dem Startpunkt am nächsten stehen. Vorher endete der Wald in großen Ausschnitten mitten im Süden
  // In der Ankerbucht zählt die Nähe zum Ankerplatz: Der Start liegt draußen
  const start = pinien ? h.tasks.ankern?.zone ?? h.tasks.frei?.start : h.tasks.frei?.start;
  // Dichter Hochwald: hohe Bäume, deren Kronen sich berühren. Er zählt zur Obergrenze, fällt ihr aber nicht zum Opfer
  const hochwald: typeof baeume = [];
  for (const [x0, y0, x1, y1] of h.dichterWald ?? []) for (let y = y0; y < y1; y += 6.5) for (let x = x0; x < x1; x += 6.5) {
    const jx = x + (hash(x, y) - 0.5) * 4, jy = y + (hash(y, x) - 0.5) * 4, i = Math.floor((jx - b.x0) / zelle), j = Math.floor((jy - b.y0) / zelle), k = j * nx + i;
    if (i < 0 || j < 0 || i >= nx || j >= ny || !wald[k] || !land[k] || dWasser[k] < 7 || dHaus[k] < 6 || dHafen[k] < 14) continue;
    hochwald.push({ x: jx, y: jy, z: LAND_TOP + huegel[k], s: 2.1 + hash(jx, jy * 2) * 0.9, t: hash(jx * 3, jy) });
    // Unterholz, damit man nicht zwischen den Stämmen hindurchsieht
    if (hash(jx, jy) < 0.6) hochwald.push({ x: jx + 2.6, y: jy - 2, z: LAND_TOP + huegel[k], s: 0.12, t: hash(jy, jx) });
  }
  const hoechstens = (pinien ? 4800 : 2500) - hochwald.length;
  if (h.kuehe) { const frei = baeume.filter((t) => !beweidet(h, t.x, t.y, 24)); baeume.splice(0, baeume.length, ...frei); }
  if (baeume.length > hoechstens) { if (start) { const weit = (t: { x: number; y: number }) => Math.hypot(t.x - start.x, t.y - start.y); baeume.sort((p, q) => weit(p) - weit(q)); } baeume.length = hoechstens; }
  baeume.push(...hochwald);
  if (baeume.length) {
    const mittelmeer = !!h.kueste;
    const stamm = new THREE.CylinderGeometry(0.12, 0.2, 1, 6); stamm.translate(0, 0.5, 0);
    const krone = kroneGeometrie(baeume.length < 900);
    const ms = new THREE.InstancedMesh(stamm, mitSichtkegel(new THREE.MeshStandardMaterial({ color: '#4a3b2c', roughness: 0.95 })), baeume.length);
    const mk = new THREE.InstancedMesh(krone, mitSichtkegel(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: baeume.length >= 900 })), baeume.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), farbe = new THREE.Color();
    baeume.forEach((t, n) => {
      const hoch = t.s ? 5 + t.s * 5 : 1.8 + t.t, r = t.s ? 1.6 + t.s * 1.6 : 1.1 + t.t * 0.5;
      m4.compose(new THREE.Vector3(t.x, t.z - 0.2, -t.y), q.identity(), new THREE.Vector3(1, hoch * (mittelmeer ? 0.6 : 0.45), 1));
      ms.setMatrixAt(n, m4);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.t * 6.28);
      // Pinien und Aleppokiefern: höherer Stamm, breite flache Krone, dunkles Grün
      if (mittelmeer && t.s) m4.compose(new THREE.Vector3(t.x, t.z + hoch * 0.66, -t.y), q, new THREE.Vector3(r * (pinien ? 1.6 : 1.25), r * (pinien ? 0.95 : 0.72), r * (pinien ? 1.6 : 1.25)));
      else m4.compose(new THREE.Vector3(t.x, t.z + hoch * 0.55, -t.y), q, new THREE.Vector3(r, r, r));
      mk.setMatrixAt(n, m4);
      // Laubbäume in Grüntönen, jeder fünfte dunkler (Kiefer, Erle)
      if (mittelmeer) farbe.setHSL(0.25 + t.t * 0.06, 0.36, 0.13 + t.t * 0.07 + t.s * 0.03);
      else farbe.setHSL(0.24 + t.t * 0.07, 0.45, t.t > 0.8 ? 0.17 : 0.24 + t.s * 0.05);
      mk.setColorAt(n, farbe);
    });
    ms.castShadow = mk.castShadow = true;
    mk.receiveShadow = true;
    group.add(ms, mk);
  }
  if (h.naturufer) {
    const an = (r: Uint8Array | Float32Array, x: number, y: number) => { const i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle); return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : r[j * nx + i]; };
    group.add(buildNaturufer(h, { hash, rauschen, land: (x, y) => !!an(land, x, y), hafenFern: (x, y) => an(dHafen, x, y), strand: (x, y) => !!an(strand, x, y) }));
  }
  if (h.kueste) {
    // Kalkfelsen am unbebauten Ufer, verdecken die gerade Uferkante: helle Brocken, unten dunkel vom Wasser
    const steine: { x: number; y: number; r: number; t: number }[] = [];
    for (const a of h.areas) if (a.kind !== 'steg') for (let n = 0; n < a.pts.length; n++) {
      const [ax, ay] = a.pts[n], [bx, by] = a.pts[(n + 1) % a.pts.length], l = Math.hypot(bx - ax, by - ay);
      if (l < 0.5 || (Math.abs(ax - bx) < 0.1 && (Math.abs(ax - b.x0) < 1 || Math.abs(ax - b.x1) < 1)) || (Math.abs(ay - by) < 0.1 && (Math.abs(ay - b.y0) < 1 || Math.abs(ay - b.y1) < 1))) continue;
      for (let d = 0; d < l; d += 1.7) {
        const x = ax + ((bx - ax) * d) / l, y = ay + ((by - ay) * d) / l, i = Math.floor((x - b.x0) / zelle), j = Math.floor((y - b.y0) / zelle);
        if (i < 0 || j < 0 || i >= nx || j >= ny || dHafen[j * nx + i] < 30) continue;
        const u = hash(x, y), v = hash(y * 2, x);
        steine.push({ x: x + (u - 0.5) * 1.6, y: y + (v - 0.5) * 1.6, r: 0.9 + u * v * 2.2, t: hash(x * 3, y * 5) });
      }
    }
    if (steine.length > 4000) { if (start) steine.sort((p, q) => Math.hypot(p.x - start.x, p.y - start.y) - Math.hypot(q.x - start.x, q.y - start.y)); steine.length = 4000; }
    if (steine.length) {
      const fels = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mitSichtkegel(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true })), steine.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), farbe = new THREE.Color();
      steine.forEach((t, n) => {
        q.setFromEuler(new THREE.Euler(t.t * 2, t.t * 40, t.t * 3));
        m4.compose(new THREE.Vector3(t.x, 0.35 + t.t * 0.5, -t.y), q, new THREE.Vector3(t.r * 1.15, t.r * 0.75, t.r));
        fels.setMatrixAt(n, m4); fels.setColorAt(n, farbe.setHSL(0.11, 0.1 + t.t * 0.08, 0.5 + t.t * 0.2));
      });
      fels.castShadow = fels.receiveShadow = true;
      group.add(fels);
    }
  }
  return { maske, rechteck, group, huegel: huegelMesh };
}
