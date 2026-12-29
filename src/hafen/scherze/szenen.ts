// Kleine Szenen mit Figuren: Euphemia (Rovinj), Schiffsjungen (Hoorn), Noten von der Terrasse (Enkhuizen), Vrouwtje (Stavoren), Walkiefer (Vegesack),
// Börteboot (Helgoland), Huhn (Lyø, Birkholm). Lagen aus OpenStreetMap, Maße geschätzt, Worte erfunden
import * as THREE from 'three';
import { Figur, HALTUNG } from '../../view/figur';
import type { Buehne, Scherz } from '../scherze';
import { raeumeAb } from './tiere';

const stoff = (color: string, mehr: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...mehr });
const BRONZE = { metalness: 0.6, roughness: 0.45 };
function gruppe() {
  const g = new THREE.Group();
  return { g, teil: (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; } };
}
const walze = (r0: number, r1: number, h: number, n = 10) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0);
/** Figur ganz aus Bronze */
function bronze(f: Figur, farbe: string) { const m = stoff(farbe, BRONZE); f.group.traverse((o) => { if (o instanceof THREE.Mesh) o.material = m; }); return f; }
/** Schwingende Figur: jede Haltung sofort */
const steh = (f: Figur, h: ReturnType<typeof HALTUNG.stehen>, dt = 10) => f.bewege(h, dt);

interface Szene { bau?(b: Buehne): THREE.Object3D; /** läuft, solange der Hafen offen ist */ immer?(b: Buehne, g: THREE.Object3D, t: number): void; bereit(b: Buehne): boolean; dauer: number; spiel(b: Buehne, g: THREE.Object3D, t: number, um: (s: number) => boolean, dt: number): void; bleibt?: true; /** erst beim Auftritt bauen */ spaet?: true }
function szene(s: Szene): Scherz {
  let g: THREE.Object3D | null = null, t = 0, warte = 0, uhr = 0, fertig = false;
  const baue = (b: Buehne) => { if (!g) { g = s.bau?.(b) ?? new THREE.Group(); if (!g.parent) b.szene.add(g); } };
  return {
    schritt(b, dt) {
      uhr += dt; if (!s.spaet) baue(b); if (g) s.immer?.(b, g, uhr);
      if (fertig) return;
      if (!t) { warte = s.bereit(b) ? warte + dt : 0; if (warte < 2.5) return; baue(b); }
      const von = t; t += dt; s.spiel(b, g!, t, (x) => von < x && t >= x, dt);
      if (t > s.dauer) { fertig = true; if (!s.bleibt) { raeumeAb(g); g = null; } }
    },
    ende() { raeumeAb(g); g = null; },
  };
}
const nah = (b: Buehne, x: number, y: number, r: number) => Math.hypot(b.x - x, b.y - y) < r;
const HIMMEL = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];

