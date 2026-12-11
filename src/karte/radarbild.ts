// Radarbild aus den Kartendaten (Modell): Landechos mit Abschattung dahinter, Seezeichen als Punktechos, Seegang nahe
// dem Schiff. Polar um das eigene Schiff: je Grad ein Strahl, je Strahl Entfernungszellen. Ohne DOM (auch in Node).
// Bewusst vereinfacht – keine Nebenkeulen, Mehrfachechos, Regen- oder Höhenabhängigkeit; Land echot ab der Küste.

import type { Mark, Projection } from './chart';

type V = [number, number];

export interface RadarEcho { brg: number; nm: number; kind: 'zeichen' | 'ziel'; mark?: Mark; /** Nachleuchten: älteres Echo eines Ziels */ alt?: boolean }
export interface RadarBild {
  range: number;
  /** je Grad (rechtweisend, 0 … 359) die Entfernungszellen (0 … zellen-1) mit Landecho, Stärke 0 … 1 */
  land: Float32Array[];
  zellen: number;
  echos: RadarEcho[];
}

const D2R = Math.PI / 180;

/** Seezeichen mit gutem Radarecho: Tonnen, Baken, Feuer auf See (Radarreflektor bzw. Stahl) */
export const radarZeichen = (m: Mark) => /^(buoy|beacon)/.test(m.type) || (m.type.startsWith('light') && !m.type.endsWith('landmark'));

/**
 * Radarbild für das Schiff bei pos (Kartenmillimeter).
 * land(lon, lat): liegt der Punkt an Land; marks: Seezeichen; ziele: andere Fahrzeuge (Peilung rw, Abstand)
 */
export function radarBild(P: Projection, pos: V, range: number, land: (lon: number, lat: number) => boolean, marks: Mark[], ziele: { brg: number; nm: number; alt?: boolean }[] = []): RadarBild {
  const zellen = 160, dz = range / zellen, mm = P.mmPerNm(pos[1]);
  const rays: Float32Array[] = [];
  const schatten = new Float32Array(360).fill(Infinity);
  for (let b = 0; b < 360; b++) {
    const r = new Float32Array(zellen), sx = Math.sin(b * D2R), sy = -Math.cos(b * D2R);
    let dicke = 0;
    for (let z = 1; z < zellen; z++) {
      const d = z * dz, x = pos[0] + sx * d * mm, y = pos[1] + sy * d * mm;
      if (land(P.lon(x), P.lat(y))) {
        if (schatten[b] === Infinity) schatten[b] = d;
        // die Küste echot stark, das Land dahinter schwächer und nur ein Stück weit (flaches Land, Modell)
        r[z] = dicke < 0.15 ? 1 : dicke < 0.6 ? 0.55 : 0;
        dicke += dz;
      } else dicke = Math.max(0, dicke - dz * 2);
    }
    rays.push(r);
  }
  const echos: RadarEcho[] = [];
  for (const m of marks) {
    if (!radarZeichen(m)) continue;
    const x = P.x(m.lon), y = P.y(m.lat), dx = (x - pos[0]) / mm, dy = (pos[1] - y) / mm, nm = Math.hypot(dx, dy);
    if (nm > range || nm < 0.02) continue;
    const brg = ((Math.atan2(dx, dy) / D2R) + 360) % 360;
    if (nm > schatten[Math.round(brg) % 360] + 0.05) continue;
    echos.push({ brg, nm, kind: 'zeichen', mark: m });
  }
  for (const z of ziele) if (z.nm <= range) echos.push({ brg: z.brg, nm: z.nm, kind: 'ziel', alt: z.alt });
  return { range, land: rays, zellen, echos };
}
