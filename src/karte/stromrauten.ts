// Gezeitenstromangaben in der Karte (Stromrauten, engl. Tidal Diamonds): magentafarbene Raute mit Buchstabe, dazu
// eine Tabelle mit Richtung und Stärke des Stroms für jede Stunde vor und nach HW Helgoland, getrennt für Spring-
// und Nippzeit – wie auf der Übungskarte D 49 von SBF und SKS. Die Werte stammen aus dem Gezeitenstrom-Modell
// (physics/tide.ts) und sind gerundet: Modell, nicht zur Navigation. Ohne DOM (auch in Node).

import { NEAP, streamField } from '../physics/tide';

export interface Raute { id: string; lon: number; lat: number }
export interface RautenZeile { h: number; set: number; spring: number; nipp: number }

/** Zeilen −6 … +6 h zu HW Helgoland: Richtung (wohin, ganze Grad), Stärke in kn (eine Nachkommastelle) */
export function rautenTabelle(r: Raute): RautenZeile[] {
  return Array.from({ length: 13 }, (_, i) => {
    const h = i - 6, sp = streamField(r.lon, r.lat, h, 1);
    return { h, set: Math.round(sp.set) % 360, spring: Math.round(sp.rate * 10) / 10, nipp: Math.round(sp.rate * NEAP * 10) / 10 };
  });
}

export function stundeText(h: number): string {
  return h === 0 ? 'HW' : `${Math.abs(h)} h ${h < 0 ? 'vor' : 'nach'}`;
}
