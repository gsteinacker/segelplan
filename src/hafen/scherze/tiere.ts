// Tiere, die einmal vorbeikommen: fliegend (goldene Gans, Drache, Möwe) und schwimmend (Kegelrobbe, Delfine, Schweinswale). Formen frei vereinfacht, Bahnen erfunden
import * as THREE from 'three';
import { Spruchbeutel } from '../bier';
import type { Buehne, Scherz } from '../scherze';

const TAU = Math.PI * 2;
export function raeumeAb(g: THREE.Object3D | null) {
  g?.removeFromParent();
  g?.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } });
}
const stoff = (color: string, mehr: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide, ...mehr });
const kugel = (l: number, h: number, b: number, x = 0, y = 0, z = 0) => new THREE.SphereGeometry(0.5, 14, 10).scale(l, h, b).translate(x, y, z);

interface Vogel { rumpf: string; fluegel: string; schnabel: string; /** Länge des Rumpfs (m) */ l: number; /** Hals, Anteil des Rumpfs */ hals: number; spann: number; drache?: true; mehr?: THREE.MeshStandardMaterialParameters }
/** Kopf nach +x; die Flügel schlagen um die Längsachse */
function vogel(v: Vogel) {
  const g = new THREE.Group(), m = stoff(v.rumpf, v.mehr), f = stoff(v.fluegel, v.mehr), s = stoff(v.schnabel), l = v.l;
  const teil = (geo: THREE.BufferGeometry, mat: THREE.Material) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); return o; };
  teil(kugel(l, l * 0.34, l * 0.36), m);
  const kopf = l * (0.45 + v.hals);
  teil(new THREE.CylinderGeometry(l * 0.05, l * 0.11, l * (v.hals + 0.2), 8).rotateZ(-Math.PI / 2 + 0.12).translate(l * (0.4 + v.hals / 2), l * 0.05, 0), m);
  teil(kugel(l * 0.24, l * 0.18, l * 0.17, kopf, l * 0.1), m);
  teil(new THREE.ConeGeometry(l * 0.055, l * 0.2, 8).rotateZ(-Math.PI / 2).translate(kopf + l * 0.19, l * 0.08, 0), s);
  if (v.drache) {
    teil(new THREE.ConeGeometry(l * 0.1, l * 1.3, 8).rotateZ(Math.PI / 2).translate(-l * 1.05, 0, 0), m);
    for (let i = 0; i < 9; i++) teil(new THREE.ConeGeometry(l * 0.035, l * 0.12, 4).translate(l * (0.4 - i * 0.2), l * (0.2 - Math.max(0, i - 3) * 0.02), 0), f);
  } else teil(new THREE.ConeGeometry(l * 0.13, l * 0.35, 6).scale(1, 1, 1.6).rotateZ(Math.PI / 2).translate(-l * 0.55, 0, 0), f);
  const w = v.spann / 2, fluegel = ([1, -1] as const).map((z) => {
    // Flügel als Fläche: gewölbte Vorderkante, beim Drachen gezackte Hinterkante
    const p = v.drache ? [[0.4, 0], [0.55, 0.45], [0.1, 1], [-0.15, 0.72], [-0.3, 0.78], [-0.35, 0.45], [-0.55, 0.4], [-0.35, 0]] : [[0.25, 0], [0.3, 0.4], [0, 1], [-0.12, 0.6], [-0.25, 0]];
    const geo = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x * l, y * w)))).rotateX((z * Math.PI) / 2);
    const o = teil(geo, f); o.position.y = l * 0.08; return o;
  });
  return { g, schlag(phase: number, weit = 0.6) { fluegel[0].rotation.x = -Math.sin(phase) * weit; fluegel[1].rotation.x = Math.sin(phase) * weit; } };
}

