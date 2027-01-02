import * as THREE from 'three';
import { beweidet, type Harbor } from '../hafen/harbor';
import { granitKorn } from './felsBild';

// Naturufer der dänischen Buchten, der Nordseeinseln und der friesischen IJsselmeerküste: Statt einer Steinkante läuft das Land in einem flachen Streifen aus Sand und Kies ins Wasser,
// dazwischen Schilfgürtel und einzelne Findlinge. Der Verlauf kommt aus der Uferlinie, die Verteilung von Schilf, Strand und
// Steinen ist erfunden (Modell). Nur Darstellung: Das Hindernis bleibt die Uferlinie, der Streifen reicht bis 4 m davor.

/** Oberkante der Landflächen (m), wie in harborView */
const LAND = 1.3;
/** Querschnitt: Abstand vor der Uferlinie (Anteil der Breite) und Höhe über dem Wasser */
const PROFIL: [number, number][] = [[-0.12, LAND + 0.02], [0.18, 0.75], [0.55, 0.22], [1, -0.35]];
/** Tidenhäfen: Das Land hebt sich im Bild bis zum Niedrigwasser. Unter dem Sand geht es darum mit Schlick weiter, 4 m weit bis unter die tiefste Wasserlinie (geschätzt) */
const WATT = 4;
const SCHRITT = 5, HALME_MAX = 5200, HALME_EINFACH = 1500, STEINE_MAX = 900;

export interface UferHilfen {
  hash: (x: number, y: number) => number;
  rauschen: (x: number, y: number) => number;
  land: (x: number, y: number) => boolean;
  /** Abstand (m) zu Stegen, Pollern und Häusern */
  hafenFern: (x: number, y: number) => number;
  /** eingetragener Strand: dort kein Schilf */
  strand: (x: number, y: number) => boolean;
  /** Gräben und Teichränder, an denen Schilf steht, und die Höhe des Bodens dort */
  binnen?: [number, number][][]; /** Wegränder mit hohem Gras, halb so hoch wie Schilf */ saum?: [number, number][][]; hoehe?: (x: number, y: number) => number;
}

/** Schilf steht in langen Gürteln, vor allem in stillen Winkeln (Faustregel): > 0 heißt Schilf */
const schilfAn = (u: UferHilfen, x: number, y: number) => (u.strand(x, y) ? -1 : u.rauschen(x / 85 + 7, y / 85 - 3) - 0.5);

