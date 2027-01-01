import * as THREE from 'three';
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

/** Motorboot: Salon mit großen Fenstern, Vordeck, Achterdeck mit Badeplattform, Flybridge mit Bimini; grob: Fernform mit wenigen Dreiecken */
export function buildMotorSuperstructure(boat: BoatPreset, stoffe?: { weiss: THREE.Material; glas: THREE.Material; teak: THREE.Material; chrom: THREE.Material }, grob = false): THREE.Group {
  const g = new THREE.Group();
  const h = boat.hull, m = boat.motor!;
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