interface Flug { vogel: Vogel; /** s je Flügelschlag */ takt: number; dauer: number; /** Lage zur Zeit t relativ zum Boot: x voraus, y hoch, z nach Steuerbord */ bahn(t: number): [number, number, number]; laut?(b: Buehne): void; laut_um?: number[]; worte: { um: number; sag(b: Buehne): void }[]; /** Kamera nach vorn oben, so lange (s) */ blick?: [dauer: number, hoch: number]; nahe?: number; bereit(b: Buehne): boolean }
/** Einmal vorbeifliegen, entlang einer Bahn über dem Boot */
function flug(f: Flug): Scherz {
  let v: ReturnType<typeof vogel> | null = null, t = 0, warte = 0, von = 0, psi = 0;
  return {
    schritt(b, dt) {
      if (t < 0) return;
      if (!v) { warte = f.bereit(b) ? warte + dt : 0; if (warte < 2) return; v = vogel(f.vogel); b.szene.add(v.g); psi = b.psi; if (f.nahe) b.nahe(f.nahe); if (f.blick) b.schau(b.x + 60 * Math.cos(psi), b.y + 60 * Math.sin(psi), ...f.blick); }
      von = t; t += dt;
      const ort = (s: number) => { const [vor, hoch, stb] = f.bahn(s), c = Math.cos(psi), q = Math.sin(psi); return new THREE.Vector3(b.x + vor * c + stb * q, hoch, -(b.y + vor * q - stb * c)); };
      const hier = ort(t), gleich = ort(t + 0.15);
      v.g.position.copy(hier); v.g.rotation.set(0, Math.atan2(-(gleich.z - hier.z), gleich.x - hier.x), 0);
      v.g.rotateZ(Math.atan2(gleich.y - hier.y, Math.hypot(gleich.x - hier.x, gleich.z - hier.z)) * 0.8); v.schlag((t / f.takt) * TAU);
      for (const w of f.worte) if (von < w.um && t >= w.um) w.sag(b);
      for (const u of f.laut_um ?? []) if (von < u && t >= u) f.laut?.(b);
      if (t > f.dauer) { t = -1; raeumeAb(v.g); v = null; }
    },
    ende() { raeumeAb(v?.g ?? null); v = null; },
  };
}
const bogen = (t: number, dauer: number, weit: number, quer: number, tief: number): [number, number, number] => { const s = (t / dauer) * 2 - 1; return [-s * weit, tief + 22 * s * s, quer * (1 - s * s * 1.4)]; };

/** Vordingborg: Auf dem Gänseturm sitzt eine goldene Gans, der Sage nach Valdemar Atterdags Spott auf die 77 Hansestädte (museerne.dk). Hier kommt sie selbst vorbei */
export const gans = (): Scherz => flug({
  vogel: { rumpf: '#e2b53a', fluegel: '#c99722', schnabel: '#d9702a', l: 1.5, hals: 0.55, spann: 3.6, mehr: { metalness: 0.75, roughness: 0.3, emissive: '#6b4a08', emissiveIntensity: 0.5 } },
  takt: 0.8, dauer: 15, blick: [10, 12], bahn: (t) => bogen(t, 15, 75, 9, 6), bereit: (b) => b.fahrt < 3,
  worte: [{ um: 4, sag: (b) => b.crewSagt('Goldene Gans', '77 Hansestädte, 77 schnatternde Gänse! Und ihr seid Nummer 78!') }, { um: 10, sag: (b) => b.skipperSagt('War das gerade die Gans vom Turm? Die hat uns beleidigt. Auf Dänisch!') }],
});
/** Dubrovnik war Drehort einer Fernsehserie mit Drachen; dieser hier ist frei erfunden */
export const drachen = (): Scherz => flug({
  vogel: { rumpf: '#3b4a3a', fluegel: '#5a3330', schnabel: '#2a2a26', l: 7, hals: 0.5, spann: 20, drache: true },
  takt: 1.7, dauer: 20, blick: [15, 17], bahn: (t) => { const [x, y, z] = bogen(t, 20, 170, 30, 20); return [x, y, z]; }, bereit: (b) => b.ankert || b.fahrt < 0.5,
  laut: (b) => { b.rausch(420, 1.6, 0.3); }, laut_um: [6, 11],
  worte: [{ um: 1.5, sag: (b) => b.crew('Kommen wir zum Drehort? Ich will die Drachen sehen!') }, { um: 5, sag: (b) => b.skipperSagt('Es gibt keine Drachen. Es gibt hier Ankergrund, und der ist … Kopf runter!') }, { um: 14, sag: (b) => b.crew('Der Anker hält, Skipper. Falls das noch jemanden interessiert.') }],
});
/** Überall: Zum Essen kommt manchmal eine Möwe */
export const moewe = (): Scherz => flug({
  vogel: { rumpf: '#f4f4f0', fluegel: '#aab4bc', schnabel: '#e0a52a', l: 0.55, hals: 0.12, spann: 1.4 },
  takt: 0.42, dauer: 9, nahe: 8, bahn: (t) => { const s = t / 4.5 - 1, h = Math.abs(s); return [-2 - s * 26, 2.1 + 14 * h ** 1.5, 5 * Math.sin(s * 2)]; }, bereit: (b) => b.isst,
  worte: [{ um: 4.5, sag: (b) => { const wer = b.klau(); if (wer) b.crewSagt(wer, new Spruchbeutel(['He! Das war meins!', 'Die Möwe! Die hat mir alles aus der Hand …!', 'Ein Bissen! Ich hatte EINEN Bissen!']).zieh()); } }, { um: 8, sag: (b) => b.skipperSagt('Nie füttern, hab ich gesagt. Freiwillig oder nicht.') }],
});

