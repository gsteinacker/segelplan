// Uvala Stončica: Vor Anker riecht man den Grill der Konoba am Strand. Haus und Tische stehen fest im Hafenplan (plans/index.ts), hier kommen Grill, Rauch und Worte dazu
import * as THREE from 'three';
import type { Scherz } from '../scherze';
import { OHNE_VERDECKUNG } from '../../view/berge';
import { gespraech } from './worte';

/** Gemauerter Grill neben der Terrasse (Stelle angenommen) */
const ORT: [number, number] = [-545.5, -553.5], WOLKEN = 12, LEBEN = 7;
function wolke(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,.8)'); v.addColorStop(0.5, 'rgba(255,255,255,.3)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function neu(): Scherz {
  const worte = gespraech('grill'); let g: THREE.Group | null = null, t = 0; const rauch: THREE.Sprite[] = [];
  return {
    schritt(b, dt) {
      worte.schritt(b, dt); t += dt;
      if (!g) {
        g = new THREE.Group(); g.position.set(ORT[0], b.land(...ORT), -ORT[1]); const bild = wolke();
        const teil = (farbe: string, l: number, h: number, q: number, y: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, q), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.95 })); m.position.y = y; m.castShadow = true; g!.add(m); };
        teil('#cfc6b2', 1.9, 0.9, 1, 0.45); teil('#2b2826', 1.6, 0.06, 0.8, 0.93); teil('#e06a2a', 1.4, 0.03, 0.6, 0.965);
        for (let i = 0; i < WOLKEN; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bild, color: b.nacht ? '#4a4e55' : '#d9dce0', transparent: true, depthWrite: false })); rauch.push(s); g.add(s); OHNE_VERDECKUNG.add(s); }
        b.szene.add(g);
      }
      // Rauch steigt, wird größer und dünner und treibt mit dem Wind
      const weg = Math.min(2.2, 0.25 + b.windKn * 0.12);
      rauch.forEach((s, i) => { const a = ((t + (i * LEBEN) / WOLKEN) % LEBEN) / LEBEN, d = a * LEBEN * weg; s.position.set(Math.cos(b.windNach) * d + 0.3 * Math.sin(i * 2.4) * a, 1.1 + 5.5 * a, -Math.sin(b.windNach) * d + 0.3 * Math.cos(i * 1.7) * a); s.scale.setScalar(0.6 + 3.4 * a); s.material.opacity = 0.42 * Math.min(1, a * 6) * (1 - a); });
    },
    ende() {
      g?.removeFromParent(); g?.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      if (rauch[0]) rauch[0].material.map?.dispose(); for (const s of rauch) { OHNE_VERDECKUNG.delete(s); s.material.dispose(); } rauch.length = 0; g = null;
    },
  };
}
