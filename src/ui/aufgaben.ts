// Aufgaben im Segelplan: Lage laden, selbst trimmen, abgeben, bewertet relativ zum besten Trimm (ADR 0021).
// Rein rechnend (kein DOM), damit `npm test` jede Aufgabe prüfen kann: Start verfehlt das Ziel, Bestwert erreicht es.

import { cloneBoat, findBoat } from '../model/boats';
import { grenzen, type Grenzen } from '../model/grenzen';
import { DEFAULT_TRIMS } from '../model/rig';
import type { BoatPreset, SailRole, SailTrim, Trims, WindState } from '../model/types';
import { heuristicTrims } from '../physics/vpp';
import type { VppLite } from '../physics/protocol';
import type { SailColorMode } from '../view/rigView';
import type { ViewName } from '../view/scene';

export type Gruppe = 'trimmen' | 'starkwind' | 'kurs';
export const GRUPPEN: [Gruppe, string][] = [['trimmen', 'Trimmen'], ['starkwind', 'Starkwind'], ['kurs', 'Kurs wählen']];

/** Themen angelehnt an die SKS-Theorie (Seemannschaft); auch für das spätere Quiz */
export type Thema = 'Kurse zum Wind' | 'Wind (wahr/scheinbar)' | 'Segeltrimm' | 'Segel und Rigg' | 'Starkwind und Reffen' | 'Gewichtstrimm und Stabilität';

export type Ziel =
  | { art: 'telltales'; segel: SailRole; anteil: number }
  | { art: 'fahrt'; prozent: number }
  | { art: 'vmg'; prozent: number }
  | { art: 'kraengung'; max?: number }
  | { art: 'ruder'; max?: number };

export interface Lage {
  boot: string;
  wind: Pick<WindState, 'tws' | 'twa'> & Partial<WindState>;
  reff?: number;
  /** Abweichungen vom Faustregel-Trimm – das, was der Schüler korrigieren soll */
  trimm?: Partial<Record<SailRole, Partial<SailTrim>>>;
  ansicht?: ViewName;
  farbe?: SailColorMode;
}

export interface Aufgabe {
  id: string;
  titel: string;
  gruppe: Gruppe;
  thema: Thema;
  intro: string;
  lage: Lage;
  ziele: Ziel[];
  /** Bestwert über alle Reffstufen suchen (Reffen gehört zur Lösung) */
  reffWahl?: boolean;
  /** Schwellen für ★★ und ★★★ in Prozent der Bestfahrt */
  sterne?: [number, number];
  hinweise: [string, string, string];
  /** Lektion zum Ansehen vorher (ID aus ui/lessons.ts) */
  experiment?: string;
  /** Segel, das im Cockpit vorausgewählt wird (um das es vor allem geht) */
  segel?: SailRole;
  /** Kurs gehört zur Lösung: Bestwert über diese wahren Windwinkel suchen; der Trimm folgt dann automatisch */
  kursWahl?: number[];
  /** eigener Satz „So geht's“ statt des Standards */
  wie?: string;
}

