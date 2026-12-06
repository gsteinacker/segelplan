import type { BoatPreset, SailRole, SailTrim, Trims, WindState } from '../model/types';
import type { TrimKey, VppLite } from '../physics/protocol';
import type { SailColorMode } from '../view/rigView';
import type { ViewName } from '../view/scene';

export interface AppApi {
  loadBoat(id: string): void;
  boat(): BoatPreset;
  trims(): Trims;
  wind(): WindState;
  setWind(p: Partial<WindState>): void;
  setTrim(role: SailRole, p: Partial<SailTrim>): void;
  setRig(p: Partial<BoatPreset['rig']>): void;
  setHull(p: Partial<BoatPreset['hull']>): void;
  setView(v: ViewName): void;
  setColorMode(m: SailColorMode): void;
  setFlow(on: boolean, height?: number): void;
  refresh(): void;
}

export interface LessonVariant {
  label: string;
  boat?: string;                                  // Preset-ID, sonst aktuelles Boot
  rig?: Partial<BoatPreset['rig']>;
  hull?: Partial<BoatPreset['hull']>;
  wind?: Partial<WindState>;
  trims?: Partial<Record<SailRole, Partial<SailTrim>>>;
  optimize?: boolean | TrimKey[];
}

export interface Lesson {
  id: string;
  title: string;
  tag: string;
  intro: string;
  watch: string[];
  setup: (a: AppApi) => void;
  /** Trimm bewusst so lassen (sonst wird nach dem Einrichten optimal getrimmt) */
  keepTrim?: boolean;
  goal?: { text: string; check: (r: VppLite) => boolean };
  compare?: { title: string; variants: LessonVariant[]; conclusion: string; tunnel?: boolean };
}

const jibGood = (r: VppLite) => {
  const j = r.aero.sails.find((s) => s.geom.role === 'jib');
  return !!j && j.strips.filter((s) => s.telltale === 'gut').length / j.strips.length > 0.7;
};