/** Rovinj: Die kupferne heilige Euphemia auf dem Kirchturm dreht sich mit dem Wind (rovinj-tourism.com) */
export const euphemia = () => szene({
  dauer: 14, bleibt: true,
  bau: () => {
    const { g, teil } = gruppe(), k = stoff('#5f9079', { metalness: 0.35, roughness: 0.55 });
    // Gewand mit Falten, Schultern, Arme, Kopf mit Krone; neben ihr das kleine Rad ihres Martyriums
    const kleid = new THREE.LatheGeometry([[0.62, 0], [0.55, 0.3], [0.42, 1.1], [0.3, 1.75], [0.36, 2.1], [0.34, 2.35], [0.12, 2.55], [0.1, 2.7]].map(([r, y]) => new THREE.Vector2(r, y)), 28), q = kleid.attributes.position;
    for (let i = 0; i < q.count; i++) { const w = Math.atan2(q.getZ(i), q.getX(i)), f = 1 + 0.1 * Math.cos(w * 8) * Math.max(0, 1 - q.getY(i) / 1.7); q.setX(i, q.getX(i) * f * 0.85); q.setZ(i, q.getZ(i) * f); }
    kleid.computeVertexNormals(); teil(kleid, k); teil(new THREE.SphereGeometry(0.2, 14, 12).scale(0.9, 1.15, 0.9), k, 0, 2.86, 0); teil(new THREE.CylinderGeometry(0.2, 0.15, 0.13, 10, 1, true), stoff('#c9a648', { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }), 0, 3.1, 0);
    teil(new THREE.CapsuleGeometry(0.085, 0.75, 4, 8).rotateZ(-1.15), k, 0.42, 2.45, 0.24); teil(new THREE.CapsuleGeometry(0.085, 0.75, 4, 8).rotateX(-0.45), k, 0.05, 1.95, -0.5);
    teil(new THREE.TorusGeometry(0.42, 0.05, 8, 22), k, 0.05, 0.9, -0.78); for (let i = 0; i < 4; i++) teil(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 5).rotateZ((i * Math.PI) / 4), k, 0.05, 0.9, -0.78);
    g.position.set(-112.7, 77.4, -425.4); g.scale.setScalar(1.35); return g;
  },
  // Das Gesicht zeigt dorthin, woher der Wind kommt; träge und mit etwas Schwanken
  immer: (b, g, t) => { g.rotation.y = b.windNach + Math.PI + 0.12 * Math.sin(t * 0.5); },
  bereit: (b) => nah(b, -112.7, 425.4, 480),
  spiel: (b, _g, _t, um) => {
    if (um(0.1)) b.schau(-112.7, 425.4, 11, 77, 34);
    if (um(1)) b.skipperSagt(`Wozu ein Verklicker? Da oben dreht sich die heilige Euphemia mit dem Wind. Sie schaut nach ${HIMMEL[(b.windAus / 45 + 0.5) % 8 | 0]}, also kommt er von dort.`);
    if (um(9)) b.crew('Und wenn sie dem Meer den Rücken zudreht, gibt’s Regen. Sagen die Leute hier.');
  },
});

/** Hoorn: Hajo, Padde und Rolf, die Schiffsjungen des Bontekoe, sitzen seit 1968 in Bronze am Hoofdtoren und schauen aufs Wasser (nhnieuws.nl) */
export const schiffsjungen = () => szene({
  dauer: 20, bleibt: true,
  bau: (b) => {
    const g = new THREE.Group();
    [0, 1, 2].forEach((i) => { const f = bronze(new Figur({ jacke: '#5b4a33', haar: '#4a3c2a', muetze: i === 1 ? '#4a3c2a' : undefined, ohneWeste: true }), '#6b5636'); steh(f, HALTUNG.sitzen(i)); f.group.scale.setScalar(0.85); f.group.position.set(0, 0, (i - 1) * 0.75); g.add(f.group); });
    g.position.set(82, b.land(82, 67) + 0.1, -67); g.rotation.y = 0; return g;
  },
  bereit: (b) => nah(b, 82, 67, 70) && b.fahrt < 1,
  spiel: (b, _g, _t, um) => {
    if (um(0.1)) b.schau(82, 67, 20, 1.6, 7);
    if (um(1)) b.crewSagt('Padde', 'Hajo, guck! Die legen an. Mit Motor!'); if (um(6)) b.crewSagt('Hajo', 'Wir sind damals bis Ostindien. Ohne Bugstrahlruder.'); if (um(11.5)) b.crewSagt('Rolf', 'Gebt ihnen Zeit. Die haben ja auch schon eine Leine fest.');
    if (um(16.5)) b.skipperSagt('Haben die Bronzejungs gerade was gesagt?');
  },
});

