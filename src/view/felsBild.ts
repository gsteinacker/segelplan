import * as THREE from 'three';
import { baueBildbaeume, type Bildbaum } from './baumbild';
import { felsHoehe, imFels, naechsteKante, rauschen, riss, SOCKEL, type Fels } from '../hafen/fels';

// Granitkuppe der Schären (ADR 0051): Netz über dem Umriss mit der Höhe aus felsHoehe, damit Crew und Haken genau darauf stehen.
// Farben nach Fotos aus Bohuslän (Augenschein): rötlich grauer Granit; über dem Wasser die typischen Bänder der Felsküste,
// zuerst nass und dunkel, dann schwarze Flechten, darüber orange Flechten, oben graue Flechtenflecken. Körnung je Bildpunkt.

const RASTER = 0.4;

const FARBE = {
  granit: new THREE.Color('#968b87'), rot: new THREE.Color('#a98476'), hell: new THREE.Color('#c9bdb3'),
  nass: new THREE.Color('#34302c'), schwarz: new THREE.Color('#262523'), orange: new THREE.Color('#c98a3e'),
  grau: new THREE.Color('#8e948a'), wasser: new THREE.Color('#0f4a55'), riss: new THREE.Color('#3b3532'),
};

function farbeAn(x: number, y: number, z: number, c: THREE.Color) {
  const n1 = rauschen(x * 0.3, y * 0.3), n2 = rauschen(x * 1.1 + 3, y * 1.1), n3 = rauschen(x * 0.7 - 4, y * 0.7 + 8);
  c.copy(FARBE.granit).lerp(FARBE.rot, Math.max(0, n1 - 0.25) * 0.9).lerp(FARBE.hell, Math.max(0, n2 - 0.6) * 1.2);
  // graue Flechten oben, fleckig
  if (z > 1.3) c.lerp(FARBE.grau, Math.max(0, n3 - 0.5) * 1.5 * Math.min(1, (z - 1.3) / 0.5));
  // orange Flechten im Spritzwasser, nach oben ausfransend
  const oben = 1.15 + 0.35 * n2;
  if (z > 0.55 && z < oben) c.lerp(FARBE.orange, 0.75 * Math.min(1, (z - 0.55) / 0.15) * Math.min(1, (oben - z) / 0.2) * (0.5 + 0.5 * n3));
  // schwarzes Band direkt darüber, darunter nass
  const band = 0.6 + 0.12 * n1;
  if (z < band) c.lerp(FARBE.schwarz, Math.min(1, (band - z) / 0.12) * 0.85);
  if (z < 0.12) c.lerp(FARBE.nass, Math.min(1, (0.12 - z) / 0.2));
  // unter Wasser in die Farbe des Wassers übergehen, sonst zeichnet sich der Rand des Netzes ab
  if (z < -0.1) c.lerp(FARBE.wasser, Math.min(1, (-0.1 - z) / 0.9));
  const r = riss(x, y);
  if (r > 0) c.lerp(FARBE.riss, r * 0.45);
}

