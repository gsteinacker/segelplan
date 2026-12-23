import type { BoatPreset } from './types';

// Drehzahl zum Gashebel, nur für die Anzeige. Modell: Der Hebel stellt die Drehzahl gleichmäßig zwischen Leerlauf und Höchstdrehzahl. Der Schub
// kommt weiter aus dem Fahrmodell (Quadrat der Hebelstellung). Ohne Angabe im Boot gelten runde Werte kleiner Schiffsdiesel.
const LEERLAUF = 850, HOECHST = 3000;

/** Drehzahl (U/min, auf 50 gerundet) zur Hebelstellung −1 … 1 */
export function drehzahl(b: BoatPreset, hebel: number): number {
  const [leer, max] = b.hull.drehzahl ?? [LEERLAUF, HOECHST];
  return Math.round((leer + (max - leer) * Math.min(1, Math.abs(hebel))) / 50) * 50;
}

/** „1500 U/min“ bzw. „1300–1500 U/min“ für die Texte der Lektionen */
export function drehzahlText(b: BoatPreset, von: number, bis = von): string {
  const a = drehzahl(b, von), z = drehzahl(b, bis);
  return `${a === z ? a : `${a}–${z}`} U/min`;
}