function tafel(zahl: string): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 128; c.height = 96; const k = c.getContext('2d')!; k.fillStyle = '#fbf8ee'; k.fillRect(0, 0, 128, 96); k.strokeStyle = '#222'; k.lineWidth = 5; k.strokeRect(3, 3, 122, 90);
  k.fillStyle = '#1d1d1d'; k.font = '700 58px Georgia, serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(zahl, 64, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.86), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }));
}
/** Enkhuizen: Wer anlegt, bekommt vom Steg aus Noten, wie beim Eiskunstlauf */
export const noten = () => szene({
  dauer: 22, spaet: true,
  bau: (b) => {
    const g = new THREE.Group(), ort = b.uferplatz(9, 30) ?? [b.x, b.y];
    ['7,5', '8,0', '9,5', '3,0'].forEach((z, i) => {
      const f = new Figur({ jacke: ['#8a3b34', '#35557a', '#d9b24a', '#4c4f52'][i], haar: ['#d9d9d6', '#5a3b22', '#a8622c', '#c9c6bf'][i], ohneWeste: true, lang: i === 2 }); steh(f, HALTUNG.stehen(i));
      f.group.position.z = (i - 1.5) * 1.25; const s = tafel(z); s.name = 'tafel'; s.rotation.y = Math.PI / 2; s.position.set(0.35, 1.2, (i - 1.5) * 1.25); s.visible = false; g.add(f.group, s);
    });
    g.position.set(ort[0], b.land(ort[0], ort[1]), -ort[1]); g.rotation.y = Math.atan2(b.y - ort[1], b.x - ort[0]); return g;
  },
  bereit: (b) => b.festeLeinen >= 2 && b.fahrt < 0.15 && !b.bier && !!b.uferplatz(9, 30),
  spiel: (b, g, t, um) => {
    if (um(0.1)) b.schau(g.position.x, -g.position.z, 13, 2.2, 9);
    if (um(1)) b.crewSagt('Terrasse', 'Dames en heren, die Wertung für das Anlegemanöver!');
    let i = 0; for (const s of g.children) if (s.name === 'tafel') { const k = Math.min(1, Math.max(0, (t - 3.5 - i * 1.6) / 0.35)); s.visible = k > 0; s.position.y = 1.2 + 0.95 * k; i++; }
    if (um(10.5)) b.skipperSagt('Drei Komma null? Wer war das? Den Herrn hinten möchte ich mal rückwärts in die Box fahren sehen!');
    if (um(16.5)) b.crewSagt('Terrasse', 'Abzug für die Kommandos. Die hat man bis Medemblik gehört.');
  },
});

/** Stavoren: Das Vrouwtje, eine reiche Kaufmannswitwe, warf der Sage nach ihren Ring ins Meer und fand ihn später im Bauch eines Fisches (en.wikipedia.org, Lady of Stavoren) */
export const vrouwtje = () => szene({
  dauer: 34, bleibt: true,
  bau: (b) => {
    const { g, teil } = gruppe(), k = stoff('#5a5140', BRONZE);
    teil(walze(0.62, 0.5, 0.9, 6), stoff('#8d8a82')); teil(walze(0.45, 0.2, 1.15, 14), k, 0, 0.9, 0); teil(walze(0.2, 0.17, 0.35), k, 0, 2.0, 0); teil(new THREE.SphereGeometry(0.15, 12, 10), k, 0, 2.5, 0); teil(new THREE.ConeGeometry(0.2, 0.22, 12), k, 0, 2.66, 0);
    teil(new THREE.CylinderGeometry(0.05, 0.05, 0.6).rotateZ(-1.2), k, 0.3, 2.2, 0.1); // Hand über den Augen, Blick aufs Wasser
    const ring = teil(new THREE.TorusGeometry(0.15, 0.035, 8, 20), stoff('#f2c53a', { metalness: 0.9, roughness: 0.2, emissive: '#8a6410', emissiveIntensity: 0.25 })); ring.name = 'ring'; ring.visible = false;
    g.position.set(-8, b.land(-8, 699), -699); return g;
  },
  bereit: (b) => nah(b, -8, 699, 90) && b.fahrt < 1.5,
  spiel: (b, g, t, um) => {
    const ring = g.getObjectByName('ring')!;
    if (um(0.1)) { b.schau(-8, 699, 9, 2.6, 11); g.userData.ziel = [b.x - 8 + (-8 - b.x) * 0.35 + 8, b.y + (699 - b.y) * 0.35]; }
    if (um(1)) b.crewSagt('Vrouwtje van Stavoren', 'So wenig, wie ich diesen Ring wiedersehe, so wenig werde ich jemals arm!');
    const s = (t - 4) / 2; ring.visible = s > 0 && s < 1;
    if (ring.visible) { const [zx, zy] = g.userData.ziel as [number, number]; ring.position.set((zx + 8) * s, 2.3 * (1 - s) + 5 * s * (1 - s) * 2 - g.position.y * s, -(zy - 699) * s); ring.rotation.set(t * 9, t * 7, 0); }
    if (um(6)) { b.rausch(1500, 0.4, 0.2); }
    if (um(8)) b.skipperSagt('Hat die gerade einen Goldring ins Wasser geworfen? Merkt euch die Stelle!');
    if (um(20)) b.crew('Skipper! Ich hab einen Fisch an der Angel. Und der hat … einen RING im Bauch!');
    if (um(27)) b.skipperSagt('Zurückgeben. Sofort. Danach ging es hier schon einmal mit der ganzen Stadt bergab.');
  },
});

