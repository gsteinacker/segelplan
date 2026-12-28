// Tageszeiten im Hafenkino. Sonnenstand als Kompassrichtung und Höhe (°), überall und zu jeder Jahreszeit gleich (Modell):
// Tag wie Anfang September gegen 15 Uhr Sommerzeit an der Ostsee, Abend wie Anfang Oktober gut eine Stunde vor Sonnenuntergang.
export type Zeit = 'tag' | 'abend' | 'nacht';
export const ZEITEN: readonly [Zeit, string][] = [['tag', 'Tag'], ['abend', 'Abend'], ['nacht', 'Nacht']];
/** Voreinstellung im Hafenkino (seit 2026-12-28); Übungen ohne eigene Angabe bleiben bei Tag */
export const ZEIT_VORGABE: Zeit = 'abend';
export const zeitName = (z: Zeit) => ZEITEN.find(([k]) => k === z)![1];
/** Unbekanntes (Adresse, Gespeichertes): null */
export const alsZeit = (s: unknown): Zeit | null => ZEITEN.find(([k]) => k === s)?.[0] ?? null;

/** Nachts ist es das schwache Licht des Himmels */
export const SONNE: Record<Zeit, { richtung: number; hoehe: number }> = { tag: { richtung: 210, hoehe: 40 }, abend: { richtung: 250, hoehe: 10 }, nacht: { richtung: 210, hoehe: 40 } };
/** Einheitsvektor zur Sonne im Bild: x Ost, y oben, z Süd */
export function zurSonne(z: Zeit): [number, number, number] {
  const k = (SONNE[z].richtung * Math.PI) / 180, h = (SONNE[z].hoehe * Math.PI) / 180;
  return [Math.cos(h) * Math.sin(k), Math.sin(h), -Math.cos(h) * Math.cos(k)];
}