interface Schwimmer { rumpf: string; bauch: string; l: number; art: 'robbe' | 'delfin' | 'wal' }
/** Kopf nach +x, Ursprung an der Wasserlinie */
function schwimmer(s: Schwimmer) {
  const g = new THREE.Group(), m = stoff(s.rumpf, { roughness: 0.35 }), h = stoff(s.bauch, { roughness: 0.4 }), l = s.l;
  const teil = (geo: THREE.BufferGeometry, mat: THREE.Material) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; g.add(o); };
  if (s.art === 'robbe') {
    // Kegelrobbe: lange, gerade Nase, große Augen, nur Kopf und Nacken aus dem Wasser
    teil(kugel(0.34, 0.62, 0.36, 0, -0.08), m); teil(kugel(0.4, 0.27, 0.28, 0.1, 0.26), m); teil(kugel(0.24, 0.16, 0.19, 0.29, 0.22), h);
    const auge = stoff('#120f0d', { roughness: 0.1 }); for (const z of [1, -1]) teil(kugel(0.06, 0.07, 0.05, 0.21, 0.32, z * 0.1), auge); teil(kugel(0.05, 0.05, 0.08, 0.41, 0.24), auge);
    return g;
  }
  teil(kugel(l, l * 0.2, l * 0.19), m); teil(kugel(l * 0.8, l * 0.14, l * 0.16, l * 0.04, -l * 0.035), h);
  if (s.art === 'delfin') teil(kugel(l * 0.2, l * 0.05, l * 0.06, l * 0.52, -l * 0.02), m);
  teil(new THREE.ConeGeometry(l * (s.art === 'delfin' ? 0.08 : 0.06), l * (s.art === 'delfin' ? 0.15 : 0.08), 4).scale(1, 1, 0.25).rotateZ(0.45).translate(-l * 0.04, l * 0.13, 0), m);
  teil(new THREE.ConeGeometry(l * 0.07, l * 0.35, 8).rotateZ(Math.PI / 2).translate(-l * 0.55, 0, 0), m); teil(kugel(l * 0.12, l * 0.02, l * 0.28, -l * 0.7), m);
  for (const z of [1, -1]) teil(kugel(l * 0.09, l * 0.02, l * 0.2, l * 0.2, -l * 0.08, z * l * 0.11), m);
  return g;
}
/** Kegelrobbe im Hafen von Hörnum: Dort bettelte jahrelang Willi, inzwischen kommen andere */
export function robbe(): Scherz {
  let g: THREE.Group | null = null, t = 0;
  return {
    schritt(b, dt) {
      if (t < 0) return;
      if (!g) { if (b.fahrt > 1.2) return; g = schwimmer({ rumpf: '#6d6a62', bauch: '#8f8a7e', l: 2, art: 'robbe' }); b.szene.add(g); b.nahe(26); }
      const von = t; t += dt; const um = (u: number) => von < u && t >= u;
      // taucht dreimal auf: querab, am Heck, wieder querab, jedes Mal näher und mit Blick zur Crew
      const phase = Math.min(2, Math.floor(t / 9)), in9 = t - phase * 9, hoch = Math.min(1, in9 / 1.2, Math.max(0, (8.4 - in9) / 1.2));
      const [vor, stb] = b.freieSeite([[0, 4.2], [-0.62 * b.loa, 2.2], [-0.2 * b.loa, 3.4]][phase] as [number, number]), c = Math.cos(b.psi), s = Math.sin(b.psi);
      const x = b.x + vor * c + stb * s, y = b.y + vor * s - stb * c;
      g.position.set(x, b.wasser - 0.5 + 0.5 * hoch + 0.03 * Math.sin(t * 2.2), -y); g.rotation.y = Math.atan2(b.y - 0.2 * b.loa * s - y, b.x - 0.2 * b.loa * c - x) + 0.25 * Math.sin(t * 0.9);
      if (um(0.4) || um(9.4) || um(18.4)) b.rausch(900, 0.5, 0.12);
      if (um(2)) b.crew('Guck mal, eine Kegelrobbe! Die guckt, als hätten wir Fischbrötchen.');
      if (um(11)) { b.crewSagt('Robbe', 'Öööh.'); }
      if (um(13)) b.skipperSagt('Nicht füttern! Die hat hier schon mehr Hafentage als wir.');
      if (um(21)) { b.crewSagt('Robbe', 'Öööööh!'); }
      if (t > 27) { t = -1; raeumeAb(g); g = null; }
    },
    ende() { raeumeAb(g); g = null; },
  };
}
/** Delfine vor Lošinj (rund 200 Große Tümmler, visitlosinj.hr) springen am Bug, Schweinswale im Kleinen Belt zeigen nur den Rücken */
function schule(art: 'delfin' | 'wal'): Scherz {
  let tiere: THREE.Group[] = [], t = 0, seite = 1;
  const wer = art === 'delfin' ? { rumpf: '#5f6f7c', bauch: '#c9d2d6', l: 2.7, n: 3, takt: 3.4, hoch: 1.5 } : { rumpf: '#3f4649', bauch: '#a9aeac', l: 1.5, n: 2, takt: 4.2, hoch: 0.12 };
  return {
    schritt(b, dt) {
      if (t < 0) return;
      if (!tiere.length) { if (!b.ganzFrei(14)) return; tiere = Array.from({ length: wer.n }, () => schwimmer({ ...wer, art })); tiere.forEach((g) => b.szene.add(g)); seite = b.freieSeite([0, 5])[1] < 0 ? -1 : 1; b.nahe(24); }
      const von = t; t += dt; const um = (u: number) => von < u && t >= u, c = Math.cos(b.psi), s = Math.sin(b.psi), dauer = 26;
      tiere.forEach((g, i) => {
        // auftauchen, Bogen, eintauchen; dazwischen unsichtbar unter Wasser
        const p = ((t + i * 0.9) % wer.takt) / wer.takt, q = Math.min(1, p / 0.45), sprung = p < 0.45 ? Math.sin(q * Math.PI) : -1;
        const vor = -9 + (t / dauer) * 22 + i * 1.7 + (q - 0.5) * wer.l * 1.6, stb = seite * (4.6 + i * 1.5), h = sprung < 0 ? -2 : -0.3 * wer.l + (0.3 * wer.l + wer.hoch) * sprung;
        g.position.set(b.x + vor * c + stb * s, b.wasser + h, -(b.y + vor * s - stb * c)); g.rotation.set(0, b.psi, 0); g.rotateZ(Math.cos(q * Math.PI) * (art === 'delfin' ? 0.8 : 0.35)); g.visible = sprung >= 0;
        const vorher = ((von + i * 0.9) % wer.takt) / wer.takt;
        if (vorher > p) b.rausch(art === 'delfin' ? 2400 : 3600, 0.25, art === 'delfin' ? 0.08 : 0.12); // Blas beim Auftauchen
        if (vorher < 0.45 && p >= 0.45 && art === 'delfin') b.rausch(700, 0.5, 0.14);
      });
      if (um(3)) b.crew(art === 'delfin' ? 'Delfine! Direkt neben uns!' : 'Da! Schweinswale! Hört ihr das Schnaufen?');
      if (um(9)) b.skipperSagt(art === 'delfin' ? 'Die schwimmen nur mit, weil wir so gut aussehen. Kurs halten, nicht jagen!' : 'Kein Sprung, kein Theater, einmal Luft holen und weiter. So stell ich mir meine Crew vor.');
      if (t > dauer) { t = -1; tiere.forEach(raeumeAb); tiere = []; }
    },
    ende() { tiere.forEach(raeumeAb); tiere = []; },
  };
}
export const delfine = () => schule('delfin');
export const schweinswale = () => schule('wal');
