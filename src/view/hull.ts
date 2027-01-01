import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BoatPreset } from '../model/types';
import { bordHoehe, deckHeight, HECK_SCHMAL, xFromBow } from '../model/rig';
import type { HydroModel } from '../physics/hydro';

// Parametrischer Rumpf aus den Hauptmaßen. Kein Linienriss, aber stimmige Proportionen.

export interface Station { a: number; x: number; b: number; f: number; yb: number }

export function stations(boat: BoatPreset, tc: number, n: number): Station[] {
  const h = boat.hull;
  const over = h.loa - h.lwl;
  const bowOver = h.heckUeberhang !== undefined ? over - h.heckUeberhang : h.stern === 'modern' ? over * 0.75 : h.stern === 'spitzgatt' ? over * 0.5 : over * 0.55;
  const fo = h.optik?.form ?? {}, a0 = fo.steven ?? bowOver, a1 = h.loa - (fo.heck ?? over - bowOver);
  const transomW = fo.heckbreite ?? (h.badeheck ? HECK_SCHMAL : h.stern === 'spiegel' ? 0.62 : h.stern === 'modern' ? 0.9 : 0.0);
  const sMax = h.stern === 'modern' ? 0.62 : 0.55;
  const out: Station[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const a = s * h.loa;
    let g: number;
    if (s < sMax) g = Math.pow(Math.sin((Math.PI / 2) * (s / sMax)), fo.schaerfe ?? (h.stern === 'modern' ? 0.6 : 0.75));
    else {
      const t = (s - sMax) / (1 - sMax);
      g = 1 - (1 - transomW) * (h.stern === 'spitzgatt' ? Math.pow(t, 1.6) : t * t);
    }
    const b = Math.max(0.004, (h.beam / 2) * g);
    const f = bordHoehe(boat, a);
    let yb: number;
    if (a < a0) {
      const t = 1 - a / a0;
      yb = fo.stevenform ? f * 0.94 * Math.pow(t, fo.stevenform) : f * 0.82 * Math.pow(t, 1.5);
    } else if (a > a1) {
      const t = (a - a1) / (h.loa - a1);
      const endY = fo.heckhoehe ?? (h.badeheck ? h.badeheck.hoehe - 0.17 : h.stern === 'spitzgatt' ? f * 0.85 : h.stern === 'modern' ? 0.08 : f * 0.38);
      yb = endY * Math.pow(t, h.stern === 'modern' ? 1.2 : 1.6);
    } else {
      const t = (a - a0) / (a1 - a0);
      const shape = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.65);
      yb = -tc * shape * 1.15;
    }
    out.push({ a, x: xFromBow(h.loa, a), b, f, yb });
  }
  return out;
}

function hullColors(y: number, top: THREE.Color, anti: THREE.Color, boot: THREE.Color, out: THREE.Color) {
  if (y < 0.02) out.copy(anti);
  else if (y < 0.1) out.copy(boot);
  else out.copy(top);
}