/** Vegesack: Bronzener Walkiefer am Utkiek, Erinnerung an die Walfänger; Lage aus OpenStreetMap (Knoten 290876023), Höhe geschätzt */
export const walkiefer = () => szene({
  dauer: 16, bleibt: true,
  bau: (b) => {
    const g = new THREE.Group(), k = stoff('#5d6a58', BRONZE);
    for (const s of [1, -1]) { const kurve = new THREE.CatmullRomCurve3([[0, -0.5, 1.6 * s], [0, 1.6, 1.75 * s], [0, 3.4, 1.35 * s], [0, 4.7, 0.6 * s], [0, 5.2, 0.05 * s]].map(([x, y, z]) => new THREE.Vector3(x, y, z))); const m = new THREE.Mesh(new THREE.TubeGeometry(kurve, 24, 0.17, 8), k); m.castShadow = true; g.add(m); }
    g.position.set(271, b.land(271, -143), 143); g.rotation.y = -Math.PI / 2 + 0.2; return g;
  },
  bereit: (b) => nah(b, 271, -143, 75),
  spiel: (b, _g, _t, um) => {
    if (um(0.1)) b.schau(271, -143, 9, b.land(271, -143) + 3.6, 12);
    if (um(1)) b.skipperSagt('Der Walkiefer am Utkiek! Unter so einem Tor durchfahren, das wär was. Da passt der Mast durch.');
    if (um(7.5)) b.crew('Fünf Meter hoch, auf dem Trockenen, und unser Mast hat sechzehn. Was soll schon schiefgehen?');
  },
});

