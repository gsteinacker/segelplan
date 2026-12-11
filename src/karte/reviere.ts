// Reviere des Kartentischs: je Revier eine Seekarte (charts/<id>.json), Revierangaben, Häfen und Einstiege für Törns.
// Geladen wird immer nur die Karte des gewählten Reviers (dynamischer Import, eigener Chunk). Ein Revierwechsel lädt
// die Seite neu – so liegen nie zwei Karten gleichzeitig im Speicher, und Törn, Aufgaben und Zeichnungen müssen nicht
// umziehen.
import type { ChartData, ChartMeta } from './chart';
import { setzeGezeitengebiet } from '../physics/tide';

/** Hafen; angesteuert wird ein Punkt vor der Einfahrt. near: Ansteuerungspunkt höchstens so viele sm vor dem Hafen, Rinnen bis zum Dreifachen */
export interface Harbour { name: string; lat: number; lon: number; near?: number }
/** Einstieg von See: Törns beginnen oder enden hier statt in einem Hafen */
export interface Einstieg {
  name: string; lat: number; lon: number;
  /** wie man hierher kommt (Briefing, Anfang) bzw. wohin es weitergeht (Ziel) */
  von: string; nach: string;
  /** Einstieg knapp südlich eines Verkehrstrennungsgebiets (in der Küstenverkehrszone): so viele sm Abstand zu dessen Südgrenze auf der Länge lon */
  suedVtg?: number;
}

export interface RevierDef {
  id: string;
  /** kurzer Name für Auswahl und Bücherschapp */
  name: string;
  meta: ChartMeta;
  harbours: Harbour[];
  einstiege?: Einstieg[];
  /** Gezeitenrevier: Tide, Gezeitenströme, Windstau, Tidenkalender */
  gezeiten?: boolean;
  /** Gezeitengebiet des Modells (src/physics/tide.ts), Standard Deutsche Bucht */
  tidegebiet?: string;
  /** Länge der Törns in sm */
  toernNm: [number, number];
  load: () => Promise<{ default: unknown }>;
}