export function buildHull(boat: BoatPreset, hm: HydroModel): THREE.Group {
  const group = new THREE.Group();
  const h = boat.hull;
  const st = stations(boat, hm.tc, 64);
  const M = 26; // Punkte je halbe Spantkurve
  const n = h.sectionFullness;
  const ratio = Math.min(1, h.bwl / h.beam);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const top = new THREE.Color(h.hullColor);
  const anti = new THREE.Color(h.hullColor === '#1f3b63' ? '#7a1c1c' : '#1c2b4a');
  const boot = new THREE.Color('#c9a227');
  const c = new THREE.Color();
  const ring = 2 * M + 1;
  for (const s of st) {
    for (let k = 0; k < ring; k++) {
      const side = k < M ? -1 : 1;
      const kk = k < M ? k : 2 * M - k; // 0..M..0
      const phi = (kk / M) * (Math.PI / 2);
      const cz = Math.pow(Math.cos(phi), 2 / n);
      const sy = Math.pow(Math.sin(phi), 2 / n);
      // Einzug unter Wasser: Breite der Wasserlinie geringer als Deck
      const y = s.f - (s.f - s.yb) * sy;
      const under = y < 0 ? 1 : 0;
      const pinch = under ? ratio : 1 - (1 - ratio) * 0.2 * Math.max(0, 1 - y / Math.max(0.1, s.f));
      const z = side * s.b * cz * (k === M ? 0 : pinch);
      pos.push(s.x, y, z);
      hullColors(y, top, anti, boot, c);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < st.length - 1; i++) {
    for (let k = 0; k < ring - 1; k++) {
      const a = i * ring + k, b = a + 1, d = (i + 1) * ring + k, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const hullMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.28, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide,
  });
  const hull = new THREE.Mesh(geo, hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Spiegel (Heck)
  if (h.stern !== 'spitzgatt') {
    const last = st[st.length - 1];
    const shape: number[] = [];
    const base = (st.length - 1) * ring;
    const tp: number[] = [];
    for (let k = 0; k < ring; k++) tp.push(pos[(base + k) * 3], pos[(base + k) * 3 + 1], pos[(base + k) * 3 + 2]);
    const tg = new THREE.BufferGeometry();
    const tIdx: number[] = [];
    for (let k = 1; k < ring - 1; k++) tIdx.push(0, k + 1, k);
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    tg.setIndex(tIdx);
    tg.computeVertexNormals();
    const tm = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: h.stern === 'spiegel' && h.hullColor === '#f4f1e8' ? '#7b4a2a' : h.hullColor, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide }));
    void shape; void last;
    group.add(tm);
  }

  // Deck
  const dpos: number[] = [];
  const didx: number[] = [];
  for (const s of st) {
    for (let k = 0; k <= 8; k++) {
      const t = -1 + (2 * k) / 8;
      dpos.push(s.x, s.f + 0.06 * s.b * (1 - t * t), t * s.b * 0.995);
    }
  }
  for (let i = 0; i < st.length - 1; i++) {
    for (let k = 0; k < 8; k++) {
      const a = i * 9 + k, b = a + 1, d = a + 9, e = d + 1;
      didx.push(a, b, d, b, e, d);
    }
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.Float32BufferAttribute(dpos, 3));
  dgeo.setIndex(didx);
  dgeo.computeVertexNormals();
  const classic = h.keel === 'langkiel';
  const deck = new THREE.Mesh(dgeo, new THREE.MeshStandardMaterial({ color: classic ? '#b08a5a' : '#d8d3c6', roughness: 0.8, side: THREE.DoubleSide }));
  deck.receiveShadow = true;
  group.add(deck);

  if (boat.motor) group.add(buildMotorSuperstructure(boat));
  else {
    // Kajütaufbau
    const cabinLen = h.loa * 0.32;
    const cabinA = h.loa * 0.3;
    const cabinW = h.beam * 0.58;
    const cabinH = (0.42 + h.loa * 0.012) * (h.optik?.kajuete?.hoehe ?? 1);
    const cab = new THREE.Mesh(
      roundedBox(cabinLen, cabinH, cabinW, 0.12),
      new THREE.MeshPhysicalMaterial({ color: classic ? '#8a5530' : '#f2f2ee', roughness: 0.4, clearcoat: 0.6 }),
    );
    cab.position.set(xFromBow(h.loa, cabinA + cabinLen / 2), deckHeight(boat, cabinA + cabinLen / 2) + cabinH / 2, 0);
    cab.castShadow = true;
    group.add(cab);
    // Fenster
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(cabinLen * 0.6, 0.1, 0.01), new THREE.MeshStandardMaterial({ color: '#0b1520', roughness: 0.1, metalness: 0.6 }));
      win.position.set(cab.position.x, cab.position.y + 0.04, s * (cabinW / 2 + 0.005));
      group.add(win);
    }
    // zweite Stufe im Dach bzw. Achterkajüte
    const klotz = (a0: number, a1: number, hoch: number, breit: number) => {
      const a = ((a0 + a1) / 2) * h.loa, m = new THREE.Mesh(roundedBox((a1 - a0) * h.loa, hoch, breit, 0.12), cab.material);
      m.position.set(xFromBow(h.loa, a), deckHeight(boat, a) + hoch / 2, 0); m.castShadow = true; group.add(m);
    };
    const stufe = h.optik?.kajuete?.stufe, mitte = !!h.optik?.mittelcockpit;
    if (stufe) klotz(stufe, 0.62, cabinH + 0.2, cabinW * 0.96);
    if (mitte) klotz(0.81, 0.94, 0.27, h.beam * 0.5);
    const ak = h.optik?.achterkajuete, pl = ak && h.optik?.plicht;
    if (ak) klotz(ak[0], ak[1], cabinH, h.beam * 0.5);
    // Cockpit-Süll
    const cockL = h.loa * (pl ? pl[1] - pl[0] : mitte ? 0.17 : 0.2);
    const cockA = h.loa * (pl ? (pl[0] + pl[1]) / 2 : mitte ? 0.715 : 0.68);
    const coam = new THREE.Mesh(new THREE.BoxGeometry(cockL, 0.25, h.beam * 0.62), new THREE.MeshStandardMaterial({ color: classic ? '#6b4426' : '#cfcac0', roughness: 0.6 }));
    coam.position.set(xFromBow(h.loa, cockA), deckHeight(boat, cockA) + 0.1, 0);
    group.add(coam);
    const well = new THREE.Mesh(new THREE.BoxGeometry(cockL * 0.94, 0.27, h.beam * 0.5), new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.9 }));
    well.position.copy(coam.position).add(new THREE.Vector3(0, 0.02, 0));
    group.add(well);
  }

  // Kiel & Ruder
  group.add(buildAppendages(boat, hm));
  if (h.bowThruster) group.add(bowThruster(boat, hull));
  return group;
}

