// Aufgaben im Segelplan: Lage laden, selbst trimmen, abgeben, bewertet relativ zum besten Trimm (ADR 0021).
// Rein rechnend (kein DOM), damit `npm test` jede Aufgabe prüfen kann: Start verfehlt das Ziel, Bestwert erreicht es.

import { cloneBoat, findBoat } from '../model/boats';
import { grenzen, type Grenzen } from '../model/grenzen';
import { DEFAULT_TRIMS, SCHOT_MAX } from '../model/rig';
import type { BoatPreset, SailRole, SailTrim, Trims, WindState } from '../model/types';
import { heuristicTrims } from '../physics/vpp';
import type { VppLite } from '../physics/protocol';
import type { SailColorMode } from '../view/rigView';
import type { ViewName } from '../view/scene';

export type Gruppe = 'trimmen' | 'starkwind' | 'kurs' | 'diagnose';
export const GRUPPEN: [Gruppe, string][] = [['trimmen', 'Trimmen'], ['starkwind', 'Starkwind'], ['kurs', 'Kurs wählen'], ['diagnose', 'Was stimmt nicht?']];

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

/** Fehlerbaustein: Abweichung vom besten Trimm. So passt derselbe Fehler zu jedem Boot, auch wenn sich die Physik ändert */
export interface Fehler {
  /** Unterschiede zum besten Trimm (Schot und Twist in Grad, + = offener) */
  trimm?: Partial<Record<SailRole, Partial<SailTrim>>>;
  /** falsches Reff statt des besten */
  reff?: number;
}

export interface Antwort { text: string; /** Begründung nach dem Antippen */ warum: string; richtig?: true }

