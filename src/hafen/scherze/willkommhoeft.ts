// Willkomm-Höft am Schulauer Fährhaus in Wedel: Die Schiffsbegrüßungsanlage begrüßt dort seit 1952 große Schiffe mit Durchsage und Hymne, kleinere durch Dippen
// der Hamburger Flagge (hamburg-tourism.de, gelesen 2026-12-29). Hier bekommt auch die eigene Yacht das volle Programm. Wortlaut erfunden.
// Lage 53,56806° N 9,70251° O (Wikivoyage), Mast 40 m (Frommer’s), Fährhaus vereinfacht.
import * as THREE from 'three';
import type { Buehne, Scherz } from '../scherze';

const ORT = [1488, -439] as const, MAST = 40, HOERT = 430;
/** Haydn, „Gott erhalte Franz den Kaiser“ (1797), die ersten vier Takte: Halbtöne über dem Grundton und Schläge */
const HYMNE: [number, number][] = [[0, 1.5], [2, 0.5], [4, 1], [2, 1], [5, 1], [4, 1], [2, 0.5], [-1, 0.5], [0, 1], [9, 1], [7, 1], [5, 1], [4, 1], [2, 1], [4, 0.5], [0, 0.5], [7, 2]];
const SCHLAG = 0.62;

/** Hamburger Flagge: weiße Burg auf Rot, stark vereinfacht */
function flagge(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d')!;
  g.fillStyle = '#d4121f'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#ffffff';
  g.fillRect(30, 34, 36, 16); for (const [x, y, w, h] of [[30, 20, 8, 14], [58, 20, 8, 14], [43, 14, 10, 20]]) g.fillRect(x, y, w, h);
  g.fillStyle = '#d4121f'; g.fillRect(44, 41, 8, 9);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(9, 6, 14, 1).translate(4.5, 0, 0), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }));
}
function anlage() {
  const g = new THREE.Group(), weiss = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.8 }), glas = new THREE.MeshStandardMaterial({ color: '#4f6470', roughness: 0.25 }), dach = new THREE.MeshStandardMaterial({ color: '#5c5a57', roughness: 0.9 });
  const teil = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  teil(new THREE.CylinderGeometry(0.16, 0.38, MAST + 3, 10), weiss, 0, MAST / 2 - 1.5, 0);
  teil(new THREE.BoxGeometry(12, 0.22, 0.22), weiss, 0, MAST * 0.72, 0);
  teil(new THREE.BoxGeometry(34, 9, 15), weiss, 16, 2.5, -26); teil(new THREE.BoxGeometry(33, 2.4, 15.3), glas, 16, 4.4, -26); teil(new THREE.BoxGeometry(36, 0.7, 17), dach, 16, 7.3, -26);
  const f = flagge(); f.position.set(0.3, MAST - 3.4, 0); g.add(f);
  g.position.set(ORT[0], 1, -ORT[1]);
  return { g, f };
}

export function neu(): Scherz {
  let bau: ReturnType<typeof anlage> | null = null, t = 0, gesagt = 0;
  const gruss = (b: Buehne) => {
    const { name, hafen, laenge, tonnen, motor } = b.schiff, zahl = (v: number) => v.toFixed(1).replace('.', ',');
    return b.vx < 0 ? `Auf Wiedersehen, „${name}“ aus ${hafen}! Wir wünschen gute Reise, immer eine Handbreit Wasser und ausreichend Proviant.`
      : `Willkommen in Hamburg! Wir begrüßen die ${motor ? 'Motoryacht' : 'Segelyacht'} „${name}“ aus ${hafen}: ${zahl(laenge)} Meter lang, ${zahl(tonnen)} Tonnen schwer. Ladung: vermutlich Bier.`;
  };
  return {
    schritt(b, dt) {
      if (!bau) { bau = anlage(); b.szene.add(bau.g); }
      // Das Tuch weht vom Wind weg, bei Flaute hängt es schräg
      bau.f.rotation.y = b.windNach; bau.f.rotation.z = b.windKn < 5 ? -0.9 : -0.12;
      const p = bau.f.geometry.getAttribute('position'), uhr = performance.now() / 1000;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.9 - uhr * 4) * 0.05 * p.getX(i));
      p.needsUpdate = true;
      if (t < 0) return;
      // begrüßt wird nur bis Sonnenuntergang
      if (!t && (b.nacht || Math.hypot(b.x - ORT[0], b.y - ORT[1]) > HOERT)) return;
      if (!t) { b.crewSagt('Willkomm-Höft', gruss(b)); b.melodie(HYMNE.map(([n, d]) => [262 * 2 ** (n / 12), d * SCHLAG]), 2.5); }
      t += dt;
      // dippen: ein Drittel herunter, stehen lassen, wieder vor
      const tief = Math.min(1, Math.max(0, (t - 1) / 3), Math.max(0, (15 - t) / 3)); bau.f.position.y = MAST - 3.4 - tief * MAST * 0.3;
      if (!gesagt && t > 6) { gesagt = 1; b.skipperSagt('Meinen die uns? Steht gerade! Bauch rein! Und jemand muss die Flagge dippen!'); }
      if (t > 16) t = -1;
    },
    ende() { bau?.g.removeFromParent(); bau?.g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); bau = null; },
  };
}