export const AUFGABEN: Aufgabe[] = [
  {
    id: 'a-genua',
    titel: 'Vorsegel nach Telltales',
    gruppe: 'trimmen',
    thema: 'Segeltrimm',
    intro: 'Am Wind bei 12 kn. Das Vorsegel ist viel zu dicht geholt. Trimme es, bis die Fäden glatt nach achtern strömen.',
    lage: { boot: 'cruiser2022', wind: { tws: 12, twa: 45 }, trimm: { jib: { sheet: 6 } }, ansicht: 'lee', farbe: 'stroemung' },
    ziele: [{ art: 'telltales', segel: 'jib', anteil: 0.8 }, { art: 'fahrt', prozent: 92 }],
    hinweise: [
      'Schau auf die Leefäden des Vorsegels: Wehen sie unruhig oder zeigen nach oben, ist die Strömung abgerissen.',
      'Es geht nur um die Vorsegelschot.',
      'Vorsegelschot fieren, bis die Luvfäden gerade anfangen zu steigen – dann ein kleines Stück zurück.',
    ],
    experiment: 'telltales',
    segel: 'jib',
  },
  {
    id: 'a-gross',
    titel: 'Großsegel: Achterliek frei',
    gruppe: 'trimmen',
    thema: 'Segeltrimm',
    intro: 'Folkeboot bei 14 kn am Wind. Das Groß ist zu dicht geholt und oben geschlossen – die Strömung reißt am Achterliek ab.',
    lage: { boot: 'folkeboot', wind: { tws: 14, twa: 50 }, trimm: { main: { sheet: 12, twist: 2 } }, ansicht: 'achtern', farbe: 'stroemung' },
    ziele: [{ art: 'telltales', segel: 'main', anteil: 0.8 }, { art: 'fahrt', prozent: 92 }],
    hinweise: [
      'Achte auf den oberen Teil des Großsegels: Dort reißt die Strömung zuerst ab.',
      'Großschot bzw. Traveller und Twist (Kicker).',
      'Groß etwas fieren und oben öffnen (mehr Twist), bis die Fäden am Achterliek wieder wehen.',
    ],
    experiment: 'twist',
    segel: 'main',
  },
  {
    id: 'a-halbwind',
    titel: 'Halber Wind',
    gruppe: 'trimmen',
    thema: 'Kurse zum Wind',
    intro: 'Du bist von Am Wind auf Halben Wind abgefallen, die Schoten sind noch dicht wie auf der Kreuz. Bring das Boot in Fahrt.',
    lage: { boot: 'cruiser2022', wind: { tws: 12, twa: 90 }, trimm: { main: { sheet: 10 }, jib: { sheet: 16 } }, ansicht: 'oben', farbe: 'stroemung' },
    ziele: [{ art: 'telltales', segel: 'jib', anteil: 0.8 }, { art: 'fahrt', prozent: 92 }],
    hinweise: [
      'Faustregel: Im Zweifel fieren.',
      'Beide Schoten.',
      'Beide Schoten fieren, bis die Segel am Vorliek gerade nicht killen.',
    ],
    segel: 'jib',
  },
  {
    id: 'a-raum',
    titel: 'Raumschots: Wie weit auf?',
    gruppe: 'trimmen',
    thema: 'Kurse zum Wind',
    intro: 'Raumschots bei 14 kn. Die Segel stehen viel zu dicht – das Boot krängt und läuft trotzdem langsam.',
    lage: { boot: 'contessa32', wind: { tws: 14, twa: 130 }, trimm: { main: { sheet: 15 }, jib: { sheet: 20 } }, ansicht: 'oben', farbe: 'druck' },
    ziele: [{ art: 'fahrt', prozent: 93 }],
    hinweise: [
      'Raumschots strömt die Luft nicht mehr sauber ums Profil – das Segel soll vor allem viel Fläche quer zum Wind stellen.',
      'Beide Schoten, das Groß bis fast an die Wanten.',
      'Fieren, bis das Segel am Vorliek einfällt, dann ein kleines Stück dicht.',
    ],
    segel: 'main',
  },
  {
    id: 'a-kraengung',
    titel: 'Zu viel Krängung',
    gruppe: 'starkwind',
    thema: 'Starkwind und Reffen',
    intro: '20 kn am Wind, alles dicht. Das Boot liegt stark auf der Seite und schiebt Lage statt Fahrt. Bring die Krängung unter die Grenze dieses Bootes, ohne viel Fahrt zu verlieren.',
    lage: { boot: 'contessa32', wind: { tws: 20, twa: 50 }, trimm: { main: { sheet: 8, twist: 7, camber: 0.14 }, jib: { sheet: 13 } }, ansicht: 'vorn', farbe: 'stroemung' },
    ziele: [{ art: 'kraengung' }, { art: 'fahrt', prozent: 90 }],
    reffWahl: true,
    hinweise: [
      'Krängung entsteht aus der Seitenkraft der Segel – und sie wirkt vor allem oben.',
      'Großschot/Traveller, Twist, Profiltiefe – und das Reff.',
      'Groß fieren und oben öffnen, flacher trimmen; reicht das nicht, ein Reff einbinden.',
    ],
    experiment: 'reffen',
    segel: 'main',
  },
  {
    id: 'a-luvgierig',
    titel: 'Luvgierig!',
    gruppe: 'starkwind',
    thema: 'Starkwind und Reffen',
    intro: 'HR 352 bei 20 kn am Wind. Du musst kräftig Gegenruder geben, das Boot will in jeder Bö in den Wind schießen (luvgierig). Bring den Ruderdruck herunter.',
    lage: { boot: 'hr352', wind: { tws: 20, twa: 50 }, trimm: { main: { sheet: 3, twist: 5, camber: 0.14 }, jib: { sheet: 24 } }, ansicht: 'oben', farbe: 'druck' },
    ziele: [{ art: 'ruder' }, { art: 'kraengung' }, { art: 'fahrt', prozent: 90 }],
    reffWahl: true,
    hinweise: [
      'Luvgierigkeit kommt aus zu viel Druck im Groß im Verhältnis zum Vorsegel – und aus der Krängung.',
      'Großschot/Traveller, Vorsegelschot und das Reff im Groß.',
      'Groß fieren (Traveller nach Lee), Vorsegel dichter; bei mehr Wind ein Reff ins Groß.',
    ],
    experiment: 'reffen',
    segel: 'main',
  },
  {
    id: 'a-kreuzen',
    titel: 'Kreuzen: Höhe oder Fahrt?',
    gruppe: 'kurs',
    thema: 'Kurse zum Wind',
    intro: 'Du willst zur Tonne genau in Luv, 12 kn Wind. Wie hoch an den Wind? Zu hoch – das Boot wird langsam und treibt ab. Zu tief – schnell, aber du kommst kaum nach Luv. Gesucht ist der Kurs mit der besten Fahrt gegen den Wind (VMG).',
    lage: { boot: 'cruiser2022', wind: { tws: 12, twa: 75 }, ansicht: 'oben', farbe: 'stroemung' },
    ziele: [{ art: 'vmg', prozent: 96 }],
    kursWahl: [33, 36, 39, 42, 45, 48, 51, 54, 57, 60],
    wie: 'Kurs ändern: Windwinkel unter „Wind & Kurs“ bzw. „🧭 Wind“ (oder Tasten ←/→). Die Segel trimmt das Modell bei jedem Kurs automatisch – es geht nur um die Höhe. Achte oben auf VMG.',
    hinweise: [
      'VMG = Fahrt × cos(Windwinkel). Ein paar Grad tiefer bringt oft so viel Fahrt, dass mehr Höhe herauskommt.',
      'Bei 75° bist du viel zu tief – geh deutlich höher, aber nicht so hoch, dass die Fahrt einbricht.',
      'Probier in kleinen Schritten zwischen 40° und 50° und vergleiche die VMG.',
    ],
  },
];

