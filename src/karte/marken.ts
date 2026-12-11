// Seezeichen und Landmarken für die Auswahl per Klick: welche Objekte taugen als Marke, und wie beschreibt man
// eines, das in der Karte keinen Namen hat (Art, Farbe, Form, Kennung, Lage – wie es in der Karte steht).
// Ohne DOM.

import { fmtLat, fmtLon, lightLabel, type Mark, type Projection } from './chart';

type V = [number, number];

const CARD: Record<string, string> = { north: 'Nord', east: 'Ost', south: 'Süd', west: 'West' };
const FORM: Record<string, string> = { can: 'Stumpftonne', cylinder: 'Stumpftonne', conical: 'Spitztonne', cone: 'Spitztonne', spar: 'Spierentonne', pillar: 'Leuchttonne', spherical: 'Kugeltonne', sphere: 'Kugeltonne', barrel: 'Fasstonne' };

/** taugt das Objekt als Marke (sichtbar, in der Karte eingezeichnet)? */
export function waehlbar(m: Mark): boolean {
  return /^(buoy|beacon|light|landmark)/.test(m.type);
}

/** kurze Art des Objekts, z. B. „grüne Spitztonne“, „Nord-Kardinaltonne“, „Leuchtturm“, „Kirchturm“ */
export function art(m: Mark): string {
  const t = m.type, buoy = t.startsWith('buoy'), beacon = t.startsWith('beacon');
  const form = buoy ? FORM[(m.shape ?? '').split(/[ ,]/)[0]] ?? 'Tonne' : beacon ? 'Bake' : '';
  if (t.endsWith('_lateral')) return `${m.cat === 'port' ? 'rote' : m.cat === 'starboard' ? 'grüne' : 'rot-grüne'} ${buoy ? form : 'Bake'}${m.cat === 'port' ? ' (Backbord)' : m.cat === 'starboard' ? ' (Steuerbord)' : ''}`;
  if (t.endsWith('_cardinal')) return `${CARD[m.cat ?? ''] ?? ''}-Kardinal${buoy ? 'tonne' : 'bake'}`;
  if (t.endsWith('_isolated_danger')) return `Einzelgefahren${buoy ? 'tonne' : 'bake'}`;
  if (t.endsWith('_safe_water')) return `Ansteuerungs${buoy ? 'tonne' : 'bake'} (rot-weiß)`;
  if (t.endsWith('_special_purpose')) return `gelbe Sonder${buoy ? 'tonne' : 'bake'}`;
  if (buoy) return form;
  if (beacon) return 'Bake';
  if (t === 'light_major') return 'Leuchtturm';
  if (t === 'light_minor') return 'Leuchtfeuer';
  if (t === 'landmark') return m.cat === 'church' || /kirke|kirche/i.test(m.name ?? '') ? 'Kirchturm' : m.cat === 'tower' ? 'Turm' : m.cat === 'windmotor' ? 'Windrad' : m.cat === 'chimney' ? 'Schornstein' : m.cat === 'mast' ? 'Mast' : 'Landmarke';
  return 'Objekt';
}

/** Beschreibung wie in der Karte: Art, Name, Kennung, Lage */
export function beschreibe(m: Mark, mitLage = true): string {
  const ken = m.light ? lightLabel(m.light, false) : '';
  return `${art(m)}${m.name ? ` „${m.name}“` : ''}${ken ? `, ${ken}` : ''}${mitLage ? ` (${fmtLat(m.lat)}, ${fmtLon(m.lon)})` : ''}`;
}

/** wählbares Objekt nächst dem Kartenpunkt q (mm), höchstens tol mm entfernt */
export function markeBei(P: Projection, marks: Mark[], q: V, tol: number): Mark | null {
  let best: Mark | null = null, bd = tol;
  for (const m of marks) {
    if (!waehlbar(m)) continue;
    const d = Math.hypot(P.x(m.lon) - q[0], P.y(m.lat) - q[1]);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
