import * as THREE from 'three';
import type { BoatPreset } from '../model/types';
import { ACHTERKAJUETE } from './hull';
import { deckHeight } from '../model/rig';

// Pinne bzw. Steuerrad im Cockpit, bewegt mit der Ruderlage.

export type Steering = 'pinne' | 'rad';

export function steeringOf(b: BoatPreset): Steering {
  return b.hull.steering ?? (b.hull.displacement < 4500 || b.hull.loa < 9.5 ? 'pinne' : 'rad');
}

/** Rad: von Hartlage zu Hartlage ≈ 1,5 Umdrehungen */
const WHEEL_RATIO = (1.5 * 2 * Math.PI) / ((70 * Math.PI) / 180);

export function buildHelm(b: BoatPreset, type: Steering, rudderX: number): { group: THREE.Group; update: (rudder: number) => void } {
  const L = b.hull.loa;
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#c9d0d6', metalness: 0.85, roughness: 0.25 });
  const wood = new THREE.MeshStandardMaterial({ color: '#9a6a3c', roughness: 0.55 });
  if (type === 'pinne') {
    // Ruderkopf achtern, Pinne zeigt nach vorn ins Cockpit
    const heckruder = !!b.hull.optik?.heckruder; // Pinne greift über den Spiegel bis in die Plicht
    const x = heckruder ? -L / 2 - 0.08 : Math.max(-L / 2 + 0.35, rudderX + 0.2);
    const y = deckHeight(b, L / 2 - x) + 0.15;
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const len = heckruder ? 1.9 : Math.min(1.6, 0.14 * L);
    const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, len, 10), wood);
    tiller.rotation.z = -Math.PI / 2 + 0.12; // leicht nach oben
    tiller.position.set(len / 2, 0.08, 0);
    tiller.castShadow = true;
    pivot.add(tiller);
    group.add(pivot);
    // Ruderlage positiv = Bug nach Backbord: Blatt nach Bb, Pinne nach Stb (+Z in Three)
    return { group, update: (r) => { pivot.rotation.y = -r; } };
  }
  let x = b.hull.optik?.rad ? L / 2 - b.hull.optik.rad * L : b.hull.optik?.mittelcockpit ? -0.265 * L : -L / 2 + Math.min(2.2, 0.2 * L);
  let y = deckHeight(b, L / 2 - x) - 0.2;
  const mo = b.motor;
  if (mo) {
    // Motorboot: Rad an der Konsole auf der Flybridge, sonst vorn im Salon
    const xMid = L / 2 - mo.cabinFromBow - mo.cabinLength / 2;
    const deck = deckHeight(b, mo.cabinFromBow + mo.cabinLength / 2);
    const achtern = b.hull.optik?.achterkajuete;
    if (achtern) { x = L / 2 - achtern[0] * L - 0.62; y = deckHeight(b, achtern[0] * L) + ACHTERKAJUETE - 0.02; } // offener Ruderstand auf der Achterkajüte
    else if (mo.flybridge) { x = xMid - 0.1 * mo.cabinLength + 0.225 * mo.cabinLength - 0.35; y = deck + mo.cabinHeight - 0.15; }
    else { x = xMid + 0.3 * mo.cabinLength; y = deck - 0.2; }
  }
  const weiss = new THREE.MeshPhysicalMaterial({ color: '#f1f0ea', roughness: 0.38, clearcoat: 0.5 });
  const schwarz = b.hull.optik?.schwarzrad ? new THREE.MeshPhysicalMaterial({ color: '#15171a', roughness: 0.45, clearcoat: 0.4 }) : null;
  const klassisch = !!b.hull.optik?.klassisch; // hölzernes Speichenrad mit Griffen, Holzkasten statt Säule
  const holz = !!b.hull.optik?.holzrad, aus = klassisch || holz, lack = new THREE.MeshPhysicalMaterial({ color: '#a4562a', roughness: 0.35, clearcoat: 0.6 });
  const gross = b.hull.optik?.radgross, R = gross ? gross : aus ? 0.36 : b.hull.optik?.rad ? 0.42 : Math.min(0.5, 0.045 * L);
  // Doppelruder: zwei Räder nebeneinander, dazwischen der Weg zum Heck
  const raeder: THREE.Group[] = [];
  for (const z of b.hull.doppelruder || b.hull.optik?.zweiRaeder ? [-0.27 * b.hull.beam, 0.27 * b.hull.beam] : [0]) {
    const halb = new THREE.Group();
    halb.position.z = z;
    group.add(halb);
    const pedestal = b.hull.optik?.radsaeule ? new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.78, 18), weiss) : holz ? new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.22), wood) : klassisch ? new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.75, 0.42), wood) : new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 12), steel);
    pedestal.position.set(x, y + 0.37, 0);
    halb.add(pedestal);
    if (!mo) { // Sockel bis auf den Plichtboden (schoenesBoot.ts: 46 cm unter Deck)
      const sockel = new THREE.Mesh(holz ? new THREE.BoxGeometry(0.2, 0.28, 0.22) : new THREE.CylinderGeometry(0.1, 0.13, 0.28, 14), holz ? wood : steel);
      sockel.position.set(x, y - 0.13, 0);
      halb.add(sockel);
    }
    if (b.hull.optik?.radsaeule) { // Kompass auf der weißen Säule
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 18), steel), kugel = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#14171c', roughness: 0.12, clearcoat: 1 }));
      ring.position.set(x, y + 0.78, 0); kugel.position.set(x, y + 0.8, 0); halb.add(ring, kugel);
    }
    if (holz) { // Kompass in einem Holzkasten auf der Säule
      const kasten = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.26), lack), kugel = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#14171c', roughness: 0.12, clearcoat: 1 }));
      kasten.position.set(x + 0.02, y + 0.81, 0); kugel.position.set(x + 0.02, y + 0.855, 0); halb.add(kasten, kugel);
    }
    const wheel = new THREE.Group();
    wheel.position.set(x + 0.05, gross ? y - 0.16 + R : y + 0.6 + R * 0.6, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, klassisch ? 0.035 : holz ? 0.026 : 0.022, 8, 40), holz ? lack : klassisch ? wood : schwarz ?? steel);
    wheel.add(rim);
    for (let i = 0; i < (holz || schwarz ? 3 : 6); i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(aus ? 0.016 : 0.01, aus ? 0.016 : 0.01, klassisch ? R * 2 + 0.26 : R * 2, 6), holz ? lack : klassisch ? wood : schwarz ?? steel);
      spoke.rotation.z = (i * Math.PI) / (holz || schwarz ? 3 : 6);
      wheel.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), steel);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    // Rad steht quer zur Bootsachse, der Rudergänger steht dahinter (achtern)
    const mount = new THREE.Group();
    mount.add(wheel);
    mount.rotation.y = Math.PI / 2;
    wheel.position.set(0, wheel.position.y, 0);
    mount.position.set(x + (klassisch ? -0.22 : holz ? -0.17 : b.hull.optik?.radsaeule ? -0.16 : 0.05), 0, 0);
    halb.add(mount);
    raeder.push(wheel);
  }
  group.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
  // Rad nach Stb (vom Rudergänger achtern aus im Uhrzeigersinn) = Bug nach Stb = Ruderlage negativ.
  // Nach der Drehung des Halters um +90° blickt der Rudergänger entlang −z des Rads: Uhrzeigersinn
  // für ihn ist eine positive Drehung um z – also Vorzeichen umkehren.
  return { group, update: (r) => { for (const w of raeder) w.rotation.z = -r * WHEEL_RATIO; } };
}
