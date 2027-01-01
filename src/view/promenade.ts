import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { promenadenPfaehle, type Harbor } from '../hafen/harbor';
import { FENSTERLICHT } from './mauerwerk';
import { baueBildbaeume, type Bildbaum } from './baumbild';

const GRUEN = ['#5f7a35', '#6c8a3c', '#4f6d30', '#77904a'];
const zufall = (x: number, y: number) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

// Hafenpromenade: heller Plattenstreifen an der Kante, Pfähle mit weißen Köpfen, Laternen, Bänke, Bäume und Sonnenschirme vor den Häusern.
// Vorbild ist der Stadtkai von Sønderborg nach Fotos (nur als Vorlage); Verlauf der Kante aus dem Hafenplan, Zahl und Lage der Dinge erfunden.
// An der Adria (Riva): heller Kalkstein ohne Pfähle, denn dort liegt man an Pollern; statt runder Bäume die Palmen aus OpenStreetMap (src/view/palmen.ts), dafür mehr Cafés.

type P = [number, number];
const innen = (p: P[], x: number, y: number) => { let r = false; p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) r = !r; }); return r; };

/** Leuchte, die nur bei Nacht scheint */
export function nachtlampe(farbe = '#efe8d2', staerke = 1.6): THREE.MeshStandardMaterial {
  const lampe = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.5, emissive: '#ffcf8a', emissiveIntensity: 0 });
  lampe.onBeforeCompile = (s) => { s.uniforms.uNacht = FENSTERLICHT; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNacht;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * ' + staerke.toFixed(2) + ' * uNacht;');
  lampe.customProgramCacheKey = () => `nachtlampe${staerke}`; };
  return lampe;
}

export function buildPromenade(h: Harbor): THREE.Group {
  const g = new THREE.Group(); g.name = 'promenade'; const riva = h.haeuser?.land === 'hr';
  const boden = (h.areas.find((a) => a.kind === 'land')?.top ?? 1.3) + 0.01, haeuser = [...h.buildings, ...(h.stadt ?? [])].flatMap((b) => (b.pts ? [b.pts as P[]] : []));
  const platten: THREE.BufferGeometry[] = [], holz: THREE.BufferGeometry[] = [], weiss: THREE.BufferGeometry[] = [], eisen: THREE.BufferGeometry[] = [], baeume: Bildbaum[] = [], licht: THREE.BufferGeometry[] = [], bank: THREE.BufferGeometry[] = [];
  for (const line of h.promenade ?? []) {
    const strecken = line.slice(1).map(([bx, by], i) => { const [ax, ay] = line[i], l = Math.hypot(bx - ax, by - ay); return { ax, ay, l, c: (bx - ax) / l, s: (by - ay) / l }; });
    // Punkt bei Strecke s, ein Meter landeinwärts (rechts der Linie, das Wasser liegt links); null, wenn dort ein Haus steht
    const ort = (s: number, ab: number) => { let r = s; for (const t of strecken) { if (r <= t.l) { const x = t.ax + t.c * r + t.s * ab, y = t.ay + t.s * r - t.c * ab; return haeuser.some((p) => innen(p, x, y)) ? null : { x, y, w: Math.atan2(t.s, t.c) }; } r -= t.l; } return null; };
    const setze = (z: THREE.BufferGeometry[], geo: THREE.BufferGeometry, o: { x: number; y: number; w: number }) => z.push(geo.rotateY(o.w).translate(o.x, boden, -o.y));
    const lang = strecken.reduce((q, t) => q + t.l, 0);
    for (const t of strecken) platten.push(new THREE.BoxGeometry(t.l, 0.04, 3.4).rotateY(Math.atan2(t.s, t.c)).translate(t.ax + (t.c * t.l) / 2 + t.s * 2.1, boden + 0.02, -(t.ay + (t.s * t.l) / 2 - t.c * 2.1)));
    if (!riva) for (const [x, y] of promenadenPfaehle([line])) { const o = { x, y, w: 0 }; setze(holz, new THREE.CylinderGeometry(0.17, 0.18, 0.8, 8).translate(0, 0.4, 0), o); setze(weiss, new THREE.CylinderGeometry(0.17, 0.17, 0.75, 8).translate(0, 0.93, 0), o); }
    for (let s = 12; s < lang; s += 26) {
      const o = ort(s, 4.4); if (o) { setze(eisen, new THREE.CylinderGeometry(0.06, 0.1, 4.6, 8).translate(0, 2.3, 0), o); setze(eisen, new THREE.ConeGeometry(0.36, 0.25, 10).translate(0, 5, 0), o); setze(licht, new THREE.CylinderGeometry(0.22, 0.15, 0.4, 10).translate(0, 4.7, 0), o); }
      // Bank mit Blick aufs Wasser
      const q = ort(s + 13, 4.6); if (q) { setze(bank, new THREE.BoxGeometry(1.9, 0.07, 0.5).translate(0, 0.46, 0), q); setze(bank, new THREE.BoxGeometry(1.9, 0.45, 0.06).translate(0, 0.78, 0.27), q); for (const e of [-0.75, 0.75]) setze(eisen, new THREE.BoxGeometry(0.08, 0.46, 0.45).translate(e, 0.23, 0), q); }
      const b = riva ? null : ort(s + 6.5, 8.5); if (b) { const t = zufall(b.x, b.y); baeume.push({ x: b.x, y: b.y, z: boden, hoch: 5.6 + t * 1.6, breit: 4.2 + t * 1.2, t, strauch: false, form: Math.floor(t * 1.999), farbe: new THREE.Color(GRUEN[Math.floor(t * 4) % 4]) }); }
    }
    // Cafés: Sonnenschirme mit Tischen, zwei Gruppen, an der Adria drei
    for (const anteil of riva ? [0.16, 0.45, 0.76] : [0.3, 0.68]) for (let i = 0; i < 6; i++) {
      const o = ort(lang * anteil + (i % 3) * 3.6, 7.4 + Math.floor(i / 3) * 3.4); if (!o) continue;
      setze(eisen, new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6).translate(0, 1.25, 0), o); setze(weiss, new THREE.ConeGeometry(1.5, 0.55, 8).translate(0, 2.55, 0), o); setze(bank, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 10).translate(0, 0.74, 0), o);
      for (const w of [0.6, 2.7, 4.8]) setze(bank, new THREE.BoxGeometry(0.4, 0.45, 0.4).translate(Math.cos(w) * 0.95, 0.22, Math.sin(w) * 0.95), o);
    }
  }
  const lampe = nachtlampe();
  if (baeume.length) g.add(baueBildbaeume(baeume));
  for (const [teile, farbe] of [[platten, riva ? '#d6cfbf' : '#b9b2a4'], [holz, '#5b4c3d'], [weiss, '#f0efe9'], [eisen, '#2b3134'], [bank, '#7b5a3c'], [licht, lampe]] as [THREE.BufferGeometry[], string | THREE.Material][]) {
    if (!teile.length) continue;
    const m = new THREE.Mesh(mergeGeometries(teile.map((t) => (t.index ? t.toNonIndexed() : t))), typeof farbe === 'string' ? new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.85 }) : farbe);
    m.castShadow = teile !== platten; m.receiveShadow = true; g.add(m); teile.forEach((t) => t.dispose());
  }
  return g;
}
