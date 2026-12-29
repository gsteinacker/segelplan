// Store Okseø: Wer vor der Insel ankert, sieht für einen Moment, was dort bis zum Abriss ab 2019 stand (Naturstyrelsen, Inseltafel): das gelbe Haus mit der
// Wirtschaft und die beiden grünen Werfthallen, durchscheinend wie ein Geist. Farben, Tore und Anordnung nach einem Foto des Eigners; die Stelle hinter dem Anleger
// und die Maße sind angenommen. Dazu ein Foto des alten roten Kutters (Eigner) in der Gedankenblase des Skippers.
import * as THREE from 'three';
import kutter from './okseoe.webp?url';
import { Spruchbeutel } from '../bier';
import type { Scherz } from '../scherze';

const vorbei = new Spruchbeutel([
  'Alles weg. Und was da vor sich hin rostete … War immer schön hier.',
  'Und schon ist es wieder Wiese. Der rote Kutter lag da jahrelang. Schwimmen konnte der nur noch mit gutem Zureden.',
  'Tja. Nichts bleibt, wie es war. Außer meinem Durst.',
  'War wohl nur der Dunst. Aber den Kutter, den vergesse ich nicht.',
  'Abgerissen, aufgeräumt, Natur. Schön ist es ja. Aber damals war es schöner.',
  'Wer hat jetzt eigentlich den Kutter? Ach, der hat sich bestimmt selbst entsorgt.',
  'Weg ist es. Die Insel hat jetzt ihre Ruhe, und wir haben sie für uns.',
]);
const DAUER = 22;
/** Ankern in diesem Umkreis (m) um die Häuser zählt */
const UMKREIS = 330;

/** Wellblech: senkrechte Rillen, alle 0,4 m */
function wellblech(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 16; c.height = 4; const g = c.getContext('2d')!, v = g.createLinearGradient(0, 0, 16, 0);
  v.addColorStop(0, '#c9c9c9'); v.addColorStop(0.5, '#ffffff'); v.addColorStop(1, '#c9c9c9'); g.fillStyle = v; g.fillRect(0, 0, 16, 4);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.5, 1); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Die Häuser vom Wasser aus gesehen, von links (Norden) nach rechts; x in die Insel hinein, z nach rechts (Süden), Ursprung am Giebel der linken Halle */