/** Grenzen der Aufgabe: Bootstyp, mit Ausnahmen aus den Zielen */
export function grenzenFuer(a: Aufgabe, boat: BoatPreset): Grenzen {
  const g = { ...grenzen(boat) };
  for (const z of a.ziele) {
    if (z.art === 'kraengung' && z.max !== undefined) g.heel = z.max;
    if (z.art === 'ruder' && z.max !== undefined) g.helm = z.max;
  }
  return g;
}

/** Boot, Wind und Trimm der Ausgangslage */
export function lageZustand(a: Aufgabe): { boat: BoatPreset; wind: WindState; trims: Trims } {
  const boat = cloneBoat(findBoat(a.lage.boot)!);
  if (a.lage.reff !== undefined) boat.rig.mainReef = a.lage.reff;
  const wind: WindState = { mode: 'segeln', aws: 14, awa: 30, crew: 160, maxHeel: 25, ...a.lage.wind };
  const trims = heuristicTrims(boat, JSON.parse(JSON.stringify(DEFAULT_TRIMS)), wind);
  for (const [role, t] of Object.entries(a.lage.trimm ?? {}) as [SailRole, Partial<SailTrim>][]) Object.assign(trims[role], t);
  return { boat, wind, trims };
}

/** Wind für den Bestwert: Grenzen der Aufgabe als Krängungs- und Rudergrenze des Optimierers. Etwas Abstand,
 *  weil der Optimierer die Grenzen nur über eine weiche Strafe einhält und sonst knapp darüber landet. */
