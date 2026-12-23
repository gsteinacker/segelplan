// Werftrechnung: Was kostet es, die Blötschen eines Manövers auszubessern? Ohne DOM, läuft auch in Node.
//
// Modell, keine Kalkulation einer Werft: Bis FENDER_KN fangen die Fender den Stoß ab. Darüber wächst die Arbeit mit der
// Stoßenergie (Quadrat der Fahrt) und mit der Wurzel der Verdrängung. Material, Anfahrt und Faktoren sind geschätzte,
// runde Werte, damit man die Größenordnung spürt: 1 kn an der Kaimauer rund anderthalb Stunden, 2 kn rund ein Arbeitstag.

import type { Contact } from '../physics/maneuver';

/** bis zu dieser Fahrt (kn) bleibt es beim Fender; dieselbe Grenze wie bei der Meldung „Rums!“ */
export const FENDER_KN = 0.6;
/** Stundensatz einer Werft (€): 80 bis 90, nach Angabe aus der Praxis */
const SATZ = 85;
/** Anfahrt je Termin (€) und Arbeitsstunden je Tag, geschätzt */
const ANFAHRT = 60, TAG = 8;
/** Material je Arbeitsstunde (€): Spachtel, Gelcoat, Lack */
const MATERIAL = 15;
/** Wie hart es trifft: Holz gibt nach, beim Nachbarn sind zwei Boote zu richten */
const FAKTOR: Record<Contact['kind'], number> = { kai: 1, steg: 0.7, dalbe: 0.8, boot: 2, boje: 0.1, grund: 0.8 };

export interface Posten { was: string; stunden: number; euro: number; /** Lack oder Gelcoat: braucht mehrere Termine, Anfahrt kommt dazu */ lack?: boolean }

/** Schaden aus einem Stoß; null, wenn der Fender gereicht hat */
export function stossSchaden(kind: Contact['kind'], kn: number, verdraengungKg: number): Posten | null {
  if (kn <= FENDER_KN) return null;
  const h = 2.2 * FAKTOR[kind] * (kn * kn - FENDER_KN * FENDER_KN) * Math.sqrt(verdraengungKg / 8000);
  const stunden = Math.max(0.5, Math.round(h * 2) / 2);
  const was = { kai: 'Schramme von der Kaimauer', steg: 'Schramme vom Steg', dalbe: 'Delle vom Dalben', boot: 'Blötsche beim Nachbarn und bei uns', boje: 'Kratzer von der Boje', grund: 'Kiel nacharbeiten' }[kind];
  return { was, stunden, euro: stunden * (SATZ + MATERIAL), lack: true };
}
/** Pauschalen (geschätzt): neue Festmacherleine, Taucher für die Schraube samt Anfahrt */
export const LEINE_GERISSEN: Posten = { was: 'neue Festmacherleine', stunden: 0, euro: 60 };
export const TAUCHER: Posten = { was: 'Taucher für die Schraube', stunden: 2, euro: 250 };

/** Lack und Gelcoat gehen nie an einem Tag: spachteln, aushärten, schleifen, lackieren, polieren. Kleines zwei Termine, sonst drei, Großes tageweise */
function termineFuer(stunden: number): number { return !stunden ? 0 : Math.max(stunden <= 2 ? 2 : 3, Math.ceil(stunden / TAG) + 1); }

/** Mehrere Schäden richtet die Werft zusammen, die Anfahrten fallen also nur einmal an */
export function summe(p: Posten[]) {
  const termine = termineFuer(p.reduce((a, q) => a + (q.lack ? q.stunden : 0), 0));
  return { stunden: p.reduce((a, q) => a + q.stunden, 0), termine, euro: Math.round((p.reduce((a, q) => a + q.euro, 0) + termine * ANFAHRT) / 10) * 10 };
}
export function rechnung(p: Posten[]): string {
  if (!p.length) return 'Werft: nichts zu tun, 0 €.';
  const s = summe(p), h = !s.stunden ? '' : s.stunden === 0.5 ? 'eine halbe Arbeitsstunde, ' : s.stunden === 1 ? 'eine Arbeitsstunde, ' : `rund ${String(s.stunden).replace('.', ',')} Arbeitsstunden, `;
  return `Werft: ${h}${s.termine ? `${s.termine} Termine mit Anfahrt, ` : ''}${s.euro.toLocaleString('de-DE')} €.`;
}
