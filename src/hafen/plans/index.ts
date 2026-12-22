import aeroeskoebing from './aeroeskoebing.json';
import marstal from './marstal.json';
import faaborg from './faaborg.json';
import soenderborg from './soenderborg.json';
import bagenkop from './bagenkop.json';
import birkholm from './birkholm.json';
import svendborg from './svendborg.json';
import lyoe from './lyoe.json';

// Hafenpläne aus der dänischen Südsee (Umrisse aus OpenStreetMap, siehe scripts/import-harbors.ts).
// Je Hafen von Hand festgelegt: Startpunkt, ungefähre Lage der Ziel-Box und der Kai-Lücke.
// Koordinaten in m, x Osten, y Norden, Ursprung in der Mitte des Ausschnitts.

import type { Feuer, Umgebung } from '../harbor';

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
  /** Leuchtfeuer aus OpenStreetMap; leer: keines verzeichnet */
  feuer: Feuer[];
  /** Bäume und Grünflächen aus OpenStreetMap, nur fürs Bild (Import mit --nur-umgebung) */
  umgebung?: Umgebung;
  /** Tiefen in dm (base64, Uint8), siehe scripts/import-harbors.ts */
  depth?: { x0: number; y0: number; cell: number; nx: number; ny: number; harbourDepth: number; source: string; dm: string };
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
  /** gebaggerte Fahrwasser, die das 50-m-Tiefenraster nicht auflöst: Mittellinie, Breite (m), Tiefe (m) */
  fairways?: { line: P[]; w: number; depth: number }[];
  /** Beschreibung für die Aufgabentexte */
  boxText: string;
  quayText: string;
  /** Molen an der Einfahrt als Holzbollwerk (Pfahlwand mit Bohlendeck) statt Steinschüttung, nach Fotos */
  molen?: 'holz';
}

export const PLANS: PlanConfig[] = [
  {
    id: 'aeroeskoebing', name: 'Ærøskøbing', data: aeroeskoebing as unknown as PlanData,
    // von Nordost durch die betonnte Rinne (rote/grüne Tonnen) zur Marina-Einfahrt
    start: { x: 45, y: 282, psiDeg: 198 },
    fairways: [{ line: [[170, 335], [45, 282], [-60, 248], [-125, 232]], w: 35, depth: 3.5 }],
    box: [-160, 134], boxText: 'in der Marina nördlich der Stadt, an einem der mittleren Stege',
    quay: [55, -196], quayText: 'im alten Hafen an der Südkaje',
  },
  {
    id: 'marstal', name: 'Marstal', data: marstal as unknown as PlanData,
    // Einfahrt im Norden an der Werft, zwischen dem Kopf der langen Mole (≈ −430/880) und der Landzunge (≈ −470/880). Start im betonnten
    // Fahrwasser östlich davor, Kurs West auf die Einfahrt zu
    start: { x: -330, y: 900, psiDeg: 175 },
    // betonntes Fahrwasser von Südosten zur Einfahrt, dann zwischen Stadtkai und den roten Baken (Backbord beim
    // Einlaufen, an der Mole) nach Süden ins Becken (im 50-m-Raster nicht enthalten)
    fairways: [
      { line: [[120, 620], [-60, 820], [-250, 890], [-445, 915]], w: 40, depth: 4 },
      { line: [[-445, 915], [-450, 870], [-445, 800], [-440, 700], [-420, 590], [-405, 500], [-400, 400], [-395, 300]], w: 30, depth: 3.5 },
    ],
    box: [-374.5, 151.5], boxText: 'an einem der langen Stege vor dem Kai',
    quay: [-414.5, 68.5], quayText: 'am Kai zwischen zwei Stegen',
  },
  {
    id: 'faaborg', name: 'Faaborg', data: faaborg as unknown as PlanData,
    // von Süden durch die gebaggerte Rinne zwischen den Molenköpfen
    start: { x: -12, y: -262, psiDeg: 105 },
    fairways: [{ line: [[0, -340], [-12, -262], [-38, -175], [-25, -130]], w: 30, depth: 3.5 }],
    box: [55, -118], boxText: 'im mittleren Becken',
    quay: [20, -186], quayText: 'am langen Steg an der Südmole des mittleren Beckens',
  },
  {
    id: 'soenderborg', name: 'Sønderborg', data: soenderborg as unknown as PlanData, molen: 'holz',
    // Lystbådehavn nördlich der Stadt: von West durch die Südeinfahrt hinter die Mole
    start: { x: -320, y: -75, psiDeg: 5 },
    box: [-110, -35], boxText: 'an einem der langen Stege vom Ufer aus',
    quay: [-55, 30], quayText: 'an der Uferkante zwischen zwei Stegen',
  },
  {
    id: 'bagenkop', name: 'Bagenkop', data: bagenkop as unknown as PlanData,
    // von Nordwest zwischen Westmole und Nordmole in den Vorhafen, dann ins Yachtbecken im Osten
    start: { x: -190, y: 190, psiDeg: -60 },
    box: [45, -15], boxText: 'im Yachtbecken an einem der Stege',
    quay: [15, -110], quayText: 'an der Südkaje des Yachtbeckens',
  },
  {
    id: 'birkholm', name: 'Birkholm', data: birkholm as unknown as PlanData, molen: 'holz',
    // winziger Inselhafen: schmale betonnte Rinne von Südwest, im Hafen nur etwa 2 m
    start: { x: -75, y: -140, psiDeg: 58 },
    fairways: [{ line: [[-110, -210], [-43, -91], [-19, -52], [3, -33], [0, 10]], w: 14, depth: 2.2 }],
    box: [-2, 5], boxText: 'im kleinen Hafenbecken',
    quay: [-8, 20], quayText: 'an der Westmole im Hafenbecken',
  },
  {
    id: 'svendborg', name: 'Svendborg', data: svendborg as unknown as PlanData,
    // aus dem Svendborgsund (tiefe Rinne im Osten) durch die Lücke zwischen Bogenmole und Wellenbrecher
    start: { x: 190, y: -110, psiDeg: 183 },
    box: [-8, -70], boxText: 'im runden Becken hinter der Bogenmole',
    quay: [-45, -55], quayText: 'an der Innenseite der Bogenmole',
  },
  {
    id: 'lyoe', name: 'Lyø', data: lyoe as unknown as PlanData,
    // von Nordost aus tiefem Wasser in die schmale Einfahrt an der Ostmole
    start: { x: 60, y: 150, psiDeg: -100 },
    fairways: [{ line: [[70, 190], [32, 60], [18, 22], [-10, 0]], w: 16, depth: 2.6 }],
    box: [-25, -30], boxText: 'am Mittelsteg im Hafenbecken',
    quay: [10, -40], quayText: 'am Steg an der Ostmole',
  },
];