function haeuser(): THREE.Group {
  const g = new THREE.Group(), blech = wellblech(), stoffe = new Map<string, THREE.MeshStandardMaterial>();
  // Mit Tiefe gezeichnet: Man sieht durch die Häuser hindurch auf die Insel, aber nicht jede Rückwand einzeln
  const stoff = (color: string, rillen = false) => {
    const k = color + rillen; let m = stoffe.get(k);
    if (!m) stoffe.set(k, (m = new THREE.MeshStandardMaterial({ color, map: rillen ? blech : null, roughness: 0.9, transparent: true, opacity: 0, emissive: color, emissiveIntensity: 0.25 })));
    return m;
  };
  const rein = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, vorn = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.renderOrder = 5 + vorn; g.add(o); return o; };
  const kasten = (x: number, y: number, z: number, t: number, h: number, b: number, farbe: string, vorn = 1, rillen = false) => rein(new THREE.BoxGeometry(t, h, b), stoff(farbe, rillen), x, y + h / 2, z, vorn);
  /** Satteldachhaus, Giebel zum Wasser; mitte = z der Giebelmitte */
  const giebel = (x: number, mitte: number, l: number, b: number, h: number, first: number, wand: string, dach: string, rillen = false) => {
    const form = new THREE.Shape([[-b / 2, -1], [b / 2, -1], [b / 2, h], [0, h + first], [-b / 2, h]].map(([u, v]) => new THREE.Vector2(u, v)));
    // Extrudiert nach +z, dann gedreht: Tiefe nach +x, Breite nach −z
    rein(new THREE.ExtrudeGeometry(form, { depth: l, bevelEnabled: false }).rotateY(Math.PI / 2), stoff(wand, rillen), x, 0, mitte);
    const w = Math.atan2(first, b / 2), lang = b / 2 / Math.cos(w) + 0.7;
    for (const s of [-1, 1]) rein(new THREE.BoxGeometry(l + 1.2, 0.25, lang), stoff(dach), x + l / 2, h + first / 2 - 0.05, mitte + (s * (b / 2 + 0.3)) / 2).rotation.x = s * w;
  };
  // Gelbes Haus: grauer Sockel, Bogenfenster im Giebel, graugrünes Holztor, gelber Schornstein vorn rechts, Wellplatten auf dem Dach
  giebel(1, -16.5, 15, 10.5, 3.2, 2.9, '#f0dc94', '#7d7a74');
  kasten(0.95, -0.2, -16.5, 0.1, 1.3, 10.4, '#8b8d92'); kasten(0.9, 0, -17.2, 0.15, 2.7, 4.4, '#85866a', 2); kasten(1.6, 2.6, -13.2, 0.9, 4.2, 0.9, '#eed98f');
  kasten(0.9, 3.7, -16.7, 0.15, 0.7, 0.9, '#3a4750', 2); rein(new THREE.CylinderGeometry(0.45, 0.45, 0.15, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), stoff('#3a4750'), 0.9, 4.4, -16.7, 2);
  // dahinter das Wohnhaus mit steilem dunklem Walmdach und zwei Ziegelschornsteinen
  kasten(17, -1, -11, 9, 4.6, 9, '#ead9a6', 0); const walm = rein(new THREE.CylinderGeometry(1.2, 7, 4.6, 4, 1).rotateY(Math.PI / 4), stoff('#4b4d52'), 17, 5.9, -11); walm.scale.set(0.95, 1, 0.95);
  kasten(16, 7.6, -12.4, 0.8, 1.8, 0.8, '#a65a3e'); kasten(19, 6.4, -6.8, 0.9, 2.4, 0.9, '#c49a5a');
  // zwei grüne Werfthallen: flacher Giebel, dunkle Laufschiene, weiße Schiebetore mit blauen Scheiben, Lampe unter dem First, verwitterter Ortgang
  for (const [z, b, x, h] of [[0, 18, 0, 4.4], [19.6, 19, -1, 4.8]] as const) {
    giebel(x, z, 24, b, h, 2.9, '#5d8f58', '#8f8b81', true);
    kasten(x - 0.12, h - 0.45, z - 0.8, 0.15, 0.35, b * 0.78, '#33373a', 2);
    for (const s of [-1, 1]) {
      kasten(x - 0.15, 0, z - 0.4 + s * 1.95, 0.12, h - 0.5, 3.85, '#f2f5f3', 2, true);
      kasten(x - 0.24, h * 0.36, z - 0.4 + s * 1.95 + 0.4 * s, 0.1, h * 0.42, 1.25, '#4a5fa8', 3);
    }
    kasten(x - 0.2, h + 1.05, z + 0.2, 0.15, 0.25, 2, '#e9ebe6', 2);
  }
  kasten(-1.3, 0, 9.8, 0.3, 7.6, 0.3, '#3b3835');
  return g;
}

export function neu(): Scherz {
  let t = 0, gruppe: THREE.Group | null = null, gesagt = 0;
  const weg = () => { gruppe?.removeFromParent(); gruppe?.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); gruppe = null; };
  return {
    schritt(b, dt) {
      if (t < 0) return;
      if (!gruppe) {
        t = b.ankert && b.fahrt < 0.4 && Math.hypot(b.x - 284, b.y - 55) < UMKREIS ? t + dt : 0;
        if (t < 5) return;
        t = 0; gruppe = haeuser(); gruppe.position.set(292, 1.4, -56);
        b.szene.add(gruppe); b.schau(292, 56, DAUER - 5);
      }
      t += dt;
      const da = Math.min(1, t / 4, Math.max(0, (DAUER - t) / 5)) * (0.62 + 0.08 * Math.sin(t * 2.1));
      gruppe.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).opacity = da; });
      // erst die Häuser, das Foto kommt, wenn sie verblassen: Es verdeckt sonst die Insel
      if (!gesagt && t > 2) { gesagt = 1; b.skipperSagt('Seht ihr das auch? Da stand mal ein Haus mit Wirtschaft. Und die Werft!'); }
      if (gesagt === 1 && t > DAUER - 4) { gesagt = 2; b.skipperSagt(vorbei.zieh(), kutter); }
      if (t > DAUER) { weg(); t = -1; }
    },
    ende: weg,
  };
}
