import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dalbenMaterial, stegMaterial } from './mauerwerk';
import { buildSteinmole } from './steinmole';

// Holzbollwerk an der Hafeneinfahrt, wie in vielen kleinen dänischen Häfen (Birkholm, Sønderborg): eine Wand aus dicht
// gesetzten Rundpfählen mit Gurtholz, oben ein Bohlendeck; breite Molen sind innen mit Findlingen gefüllt.
// Maße sind Faustregeln (Pfähle 25 cm, Abstand 28 cm), der Umriss kommt aus den Daten und bleibt das Hindernis.

type P = [number, number];

function innen(p: P[], x: number, y: number) {
  let drin = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}
const zufall = (x: number, y: number) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };

export function buildHolzmole(umriss: P[], hoehe: number, fest: P[][]): THREE.Group {
  const group = new THREE.Group();
  let flaeche = 0, umfang = 0, drehsinn = 0;
  umriss.forEach(([ax, ay], i) => {
    const [bx, by] = umriss[(i + 1) % umriss.length];
    drehsinn += ax * by - bx * ay; umfang += Math.hypot(bx - ax, by - ay);
  });
  flaeche = Math.abs(drehsinn) / 2;
  const breite = (2 * flaeche) / Math.max(1, umfang);
  const top = Math.min(hoehe, 1.4);

  // Pfahlwand an allen Kanten zum Wasser
  const pfaehle: THREE.Matrix4[] = [], gurte: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion(), eins = new THREE.Vector3(1, 1, 1);
  umriss.forEach(([ax, ay], i) => {
    const [bx, by] = umriss[(i + 1) % umriss.length], l = Math.hypot(bx - ax, by - ay);
    if (l < 0.2) return;
    const nx = ((by - ay) / l) * Math.sign(drehsinn), ny = (-(bx - ax) / l) * Math.sign(drehsinn);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (innen(umriss, mx + nx * 0.6, my + ny * 0.6) || fest.some((f) => innen(f, mx + nx * 0.6, my + ny * 0.6))) return;
    const n = Math.max(1, Math.round(l / 0.28));
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n - nx * 0.12, y = ay + ((by - ay) * k) / n - ny * 0.12;
      const h = top + 0.15 + (zufall(x, y) - 0.5) * 0.16, unten = -2.5, s = 0.9 + zufall(y, x) * 0.2;
      pfaehle.push(new THREE.Matrix4().compose(new THREE.Vector3(x, (h + unten) / 2, -y), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), zufall(x + 1, y) * 6.3), new THREE.Vector3(s, h - unten, s)));
    }
    // Gurtholz außen, knapp unter dem Deck
    const g = new THREE.BoxGeometry(l, 0.24, 0.16);
    g.rotateY(Math.atan2(by - ay, bx - ax));
    g.translate(mx + nx * 0.06, top - 0.32, -(my + ny * 0.06));
    gurte.push(g);
  });
  if (pfaehle.length) {
    const pfahl = new THREE.CylinderGeometry(0.12, 0.13, 1, 8);
    const m = new THREE.InstancedMesh(pfahl, dalbenMaterial('#7a6a55'), pfaehle.length);
    pfaehle.forEach((t, i) => m.setMatrixAt(i, t));
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  if (gurte.length) {
    const g = new THREE.Mesh(mergeGeometries(gurte), dalbenMaterial('#6b5a45'));
    gurte.forEach((x) => x.dispose());
    g.castShadow = g.receiveShadow = true;
    group.add(g);
  }
  // Schmal: ganz Bohlendeck. Breit: Findlinge zwischen den Wänden, dazu das Deck nur als Steg am Rand nicht nötig
  if (breite < 7) {
    const shape = new THREE.Shape(umriss.map(([x, y]) => new THREE.Vector2(x, y)));
    // bis unter Wasser geschlossen: sonst sieht man zwischen den Pfählen ins Dunkle unter dem Deck
    const deck = new THREE.ExtrudeGeometry(shape, { depth: top + 0.6, bevelEnabled: false });
    deck.rotateX(-Math.PI / 2);
    deck.translate(0, -0.6, 0);
    const d = new THREE.Mesh(deck, stegMaterial('#8a7a62'));
    d.castShadow = d.receiveShadow = true;
    group.add(d);
  } else {
    group.add(buildSteinmole(umriss, top - 0.2, fest));
  }
  return group;
}