/** „Was stimmt nicht?“: Regler verdeckt, erst die Ursache wählen, dann beheben */
export interface Diagnose { frage: string; fehler: Fehler; antworten: Antwort[] }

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
  /** Fehlerdiagnose vor dem Trimmen; der erste Hinweis hilft bei der Frage, die beiden anderen beim Beheben */
  diagnose?: Diagnose;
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
  {
    id: 'd-vorsegel',
    titel: 'Kaum Fahrt am Wind',
    gruppe: 'diagnose',
    thema: 'Segeltrimm',
    intro: '12 kn am Wind, der Kurs stimmt. Trotzdem kommt das Boot nicht in Fahrt und liegt fast aufrecht.',
    lage: { boot: 'cruiser2022', wind: { tws: 12, twa: 45 }, ansicht: 'lee', farbe: 'stroemung' },
    diagnose: {
      frage: 'Was bremst das Boot?',
      fehler: { trimm: { jib: { sheet: 8 } } },
      antworten: [
        { text: 'Das Vorsegel ist zu dicht', warum: 'Dann würden die Fäden in Lee abreißen. Hier steigen sie in Luv, und das Vorliek fällt ein.' },
        { text: 'Das Groß ist zu dicht', warum: 'Am Groß strömen die Fäden überwiegend glatt. Vergleiche es mit dem Vorsegel.' },
        { text: 'Das Vorsegel ist zu weit offen', richtig: true, warum: 'Die Luvfäden steigen und das Vorliek killt: Der Wind trifft das Vorsegel zu spitz, es zieht kaum.' },
        { text: 'Das Groß ist zu weit offen', warum: 'Dann würde das Groß am Vorliek einfallen. Es steht aber ruhig.' },
      ],
    },
    ziele: [{ art: 'telltales', segel: 'jib', anteil: 0.8 }, { art: 'fahrt', prozent: 92 }],
    hinweise: [
      'Vergleiche die Fäden an beiden Segeln: Steigen sie in Luv, ist das Segel zu offen. Reißen sie in Lee ab, ist es zu dicht.',
      'Es geht nur um die Vorsegelschot.',
      'Vorsegelschot dichter holen, bis die Luvfäden wieder glatt wehen.',
    ],
    experiment: 'telltales',
    segel: 'jib',
  },
  {
    id: 'd-gross',
    titel: 'Langsam trotz gutem Wind',
    gruppe: 'diagnose',
    thema: 'Segeltrimm',
    intro: 'HR 352 bei 12 kn am Wind. Die Segel stehen voll, nichts schlägt. Trotzdem ist das Boot langsamer, als es sein könnte.',
    lage: { boot: 'hr352', wind: { tws: 12, twa: 45 }, ansicht: 'achtern', farbe: 'stroemung' },
    diagnose: {
      frage: 'Woran liegt es?',
      fehler: { trimm: { main: { sheet: -8, twist: -5 } } },
      antworten: [
        { text: 'Das Vorsegel ist zu weit offen', warum: 'Dann würden die Luvfäden am Vorsegel steigen. Dort strömt es aber fast überall sauber.' },
        { text: 'Das Groß ist zu dicht und oben geschlossen', richtig: true, warum: 'Am Groß reißt die Strömung in Lee ab, oben zuerst. Ein solches Segel bremst, obwohl es voll steht.' },
        { text: 'Das Groß hat zu viel Twist', warum: 'Bei zu viel Twist fällt das Groß oben ein und killt. Hier reißt die Strömung oben in Lee ab: Es ist zu weit geschlossen.' },
        { text: 'Das Vorsegel ist zu dicht', warum: 'Dann würde die Strömung am Vorsegel abreißen. Schau auf das andere Segel.' },
      ],
    },
    ziele: [{ art: 'telltales', segel: 'main', anteil: 0.8 }, { art: 'fahrt', prozent: 92 }],
    hinweise: [
      'Suche das Segel, an dem die Strömung abreißt, und schau, ob das oben oder unten beginnt.',
      'Großschot bzw. Traveller und Twist (Kicker).',
      'Groß fieren und oben öffnen (mehr Twist), bis die Strömung wieder anliegt.',
    ],
    experiment: 'twist',
    segel: 'main',
  },
  {
    id: 'd-reff',
    titel: 'Reffen – ja oder nein?',
    gruppe: 'diagnose',
    thema: 'Starkwind und Reffen',
    intro: 'Der Wind hat auf 22 kn aufgefrischt. Das Boot ist schnell, liegt aber weit auf der Seite und lässt sich kaum noch steuern.',
    lage: { boot: 'cruiser2022', wind: { tws: 22, twa: 50 }, ansicht: 'vorn', farbe: 'stroemung' },
    diagnose: {
      frage: 'Was ist die Ursache?',
      fehler: { reff: 0 },
      antworten: [
        { text: 'Es steht zu viel Segelfläche', richtig: true, warum: 'Die Segel ziehen gut, nur zu stark. Ein Reff bringt das Boot aufrechter, und es bleibt fast genauso schnell.' },
        { text: 'Das Vorsegel ist zu dicht', warum: 'Dann würden seine Fäden in Lee schon unten abreißen, und das Boot wäre langsam.' },
        { text: 'Die Segel sind zu flach getrimmt', warum: 'Flache Segel ziehen weniger und mindern die Krängung. Bei viel Wind ist flach richtig.' },
        { text: 'Der Kurs ist zu hoch am Wind', warum: 'Dann würden die Segel killen, und das Boot würde langsam und richtete sich auf.' },
      ],
    },
    ziele: [{ art: 'kraengung' }, { art: 'ruder' }, { art: 'fahrt', prozent: 90 }],
    reffWahl: true,
    hinweise: [
      'Prüfe zuerst, ob ein Segel falsch steht. Strömt es fast überall gut, ist nicht der Trimm schuld.',
      'Das Reff im Groß.',
      'Reff einbinden. Liegt das Boot danach noch zu weit, ein zweites Reff oder das Groß etwas fieren.',
    ],
    experiment: 'reffen',
    segel: 'main',
  },
  {
    id: 'd-ruder',
    titel: 'Warum zieht das Boot in den Wind?',
    gruppe: 'diagnose',
    thema: 'Starkwind und Reffen',
    intro: 'Vindö 50 bei 20 kn am Wind, ungerefft. Du hältst kräftig gegen, sonst dreht das Boot in den Wind. Das nennt man luvgierig.',
    lage: { boot: 'vindo50', wind: { tws: 20, twa: 50 }, ansicht: 'oben', farbe: 'druck' },
    diagnose: {
      frage: 'Woher kommt der Ruderdruck?',
      fehler: { trimm: { main: { sheet: -8 } } },
      antworten: [
        { text: 'Das Vorsegel ist zu dicht', warum: 'Zug am Vorsegel drückt den Bug nach Lee, also vom Wind weg. Das Boot will aber nach Luv.' },
        { text: 'Der Kurs ist zu hoch am Wind', warum: 'Dann würden die Segel killen, und das Boot würde langsam. Es läuft aber schnell.' },
        { text: 'Das Groß ist zu weit offen', warum: 'Ein offenes Groß hat weniger Druck. Damit ließe der Zug nach Luv nach.' },
        { text: 'Das Groß ist zu dicht', richtig: true, warum: 'Das Groß zieht hinter dem Mast und dreht das Heck nach Lee, den Bug nach Luv. Die starke Krängung verstärkt das.' },
      ],
    },
    ziele: [{ art: 'ruder' }, { art: 'kraengung' }, { art: 'fahrt', prozent: 90 }],
    hinweise: [
      'Überlege, welches Segel vor und welches hinter dem Drehpunkt des Bootes zieht.',
      'Großschot oder Traveller.',
      'Traveller nach Lee oder Großschot fieren, bis der Ruderdruck nachlässt. Das Groß darf dabei vorn leicht einfallen.',
    ],
    experiment: 'reffen',
    segel: 'main',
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

/** Boot, Wind und Trimm der Ausgangslage. Bei Diagnosen noch ohne Fehler: Der kommt mit `mitFehler` in den besten Trimm */
export function lageZustand(a: Aufgabe): { boat: BoatPreset; wind: WindState; trims: Trims } {
  const boat = cloneBoat(findBoat(a.lage.boot)!);
  if (a.lage.reff !== undefined) boat.rig.mainReef = a.lage.reff;
  const wind: WindState = { mode: 'segeln', aws: 14, awa: 30, crew: 160, maxHeel: 25, ...a.lage.wind };
  const trims = heuristicTrims(boat, JSON.parse(JSON.stringify(DEFAULT_TRIMS)), wind);
  for (const [role, t] of Object.entries(a.lage.trimm ?? {}) as [SailRole, Partial<SailTrim>][]) Object.assign(trims[role], t);
  return { boat, wind, trims };
}

/** Fehler in den besten Trimm einbauen (Grenzen wie an den Leinen im Cockpit) */
export function mitFehler(best: { trims: Trims; reff: number }, f: Fehler): { trims: Trims; reff: number } {
  const trims = JSON.parse(JSON.stringify(best.trims)) as Trims;
  const klemme = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  for (const [role, d] of Object.entries(f.trimm ?? {}) as [SailRole, Partial<SailTrim>][]) {
    const t = trims[role], vorn = role === 'jib' || role === 'jib2' || role === 'foresail';
    t.sheet = klemme(t.sheet + (d.sheet ?? 0), -5, vorn ? SCHOT_MAX.vorn : SCHOT_MAX.achtern);
    t.twist = klemme(t.twist + (d.twist ?? 0), 0, 35);
    t.camber = klemme(t.camber + (d.camber ?? 0), 0.03, 0.22);
    t.draft = klemme(t.draft + (d.draft ?? 0), 0.28, 0.6);
  }
  return { trims, reff: f.reff ?? best.reff };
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
  // fehlt bei einer Diagnose das Reff, ist der beste gereffte Trimm das Vorbild (ungerefft mit weit offenem Groß wäre fast gleich schnell)
  if (a.diagnose?.fehler.reff === 0) return [1, 2];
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

/** `abzug`: genutzte Hinweise und falsche Diagnosen, jeder kostet einen Stern */
export function bewerte(a: Aufgabe, r: VppLite, best: VppLite, g: Grenzen, abzug: number): Bewertung {
  const alleOk = a.ziele.every((z) => pruefeZiel(z, r, best, g).ok);
  const prozent = (100 * mass(a, r)) / Math.max(1e-6, mass(a, best));
  const [s2, s3] = a.sterne ?? [95, 98];
  const roh = !alleOk ? 0 : prozent >= s3 ? 3 : prozent >= s2 ? 2 : 1;
  return { sterne: Math.max(alleOk ? 1 : 0, roh - abzug) as Bewertung['sterne'], alleOk, prozent };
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