function roundedBox(l: number, hgt: number, w: number, r: number, grob = false): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const x = -l / 2, y = -w / 2;
  shape.moveTo(x + r * 3, y);
  shape.lineTo(x + l - r, y);
  shape.quadraticCurveTo(x + l, y, x + l, y + r);
  shape.lineTo(x + l, y + w - r);
  shape.quadraticCurveTo(x + l, y + w, x + l - r, y + w);
  shape.lineTo(x + r * 3, y + w);
  shape.quadraticCurveTo(x, y + w, x, y + w / 2);
  shape.quadraticCurveTo(x, y, x + r * 3, y);
  const g = new THREE.ExtrudeGeometry(shape, { depth: hgt, bevelEnabled: !grob, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: grob ? 3 : 12 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -hgt / 2, 0);
  return g;
}

/** Symmetrisches NACA-Profil als Loft zwischen Wurzel und Spitze. */
function foil(root: { xle: number; xte: number; y: number }, tip: { xle: number; xte: number; y: number }, thick: number, color: string): THREE.Mesh {
  const N = 24, S = 8;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= S; j++) {
    const v = j / S;
    const xle = root.xle + (tip.xle - root.xle) * v;
    const xte = root.xte + (tip.xte - root.xte) * v;
    const y = root.y + (tip.y - root.y) * v;
    const c = xle - xte;
    for (let i = 0; i <= 2 * N; i++) {
      const side = i <= N ? 1 : -1;
      const ii = i <= N ? i : 2 * N - i;
      const u = 0.5 * (1 - Math.cos((Math.PI * ii) / N));
      const t = 5 * thick * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
      pos.push(xle - u * c, y, side * t * c);
    }
  }
  const R = 2 * N + 1;
  for (let j = 0; j < S; j++) for (let i = 0; i < R - 1; i++) {
    const a = j * R + i, b = a + 1, d = a + R, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  // Deckel unten
  const base = S * R;
  for (let i = 1; i < N; i++) idx.push(base + i, base + 2 * N - i, base + i + 1, base + i + 1, base + 2 * N - i, base + 2 * N - i - 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.3, side: THREE.DoubleSide }));
  m.castShadow = true;
  return m;
}

/** Tunnelöffnungen des Bugstrahlruders – auf die Rumpfhaut gesetzt (Strahlen gegen den erzeugten Rumpf). Der Tunnel
 *  sitzt so weit vorn wie möglich, aber dort, wo der Rumpf tief genug ist, dass er ganz im Rumpf liegt (Öffnung in halber
 *  Rumpftiefe) – sonst hinge die Öffnung im Überhang unter dem Rumpf. */
export function bowThruster(boat: BoatPreset, hull: THREE.Mesh): THREE.Group {
  const g = new THREE.Group();
  const h = boat.hull;
  hull.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const hit = (o: THREE.Vector3, d: THREE.Vector3) => { ray.set(o, d); return ray.intersectObject(hull, false)[0]; };
  // flache moderne Rümpfe haben vorn nicht genug Tiefe für 22 cm: dann ein engerer Tunnel
  for (const r of [0.11, 0.0925, 0.075]) for (let frac = 0.12; frac <= 0.3; frac += 0.01) {
    const x = h.loa / 2 - frac * h.loa;
    const kiel = hit(new THREE.Vector3(x, -10, 0), new THREE.Vector3(0, 1, 0));
    if (!kiel || kiel.point.y > -(3 * r + 0.06)) continue;
    const y = kiel.point.y / 2;
    const mat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const sd of [-1, 1]) {
      const s = hit(new THREE.Vector3(x, y, sd * h.beam), new THREE.Vector3(0, 0, -sd));
      if (!s || !s.face) continue;
      const n = s.face.normal.clone();
      if (n.z * sd < 0) n.negate();
      const o = new THREE.Mesh(new THREE.CircleGeometry(r, 18), mat);
      o.position.copy(s.point).addScaledVector(n, 0.004);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      g.add(o);
    }
    return g;
  }
  return g;
}