export const LESSONS: Lesson[] = [
  {
    id: 'telltales',
    title: 'Telltales lesen',
    tag: 'Grundlagen',
    intro: 'Die Wollfäden am Vorliek zeigen, ob die Luft sauber um das Profil strömt. Grün = Luvseite (Steuerbord), Rot = Leeseite. Die Genua ist hier viel zu dicht geholt.',
    watch: ['Rote Fäden (Lee) tanzen und zeigen nach oben → Strömungsabriss', 'Farbmodus „Strömung“: rot = abgelöst (Modell), grün = anliegend', 'Fiere die Genuaschot, bis alle Fäden glatt nach achtern strömen'],
    setup: (a) => {
      a.loadBoat('vindo50');
      a.setWind({ mode: 'segeln', tws: 12, twa: 55 });
      a.setTrim('jib', { sheet: 6, twist: 6, camber: 0.12, draft: 0.42 });
      a.setTrim('main', { sheet: 10, twist: 10 });
      a.setColorMode('stroemung');
      a.setView('lee');
    },
    keepTrim: true,
    goal: { text: 'Ziel: ≥ 70 % der Genua mit anliegender Strömung', check: jibGood },
  },
  {
    id: 'druck',
    title: 'Wo entsteht die Kraft?',
    tag: 'Windkanal',
    intro: 'Im Windkanal steht das Boot still, du stellst den scheinbaren Wind direkt ein. Die Farbe zeigt den Druckunterschied ΔCp zwischen Lee- und Luvseite: rot = hohe Last.',
    watch: ['Die größte Last liegt dicht hinter dem Vorliek – dort entsteht der meiste Auftrieb', 'Der vordere Teil zieht nach vorn (Vortrieb), der hintere Teil eher zur Seite', 'Mehr Profiltiefe → mehr Last am Achterliek → mehr Seitenkraft'],
    setup: (a) => {
      a.loadBoat('vindo50');
      a.setWind({ mode: 'windkanal', aws: 15, awa: 32 });
      a.setColorMode('druck');
      a.setFlow(true);
      a.setView('perspektive');
    },
  },
  {
    id: 'twist',
    title: 'Twist & Windgradient',
    tag: 'Trimm',
    intro: 'Über dem Wasser weht es unten schwächer als oben. Der scheinbare Wind kommt deshalb im Topp raumer. Ein verdrehtes („getwistetes“) Segel folgt dieser Drehung.',
    watch: ['Cyan-Pfeile: scheinbarer Wind in verschiedenen Höhen', 'Ohne Twist reißt oben die Strömung ab oder unten killt es', 'Zu viel Twist: oben verschenkte Kraft'],
    setup: (a) => {
      a.loadBoat('contessa32');
      a.setWind({ mode: 'segeln', tws: 14, twa: 50 });
      a.setColorMode('stroemung');
      a.setView('achtern');
    },
    compare: {
      title: 'Twist 0° / 10° / 22° (Schoten jeweils optimal)',
      variants: [
        { label: 'Twist 0°', trims: { main: { twist: 0 }, jib: { twist: 0 } }, optimize: ['sheet'] },
        { label: 'Twist 10°', trims: { main: { twist: 10 }, jib: { twist: 10 } }, optimize: ['sheet'] },
        { label: 'Twist 22°', trims: { main: { twist: 22 }, jib: { twist: 22 } }, optimize: ['sheet'] },
      ],
      conclusion: 'Ohne Twist steht der Segelkopf zu dicht: der scheinbare Wind kommt oben raumer, der Kopf ist überzogen. Mit Twist folgt das Profil der Winddrehung und lässt sich insgesamt dichter fahren. Bei Starkwind ist Twist zusätzlich das wichtigste Werkzeug gegen Krängung: der Kopf öffnet, Last verschwindet dort, wo der Hebel am größten ist.',
    },
  },
  {
    id: 'kutter',
    title: 'Was bringt eine zweite Fock?',
    tag: 'Rigg',
    intro: 'Kutterrigg: ein zusätzliches Vorsegel am Innenstag. Mehr Fläche – aber es steht im Abwind der Genua. Vergleich am Wind und auf Raumschotkurs.',
    watch: ['Vortrieb vs. Seitenkraft der Kutterfock', 'Krängung und Abdrift steigen am Wind', 'Raumschots arbeitet die zweite Fock frei'],
    setup: (a) => {
      a.loadBoat('vindo50');
      a.setRig({ secondJib: 'kutterstag' });
      a.setWind({ mode: 'segeln', tws: 12, twa: 50 });
      a.setColorMode('druck');
      a.setFlow(true);
      a.setView('oben');
    },
    compare: {
      title: 'Slup vs. Kutter (Trimm jeweils optimiert)',
      variants: [
        { label: 'Slup 50°', rig: { secondJib: 'keine' }, wind: { twa: 50 }, optimize: true },
        { label: 'Kutter 50°', rig: { secondJib: 'kutterstag' }, wind: { twa: 50 }, optimize: true },
        { label: 'Slup 110°', rig: { secondJib: 'keine' }, wind: { twa: 110 }, optimize: true },
        { label: 'Kutter 110°', rig: { secondJib: 'kutterstag' }, wind: { twa: 110 }, optimize: true },
      ],
      conclusion: 'Am Wind bringt die Kutterfock kaum Fahrt, aber Krängung: sie steht im Abwind der Genua und sieht den Wind sehr spitz. Auf Halbwind- und Raumschotkursen arbeitet sie freier und liefert echten Vortrieb. Ihr eigentlicher Vorteil ist Seemannschaft: kleine, tief angeschlagene Starkwindbesegelung.',
    },
  },
  {
    id: 'passat',
    title: 'Passat: zwei Vorsegel ausgebaumt',
    tag: 'Rigg',
    intro: 'Die klassische Barfuß-Route: zwei Vorsegel, eines ausgebaumt nach Luv, Groß geborgen. Kein Patenthalsenrisiko, ruhiges Rollen.',
    watch: ['Platt vor dem Wind arbeiten Segel mit abgelöster Strömung (Modell)', 'Die Kraft zieht weit vorn – das Boot läuft stabil geradeaus', 'Vergleich mit Groß + Genua'],
    setup: (a) => {
      a.loadBoat('hr352');
      a.setRig({ secondJib: 'passat', hidden: ['main'], headsailOverlap: 1.1 });
      a.setWind({ mode: 'segeln', tws: 18, twa: 170 });
      a.setTrim('jib', { sheet: 80 });
      a.setTrim('jib2', { sheet: -80 });
      a.setColorMode('stroemung');
      a.setFlow(true);
      a.setView('perspektive');
    },
    compare: {
      title: 'Platt vor dem Wind, 18 kn',
      variants: [
        { label: 'Groß + Genua', rig: { secondJib: 'keine', hidden: [] }, optimize: true },
        { label: '2 Vorsegel', rig: { secondJib: 'passat', hidden: ['main'] }, optimize: true },
        { label: 'Groß + 2 Vorsegel', rig: { secondJib: 'passat', hidden: [] }, optimize: true },
      ],
      conclusion: 'Zwei ausgebaumte Vorsegel sind ähnlich schnell wie Groß + Genua, aber deutlich gutmütiger: der Segeldruck liegt vorn, das Boot zieht geradeaus, es gibt keinen Baum, der überkommen kann.',
    },
  },
  {
    id: 'propeller',
    title: 'Fester Propeller vs. Drehflügel',
    tag: 'Rumpf',
    intro: 'Unter Segeln bremst der Propeller mit. Ein fester Propeller mit blockierter Welle steht quer im Strom wie eine kleine Platte, Falt- und Drehflügelpropeller legen ihre Flügel in Strömungsrichtung. Am meisten kostet das bei wenig Wind, wenn jedes Newton Vortrieb zählt. (Propellerwiderstand: MODELL nach Schleppversuchen.)',
    watch: ['Unter „Kräfte & Stabilität“: Balken „Propeller“ beim Rumpfwiderstand', 'Fahrt und VMG im Vergleich', 'Im Langkiel-Ausschnitt ist ein fester Propeller teilweise abgeschirmt'],
    setup: (a) => {
      a.loadBoat('fellowship28');
      a.setHull({ prop: 'fest3' });
      a.setWind({ mode: 'segeln', tws: 7, twa: 60 });
      a.setView('unterwasser');
    },
    compare: {
      title: '7 kn Wind, 60° wahrer Wind',
      variants: [
        { label: 'ohne', hull: { prop: 'ohne' }, optimize: true },
        { label: 'Falt', hull: { prop: 'falt' }, optimize: true },
        { label: 'Drehflügel', hull: { prop: 'drehfluegel' }, optimize: true },
        { label: 'Drehfl. 4-flg.', hull: { prop: 'drehfluegel4' }, optimize: true },
        { label: 'fest 2-flg.', hull: { prop: 'fest2' }, optimize: true },
        { label: 'fest 3-flg.', hull: { prop: 'fest3' }, optimize: true },
      ],
      conclusion: 'Ein fester Dreiflügler kostet bei Leichtwind leicht 10 % Fahrt, Falt- und Drehflügelpropeller fast nichts. Bei mehr Wind wächst zwar der Propellerwiderstand, aber der Wellenwiderstand des Rumpfes wächst viel schneller – der Anteil des Propellers sinkt.',
    },
  },
  {
    id: 'tuch',
    title: 'Altes vs. neues Tuch',
    tag: 'Material',
    intro: 'Gealtertes Dacron reckt unter Last: der Bauch wird tiefer und wandert nach achtern, das Achterliek schließt. Bei 20 kn Wind am Wind ist das teuer.',
    watch: ['Profiltiefe wächst mit der Windstärke (Trimmstreifen!)', 'Mehr Krängung bei gleicher Fahrt', 'Höhe gegenüber laminierten Segeln'],
    setup: (a) => {
      a.loadBoat('vindo50');
      a.setRig({ cloth: 'dacron_alt' });
      a.setWind({ mode: 'segeln', tws: 20, twa: 48 });
      a.setColorMode('tuch');
      a.setView('achtern');
    },
    compare: {
      title: '20 kn, 48° wahrer Wind',
      variants: [
        { label: 'Baumwolle', rig: { cloth: 'baumwolle' }, optimize: true },
        { label: 'Dacron alt', rig: { cloth: 'dacron_alt' }, optimize: true },
        { label: 'Dacron neu', rig: { cloth: 'dacron_neu' }, optimize: true },
        { label: 'Laminat', rig: { cloth: 'laminat' }, optimize: true },
      ],
      conclusion: 'Formstabiles Tuch hält das Profil flach, wenn es darauf ankommt: weniger Krängung, mehr Höhe. Bei Leichtwind ist der Unterschied klein – Reck tritt erst unter Last auf.',
    },
  },
  {
    id: 'rollfock',
    title: 'Rollfock gerefft vs. Stagreiter',
    tag: 'Rigg',
    intro: 'Eine halb eingerollte Genua hat zwar weniger Fläche, aber ein bauchiges Profil mit Bauch achtern. Eine echte kleine Fock an Stagreitern ist flach geschnitten.',
    watch: ['Profiltiefe der gerefften Genua', 'Höhe und Krängung bei 24 kn', 'Die eingerollte Tuchwurst am Vorstag erzeugt Widerstand'],
    setup: (a) => {
      a.loadBoat('hr352');
      a.setRig({ handling: 'rollfock', headsailOverlap: 1.35, furl: 0.4 });
      a.setWind({ mode: 'segeln', tws: 24, twa: 50 });
      a.setColorMode('tuch');
      a.setView('vorn');
    },
    compare: {
      title: '24 kn, 50° wahrer Wind',
      variants: [
        { label: 'Genua voll', rig: { handling: 'rollfock', headsailOverlap: 1.35, furl: 0 }, optimize: true },
        { label: 'Genua 40 % gerollt', rig: { handling: 'rollfock', headsailOverlap: 1.35, furl: 0.4 }, optimize: true },
        { label: 'Fock 90 % (Stagreiter)', rig: { handling: 'stagreiter', headsailOverlap: 0.9, furl: 0 }, optimize: true },
      ],
      conclusion: 'Die kleine Stagreiter-Fock ist bei Starkwind meist schneller und höher als die gleich große, gerollte Genua: sie ist flach, der Bauch liegt vorn, und es gibt keine Tuchrolle am Stag.',
    },
  },
  {
    id: 'ketsch',
    title: 'Ketsch oder Slup?',
    tag: 'Rigg',
    intro: 'Bei gleichem Rumpf: die Ketsch verteilt die Fläche auf zwei niedrigere Masten. Weniger Krängungsmoment, aber der Besan steht im Abwind des Großsegels.',
    watch: ['Besan am Wind: kleiner Beitrag, oft killend', 'Raumschots trägt der Besan voll mit', 'Balance: Besan schiebt den Segeldruckpunkt nach achtern'],
    setup: (a) => {
      a.loadBoat('vindo50ketch');
      a.setWind({ mode: 'segeln', tws: 14, twa: 60 });
      a.setColorMode('stroemung');
      a.setFlow(true);
      a.setView('oben');
    },
    compare: {
      title: 'Vindö 50 Slup vs. Ketsch, 14 kn',
      variants: [
        { label: 'Slup 50°', boat: 'vindo50', wind: { twa: 50 }, optimize: true },
        { label: 'Ketsch 50°', boat: 'vindo50ketch', wind: { twa: 50 }, optimize: true },
        { label: 'Slup 130°', boat: 'vindo50', wind: { twa: 130 }, optimize: true },
        { label: 'Ketsch 130°', boat: 'vindo50ketch', wind: { twa: 130 }, optimize: true },
      ],
      conclusion: 'Am Wind ist die Slup effizienter – der Besan arbeitet im verwirbelten Abwind des Groß. Raumschots holt die Ketsch auf. Ihr Plus ist das Handling: kleinere Segel, viele Kombinationen (z. B. „Jib and Jigger“ bei Starkwind).',
    },
  },
  {
    id: 'reffen',
    title: 'Reffen oder flach trimmen?',
    tag: 'Starkwind',
    intro: 'Bei 24 kn ist die volle Besegelung zu viel. Was ist schneller: volles Tuch mit viel Twist, oder ein Reff?',
    watch: ['Krängung über 25° kostet Fahrt', 'Ruderdruck (Luvgierigkeit) steigt stark', 'Stabilitätskurve im Tab „Kräfte“'],
    setup: (a) => {
      a.loadBoat('contessa32');
      a.setWind({ mode: 'segeln', tws: 24, twa: 50 });
      a.setColorMode('stroemung');
      a.setView('vorn');
    },
    compare: {
      title: '24 kn, 50° wahrer Wind',
      variants: [
        { label: 'Volles Tuch', rig: { mainReef: 0, headsailOverlap: 1.5 }, optimize: true },
        { label: '1. Reff', rig: { mainReef: 1, headsailOverlap: 1.5 }, optimize: true },
        { label: '1. Reff + Fock', rig: { mainReef: 1, headsailOverlap: 1.0 }, optimize: true },
        { label: '2. Reff + Fock', rig: { mainReef: 2, headsailOverlap: 1.0 }, optimize: true },
      ],
      conclusion: 'Mit voller Fläche muss man so stark depowern (Groß fieren, bis es killt), dass das Reff bei gleicher Krängung genauso schnell ist – aber mit weniger Abdrift, weniger Seitenkraft und ruhigerem Ruder. Noch mehr Reff kostet etwas Fahrt, schafft aber Reserven für die nächste Bö. Stell die Krängungsgrenze im Wind-Panel höher und vergleiche erneut: dann gewinnt die volle Fläche – zum Preis von Schräglage.',
    },
  },
  {
    id: 'slot',
    title: 'Fock und Groß: wer hilft wem?',
    tag: 'Windkanal',
    intro: 'Der alte „Düseneffekt“ ist ein Mythos: Die Luft im Spalt wird nicht beschleunigt, um das Groß anzutreiben. Tatsächlich hebt das Groß die Fock an (Aufwind am Vorsegel) – und die Fock entlastet das Vorliek des Groß.',
    watch: ['Auftriebsbeiwert CL jedes Segels einzeln und gemeinsam', 'Stromlinien im Schnitt: Luft vor der Fock wird bereits umgelenkt', 'Grün = schneller als die Anströmung, blau = langsamer'],
    setup: (a) => {
      a.loadBoat('contessa32');
      a.setWind({ mode: 'windkanal', aws: 14, awa: 28 });
      a.setColorMode('druck');
      a.setFlow(true, 4.5);
      a.setView('oben');
    },
    compare: {
      tunnel: true,
      title: 'Windkanal: 28° scheinbarer Wind, Schoten jeweils optimal',
      variants: [
        { label: 'nur Groß', rig: { hidden: ['jib'] }, optimize: ['sheet'] },
        { label: 'nur Genua', rig: { hidden: ['main'] }, optimize: ['sheet'] },
        { label: 'beide', rig: { hidden: [] }, optimize: ['sheet'] },
      ],
      conclusion: 'Gemeinsam erreicht die Genua einen deutlich höheren Auftriebsbeiwert als allein – sie steht im Aufwind vor dem Groß. Das Groß verliert dagegen etwas, weil es im Abwind der Genua steht. Zusammen sind sie besser als die Summe: ein mehrteiliges Profil wie beim Flugzeugflügel mit Vorflügel.',
    },
  },
  {
    id: 'mast',
    title: 'Höherer Mast?',
    tag: 'Rigg',
    intro: 'Ein 20 % höheres Rigg: mehr Fläche, mehr Wind oben – aber auch mehr Krängungsmoment.',
    watch: ['Leichtwind: deutlicher Gewinn', 'Starkwind: Krängung frisst den Vorteil', 'Hebelarm des Segeldruckpunkts'],
    setup: (a) => {
      a.loadBoat('vindo50');
      a.setRig({ mastHeightFactor: 1.2 });
      a.setWind({ mode: 'segeln', tws: 7, twa: 60 });
      a.setColorMode('tuch');
      a.setView('seite');
    },
    compare: {
      title: 'Originalrigg vs. +20 % (60° wahrer Wind)',
      variants: [
        { label: 'Original 7 kn', rig: { mastHeightFactor: 1 }, wind: { tws: 7 }, optimize: true },
        { label: '+20 % 7 kn', rig: { mastHeightFactor: 1.2 }, wind: { tws: 7 }, optimize: true },
        { label: 'Original 22 kn', rig: { mastHeightFactor: 1 }, wind: { tws: 22 }, optimize: true },
        { label: '+20 % 22 kn', rig: { mastHeightFactor: 1.2 }, wind: { tws: 22 }, optimize: true },
      ],
      conclusion: 'Bei Leichtwind zählt Fläche – das hohe Rigg ist klar schneller. Bei Starkwind begrenzt die Stabilität: der Gewinn schrumpft oder kehrt sich um.',
    },
  },
  {
    id: 'epochen',
    title: '80 Jahre Yachtbau',
    tag: 'Vergleich',
    intro: 'Folkeboot (1942), Vindö 50 (1974), Contessa 32 (1971) und ein moderner 38-Füßer im gleichen Wind.',
    watch: ['Rumpfgeschwindigkeit wächst mit der Wasserlinie', 'Breite moderne Rümpfe: viel Formstabilität', 'Langkiel: mehr benetzte Fläche, mehr Abdrift'],
    setup: (a) => {
      a.loadBoat('cruiser2022');
      a.setWind({ mode: 'segeln', tws: 12, twa: 50 });
      a.setColorMode('tuch');
      a.setView('perspektive');
    },
    compare: {
      title: '12 kn wahrer Wind, 50°',
      variants: [
        { label: 'Folkeboot', boat: 'folkeboot', optimize: true },
        { label: 'Vindö 50', boat: 'vindo50', optimize: true },
        { label: 'Contessa 32', boat: 'contessa32', optimize: true },
        { label: 'Moderner 38er', boat: 'cruiser2022', optimize: true },
      ],
      conclusion: 'Länge läuft: die längere Wasserlinie verschiebt die Rumpfgeschwindigkeit nach oben. Moderne Rümpfe sind leichter im Verhältnis zur Länge und durch ihre Breite steif – sie tragen mehr Tuch bei weniger Krängung.',
    },
  },
];