export function bestwertWind(wind: WindState, g: Grenzen): WindState {
  return { ...wind, maxHeel: g.heel - 1, maxHelm: g.helm - 0.5 };
}

/** Kurse (wahre Windwinkel), unter denen der Bestwert gesucht wird */
export function kursStufen(a: Aufgabe, wind: WindState): number[] {
  return a.kursWahl ?? [wind.twa];
}

/** Woran gemessen wird: Fahrt oder VMG */
export function mass(a: Aufgabe, r: VppLite): number {
  return a.ziele.some((z) => z.art === 'vmg') ? Math.abs(r.vmg) : r.speed;
}

/** Reffstufen, unter denen der Bestwert gesucht wird */
export function reffStufen(a: Aufgabe, boat: BoatPreset): number[] {
  return a.reffWahl ? [0, 1, 2] : [boat.rig.mainReef ?? 0];
}

export interface ZielStand { ok: boolean; nah: boolean; text: string; kurz: string; erklaerung: string; rechnet?: boolean }

/** Name des Segels, wie das Boot es nennt („Fock 88 %“ → „Fock“) */
export function segelName(r: VppLite | null, role: SailRole): string {
  const label = r?.aero.sails.find((s) => s.geom.role === role)?.geom.label;
  if (label) return label.replace(/\s+\d+\s*%$/, '').replace(/\s*\(.*\)$/, '');
  return ({ main: 'Großsegel', jib: 'Vorsegel', jib2: 'Fock', mizzen: 'Besan', foresail: 'Schonersegel' } as const)[role];
}

/** Anteil anliegender Telltales im unteren und mittleren Drittel (getrimmt wird nach diesen Fäden; oben bricht die
 *  Strömung wegen des Twists bewusst zuerst – das zeigt auch der beste Trimm im Modell) */
export function telltaleAnteil(r: VppLite, role: SailRole): number {
  const s = r.aero.sails.find((x) => x.geom.role === role);
  if (!s || !s.strips.length) return 0;
  const unten = s.strips.slice(0, Math.max(1, Math.round((s.strips.length * 2) / 3)));
  return unten.filter((x) => x.telltale === 'gut').length / unten.length;
}