export function buildAppendages(boat: BoatPreset, hm: HydroModel): THREE.Group {
  const g = new THREE.Group();
  const h = boat.hull;
  const anti = h.hullColor === '#1f3b63' ? '#7a1c1c' : '#1c2b4a';
  const xc = hm.xClrGeom;
  const T = h.draft;
  const tc = hm.tc;
  const rootY = -tc * 0.8;
  switch (h.keel) {
    case 'flach': {
      // durchgehender flacher Kiel, Propeller dahinter, Spatenruder im Strahl
      const xr = hm.xRudder;
      const xs = xr + 0.75;
      g.add(foil({ xle: xc + 0.35 * h.lwl, xte: xs, y: rootY }, { xle: xc + 0.2 * h.lwl, xte: xs, y: -T }, 0.16, anti));
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20), new THREE.MeshPhysicalMaterial({ color: '#b08d57', metalness: 0.8, roughness: 0.3 }));
      prop.rotation.z = Math.PI / 2;
      prop.position.set(xr + 0.4, -T * 0.62, 0);
      g.add(prop);
      g.add(foil({ xle: xr + 0.12, xte: xr - 0.4, y: -0.05 }, { xle: xr + 0.08, xte: xr - 0.34, y: -T * 0.92 }, 0.1, '#5b6b7a'));
      break;
    }
    case 'langkiel': {
      const L = 0.62 * h.lwl;
      g.add(foil({ xle: xc + L * 0.55, xte: xc - L * 0.45, y: rootY }, { xle: xc + L * 0.2, xte: xc - L * 0.42, y: -T }, 0.14, anti));
      // angehängtes Ruder
      const rx = xc - L * 0.45;
      const rud = foil({ xle: rx, xte: rx - 0.12 * h.lwl, y: -0.05 }, { xle: rx + 0.02, xte: rx - 0.1 * h.lwl, y: -T * 0.95 }, 0.1, '#5b6b7a');
      g.add(rud);
      break;
    }
    case 'kurzkiel': {
      const c = h.kielSehne ?? 0.3 * h.lwl;
      g.add(foil({ xle: xc + c * 0.6, xte: xc - c * 0.4, y: rootY }, { xle: xc + c * 0.15, xte: xc - c * 0.45, y: -T }, 0.13, anti));
      // Skeg + Ruder
      const xr = hm.xRudder;
      g.add(foil({ xle: xr + 0.6, xte: xr + 0.05, y: rootY * 0.4 }, { xle: xr + 0.15, xte: xr + 0.05, y: -T * 0.7 }, 0.12, anti));
      g.add(foil({ xle: xr + 0.05, xte: xr - 0.45, y: rootY * 0.3 }, { xle: xr + 0.03, xte: xr - 0.35, y: -T * 0.75 }, 0.1, '#5b6b7a'));
      break;
    }
    case 'flossenkiel':
    case 'bulbkiel': {
      const c = h.kielSehne ?? (h.keel === 'bulbkiel' ? 0.15 : 0.2) * h.lwl;
      const tipC = c * (h.keel === 'bulbkiel' ? 0.7 : 0.6);
      g.add(foil({ xle: xc + c * 0.5, xte: xc - c * 0.5, y: rootY }, { xle: xc + tipC * 0.2, xte: xc - tipC * 0.8, y: -T * (h.keel === 'bulbkiel' ? 0.9 : 1) }, 0.12, anti));
      if (h.keel === 'bulbkiel') {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshPhysicalMaterial({ color: '#3d4247', metalness: 0.6, roughness: 0.35 }));
        const bl = c * 1.6;
        bulb.scale.set(bl / 2, 0.16 * T, 0.13 * T);
        bulb.position.set(xc - tipC * 0.3, -T * 0.92, 0);
        bulb.castShadow = true;
        g.add(bulb);
      }
      const xr = hm.xRudder;
      if (h.doppelruder) {
        // zwei kürzere Blätter seitlich, leicht nach außen geneigt
        for (const s of [1, -1]) {
          const blatt = foil({ xle: xr + 0.2, xte: xr - 0.26, y: 0.02 }, { xle: xr + 0.1, xte: xr - 0.18, y: -T * 0.65 }, 0.11, '#5b6b7a');
          blatt.position.z = s * 0.3 * h.beam;
          blatt.rotation.x = -s * 0.2;
          g.add(blatt);
        }
        break;
      }
      g.add(foil({ xle: xr + 0.22, xte: xr - 0.32, y: -0.1 }, { xle: xr + 0.1, xte: xr - 0.24, y: -T * 0.82 }, 0.11, '#5b6b7a'));
      break;
    }
  }
  return g;
}

