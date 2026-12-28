import * as THREE from 'three';
import type { Wahrzeichen, Werftteil } from '../hafen/harbor';

// Werfthallen als Kästen mit hohen Fensterstreifen, offenem Tor, Farbband und Schriftzug (Abeking & Rasmussen und Lürssen in Lemwerder). Grundrisse aus
// OpenStreetMap; Höhen, Farben und Teilung nach Fotos auf den Seiten der Werften geschätzt (abeking.com, lurssen.com, gesehen 2026-12-28).
// Ein Netz mit Eckfarben je Werft, dazu eine Tafel je Schriftzug: Das kostet kaum Rechenzeit.

type V3 = [number, number, number];
const GLAS = '#31414f', INNEN = '#1d2226';

/** Tafel mit Schrift; ohne Zeichenfläche (Node) null */
function schrift(text: string, breit: number, hoch: number, farbe: string, grund: string): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(32, Math.round((1024 * hoch) / breit));
  const k = c.getContext('2d'); if (!k) return null;
  k.fillStyle = grund; k.fillRect(0, 0, c.width, c.height); k.fillStyle = farbe; k.textAlign = 'center'; k.textBaseline = 'middle';
  k.font = `600 ${Math.round(c.height * 0.8)}px Helvetica, Arial, sans-serif`; k.fillText(text, c.width / 2, c.height / 2, c.width * 0.98);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(breit, hoch), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
}

export function werft(w: Extract<Wahrzeichen, { art: 'werft' }>): THREE.Group {
  const gruppe = new THREE.Group(), pos: number[] = [], nrm: number[] = [], col: number[] = [], f = new THREE.Color();
  gruppe.name = 'werft';
  /** Vieleck, von außen gegen den Uhrzeigersinn; Lage (u, v, Höhe) im Rahmen der Werft */
  const flaeche = (p: V3[], farbe: string) => {
    const q = p.map(([u, v, z]) => new THREE.Vector3(u, z, -v)), n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(); f.set(farbe);
    for (let i = 1; i + 1 < q.length; i++) for (const e of [q[0], q[i], q[i + 1]]) { pos.push(e.x, e.y, e.z); nrm.push(n.x, n.y, n.z); col.push(f.r, f.g, f.b); }
  };
  for (const t of w.teile) {
    const [u0, v0, u1, v1] = t.r, h = t.h;
    // Seiten von außen gesehen von links nach rechts
    const seiten: Record<Werftteil['schau'] & string, { a: [number, number]; b: [number, number]; n: [number, number] }> = {
      'u+': { a: [u1, v0], b: [u1, v1], n: [1, 0] }, 'u-': { a: [u0, v1], b: [u0, v0], n: [-1, 0] }, 'v+': { a: [u1, v1], b: [u0, v1], n: [0, 1] }, 'v-': { a: [u0, v0], b: [u1, v0], n: [0, -1] },
    };
    for (const s of Object.values(seiten)) flaeche([[...s.a, 0], [...s.b, 0], [...s.b, h], [...s.a, h]], t.wand);
    if (t.giebel) { // Schiffe nebeneinander, Firste längs u
      const b = (v1 - v0) / t.giebel, hub = b * 0.16;
      for (let i = 0; i < t.giebel; i++) {
        const a = v0 + i * b, m = a + b / 2, e = a + b;
        flaeche([[u0, a, h], [u1, a, h], [u1, m, h + hub], [u0, m, h + hub]], t.dach); flaeche([[u1, e, h], [u0, e, h], [u0, m, h + hub], [u1, m, h + hub]], t.dach);
        flaeche([[u1, a, h], [u1, e, h], [u1, m, h + hub]], t.wand); flaeche([[u0, e, h], [u0, a, h], [u0, m, h + hub]], t.wand);
      }
    } else flaeche([[u0, v0, h], [u1, v0, h], [u1, v1, h], [u0, v1, h]], t.dach);
    for (let i = 0; i < (t.kuppeln ?? 0); i++) { // flache Pyramiden
      const x = u0 + ((i + 0.5) * (u1 - u0)) / t.kuppeln!, y = (v0 + v1) / 2 + (i % 2 ? 4 : -4), k = 1.6, q: [number, number][] = [[x - k, y - k], [x + k, y - k], [x + k, y + k], [x - k, y + k]];
      q.forEach(([a, b], j) => { const [c, d] = q[(j + 1) % 4]; flaeche([[a, b, h + 0.02], [c, d, h + 0.02], [x, y, h + 0.9]], '#eef1f2'); });
    }
    if (!t.schau) continue;
    const s = seiten[t.schau], lang = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), ex = (s.b[0] - s.a[0]) / lang, ey = (s.b[1] - s.a[1]) / lang;
    /** Feld auf der Schauseite, 15 cm davor: von … bis (m ab der linken Ecke), Höhe von … bis */
    const feld = (x0: number, x1: number, z0: number, z1: number, farbe: string, vor = 0.15) => {
      const o = (x: number, z: number): V3 => [s.a[0] + ex * x + s.n[0] * vor, s.a[1] + ey * x + s.n[1] * vor, z];
      flaeche([o(x0, z0), o(x1, z0), o(x1, z1), o(x0, z1)], farbe);
    };
    for (const [x0, x1, z0, z1, farbe] of t.felder ?? []) feld(x0, x1, z0, z1, farbe, 0.08);
    for (const [erst, ab, n, z] of t.fenster ?? []) for (let i = 0; i < n; i++) { const x = erst + i * ab; feld(x - 0.75, x + 0.75, z - 0.1, z + 1.7, '#e9e8e2', 0.16); feld(x - 0.6, x + 0.6, z + 0.05, z + 1.55, GLAS, 0.22); }
    if (t.streifen) { const { n, breit, unten, oben } = t.streifen, a = (t.streifen.bis ?? lang) / n; for (let i = 0; i < n; i++) feld((i + 0.5) * a - breit / 2, (i + 0.5) * a + breit / 2, unten, oben, GLAS); }
    if (t.tor) { feld(t.tor[0] - 1, t.tor[1] + 1, 0, t.tor[2] + 1, '#8b9296'); feld(t.tor[0], t.tor[1], 0, t.tor[2], INNEN, 0.3); }
    if (t.band) feld(lang * 0.06, lang * 0.98, t.band[0], t.band[1], '#5f7d80');
    for (const q of t.schrift ?? []) {
      const m = schrift(q.text, q.breit, q.hoch, q.farbe, q.grund ?? t.wand); if (!m) continue;
      m.position.set(s.a[0] + ex * q.mitte + s.n[0] * 0.3, q.z, -(s.a[1] + ey * q.mitte + s.n[1] * 0.3)); m.rotation.y = Math.atan2(s.n[0], -s.n[1]); gruppe.add(m);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })); m.castShadow = m.receiveShadow = true; gruppe.add(m);
  return gruppe;
}