export function pruefeZiel(z: Ziel, r: VppLite, best: VppLite | null, g: Grenzen): ZielStand {
  switch (z.art) {
    case 'telltales': {
      const p = Math.round(telltaleAnteil(r, z.segel) * 100);
      const n = segelName(r, z.segel);
      return {
        ok: p >= z.anteil * 100, nah: p >= z.anteil * 100 - 20,
        text: `${n}: Fäden unten und in der Mitte strömen – mindestens ${Math.round(z.anteil * 100)} % (jetzt ${p} %)`,
        kurz: `${n}-Fäden ${p} %`,
        erklaerung: 'Telltales (Wollfäden) am Vorliek: Wehen beide Seiten glatt nach achtern, liegt die Strömung an. Oben bricht sie wegen des Twists zuerst – darum zählen die unteren zwei Drittel.',
      };
    }
    case 'fahrt': {
      const erklaerung = 'Verglichen mit dem besten Trimm, den das Modell für genau diese Lage findet (innerhalb der Grenzen des Bootes).';
      if (!best) return { ok: false, nah: false, rechnet: true, text: 'Fahrt: fast so schnell wie möglich – bester Trimm wird berechnet …', kurz: 'Fahrt …', erklaerung };
      const p = Math.round((100 * r.speed) / Math.max(1e-6, best.speed));
      return { ok: p >= z.prozent, nah: p >= z.prozent - 8, text: `Fahrt: fast so schnell wie möglich – mindestens ${z.prozent} % (jetzt ${p} %)`, kurz: `Fahrt ${p} %`, erklaerung };
    }
    case 'vmg': {
      const erklaerung = 'VMG: wie schnell du dem Ziel in Luv näherkommst (Fahrt × cos Windwinkel). Verglichen mit dem besten Kurs und Trimm, den das Modell findet.';
      if (!best) return { ok: false, nah: false, rechnet: true, text: 'VMG: so schnell wie möglich nach Luv – bester Kurs wird berechnet …', kurz: 'VMG …', erklaerung };
      const p = Math.round((100 * Math.abs(r.vmg)) / Math.max(1e-6, Math.abs(best.vmg)));
      return { ok: p >= z.prozent, nah: p >= z.prozent - 8, text: `VMG: so schnell wie möglich nach Luv – mindestens ${z.prozent} % (jetzt ${p} %)`, kurz: `VMG ${p} %`, erklaerung };
    }
    case 'kraengung':
      return {
        ok: r.heel <= g.heel, nah: r.heel <= g.heel + 5,
        text: `Krängung höchstens ${g.heel}° (jetzt ${r.heel.toFixed(0)}°)`, kurz: `Krängung ${r.heel.toFixed(0)}°`,
        erklaerung: `Schräglage des Bootes. Grenze für einen ${g.typ} (Faustregel): darüber wird es langsamer und unruhig.`,
      };
    case 'ruder': {
      const h = r.res?.helm ?? 0;
      return {
        ok: h <= g.helm, nah: h <= g.helm + 3,
        text: `Wenig Ruderdruck: höchstens ${g.helm}° Gegenruder (jetzt ${h.toFixed(1)}°)`, kurz: `Ruder ${h.toFixed(1)}°`,
        erklaerung: 'So weit musst du das Ruder legen, damit das Boot nicht in den Wind dreht (luvgierig). 2–4° sind gut, darüber bremst das Ruder.',
      };
    }
  }
}

export interface Bewertung { sterne: 0 | 1 | 2 | 3; alleOk: boolean; prozent: number }

export function bewerte(a: Aufgabe, r: VppLite, best: VppLite, g: Grenzen, hinweise: number): Bewertung {
  const alleOk = a.ziele.every((z) => pruefeZiel(z, r, best, g).ok);
  const prozent = (100 * mass(a, r)) / Math.max(1e-6, mass(a, best));
  const [s2, s3] = a.sterne ?? [95, 98];
  const roh = !alleOk ? 0 : prozent >= s3 ? 3 : prozent >= s2 ? 2 : 1;
  return { sterne: Math.max(alleOk ? 1 : 0, roh - hinweise) as Bewertung['sterne'], alleOk, prozent };
}

// ---- Fortschritt (gemeinsames Schema der Segelschule: segelschule.fortschritt.<seite>) ------------------------

export interface Eintrag { sterne: 0 | 1 | 2 | 3; versuche: number; zuletzt: string; beste?: number }
export interface Fortschritt { v: 1; aufgaben: Record<string, Eintrag> }
export const FORTSCHRITT_KEY = 'segelschule.fortschritt.segelplan';

export function leseFortschritt(raw: string | null): Fortschritt {
  try {
    const p = JSON.parse(raw ?? '') as Fortschritt;
    if (p && p.v === 1 && typeof p.aufgaben === 'object' && p.aufgaben) return p;
  } catch { /* kaputter Inhalt: neu anfangen */ }
  return { v: 1, aufgaben: {} };
}

export function trageEin(f: Fortschritt, id: string, b: Bewertung, heute: string): Fortschritt {
  const alt = f.aufgaben[id];
  const neu: Eintrag = {
    sterne: Math.max(alt?.sterne ?? 0, b.sterne) as Eintrag['sterne'],
    versuche: (alt?.versuche ?? 0) + 1,
    zuletzt: heute,
    beste: Math.max(alt?.beste ?? 0, Math.round(b.prozent)),
  };
  return { ...f, aufgaben: { ...f.aufgaben, [id]: neu } };
}
