import aeroeskoebing from './aeroeskoebing.json';
import marstal from './marstal.json';
import faaborg from './faaborg.json';

// Hafenpläne aus der dänischen Südsee (Umrisse aus OpenStreetMap, siehe scripts/import-harbors.ts).
// Je Hafen von Hand festgelegt: Startpunkt, ungefähre Lage der Ziel-Box und der Kai-Lücke.
// Koordinaten in m, x Osten, y Norden, Ursprung in der Mitte des Ausschnitts.

type P = [number, number];
export interface PlanData {
  id: string; name: string; attribution: string;
  origin: { lat: number; lon: number };
  bounds: { x0: number; y0: number; x1: number; y1: number };
  land: P[][];
  moles: { pts: P[]; h: number }[];
  piers: ({ line: P[]; w: number; h: number } | { pts: P[]; h: number })[];
  buildings: { pts: P[]; h: number; c: number }[];
  marks: { x: number; y: number; kind: string }[];
  piles: P[];
}
export interface PlanConfig {
  id: string;
  name: string;
  data: PlanData;
  /** Startpunkt für freies Fahren und die Anlege-Aufgaben (psi: Kurs mathematisch, ° gegen den Uhrzeigersinn von Ost) */
  start: { x: number; y: number; psiDeg: number };
  /** ungefähre Lage der Ziel-Box (die nächste erzeugte Box wird es) */
  box: P;
  /** Punkt an der Kaikante (oder Steg), an dem die Lücke zum Längsseitsgehen liegt */
  quay: P;
  /** Beschreibung für die Aufgabentexte */
  boxText: string;
  quayText: string;
}

export const PLANS: PlanConfig[] = [
  {
    id: 'aeroeskoebing', name: 'Ærøskøbing', data: aeroeskoebing as unknown as PlanData,
    start: { x: -20, y: 215, psiDeg: 195 },
    box: [-160, 134], boxText: 'in der Marina nördlich der Stadt, an einem der mittleren Stege',
    quay: [55, -196], quayText: 'im alten Hafen an der Südkaje',
  },
  {
    id: 'marstal', name: 'Marstal', data: marstal as unknown as PlanData,
    // Start in der Hafeneinfahrt zwischen Molenkopf (≈ −90/160) und der roten Bake (−247/171), Kurs Nord
    start: { x: -165, y: 125, psiDeg: 95 },
    box: [-374.5, 400.4], boxText: 'an einem der langen Stege vor dem Kai',
    quay: [-414.5, 317.4], quayText: 'am Kai zwischen zwei Stegen',
  },
  {
    id: 'faaborg', name: 'Faaborg', data: faaborg as unknown as PlanData,
    start: { x: -25, y: -245, psiDeg: 80 },
    box: [55, -118], boxText: 'im mittleren Becken',
    quay: [20, -186], quayText: 'am langen Steg an der Südmole des mittleren Beckens',
  },
];