export function buildFels(f: Fels): THREE.Mesh {
  const xs = f.pts.map((p) => p[0]), ys = f.pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 1.5, x1 = Math.max(...xs) + 1.5, y0 = Math.min(...ys) - 1.5, y1 = Math.max(...ys) + 1.5;
  const nx = Math.ceil((x1 - x0) / RASTER), ny = Math.ceil((y1 - y0) / RASTER);
  const ort: number[] = [], farbe: number[] = [], idx: number[] = [], nr = new Int32Array((nx + 1) * (ny + 1)).fill(-1), c = new THREE.Color();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    let x = x0 + i * RASTER, y = y0 + j * RASTER;
    // knapp außerhalb: auf den Rand des Sockels ziehen, damit er glatt endet statt in Stufen des Rasters
    if (!imFels(f, x, y)) { const k = naechsteKante(f, x, y); if (k.d > SOCKEL + 1.5 * RASTER) continue; if (k.d > SOCKEL) { x = k.x + ((x - k.x) * SOCKEL * 0.999) / k.d; y = k.y + ((y - k.y) * SOCKEL * 0.999) / k.d; } }
    const z = felsHoehe(f, x, y);
    if (z === null) continue;
    nr[j * (nx + 1) + i] = ort.length / 3;
    ort.push(x, z, -y);
    farbeAn(x, y, z, c);
    farbe.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = nr[j * (nx + 1) + i], b = nr[j * (nx + 1) + i + 1], d = nr[(j + 1) * (nx + 1) + i], e = nr[(j + 1) * (nx + 1) + i + 1];
    if (a < 0 || b < 0 || d < 0 || e < 0) continue;
    idx.push(a, b, d, b, e, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  granitKorn(mat);
  const m = new THREE.Mesh(g, mat);
  // wirft keinen Schatten: Bei tiefer Sonne gäbe die flache Kuppe auf sich selbst und unter Wasser gestufte schwarze Flächen
  m.castShadow = false; m.receiveShadow = true; m.name = 'fels';
  return m;
}

/** Kiefern in den Spalten und das rote Bootshaus einer Schäre (nur Bild) */
export function buildSchaere(f: Fels): THREE.Group {
  const g = new THREE.Group(); g.name = 'fels';
  g.add(buildFels(f));
  if (f.kiefern?.length) {
    const gruen = ['#34492a', '#3d5530', '#2e4226'];
    g.add(baueBildbaeume(f.kiefern.map(([x, y, hoch], i): Bildbaum => ({ x, y, z: (felsHoehe(f, x, y) ?? 0) - 0.15, hoch, breit: hoch * 0.9, t: (i * 0.37) % 1, strauch: false, form: i % 2, farbe: new THREE.Color(gruen[i % 3]) })), true));
  }
  if (f.bootshaus) g.add(buildSjoebod(f, f.bootshaus));
  return g;
}

/** Sjöbod: Holzhaus in Falunrot mit weißen Eckbrettern und Giebeltor zum Wasser, auf einem Sockel aus Bruchstein (Maße geschätzt) */
function buildSjoebod(f: Fels, b: { x: number; y: number; w: number }): THREE.Group {
  const g = new THREE.Group(), L = 6, B = 4, W = 2.6, F = 1.6;
  const rot = new THREE.MeshStandardMaterial({ color: '#8a2b20', roughness: 0.85 }), weiss = new THREE.MeshStandardMaterial({ color: '#ece8df', roughness: 0.7 });
  const dach = new THREE.MeshStandardMaterial({ color: '#3a3836', roughness: 0.8 }), stein = new THREE.MeshStandardMaterial({ color: '#7e7671', roughness: 0.95 });
  // tiefste Stelle unter dem Haus: Dort steht der Sockel, die Wände beginnen über der höchsten
  let tief = Infinity, hoch = -Infinity;
  for (const [a, q] of [[-L / 2, -B / 2], [L / 2, -B / 2], [-L / 2, B / 2], [L / 2, B / 2], [0, 0]]) {
    const x = b.x + a * Math.cos(b.w) - q * Math.sin(b.w), y = b.y + a * Math.sin(b.w) + q * Math.cos(b.w), z = felsHoehe(f, x, y) ?? 0;
    tief = Math.min(tief, z); hoch = Math.max(hoch, z);
  }
  // Boden über der Mitte: Zum Hang hin schneidet das Haus in den Fels, zum Wasser trägt der Sockel
  const mitte = felsHoehe(f, b.x, b.y) ?? hoch, boden = Math.max(mitte, 0.6) + 0.2, sockel = new THREE.Mesh(new THREE.BoxGeometry(L + 0.3, boden - tief + 0.3, B + 0.3), stein);
  sockel.position.y = (boden + tief - 0.3) / 2;
  const wand = new THREE.Mesh(new THREE.BoxGeometry(L, W, B), rot); wand.position.y = boden + W / 2;
  // Giebel in Rot, darüber zwei Dachflächen mit Überstand; First längs, Giebel zu den Stirnseiten
  const giebel = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-B / 2, 0), new THREE.Vector2(B / 2, 0), new THREE.Vector2(0, F)]), { depth: L, bevelEnabled: false });
  giebel.translate(0, 0, -L / 2); giebel.rotateY(Math.PI / 2);
  const giebelM = new THREE.Mesh(giebel, rot); giebelM.position.y = boden + W;
  const halb = B / 2 + 0.35, neigung = Math.atan2(F, B / 2), flaeche = Math.hypot(halb, F * (halb / (B / 2)));
  const dachM = new THREE.Group();
  for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(L + 0.5, 0.08, flaeche), dach);
    p.rotation.x = -sz * neigung; p.position.set(0, boden + W + F / 2 + 0.02 - (F * 0.35) / 2 * 0, (-sz * Math.cos(neigung) * flaeche) / 2);
    p.position.y = boden + W + F - (Math.sin(neigung) * flaeche) / 2 + 0.04;
    dachM.add(p);
  }
  const tor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 1.8), weiss); tor.position.set(L / 2 + 0.02, boden + 0.95, 0);
  const torInnen = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.7, 1.55), rot); torInnen.position.set(L / 2 + 0.03, boden + 0.9, 0);
  g.add(sockel, wand, giebelM, dachM, tor, torInnen);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.14, W, 0.14), weiss); e.position.set((sx * L) / 2, boden + W / 2, (sz * B) / 2); g.add(e); }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(b.x, 0, -b.y); g.rotation.y = b.w;
  return g;
}

/** Körnung des Granits je Bildpunkt (Feldspat hell und rötlich, Glimmer dunkel), auf ein Material mit Vertexfarben; auch für die Felsplatten am Ufer */
export function granitKorn(mat: THREE.MeshStandardMaterial) {
  // Körnung des Granits: Feldspat hell und rötlich, Glimmer dunkel; je Bildpunkt, sonst verschwimmt es zwischen den Netzpunkten
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFelsOrt;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFelsOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFelsOrt;
      float felsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float felsKorn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
        return mix(mix(felsHash(i), felsHash(i + vec2(1, 0)), u.x), mix(felsHash(i + vec2(0, 1)), felsHash(i + vec2(1, 1)), u.x), u.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vFelsOrt.xz; float k = felsKorn(q * 9.0) * 0.55 + felsKorn(q * 23.0) * 0.45;
        diffuseColor.rgb *= 0.82 + 0.34 * k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1), smoothstep(0.78, 0.9, felsKorn(q * 31.0 + 7.0)) * 0.5); }`);
  };
  mat.customProgramCacheKey = () => 'granitkorn';
}