/** Höhe der Achterkajüte über Deck (m), darauf der offene Ruderstand */
export const ACHTERKAJUETE = 0.62;

/**
 * Niederländischer Stahlkreuzer: niedrige Vorkajüte, Steuerhaus mit Holztür, Achterkajüte mit offenem Ruderstand, Windschutz und Bimini.
 * Lage und Höhen nach Fotos einer Pedro 34 geschätzt (boatauction.com, gelesen 2027-01-01). Die Gangborde bleiben breit genug für die Crew.
 */
function stahlkreuzer(boat: BoatPreset, stoffe: { weiss: THREE.Material; glas: THREE.Material; teak: THREE.Material; chrom: THREE.Material } | undefined, grob: boolean): THREE.Group {
  const g = new THREE.Group(), h = boat.hull, L = h.loa, X = (a: number) => xFromBow(L, a), [q0, q1] = h.optik!.achterkajuete!;
  const mat = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
  const weiss = stoffe?.weiss ?? mat(boat.motor!.color, 0.4), glas = stoffe?.glas ?? mat('#0b1520', 0.1), chrom = stoffe?.chrom ?? mat('#d9dde2', 0.3), teak = stoffe?.teak ?? mat('#b08a5a', 0.8);
  const holz = mat('#8f4a20', 0.45), tuch = mat(h.optik!.persenning ?? '#1d2c4d', 0.9), rahmen = mat('#d3d6d8', 0.4);
  const netz = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(geo, m); g.add(q); return q; };
  type P = [number, number, number];
  /** Fläche aus vier Ecken, von außen gesehen gegen den Uhrzeiger */
  const flach = (ecken: P[][], m: THREE.Material) => {
    const pos = ecken.flatMap(([a, b, c, d]) => [...a, ...b, ...c, ...a, ...c, ...d]), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); return netz(geo, m);
  };
  const misch = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  /** Haus mit geneigten Wänden: unten a0–a1, oben vorn und hinten eingezogen; halbe Breite vorn und hinten; liefert die Wände [unten vorn, unten hinten, oben hinten, oben vorn] */
  const haus = (a0: number, a1: number, vorn: number, hinten: number, w0: number, w1: number, hoch: number, fuss: number) => {
    const u = (a: number, w: number, s: number): P => [X(a), deckHeight(boat, a) - 0.04, s * w], y = fuss + hoch, o = (a: number, w: number, s: number): P => [X(a), y, s * (w - 0.1 * hoch)];
    const r = [u(a0, w0, 1), u(a1, w1, 1), o(a1 - hinten, w1, 1), o(a0 + vorn, w0, 1)] as P[], l = [u(a0, w0, -1), u(a1, w1, -1), o(a1 - hinten, w1, -1), o(a0 + vorn, w0, -1)] as P[];
    flach([[r[1], r[0], r[3], r[2]], [l[0], l[1], l[2], l[3]], [r[0], l[0], l[3], r[3]], [l[1], r[1], r[2], l[2]], [l[2], r[2], r[3], l[3]]], weiss);
    return { r, l, y };
  };
  /** Scheibe auf einer Wand (Ecken unten links, unten rechts, oben rechts, oben links): Ausschnitt in Anteilen, mit hellem Rahmen und runden Ecken */
  const scheibe = ([a, b, c, d]: P[], u0: number, u1: number, v0: number, v1: number, m: THREE.Material = glas, ab = 0) => {
    const punkt = (u: number, v: number) => new THREE.Vector3(...misch(misch(a, b, u), misch(d, c, u), v));
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), new THREE.Vector3(...d).sub(new THREE.Vector3(...a))).normalize();
    const br = punkt(u0, v0).distanceTo(punkt(u1, v0)), ho = punkt(u0, v0).distanceTo(punkt(u0, v1));
    const lage = (rand: number, vor: number, stoff: THREE.Material) => {
      const du = (rand * (u1 - u0)) / br, dv = (rand * (v1 - v0)) / ho, pos: number[] = [], ring: THREE.Vector3[] = [], R = Math.min(0.07, 0.3 * ho);
      const ecke = (u: number, v: number) => punkt(u0 - du + (u1 - u0 + 2 * du) * u, v0 - dv + (v1 - v0 + 2 * dv) * v).addScaledVector(n, vor);
      if (grob) ring.push(ecke(0, 0), ecke(1, 0), ecke(1, 1), ecke(0, 1));
      else for (const [cu, cv, w] of [[0, 0, Math.PI], [1, 0, 1.5 * Math.PI], [1, 1, 0], [0, 1, 0.5 * Math.PI]]) for (let i = 0; i <= 4; i++) {
        const q = w + (i / 4) * (Math.PI / 2), ru = R / (br + 2 * rand), rv = R / (ho + 2 * rand);
        ring.push(ecke(cu ? 1 - ru + ru * Math.cos(q) : ru + ru * Math.cos(q), cv ? 1 - rv + rv * Math.sin(q) : rv + rv * Math.sin(q)));
      }
      for (let i = 1; i < ring.length - 1; i++) pos.push(...ring[0].toArray(), ...ring[i].toArray(), ...ring[i + 1].toArray());
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); netz(geo, stoff);
    };
    if (!grob && m === glas) lage(0.03, ab + 0.008, rahmen);
    lage(0, ab + 0.016, m);
  };
  const quader = (l: number, ho: number, b: number, x: number, y: number, z: number, m: THREE.Material) => { const q = netz(grob ? new THREE.BoxGeometry(l, ho, b) : new RoundedBoxGeometry(l, ho, b, 2, Math.min(l, ho, b) * 0.3), m); q.position.set(x, y, z); return q; };
  const rohr = (a: P, b: P, r: number, m: THREE.Material) => {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), q = netz(new THREE.CylinderGeometry(r, r, d.length(), grob ? 3 : 8), m);
    q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); q.position.copy(va).addScaledVector(d, 0.5);
  };

  const ah = q0 * L, ae = q1 * L, as = ah - 2.75, av = as - 1.75, W = 0.325 * h.beam; // Steuerhaus 2,75 m, davor die Vorkajüte
  const fuss = deckHeight(boat, ah);
  // Vorkajüte: zwei Fenster je Seite, drei nach vorn
  const k = haus(av, as + 0.3, 0.3, 0, 0.78 * W, W, 0.56, fuss), seiten = (q: { r: P[]; l: P[] }) => [[q.r[1], q.r[0], q.r[3], q.r[2]], [q.l[0], q.l[1], q.l[2], q.l[3]]];
  seiten(k).forEach((w, i) => { for (const [a, b] of [[0.14, 0.48], [0.54, 0.84]]) scheibe(w, i ? a : 1 - b, i ? b : 1 - a, 0.42, 0.84); });
  const front = (q: { r: P[]; l: P[] }) => [q.r[0], q.l[0], q.l[3], q.r[3]];
  for (const [a, b] of [[0.06, 0.32], [0.37, 0.63], [0.68, 0.94]]) scheibe(front(k), a, b, 0.4, 0.84);
  // Steuerhaus: schräge Front, zwei Seitenscheiben, hinten die Schiebetür aus Mahagoni, überstehendes Dach
  const s = haus(as, ah, 0.42, 0, 0.97 * W, W, 1.34, fuss);
  seiten(s).forEach((w, i) => {
    for (const [a, b] of [[0.06, 0.34], [0.39, 0.66]]) scheibe(w, i ? a : 1 - b, i ? b : 1 - a, 0.52, 0.9);
    const [a, b] = i ? [0.72, 0.95] : [0.05, 0.28]; scheibe(w, a, b, 0.1, 0.94, holz, 0.018); scheibe(w, a + 0.04, b - 0.04, 0.56, 0.86, glas, 0.032);
  });
  for (const [a, b] of [[0.05, 0.34], [0.38, 0.62], [0.66, 0.95]]) scheibe(front(s), a, b, 0.5, 0.9);
  quader(2.75 - 0.3, 0.07, 2 * W + 0.02, X((as + 0.42 + ah) / 2 + 0.02), s.y + 0.025, 0, weiss);
  // Achterkajüte: drei kleine Fenster je Seite, zwei nach hinten; oben der Ruderstand mit Teakbelag
  const c = haus(ah - 0.02, ae, 0, 0.14, W, 0.92 * W, ACHTERKAJUETE, fuss);
  seiten(c).forEach((w, i) => { for (const [a, b] of [[0.14, 0.34], [0.42, 0.62], [0.7, 0.86]]) scheibe(w, i ? a : 1 - b, i ? b : 1 - a, 0.4, 0.8); });
  for (const [a, b] of [[0.16, 0.42], [0.58, 0.84]]) scheibe([c.l[1], c.r[1], c.r[2], c.l[2]], a, b, 0.4, 0.8);
  const oben = c.y, xv = X(ah), xh = X(ae - 0.2);
  quader(xv - xh - 0.1, 0.02, 1.72 * W, (xv + xh) / 2, oben + 0.01, 0, teak);
  // Ruderkonsole am Steuerhaus, Bank mit Tuchlehne, Windschutz auf dem Dachende, Geländer
  quader(0.26, 0.34, 0.62, xv - 0.14, s.y - 0.12, 0, holz);
  quader(0.5, 0.4, 1.5 * W, xh + 0.34, oben + 0.2, 0, weiss); quader(0.46, 0.09, 1.46 * W, xh + 0.34, oben + 0.44, 0, tuch); quader(0.08, 0.4, 1.46 * W, xh + 0.1, oben + 0.66, 0, tuch);
  const glasdach = stoffe && !grob ? new THREE.MeshPhysicalMaterial({ color: '#cfe0e6', transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }) : glas, wy = s.y + 0.06, b2 = 0.84 * W;
  const wf: P[] = [[xv + 0.32, wy, b2], [xv + 0.32, wy, -b2], [xv + 0.05, wy + 0.42, -b2 * 0.94], [xv + 0.05, wy + 0.42, b2 * 0.94]];
  if (!grob) {
    flach([[wf[0], wf[1], wf[2], wf[3]]], glasdach).castShadow = false;
    for (const z of [1, -1]) flach([[[xv + 0.32, wy, z * b2], [xv - 0.45, wy - 0.05, z * b2], [xv - 0.4, wy + 0.36, z * b2 * 0.94], [xv + 0.05, wy + 0.42, z * b2 * 0.94]]], glasdach).castShadow = false;
    rohr(wf[2], wf[3], 0.016, chrom); for (const z of [1, -1]) { rohr([xv + 0.32, wy, z * b2], [xv + 0.05, wy + 0.42, z * b2 * 0.94], 0.016, chrom); rohr([xv + 0.05, wy + 0.42, z * b2 * 0.94], [xv - 0.4, wy + 0.36, z * b2 * 0.94], 0.016, chrom); }
  }
  for (const z of [1, -1]) {
    const zr = z * 0.86 * W;
    for (const hh of grob ? [0.7] : [0.36, 0.7]) rohr([xv - 0.05, oben + hh, zr], [xh, oben + hh, zr], 0.016, chrom);
    for (const x of grob ? [] : [xv - 0.95, (xv + xh) / 2 - 0.35, xh]) rohr([x, oben, zr], [x, oben + 0.7, zr], 0.016, chrom);
    // Bimini: zwei Bügel
    for (const x of [xv - 0.25, xh + 0.45]) rohr([(xv + xh) / 2 - 0.1, oben + 0.1, zr], [x, oben + 1.98, zr * 0.94], 0.016, chrom);
  }
  // gewölbtes Tuch
  const nz = grob ? 2 : 8, tuchflaeche: P[][] = [], ty = (i: number) => oben + 1.98 + 0.12 * (1 - (2 * i / nz - 1) ** 2), tz = (i: number) => (2 * i / nz - 1) * 0.84 * W;
  for (let i = 0; i < nz; i++) tuchflaeche.push([[xv - 0.2, ty(i), tz(i)], [xh + 0.4, ty(i), tz(i)], [xh + 0.4, ty(i + 1), tz(i + 1)], [xv - 0.2, ty(i + 1), tz(i + 1)]]);
  flach(tuchflaeche, tuch);
  // kurzer Holzmast auf dem Steuerhaus, Badeplattform
  rohr([X(as + 0.62), s.y, 0], [X(as + 0.7), s.y + 1.55, 0], 0.035, holz);
  quader(0.55, 0.06, h.beam * 0.72, -L / 2 - 0.26, 0.3, 0, teak);
  g.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh) { q.castShadow = q.castShadow !== false && q.material !== glasdach; q.receiveShadow = true; } });
  return g;
}