/** Büschel aus gekreuzten, oben spitzen Blättern */
function buescheln(): THREE.BufferGeometry {
  const pos: number[] = [], farbe: number[] = [];
  for (let i = 0; i < 15; i++) {
    const w = i * 2.4, r = 0.15 + ((i * 7) % 15) / 13, x = Math.cos(w) * r, z = Math.sin(w) * r, dx = Math.cos(w * 1.7) * 0.075, dz = Math.sin(w * 1.7) * 0.075;
    const h = 0.7 + ((i * 37) % 10) / 24, nx = Math.cos(w) * 0.1, nz = Math.sin(w) * 0.1;
    // Vorder- und Rückseite als eigene Dreiecke mit derselben Normale nach oben: beidseitiges Material drehte sie um, das Blatt würde schwarz
    const l = [x - dx, 0, z - dz], q = [x + dx, 0, z + dz], o = [x + nx, h, z + nz], fuss = [0.62, 0.66, 0.5], spitze = [1.15, 1.08, 0.95];
    pos.push(...l, ...q, ...o, ...q, ...l, ...o);
    farbe.push(...fuss, ...fuss, ...spitze, ...fuss, ...fuss, ...spitze);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  // Licht von oben statt je Blatt, sonst flimmern die Büschel
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

export function buildNaturufer(h: Harbor, u: UferHilfen): THREE.Group {
  const group = new THREE.Group(), b = h.bounds;
  const watt = h.tide ? h.tide.hub - Math.min(h.tide.hub / 2, 0.7) : 0, profil: [number, number][] = h.tide ? [PROFIL[0], PROFIL[1], [0.6, 0.35], [1, 0]] : PROFIL;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const halme: [number, number, number, number][] = [], steine: [number, number, number, number][] = [];
  // Molen und Kaizungen sind in der Karte oft Land: schmales Land behält im Hafen seine Kante, ebenso alles nahe an Stegen und Häusern
  // Schären: dicht bebaut bis ans Wasser, dazwischen überall Fels; an eingetragenen Felsstellen immer
  const bucht = h.ankerWind !== undefined, fern = bucht ? 22 : h.granit ? 14 : 60, schmal = (x: number, y: number, nx: number, ny: number) => !bucht && (h.granit ? [6] : [15, 30, 45]).some((d) => !u.land(x - nx * d, y - ny * d));
  const felsstelle = (x: number, y: number) => h.felsstellen?.some((f) => Math.hypot(x - f.x, y - f.y) < f.r) ?? false;
  const amRand = (x: number, y: number) => x < b.x0 + 2 || x > b.x1 - 2 || y < b.y0 + 2 || y > b.y1 - 2;
  // Molenköpfe mit Gitterturm behalten ihre Steinkante
  const koepfe = (h.wahrzeichen ?? []).filter((w) => w.art === 'gitterturm'), amKopf = (x: number, y: number) => koepfe.some((w) => Math.hypot(w.x - x, w.y - y) < 90);
  for (const a of h.areas) if (a.kind === 'land') {
    // Uferlinie in gleichmäßige Schritte teilen
    const p: [number, number][] = [];
    for (let n = 0; n < a.pts.length; n++) {
      const [ax, ay] = a.pts[n], [bx, by] = a.pts[(n + 1) % a.pts.length], l = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(l / SCHRITT));
      for (let i = 0; i < k; i++) p.push([ax + ((bx - ax) * i) / k, ay + ((by - ay) * i) / k]);
    }
    const flaeche = p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0), dreh = flaeche > 0 ? 1 : -1;
    let vorher = -1, anfang = -1;
    for (let i = 0; i <= p.length; i++) {
      if (i === p.length) { if (vorher >= 0 && anfang >= 0) naht(vorher, anfang); break; }
      const [x, y] = p[i], v = p[(i + p.length - 1) % p.length], q = p[(i + 1) % p.length];
      const tx = q[0] - v[0], ty = q[1] - v[1], l = Math.hypot(tx, ty) || 1, nx = (ty / l) * dreh, ny = (-tx / l) * dreh;
      if (h.granit || amRand(x, y) || amKopf(x, y) || (!felsstelle(x, y) && (u.hafenFern(x, y) < fern || schmal(x, y, nx, ny) || u.land(x + nx * 7, y + ny * 7)))) { vorher = -1; continue; }
      // Schären: schmal und steil, sonst ragt die Platte im Bild weit über die Uferlinie hinaus, an der das Boot anstößt, und der Bug steckt scheinbar im Fels
      const breit = (h.granit ? 1.2 : 2.2) + u.rauschen(x / 22, y / 22) * (h.granit ? 0.8 : 1.8), n0 = pos.length / 3, kies = u.rauschen(x / 14 + 9, y / 14);
      if (h.tide) profil[4] = [1 + WATT / breit, -watt - 0.45];
      profil.forEach(([d, z], j) => {
        pos.push(x + nx * breit * d, z, -(y + ny * breit * d));
        // oben Strandgras, dann heller Sand, zum Wasser hin nass und dunkel; kiesige Stellen grauer
        // Schären: Granitplatte mit den Bändern der Felsküste, oben grau, darunter orange Flechten, schwarzes Band, nass (wie felsBild.ts)
        const f = (h.granit ? [[0.5, 0.44, 0.41], [0.46, 0.4, 0.37], [0.24, 0.22, 0.2], [0.15, 0.14, 0.13], [0.1, 0.11, 0.1]] : [[0.36, 0.36, 0.17], [0.7, 0.63, 0.47], [0.58, 0.51, 0.38], h.tide ? [0.4, 0.36, 0.28] : [0.27, 0.27, 0.21], [0.2, 0.19, 0.16]])[j], g = 1 - (h.granit ? 0.04 : 0.3) * kies;
        col.push(f[0] * g, f[1] * g, f[2] * (g + 0.06 * kies));
      });
      if (vorher >= 0) naht(vorher, n0);
      if (i === 0) anfang = n0;
      vorher = n0;
      if (h.tide || h.granit) continue; // an der Tide wächst kein Schilf, die Findlinge gehören an die Ostsee; an den Schären liegt blanker Fels
      const s = beweidet(h, x, y, 26) ? -1 : schilfAn(u, x, y);
      if (s > 0) for (let k = 0; k < 7; k++) {
        const r1 = u.hash(x + k * 3.1, y), r2 = u.hash(y - k * 1.7, x), d = -1 + r1 * (3 + Math.min(1, s * 6) * 2.5), t = (r2 - 0.5) * SCHRITT * 1.1;
        halme.push([x + nx * d - ny * t, y + ny * d + nx * t, d < 0 ? LAND - 0.1 : Math.max(-0.3, LAND - 0.1 - d * 0.75), u.hash(x * 2 + k, y * 3)]);
      } else if (h.haeuser?.land !== 'nl' && u.hash(x * 1.9, y * 2.3) > 0.72) { // Findlinge gehören an die Ostsee, nicht ans IJsselmeer und an die Nordsee
        const r = u.hash(y * 1.3, x * 2.1); steine.push([x + nx * breit * (0.5 + r * 0.6), y + ny * breit * (0.5 + r * 0.6), 0.25 + r * r * 0.75, r]);
      }
    }
  }
  // nicht zwischen Häusern und auf dem Kai: Dort ist gepflastert (Abstände geschätzt)
  for (const [linien, tiefer, ab] of [[u.binnen, 0, 10], [u.saum, 0.75, 30]] as const) for (const l of linien ?? []) for (let n = 0; n + 1 < l.length; n++) {
    const [ax, ay] = l[n], [bx, by] = l[n + 1], lang = Math.hypot(bx - ax, by - ay);
    for (let d = 0; d < lang; d += 1.1) {
      const x = ax + ((bx - ax) * d) / lang + (u.hash(d, ax) - 0.5) * 1.6, y = ay + ((by - ay) * d) / lang + (u.hash(ay, d) - 0.5) * 1.6;
      if (u.land(x, y) && u.hafenFern(x, y) > ab && u.rauschen(x / 12, y / 12) > 0.35 && !amRand(x, y)) halme.push([x, y, u.hoehe!(x, y) - tiefer, u.hash(x, y) * 0.6]);
    }
  }
  function naht(m: number, n: number) { for (let j = 0; j < profil.length - 1; j++) idx.push(m + j, m + j + 1, n + j, n + j, m + j + 1, n + j + 1); }
  if (idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const stoff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    if (h.granit) granitKorn(stoff);
    const m = new THREE.Mesh(g, stoff);
    m.receiveShadow = true; group.add(m);
  }
  // Obergrenzen: es bleibt, was dem Start bzw. Ankerplatz am nächsten liegt
  const mitte = h.tasks.ankern?.zone ?? h.tasks.frei.start, weit = (q: number[]) => Math.hypot(q[0] - mitte.x, q[1] - mitte.y);
  const nah = <T extends number[]>(l: T[], max: number) => { l.sort((p, q) => weit(p) - weit(q)); if (l.length > max) l.length = max; };
  nah(halme, HALME_MAX); nah(steine, STEINE_MAX);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), f = new THREE.Color(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  if (halme.length) {
    const im = new THREE.InstancedMesh(buescheln(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), halme.length);
    halme.forEach(([x, y, z, t], i) => {
      m4.compose(v.set(x, z, -y), q.setFromEuler(e.set(0, t * 6.28, 0)), s3.set(1.5 + t * 0.6, 1.5 + t * 0.9, 1.5 + t * 0.6));
      im.setMatrixAt(i, m4); im.setColorAt(i, f.setHSL(0.13 + t * 0.08, 0.34, 0.25 + t * 0.09));
    });
    im.receiveShadow = true; im.name = 'schilf'; group.add(im);
  }
  if (steine.length) {
    const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), steine.length);
    steine.forEach(([x, y, r, t], i) => {
      m4.compose(v.set(x, 0.05 + r * 0.15, -y), q.setFromEuler(e.set(t * 2, t * 40, t * 3)), s3.set(r * 1.2, r * 0.75, r));
      im.setMatrixAt(i, m4); im.setColorAt(i, f.setHSL(0.09, 0.06 + t * 0.08, 0.3 + t * 0.22));
    });
    im.castShadow = im.receiveShadow = true; group.add(im);
  }
  return group;
}

/** Stufe „einfach“: nur das Schilf nahe am Start (die Büschel liegen nach Entfernung sortiert) */
export function schilfFuerStufe(wurzel: THREE.Object3D, einfach: boolean) {
  const im = wurzel.getObjectByName('schilf') as THREE.InstancedMesh | undefined;
  if (im) im.count = einfach ? Math.min(HALME_EINFACH, im.instanceMatrix.count) : im.instanceMatrix.count;
}