/** Helgoland: Ein Börteboot (offen, Eiche, rund 10 m, helgoland.de) will euch ausbooten, obwohl ihr schon da seid */
export const boerteboot = () => szene({
  dauer: 40, spaet: true,
  bau: (b) => {
    const { g, teil } = gruppe(), weiss = stoff('#f2f1ea'), holz = stoff('#9a6f42'), rot = stoff('#b3261e');
    const L = 10, form = new THREE.Shape([[5, 0], [3.6, 1], [1, 1.5], [-3, 1.5], [-4.8, 1.15], [-4.8, -1.15], [-3, -1.5], [1, -1.5], [3.6, -1]].map(([x, y]) => new THREE.Vector2(x, y)));
    teil(new THREE.ExtrudeGeometry(form, { depth: 1.25, bevelEnabled: false }).rotateX(-Math.PI / 2), weiss, 0, -0.4, 0); teil(new THREE.ExtrudeGeometry(form, { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(1.02, 1, 1.03), rot, 0, 0.72, 0);
    teil(new THREE.ShapeGeometry(form).rotateX(-Math.PI / 2).scale(0.9, 1, 0.86), holz, 0, 0.87, 0); for (const x of [-3, -1.4, 0.2, 1.8]) teil(new THREE.BoxGeometry(0.35, 0.08, 2.4), holz, x, 1.15, 0);
    teil(new THREE.BoxGeometry(1.1, 0.7, 0.9), holz, -2.2, 1.2, 0);
    [['#23425f', -3.9, 0], ['#23425f', 2.6, 0.5], ['#d8b23a', 3.1, -0.5]].forEach(([jacke, x, z], i) => { const f = new Figur({ jacke: jacke as string, haar: '#c9c6bf', muetze: '#1d2836', ohneWeste: true }); steh(f, HALTUNG.stehen(i)); f.group.position.set(x as number, 0.88, z as number); g.add(f.group); });
    // Anlauf aus der Richtung, in der am längsten freies Wasser liegt
    let best = -1; g.userData.weg = [1, 0, 25];
    for (let i = 0; i < 24; i++) { const w = (i / 24) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w); let r = 8; while (r < 75 && [-3, 0, 3].every((q) => b.frei(b.x + r * c - q * s, b.y + r * s + q * c))) r += 2; if (r > best) { best = r; g.userData.weg = [c, s, r - L / 2 - 1]; } }
    return g;
  },
  bereit: (b) => b.fahrt < 0.6 && !b.bier,
  spiel: (b, g, t, um) => {
    const [c, s, r] = g.userData.weg as [number, number, number], halt = 0.5 * b.loa + 6.5, weit = Math.max(halt, r), sanft = (x: number) => { const q = Math.min(1, Math.max(0, x)); return q * q * (3 - 2 * q); };
    const d = weit + (halt - weit) * (sanft(t / 9) - sanft((t - 29) / 10));
    g.position.set(b.x + c * d, b.wasser + 0.05 * Math.sin(t * 1.7), -(b.y + s * d)); g.rotation.set(0.02 * Math.sin(t * 1.3), Math.atan2(-s, -c) + (sanft((t - 6) / 3) - sanft((t - 29) / 4)) * 0.5, 0);
    if (um(0.1)) b.schau(b.x + c * halt, b.y + s * halt, 14, 1.5);
    if (um(7)) b.crewSagt('Börteboot', 'Moin! Einmal ausbooten nach Helgoland? Handtaschen nach links, Kinder nach vorn!'); if (um(14)) b.crew('Äh … wir sind schon auf Helgoland.');
    if (um(19)) b.crewSagt('Börteboot', 'Das sagen sie alle. Einer rechts, einer links am Arm, und hepp!'); if (um(26)) b.skipperSagt('Nächstes Mal ankern wir auf Reede. Rein der Tradition wegen.');
  },
});

/** Lyø, Birkholm: Ein Huhn kommt an Bord und schaut sich um */
export const huhn = () => szene({
  dauer: 32, spaet: true,
  bau: (b) => {
    const { g, teil } = gruppe(), braun = stoff('#a4582c'), rot = stoff('#c9281e'), gelb = stoff('#dba02c');
    teil(new THREE.SphereGeometry(0.5, 14, 10).scale(0.34, 0.27, 0.24), braun, 0, 0.27, 0); teil(new THREE.ConeGeometry(0.09, 0.24, 8).rotateZ(0.9), stoff('#5a2f1a'), -0.18, 0.38, 0); teil(walze(0.075, 0.045, 0.2, 8).rotateZ(-0.35), braun, 0.1, 0.3, 0);
    teil(new THREE.SphereGeometry(0.055, 10, 8), braun, 0.18, 0.5, 0); teil(new THREE.ConeGeometry(0.02, 0.06, 6).rotateZ(-Math.PI / 2), gelb, 0.25, 0.495, 0); teil(new THREE.BoxGeometry(0.09, 0.06, 0.015), rot, 0.18, 0.57, 0); teil(new THREE.SphereGeometry(0.018, 6, 5), rot, 0.215, 0.45, 0);
    for (const z of [0.06, -0.06]) teil(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 5), gelb, 0, 0.08, z);
    g.scale.setScalar(1.35); b.boot.add(g); return g;
  },
  bereit: (b) => b.festeLeinen >= 2 && b.fahrt < 0.15 && !b.bier,
  spiel: (b, g, t, um) => {
    // vom Bug nach achtern übers Deck; bleibt stehen und pickt, zum Schluss sitzt es auf dem Achterdeck
    const L = b.loa, geh = Math.min(1, Math.max(0, (t - 1 - Math.sin(t * 1.1) * 0.6) / 22)), x = L * (0.36 - 0.72 * geh), geht = geh > 0 && geh < 1;
    g.position.set(x, b.deck(x) + (geht ? 0.03 * Math.abs(Math.sin(t * 9)) : -0.08), 0.62 * b.breite * 0.5 * Math.cos(geh * 2.4)); g.rotation.set(0, Math.PI + 0.35 * Math.sin(t * 1.3), geht && Math.sin(t * 2.1) > 0.75 ? 0.5 : 0);
    if (um(0.1)) b.nahe(28);
    if (um(3)) b.crew('Da läuft ein Huhn übers Deck.'); if (um(10)) b.skipperSagt('Hat es wenigstens die Schuhe ausgezogen?'); if (um(18)) b.crew('Es guckt so, als wäre das sein Boot.'); if (um(26)) b.skipperSagt('Na gut. Legt es, darf es bleiben.');
  },
});