export const REVIERE: RevierDef[] = [
  {
    id: 'suedsee', name: 'Dänische Südsee',
    meta: {
      scale: 60000,
      // Missweisung als Richtwert für das Revier (nicht amtlich)
      variation: 3.4, variationYear: 2019, annualChange: 0.13,
      title: 'Dänische Südsee',
      subtitle: 'Ærø · Svendborgsund · Faaborg · Marstal – Übungskarte Kartentisch',
      plans: [
        { id: 'A', title: 'Svendborgsund', bbox: [55.028, 10.548, 55.070, 10.680], scale: 15000 },
        { id: 'B', title: 'Faaborg', bbox: [55.040, 10.192, 55.100, 10.290], scale: 15000 },
        { id: 'C', title: 'Rudkøbing Løb', bbox: [54.908, 10.650, 54.985, 10.725], scale: 15000 },
        { id: 'D', title: 'Marstal', bbox: [54.835, 10.500, 54.880, 10.575], scale: 15000, rose: [10.5636, 54.8693] },
      ],
    },
    harbours: [
      { name: 'Faaborg', lat: 55.092, lon: 10.241, near: 1.5 },
      { name: 'Marstal', lat: 54.857, lon: 10.522 },
      { name: 'Ærøskøbing', lat: 54.892, lon: 10.414 },
      { name: 'Søby', lat: 54.943, lon: 10.259 },
      // hinter Sund, Løb oder schmaler Rinne: Ansteuerungspunkt nah am Hafen, auch wenn ringsum nur eine schmale Rinne ist
      { name: 'Svendborg', lat: 55.059, lon: 10.613, near: 1.5 },
      { name: 'Rudkøbing', lat: 54.937, lon: 10.706, near: 1.5 },
    ],
    toernNm: [5, 21],
    load: () => import('./charts/suedsee.json'),
  },
  {
    id: 'deutsche-bucht', name: 'Deutsche Bucht',
    meta: {
      scale: 300000,
      // Missweisung als Richtwert (nach dem Weltmagnetfeldmodell, gerundet, nicht amtlich)
      variation: 3.3, variationYear: 2026, annualChange: 0.15,
      title: 'Deutsche Bucht',
      subtitle: 'Ems · Jade · Weser · Elbe · Helgoland · Nordfriesische Inseln – Übungskarte Kartentisch',
      grid: 10, roseCount: 2, markScale: 0.5,
      datum: 'Tiefen in Metern unter Seekartennull (SKN ≈ LAT), trockenfallende Höhen über SKN unterstrichen',
      // Lage frei gewählt (Ansteuerungen von Ems, Jade, Weser, Elbe und um Helgoland, wie auf D 49); Werte aus dem Modell
      rauten: [
        { id: 'A', lon: 7.80, lat: 54.00 }, { id: 'B', lon: 7.95, lat: 54.12 }, { id: 'C', lon: 8.22, lat: 53.98 },
        { id: 'D', lon: 8.40, lat: 53.90 }, { id: 'E', lon: 8.12, lat: 53.83 }, { id: 'F', lon: 8.30, lat: 54.25 },
        { id: 'G', lon: 7.55, lat: 53.85 }, { id: 'H', lon: 6.75, lat: 53.62 },
      ],
    },
    harbours: [
      { name: 'Helgoland', lat: 54.178, lon: 7.889, near: 1.5 },
      { name: 'Cuxhaven', lat: 53.874, lon: 8.705, near: 2 },
      { name: 'Brunsbüttel', lat: 53.890, lon: 9.130, near: 2 },
      { name: 'Bremerhaven', lat: 53.545, lon: 8.568, near: 2 },
      { name: 'Wilhelmshaven', lat: 53.514, lon: 8.146, near: 2 },
      { name: 'Norderney', lat: 53.697, lon: 7.158, near: 3 },
      { name: 'Borkum', lat: 53.557, lon: 6.748, near: 3 },
      { name: 'Hörnum', lat: 54.758, lon: 8.297, near: 3 },
      { name: 'List', lat: 55.017, lon: 8.440, near: 3 },
    ],
    einstiege: [
      { name: 'Küstenverkehrszone südlich des VTG Terschelling–German Bight', lat: 53.75, lon: 6.45, suedVtg: 1.5,
        von: 'Nach der Überfahrt aus dem Englischen Kanal – an Dover, den Hoofden und Texel vorbei – läufst du südlich des Verkehrstrennungsgebiets Terschelling–German Bight ostwärts in die Deutsche Bucht ein. Die Einbahnwege gehören der Berufsschifffahrt; als Sportboot bleibst du in der Küstenverkehrszone zwischen dem Gebiet und den Inseln.',
        nach: 'Weiter geht es westwärts in Richtung Englischer Kanal.' },
      { name: 'Ansteuerung von Norden', lat: 55.05, lon: 7.40,
        von: 'Von Thyborøn am Limfjord kommend läufst du von Norden in die Deutsche Bucht ein.',
        nach: 'Weiter geht es nordwärts an der dänischen Westküste entlang nach Thyborøn.' },
      { name: 'Ansteuerung von Westen', lat: 54.40, lon: 6.40,
        von: 'Nach einer Nacht auf See von IJmuiden kommend stehst du nördlich der Westfriesischen Inseln, abseits der Verkehrstrennungsgebiete.',
        nach: 'Weiter geht es westwärts nach IJmuiden.' },
    ],
    gezeiten: true,
    toernNm: [12, 45],
    load: () => import('./charts/deutsche-bucht.json'),
  },
  {
    id: 'ostfriesland', name: 'Ostfriesisches Watt',
    meta: {
      scale: 50000,
      variation: 3.0, variationYear: 2026, annualChange: 0.15,
      title: 'Ostfriesisches Wattenmeer',
      subtitle: 'Norderney · Baltrum · Langeoog – Seegats und Wattfahrwasser – Übungskarte Kartentisch',
      grid: 2, roseCount: 2, markScale: 0.75,
      datum: 'Tiefen in Metern unter Seekartennull (SKN ≈ LAT), trockenfallende Höhen über SKN unterstrichen',
      // Lage frei gewählt (Fahrwasser der Seegats); Werte aus dem Gezeitenstrom-Modell
      rauten: [{ id: 'A', lon: 7.22, lat: 53.745 }, { id: 'B', lon: 7.30, lat: 53.77 }, { id: 'C', lon: 7.40, lat: 53.755 }],
    },
    harbours: [
      { name: 'Norderney', lat: 53.697, lon: 7.158, near: 2 },
      { name: 'Baltrum', lat: 53.723, lon: 7.372, near: 1.5 },
      { name: 'Langeoog', lat: 53.723, lon: 7.503, near: 2 },
      { name: 'Norddeich', lat: 53.627, lon: 7.157, near: 2 },
      { name: 'Neßmersiel', lat: 53.685, lon: 7.360, near: 1.5 },
      { name: 'Bensersiel', lat: 53.677, lon: 7.572, near: 1.5 },
    ],
    einstiege: [
      { name: 'Ansteuerung Dovetief', lat: 53.765, lon: 7.18,
        von: 'Von Helgoland kommend stehst du nördlich von Norderney vor dem Seegat.',
        nach: 'Weiter geht es auf See nach Helgoland.' },
      { name: 'Ansteuerung Accumer Ee', lat: 53.79, lon: 7.42,
        von: 'Von Westen an den Inseln entlang kommend stehst du vor der Accumer Ee.',
        nach: 'Weiter geht es auf See an den Inseln entlang.' },
    ],
    gezeiten: true,
    toernNm: [4, 18],
    load: () => import('./charts/ostfriesland.json'),
  },
  {
    id: 'kanalinseln', name: 'Kanalinseln',
    meta: {
      scale: 200000,
      // Missweisung als Richtwert (nach dem Weltmagnetfeldmodell, gerundet, nicht amtlich): knapp westlich, nimmt ab
      variation: -0.4, variationYear: 2026, annualChange: 0.2,
      title: 'Kanalinseln und Golf von St-Malo',
      subtitle: 'Alderney · Guernsey · Sark · Jersey · Cotentin · St-Malo – Übungskarte Kartentisch',
      grid: 5, roseCount: 2, markScale: 0.6,
      // Pläne der Engstellen; das Tiefenraster (100 m) bleibt dasselbe wie in der Karte
      plans: [
        { id: 'A', title: 'Alderney Race und The Swinge', bbox: [49.62, -2.36, 49.78, -1.88], scale: 75000 },
        { id: 'B', title: 'Little Russel – St Peter Port', bbox: [49.40, -2.60, 49.53, -2.37], scale: 50000 },
        { id: 'C', title: 'St Helier – Südküste Jersey', bbox: [49.13, -2.28, 49.22, -1.99], scale: 50000 },
      ],
      datum: 'Tiefen in Metern unter Seekartennull (SKN ≈ LAT, PBMA), trockenfallende Höhen über SKN unterstrichen',
      // Lage frei gewählt an den Engstellen mit starkem Strom; Werte aus dem Modell
      rauten: [
        { id: 'A', lon: -2.00, lat: 49.68 }, { id: 'B', lon: -2.25, lat: 49.715 }, { id: 'C', lon: -2.48, lat: 49.48 },
        { id: 'D', lon: -2.10, lat: 49.30 }, { id: 'E', lon: -1.85, lat: 49.25 }, { id: 'F', lon: -2.28, lat: 49.15 },
        { id: 'G', lon: -1.65, lat: 49.72 }, { id: 'H', lon: -2.10, lat: 49.05 },
      ],
    },
    harbours: [
      { name: 'St Peter Port', lat: 49.457, lon: -2.530, near: 2 },
      { name: 'St Helier', lat: 49.178, lon: -2.115, near: 2 },
      { name: 'Braye (Alderney)', lat: 49.723, lon: -2.195, near: 2 },
      { name: 'Gorey', lat: 49.199, lon: -2.017, near: 2 },
      { name: 'Cherbourg', lat: 49.645, lon: -1.620, near: 2 },
      { name: 'Diélette', lat: 49.553, lon: -1.862, near: 2 },
      { name: 'Carteret', lat: 49.373, lon: -1.792, near: 2 },
      { name: 'Granville', lat: 48.833, lon: -1.597, near: 2 },
      { name: 'St-Malo', lat: 48.640, lon: -2.025, near: 2 },
    ],
    einstiege: [
      { name: 'Von Norden über den Kanal', lat: 49.78, lon: -2.05,
        von: 'Nach der Nachtüberfahrt von Poole stehst du nördlich von Alderney. Vor dir liegen Alderney Race und The Swinge – wann du dort bist, entscheidet der Strom.',
        nach: 'Weiter geht es nordwärts über den Kanal nach Poole.' },
      { name: 'Von Westen aus der Bretagne', lat: 49.00, lon: -2.85,
        von: 'Von Tréguier kommend stehst du westlich der Plateaus zwischen Guernsey und Jersey.',
        nach: 'Weiter geht es westwärts in die Bretagne.' },
    ],
    gezeiten: true, tidegebiet: 'kanalinseln',
    toernNm: [12, 50],
    load: () => import('./charts/kanalinseln.json'),
  },
];

const key = 'karte.revier';
/** Revier aus ?karte=…, sonst das zuletzt gewählte, sonst die Südsee */
export const revier: RevierDef = (() => {
  const want = new URLSearchParams(location.search).get('karte') ?? localStorage.getItem(key);
  return REVIERE.find((r) => r.id === want) ?? REVIERE[0];
})();
localStorage.setItem(key, revier.id);
setzeGezeitengebiet(revier.tidegebiet ?? 'deutsche-bucht');

let loaded: ChartData | null = null;
export async function ladeKarte(): Promise<ChartData> { return (loaded ??= (await revier.load()).default as ChartData); }
/** Karte des gewählten Reviers (nach ladeKarte) */
export function karte(): ChartData { return loaded!; }
/** anderes Revier: Seite mit ?karte=… neu laden */
export function wechsleRevier(id: string) {
  const u = new URL(location.href);
  u.searchParams.set('karte', id);
  location.href = u.toString();
}