/** Motorboot: Salon mit großen Fenstern, Vordeck, Achterdeck mit Badeplattform, Flybridge mit Bimini; grob: Fernform mit wenigen Dreiecken */
export function buildMotorSuperstructure(boat: BoatPreset, stoffe?: { weiss: THREE.Material; glas: THREE.Material; teak: THREE.Material; chrom: THREE.Material }, grob = false): THREE.Group {
  const g = new THREE.Group();
  const h = boat.hull, m = boat.motor!;
  if (h.optik?.achterkajuete) return stahlkreuzer(boat, stoffe, grob);
  const white = stoffe?.weiss ?? new THREE.MeshPhysicalMaterial({ color: m.color, roughness: 0.35, clearcoat: 0.6 });
  const glass = stoffe?.glas ?? new THREE.MeshStandardMaterial({ color: '#0b1520', roughness: 0.08, metalness: 0.7 });
  const teak = stoffe?.teak ?? new THREE.MeshStandardMaterial({ color: '#b08a5a', roughness: 0.8 });
  const canvas = new THREE.MeshStandardMaterial({ color: '#1d2b3f', roughness: 0.9, side: THREE.DoubleSide });
  const a0 = m.cabinFromBow, L = m.cabinLength, H = m.cabinHeight, W = h.beam * m.cabinWidth;
  const xMid = xFromBow(h.loa, a0 + L / 2);
  const deck = deckHeight(boat, a0 + L / 2);
  // Salon: vorn schräge Frontscheibe (abgerundete Kiste, vorn etwas schmaler)
  const salon = new THREE.Mesh(roundedBox(L, H, W, 0.25, grob), white);
  salon.position.set(xMid, deck + H / 2, 0);
  salon.rotation.y = Math.PI; // abgerundete Seite nach vorn
  g.add(salon);
  // Fensterband rundum: im Hafenkino ein Band, das der abgerundeten Wand folgt, sonst drei Scheiben
  if (stoffe) {
    const band = new THREE.Mesh(roundedBox(L + 0.05, H * 0.36, W + 0.05, 0.25, grob), glass);
    band.position.set(xMid, deck + H * 0.62, 0);
    band.rotation.y = Math.PI;
    g.add(band);
  }
  for (const sd of stoffe ? [] : [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(L * 0.82, H * 0.38, 0.02), glass);
    win.position.set(xMid - 0.1, deck + H * 0.62, sd * (W / 2 + 0.06));
    g.add(win);
  }
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.02, H * 0.4, W * 0.8), glass);
  front.position.set(xMid + L / 2 + 0.06, deck + H * 0.64, 0);
  front.rotation.z = -0.35;
  if (!stoffe) g.add(front);
  // Achterdeck (Teak) und Badeplattform
  const aftA = a0 + L, aftL = h.loa - aftA;
  const aft = new THREE.Mesh(new THREE.BoxGeometry(aftL * 0.9, 0.05, h.beam * 0.84), teak);
  aft.position.set(xFromBow(h.loa, aftA + aftL * 0.48), deckHeight(boat, aftA + aftL / 2) + (stoffe ? 0.13 : -0.1), 0);
  g.add(aft);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, h.beam * 0.86), teak);
  plat.position.set(-h.loa / 2 - 0.3, 0.32, 0);
  g.add(plat);
  // Reling am Vordeck
  const rail = stoffe?.chrom ?? new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 0.8, roughness: 0.25 });
  for (const sd of stoffe ? [] : [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, a0 + 0.4, 6), rail);
    r.rotation.z = Math.PI / 2;
    r.position.set(xFromBow(h.loa, (a0 + 0.4) / 2 + 0.3), deckHeight(boat, a0 / 2) + 0.6, sd * h.beam * 0.4);
    g.add(r);
  }
  if (m.flybridge) {
    // Flybridge: Brüstung, Steuerkonsole und Bimini
    const fL = L * 0.75, fTop = deck + H;
    const fx = xMid - L * 0.1;
    const wall = new THREE.Mesh(roundedBox(fL, 0.5, W * 0.95, 0.2, grob), white);
    wall.position.set(fx, fTop + 0.25, 0);
    g.add(wall);
    const cons = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.9), white);
    cons.position.set(fx + fL * 0.3, fTop + 0.65, 0);
    g.add(cons);
    const bim = new THREE.Mesh(new THREE.BoxGeometry(fL * 0.8, 0.04, W * 0.9), canvas);
    bim.position.set(fx - 0.1, fTop + 1.55, 0);
    g.add(bim);
    for (const sd of [-1, 1]) for (const dx of [-0.45, 0.35]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, grob ? 3 : 6), rail);
      post.position.set(fx + dx * fL, fTop + 1.02, sd * W * 0.44);
      g.add(post);
    }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
