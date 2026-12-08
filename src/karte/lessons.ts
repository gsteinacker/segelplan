// Lektionen zur Kursbeschickung: Erklärung, Beispiel, Übungsaufgaben mit Prüfung je Feld (mit Diagnose typischer
// Fehler und Folgefehlern) und – wo es passt – einer Probefahrt, die den eingegebenen Steuerkurs wirklich fährt.

import { fmtLat, fmtLon, rhumb, s, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from './chart';
import { spriteSvg } from './tools';
import { el } from '../ui/controls';
import {
  ablAt, ablSet, adiff, bwFor, DEVIATION, fmtCourse, fmtEW, fmtNm, fmtSigned, fmtTime, mgkFromMwk, mwFor, norm,
  parseCourse, parseNm, parseSigned, parseTime, variationIn, windName, windSide,
  fmtKn, holdAgainst, overGround, parseKn, type Current,
} from './course';

type V = [number, number];
type Key = 'MgK' | 'Abl' | 'mwK' | 'Mw' | 'rwK' | 'BW' | 'KdW' | 'BS' | 'KueG' | 'FueG' | 'dist' | 'eta';
type Kind = 'course' | 'signed' | 'nm' | 'kn' | 'time';
const ROWS: Record<Key, { short: string; long: string; kind: Kind; ph: string }> = {
  MgK: { short: 'MgK', long: 'Magnetkompasskurs (Steuerkurs)', kind: 'course', ph: '000' },
  Abl: { short: 'Abl', long: 'Ablenkung', kind: 'signed', ph: '±0' },
  mwK: { short: 'mwK', long: 'missweisender Kurs', kind: 'course', ph: '000' },
  Mw: { short: 'Mw', long: 'Missweisung', kind: 'signed', ph: '±0' },
  rwK: { short: 'rwK', long: 'rechtweisender Kurs', kind: 'course', ph: '000' },
  BW: { short: 'BW', long: 'Beschickung für Wind (Abdrift)', kind: 'signed', ph: '±0' },
  KdW: { short: 'KdW', long: 'Kurs durchs Wasser', kind: 'course', ph: '000' },
  BS: { short: 'BS', long: 'Beschickung für Strom', kind: 'signed', ph: '±0' },
  KueG: { short: 'KüG', long: 'Kurs über Grund', kind: 'course', ph: '000' },
  FueG: { short: 'FüG', long: 'Fahrt über Grund', kind: 'kn', ph: '0,0' },
  dist: { short: 'Dist', long: 'Distanz', kind: 'nm', ph: '0,0' },
  eta: { short: 'Ankunft', long: 'voraussichtliche Ankunftszeit', kind: 'time', ph: 'hh:mm' },
};
const SCHEMA: Key[] = ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'];

interface Task {
  a?: V; b?: V;
  text: string[];
  given: Partial<Record<Key, number>>;
  truth: Partial<Record<Key, number>>;
  wind?: { from: number; leeway: number };
  current?: Current;
  fdw?: number; dep?: number;
  /** Kartenkurs (nicht gerundet) für die Probefahrt */
  course?: number; nm?: number;
}
interface Lesson {
  id: string; title: string;
  intro: string[]; rule?: string; example?: string;
  rows: Key[];
  /** von der Karte zum Kompass (down) oder umgekehrt (up) */
  dir: 'down' | 'up';
  /** Werte, die aus der Karte abgenommen werden */
  fromChart?: Key[];
  /** zeichnerisch ermittelte Werte mit Toleranz (Grad) */
  tol?: Partial<Record<Key, number>>;
  /** Reihenfolge der gesuchten Werte, falls abweichend */
  order?: Key[];
  probe?: boolean; dev?: boolean;
  make(c: Ctx): Task;
}
interface Ctx { meta: ChartMeta; year: number; date: string; route(): Route }
interface Route { a: V; b: V; aName: string; bName: string; course: number; nm: number }

/** Tiefgang des Übungsboots (m) */
const DRAFT = 1.9;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Strom, gegen den man noch gut vorhalten kann */
function someCurrent(kueg: number, fdw: number): Current {
  for (;;) {
    const c = { set: rint(0, 71) * 5, rate: pick([0.5, 1, 1, 1.5, 1.5, 2]) };
    const h = holdAgainst(kueg, fdw, c), rel = Math.abs(adiff(c.set, kueg));
    if (h && h.fueg > 2 && rel > 25 && rel < 155) return c;
  }
}
const kn = (v: number) => String(v).replace('.', ',');

/** Wind seitlich zum Kurs (40–130° von vorn, von Bb oder Stb), als Strich der 16-teiligen Rose */
function sideWind(course: number): number {
  for (;;) {
    const w = Math.round(norm(course + pick([-1, 1]) * rnd(40, 130)) / 22.5) * 22.5;
    const rel = Math.abs(adiff(w, course));
    if (rel >= 40 && rel <= 135) return norm(w);
  }
}

const LESSONS: Lesson[] = [
  {
    id: 'kurs', title: 'Kurs und Distanz aus der Karte',
    intro: [
      'Ein Kurs, den du in der Seekarte abnimmst, ist rechtweisend: er bezieht sich auf geographisch Nord, also auf die Meridiane (die senkrechten Gitterlinien). Darum heißt er rechtweisender Kurs (rwK).',
      'So geht es: Mit dem Bleistift an der Dreieckskante eine Linie von A nach B ziehen. Das Kursdreieck mit der langen Kante auf die Linie legen und so verschieben, dass ein Meridian durch den Mittelpunkt der Skala läuft. Wo der Meridian die Gradskala schneidet, steht der Kurs. Kurs nach Osten (Ziel rechts): schwarze Zahl, nach Westen: rote Zahl.',
      'Die Distanz greifst du mit dem Zirkel ab und misst sie an der Breitenskala am Kartenrand – auf der Höhe der Strecke: eine Bogenminute der Breite ist eine Seemeile. Die Längenskala oben und unten ist dafür nicht brauchbar.',
    ],
    rule: 'Kurs dreistellig angeben (047°), Distanz auf 0,1 sm.',
    rows: ['rwK', 'dist'], dir: 'down', fromChart: ['rwK', 'dist'],
    make(c) {
      const r = c.route();
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm,
        text: [`Von A (${r.aName}) nach B (${r.bName}).`, 'Bestimme den rechtweisenden Kurs und die Distanz.'],
        given: {}, truth: { rwK: Math.round(r.course) % 360, dist: r.nm },
      };
    },
  },
  {
    id: 'mw', title: 'Missweisung',
    intro: [
      'Der Magnetkompass zeigt nicht nach geographisch Nord, sondern nach magnetisch Nord. Den Winkel dazwischen nennt man Missweisung (Mw). Sie hängt vom Ort ab und ändert sich langsam von Jahr zu Jahr.',
      'In der Kompassrose der Karte steht die Missweisung mit dem Jahr, für das sie gilt, und der jährlichen Änderung. Für heute rechnest du sie hoch und rundest auf ganze Grad. Der innere Ring der Rose ist um die Missweisung gedreht – er zeigt missweisende Richtungen.',
      'Vorzeichen: östliche Missweisung (E) ist +, westliche (W) ist −.',
    ],
    rule: 'Von der Karte zum Kompass wird abgezogen:  mwK = rwK − Mw',
    example: 'Beispiel: In der Rose steht „3°24′E 2019 (8′E jährlich)“. Bis 2026 sind es 7 Jahre × 8′ = 56′, also 3°24′ + 56′ = 4°20′ E ≈ +4°. Bei rwK 100° ist der mwK = 100° − 4° = 096°.',
    rows: ['mwK', 'Mw', 'rwK'], dir: 'down',
    make(c) {
      const rwK = rint(0, 359), Mw = mwFor(c.meta, c.year);
      return {
        text: [`Rechtweisender Kurs ${fmtCourse(rwK)}, heute ist der ${c.date}.`, 'Welcher missweisende Kurs ergibt sich?'],
        given: { rwK }, truth: { Mw, mwK: norm(rwK - Mw) },
      };
    },
  },
  {
    id: 'abl', title: 'Ablenkung',
    intro: [
      'Auch an Bord wird der Kompass abgelenkt – durch Motor, Kiel, Elektrik, Lautsprecher. Diese Ablenkung (Abl, auch Deviation) ist auf jedem Kurs anders. Sie wird für jedes Boot ermittelt und in einer Ablenkungstabelle festgehalten. Vorzeichen wie bei der Missweisung: E +, W −.',
      'Die Tabelle ist nach dem Magnetkompasskurs (MgK) geordnet – genau den willst du aber erst ausrechnen. Darum: Ablenkung zunächst beim mwK nachsehen, damit den MgK ausrechnen und beim MgK nachprüfen. Steht dort ein anderer Wert, nimm diesen. Nimm jeweils den Eintrag zum nächstgelegenen Kurs.',
    ],
    rule: 'Von der Karte zum Kompass wird abgezogen:  MgK = mwK − Abl',
    example: 'Beispiel: mwK 092°. In der Tabelle steht bei 090°: +4° (E). MgK = 092° − 4° = 088°; bei 090° (dem nächsten Eintrag zu 088°) steht ebenfalls +4° – passt.',
    rows: ['MgK', 'Abl', 'mwK'], dir: 'down', dev: true,
    make() {
      const mwK = rint(0, 359), { mgk, abl } = mgkFromMwk(mwK);
      return {
        text: [`Missweisender Kurs ${fmtCourse(mwK)}.`, 'Welcher Kurs ist am Kompass des Übungsboots zu steuern?'],
        given: { mwK }, truth: { Abl: abl, MgK: mgk },
      };
    },
  },
  {
    id: 'kompass', title: 'Von der Karte zum Steuerkurs',
    intro: [
      'Jetzt alles der Reihe nach: Kurs aus der Karte, Missweisung aus der Kompassrose, Ablenkung aus der Tabelle – bis zum Kurs, den der Rudergänger am Kompass steuert.',
      'Im Rechenschema stehen die Kurse untereinander, die Beschickungen dazwischen. Von unten (Karte) nach oben (Kompass) wird abgezogen, von oben nach unten addiert.',
      'Zum Schluss kannst du eine Probefahrt machen: das Boot steuert deinen MgK, und du siehst, wo es ankommt.',
    ],
    rule: 'Karte → Kompass:  mwK = rwK − Mw,  MgK = mwK − Abl',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'], dir: 'down', fromChart: ['rwK'], probe: true, dev: true,
    make(c) {
      const r = c.route(), rwK = Math.round(r.course) % 360, Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm,
        text: [`Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}. Kein Wind, kein Strom.`, 'Welchen Kurs steuerst du nach dem Kompass?'],
        given: {}, truth: { rwK, Mw, mwK, Abl: abl, MgK: mgk },
      };
    },
  },
  {
    id: 'karte', title: 'Vom Kompass zur Karte',
    intro: [
      'Oft geht es andersherum: Du hast einen Kurs am Kompass gesteuert (oder eine Richtung am Kompass abgelesen) und willst ihn in die Karte zeichnen. Dann wird von oben nach unten addiert.',
      'Die Ablenkung liest du hier direkt beim MgK ab – der ist ja bekannt.',
    ],
    rule: 'Kompass → Karte:  mwK = MgK + Abl,  rwK = mwK + Mw',
    example: 'Beispiel: MgK 200°, nächster Eintrag in der Tabelle 195°: 2° W, also −2°. mwK = 200° − 2° = 198°; mit Mw +4° wird rwK = 202°.',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'], dir: 'up', dev: true,
    make(c) {
      const MgK = rint(0, 359), Abl = ablAt(MgK), Mw = mwFor(c.meta, c.year), mwK = norm(MgK + Abl);
      return {
        text: [`Ihr habt nach Kompass ${fmtCourse(MgK)} gesteuert, heute ist der ${c.date}.`, 'Welchen rechtweisenden Kurs zeichnest du in die Karte?'],
        given: { MgK }, truth: { Abl, mwK, Mw, rwK: norm(mwK + Mw) },
      };
    },
  },
  {
    id: 'wind', title: 'Wind und Abdrift',
    intro: [
      'Wind von der Seite schiebt das Boot ein wenig seitlich weg: es fährt nicht genau dorthin, wohin der Bug zeigt. Der Winkel zwischen der Vorausrichtung (rwK) und dem Weg durchs Wasser (Kurs durchs Wasser, KdW) ist die Abdrift; im Schema heißt sie Beschickung für Wind (BW). Wie groß sie ist, hängt von Boot, Windstärke und Kurs zum Wind ab – meist weiß man es aus Erfahrung.',
      'Vorzeichen: Wind von Backbord schiebt das Boot nach Steuerbord, der KdW wird größer – BW ist +. Wind von Steuerbord: BW ist −.',
      'Ohne Strom ist der KdW die Linie in der Karte. Um sie zu fahren, hältst du gegen den Wind vor: der rwK liegt um die Abdrift weiter zum Wind hin.',
    ],
    rule: 'Karte → Kompass:  rwK = KdW − BW',
    example: 'Beispiel: KdW 090°, Wind aus N, Abdrift 5°. Bei Kurs Ost kommt Nordwind von Backbord, also BW = +5°, und rwK = 090° − 5° = 085° – der Bug zeigt etwas mehr nach Norden, in den Wind.',
    rows: ['rwK', 'BW', 'KdW'], dir: 'down',
    make() {
      const KdW = rint(0, 359), from = sideWind(KdW), leeway = rint(3, 8), BW = bwFor(from, KdW, leeway);
      return {
        wind: { from, leeway },
        text: [`Kurs durchs Wasser ${fmtCourse(KdW)}. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°.`, 'Welchen rechtweisenden Kurs musst du anliegen?'],
        given: { KdW }, truth: { BW, rwK: norm(KdW - BW) },
      };
    },
  },
  {
    id: 'alles', title: 'Alles zusammen: von A nach B',
    intro: [
      'Die ganze Kette mit Wind: Kurs und Distanz aus der Karte, Abdrift beschicken, Missweisung und Ablenkung – bis zum Steuerkurs, dazu die Ankunftszeit aus Distanz und Fahrt.',
      'Danach zeigt die Probefahrt, wohin dein Steuerkurs das Boot wirklich bringt.',
    ],
    rule: 'rwK = KdW − BW,  mwK = rwK − Mw,  MgK = mwK − Abl;  Fahrzeit = Distanz ÷ Fahrt',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'dist', 'eta'], dir: 'down', fromChart: ['KdW', 'dist'], probe: true, dev: true,
    make(c) {
      const r = c.route(), KdW = Math.round(r.course) % 360, from = sideWind(KdW), leeway = rint(3, 7), BW = bwFor(from, KdW, leeway);
      const rwK = norm(KdW - BW), Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      const fdw = pick([4, 4.5, 5, 5.5, 6, 6.5]), dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, wind: { from, leeway }, fdw, dep,
        text: [
          `Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}.`,
          `Abfahrt ${fmtTime(dep)} Uhr, Fahrt durchs Wasser ${String(fdw).replace('.', ',')} kn. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°. Kein Strom.`,
          'Welchen Kurs steuerst du nach dem Kompass, und wann bist du in B?',
        ],
        given: {}, truth: { KdW, dist: r.nm, BW, rwK, Mw, mwK, Abl: abl, MgK: mgk, eta: dep + (r.nm / fdw) * 60 },
      };
    },
  },
  {
    id: 'strom', title: 'Strom: Kurs und Fahrt über Grund',
    intro: [
      'Strom versetzt das Boot über Grund. Anders als der Wind schiebt er nicht das Boot durchs Wasser, sondern das ganze Wasser samt Boot. Darum unterscheidet man Kurs und Fahrt durchs Wasser (KdW, FdW) von Kurs und Fahrt über Grund (KüG, FüG).',
      'Achtung, Richtungsangabe: Strom wird mit der Richtung angegeben, wohin er setzt – „Strom 090°“ setzt nach Osten. Wind dagegen mit der Richtung, woher er kommt.',
      'Konstruktion (Stromdreieck für eine Stunde): Von A den KdW zeichnen, Länge = FdW in sm. An dessen Ende den Strom antragen: Richtung, wohin er setzt, Länge = Stromgeschwindigkeit in sm. Die Linie von A zu diesem Endpunkt ist der KüG, ihre Länge die FüG. Längen greifst du mit dem Zirkel an der Breitenskala ab.',
      'BS ist der Winkel vom KdW zum KüG: versetzt der Strom nach Steuerbord (KüG größer), ist BS +, nach Backbord −.',
    ],
    rule: 'KdW + BS = KüG;  im Stromdreieck gilt 1 kn ≙ 1 sm in einer Stunde',
    example: 'Beispiel: KdW 000°, FdW 5 kn, Strom setzt 090° mit 2 kn → KüG ≈ 022°, FüG ≈ 5,4 kn, BS = +22°.',
    rows: ['KdW', 'BS', 'KueG', 'FueG'], dir: 'up', order: ['KueG', 'FueG', 'BS'], tol: { KueG: 2 }, probe: true,
    make(c) {
      // KdW so gewählt, dass der Weg über Grund im tiefen Wasser bleibt (entlang einer geprüften Strecke)
      const r = c.route(), fdw = pick([4, 4.5, 5, 5.5, 6]);
      const cur = someCurrent(r.course, fdw), KdW = Math.round(holdAgainst(r.course, fdw, cur)!.kdw) % 360;
      const g = overGround(KdW, fdw, cur), KueG = Math.round(g.kueg) % 360;
      return {
        a: r.a, fdw, current: cur, nm: r.nm,
        text: [`Du läufst von A (${r.aName}) mit KdW ${fmtCourse(KdW)} und FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Kein Wind.`,
          'Welchen Kurs und welche Fahrt über Grund machst du?'],
        given: { KdW }, truth: { KueG, FueG: g.fueg, BS: adiff(KueG, KdW) },
      };
    },
  },
  {
    id: 'vorhalten', title: 'Gegen den Strom vorhalten',
    intro: [
      'Meist ist es umgekehrt: Du willst von A nach B – der KüG ist die Linie in der Karte – und suchst den Kurs durchs Wasser, mit dem dich der Strom auf der Linie hält.',
      'Konstruktion: Kurslinie A–B zeichnen. Von A den Strom für eine Stunde antragen (Richtung, wohin er setzt, Länge = Stromgeschwindigkeit in sm). Den Zirkel auf die FdW (in sm) öffnen, in das Ende des Stromvektors einstechen und die Kurslinie schneiden. Die Richtung vom Stromende zum Schnittpunkt ist der KdW, die Strecke von A bis zum Schnittpunkt die FüG.',
      'Das Boot hält dabei gegen den Strom vor: BS = KüG − KdW. Die Fahrzeit rechnest du mit der Fahrt über Grund.',
    ],
    rule: 'KdW = KüG − BS;  Fahrzeit = Distanz ÷ FüG',
    example: 'Beispiel: A→B 000°, FdW 5 kn, Strom setzt 090° mit 2 kn → KdW ≈ 336°, BS = +24°, FüG ≈ 4,6 kn.',
    rows: ['KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'], dir: 'down', fromChart: ['KueG', 'dist'], tol: { KdW: 2 },
    order: ['KueG', 'dist', 'KdW', 'BS', 'FueG', 'eta'], probe: true,
    make(c) {
      const r = c.route(), KueG = Math.round(r.course) % 360, fdw = pick([4, 4.5, 5, 5.5, 6]);
      const cur = someCurrent(KueG, fdw), h = holdAgainst(KueG, fdw, cur)!, KdW = Math.round(h.kdw) % 360;
      const dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, fdw, dep, current: cur,
        text: [`Von A (${r.aName}) nach B (${r.bName}). Abfahrt ${fmtTime(dep)} Uhr, FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Kein Wind.`,
          'Welchen Kurs durchs Wasser musst du steuern, und wann bist du in B?'],
        given: {}, truth: { KueG, dist: r.nm, KdW, BS: adiff(KueG, KdW), FueG: h.fueg, eta: dep + (r.nm / h.fueg) * 60 },
      };
    },
  },
  {
    id: 'stromalles', title: 'Alles zusammen: Wind und Strom',
    intro: [
      'Die ganze Kette: Kurslinie und Distanz aus der Karte, mit dem Stromdreieck den KdW, dann Abdrift, Missweisung und Ablenkung bis zum Steuerkurs. Die Ankunftszeit ergibt sich aus der Fahrt über Grund.',
      'Reihenfolge beachten: erst der Strom (er bestimmt, welchen KdW du brauchst), dann der Wind (er bestimmt, wohin der Bug zeigen muss, damit das Boot diesen KdW durchs Wasser läuft).',
    ],
    rule: 'KdW = KüG − BS,  rwK = KdW − BW,  mwK = rwK − Mw,  MgK = mwK − Abl',
    rows: ['MgK', 'Abl', 'mwK', 'Mw', 'rwK', 'BW', 'KdW', 'BS', 'KueG', 'FueG', 'dist', 'eta'], dir: 'down', fromChart: ['KueG', 'dist'], tol: { KdW: 2 },
    probe: true, dev: true,
    make(c) {
      const r = c.route(), KueG = Math.round(r.course) % 360, fdw = pick([4.5, 5, 5.5, 6]);
      const cur = someCurrent(KueG, fdw), h = holdAgainst(KueG, fdw, cur)!, KdW = Math.round(h.kdw) % 360;
      const from = sideWind(KdW), leeway = rint(3, 7), BW = bwFor(from, KdW, leeway);
      const rwK = norm(KdW - BW), Mw = mwFor(c.meta, c.year), mwK = norm(rwK - Mw), { mgk, abl } = mgkFromMwk(mwK);
      const dep = rint(8 * 12, 15 * 12) * 5;
      return {
        a: r.a, b: r.b, course: r.course, nm: r.nm, fdw, dep, current: cur, wind: { from, leeway },
        text: [`Von A (${r.aName}) nach B (${r.bName}), heute ist der ${c.date}.`,
          `Abfahrt ${fmtTime(dep)} Uhr, FdW ${kn(fdw)} kn. Der Strom setzt ${fmtCourse(cur.set)} mit ${kn(cur.rate)} kn. Wind aus ${windName(from)}, Abdrift erfahrungsgemäß ${leeway}°.`,
          'Welchen Kurs steuerst du nach dem Kompass, und wann bist du in B?'],
        given: {}, truth: { KueG, dist: r.nm, KdW, BS: adiff(KueG, KdW), FueG: h.fueg, BW, rwK, Mw, mwK, Abl: abl, MgK: mgk, eta: dep + (r.nm / h.fueg) * 60 },
      };
    },
  },
];

// ── Prüfen ─────────────────────────────────────────────────────────────
type State = 'ok' | 'follow' | 'wrong' | 'empty';
interface Res { state: State; msg?: string }

function check(L: Lesson, T: Task, raw: Partial<Record<Key, string>>, meta: ChartMeta, year: number): Partial<Record<Key, Res>> {
  const out: Partial<Record<Key, Res>> = {};
  const val: Partial<Record<Key, number>> = {};
  const B = (k: Key) => T.given[k] ?? val[k] ?? T.truth[k]!;      // Grundlage: eigene Werte, sonst die richtigen
  const R = (k: Key) => T.given[k] ?? T.truth[k]!;                 // richtige Grundlage
  const order = workOrder(L);
  const chart = new Set([...(L.fromChart ?? []), ...(Object.keys(L.tol ?? {}) as Key[])]);

  /** abgeleiteter Kurs: richtig zur eigenen Grundlage? sonst typische Verwechslung erkennen */
  const derived = (k: Key, v: number, f: (b: (k: Key) => number) => number, alt: (b: (k: Key) => number) => number, altMsg: string): Res => {
    if (adiff(v, f(B)) === 0) return adiff(f(B), f(R)) === 0 ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig gerechnet – der Fehler liegt weiter vorn (richtig wäre ${fmtCourse(f(R))})` };
    if (adiff(v, alt(B)) === 0) return { state: 'wrong', msg: altMsg };
    return { state: 'wrong', msg: `nachrechnen – mit deinen Werten ergibt sich ${fmtCourse(f(B))}` };
  };
  const signedIn = (k: Key): number | Res => {
    const p = parseSigned(raw[k] ?? '');
    if (!p) return { state: 'wrong', msg: 'nicht lesbar – z. B. „+4“, „−3“ oder „4 E“, „3 W“' };
    if (p.noSign) return { state: 'wrong', msg: 'mit Vorzeichen angeben: + (Ost, E) oder − (West, W)' };
    if (!Number.isInteger(p.v)) return { state: 'wrong', msg: 'auf ganze Grad runden' };
    return p.v;
  };

  for (const k of order) {
    if (!L.rows.includes(k) || T.given[k] !== undefined) continue;
    const text = (raw[k] ?? '').trim();
    if (!text) { out[k] = { state: 'empty' }; continue; }
    const kind = ROWS[k].kind;
    let res: Res;
    if (kind === 'course') {
      const v = parseCourse(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Kurs dreistellig in Grad angeben, z. B. 047' }; continue; }
      val[k] = Math.round(v) % 360;
      const v0 = val[k]!;
      if (chart.has(k)) {
        const d = Math.abs(adiff(v0, T.truth[k]!)), tol = L.tol?.[k] ?? 1;
        res = d <= tol ? { state: 'ok' }
          : Math.abs(d - 180) <= 2 ? { state: 'wrong', msg: '180° daneben: Richtung beachten! Kurs nach Osten (Ziel rechts der Linie zum Meridian) – schwarze Zahl, nach Westen – rote Zahl.' }
          : { state: 'wrong', msg: L.tol?.[k] ? `${d}° daneben – Stromdreieck nachzeichnen: Strom zeigt, wohin er setzt; Längen für eine Stunde in sm` : `${d}° daneben – Kante genau an die Linie, Mittelpunkt der Skala auf einen Meridian` };
      } else if (k === 'rwK' && L.dir === 'down') {
        res = derived(k, v0, (b) => b('KdW') - b('BW'), (b) => b('KdW') + b('BW'), 'BW andersherum verrechnet: vom KdW zum rwK wird abgezogen – rwK = KdW − BW. Der Bug zeigt in den Wind.');
      } else if (k === 'rwK') {
        res = derived(k, v0, (b) => b('mwK') + b('Mw'), (b) => b('mwK') - b('Mw'), 'Mw abgezogen statt addiert: vom Kompass zur Karte – rwK = mwK + Mw.');
      } else if (k === 'mwK' && L.dir === 'down') {
        res = derived(k, v0, (b) => b('rwK') - b('Mw'), (b) => b('rwK') + b('Mw'), 'Mw addiert statt abgezogen: von der Karte zum Kompass – mwK = rwK − Mw.');
      } else if (k === 'mwK') {
        res = derived(k, v0, (b) => b('MgK') + b('Abl'), (b) => b('MgK') - b('Abl'), 'Abl abgezogen statt addiert: vom Kompass zur Karte – mwK = MgK + Abl.');
      } else if (k === 'MgK') {
        res = derived(k, v0, (b) => b('mwK') - b('Abl'), (b) => b('mwK') + b('Abl'), 'Abl addiert statt abgezogen: von der Karte zum Kompass – MgK = mwK − Abl.');
      } else res = { state: 'wrong' };
    } else if (kind === 'signed') {
      const p = signedIn(k);
      if (typeof p !== 'number') { out[k] = p; continue; }
      val[k] = p;
      if (k === 'Mw') {
        const t = T.truth.Mw!, base = Math.round(meta.variation);
        res = p === t ? { state: 'ok' }
          : p === -t ? { state: 'wrong', msg: `Vorzeichen: die Missweisung ist östlich (E) – also ${fmtSigned(t)}` }
          : p === base ? { state: 'wrong', msg: `Das ist die Missweisung von ${meta.variationYear}. Auf ${year} hochrechnen: ${year - meta.variationYear} Jahre × jährliche Änderung.` }
          : { state: 'wrong', msg: 'Missweisung und jährliche Änderung stehen in der Kompassrose der Karte' };
      } else if (k === 'Abl') {
        const at = L.dir === 'up' ? [B('MgK')] : [B('mwK'), mgkFromMwk(B('mwK')).mgk, ...(val.MgK !== undefined ? [val.MgK] : [])];
        const ok = new Set(at.flatMap((c) => ablSet(c)));
        const okR = new Set((L.dir === 'up' ? [R('MgK')] : [R('mwK'), mgkFromMwk(R('mwK')).mgk]).flatMap((c) => ablSet(c)));
        const near = (c: number) => fmtCourse(Math.round(norm(c) / 15) * 15);
        res = ok.has(p) ? (okR.has(p) ? { state: 'ok' } : { state: 'follow', msg: 'folgerichtig nachgesehen – der Fehler liegt weiter vorn' })
          : ok.has(-p) ? { state: 'wrong', msg: 'Vorzeichen: E ist +, W ist −' }
          : { state: 'wrong', msg: `in der Ablenkungstabelle beim nächsten Eintrag nachsehen (${near(L.dir === 'up' ? B('MgK') : B('mwK'))})` };
      } else if (k === 'BS') {
        const f = (b: (k: Key) => number) => adiff(b('KueG'), b('KdW'));
        res = p === f(B) ? (f(B) === f(R) ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – mit den richtigen Kursen ${fmtSigned(f(R))}` })
          : p === -f(B) ? { state: 'wrong', msg: 'Vorzeichen: BS = KüG − KdW. Liegt der KüG rechts vom KdW (Strom versetzt nach Steuerbord), ist BS +.' }
          : { state: 'wrong', msg: `BS ist der Winkel vom KdW zum KüG – mit deinen Kursen ${fmtSigned(f(B))}` };
      } else if (k === 'BW') {
        const t = T.truth.BW!, side = windSide(T.wind!.from, T.given.KdW ?? T.truth.KdW!);
        res = p === t ? { state: 'ok' }
          : p === -t ? { state: 'wrong', msg: `Vorzeichen: der Wind kommt von ${side} und schiebt das Boot nach ${side === 'Backbord' ? 'Steuerbord' : 'Backbord'} – BW ist ${t > 0 ? '+' : '−'}.` }
          : { state: 'wrong', msg: `Die Abdrift ist ${T.wind!.leeway}° – es fehlt nur noch das Vorzeichen (Wind von Backbord: +, von Steuerbord: −)` };
      } else res = { state: 'wrong' };
    } else if (kind === 'nm') {
      const v = parseNm(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Distanz in sm, z. B. 3,4' }; continue; }
      val[k] = v;
      const d = v - T.truth.dist!;
      res = Math.abs(d) <= 0.15 ? { state: 'ok' } : { state: 'wrong', msg: `${Math.abs(d).toFixed(1).replace('.', ',')} sm ${d > 0 ? 'zu viel' : 'zu wenig'} – an der Breitenskala auf Höhe der Strecke abgreifen (1′ = 1 sm)` };
    } else if (kind === 'kn') {
      const v = parseKn(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Fahrt in kn, z. B. 4,6' }; continue; }
      val[k] = v;
      const d = v - T.truth[k]!;
      res = Math.abs(d) <= 0.2 ? { state: 'ok' } : { state: 'wrong', msg: `${Math.abs(d).toFixed(1).replace('.', ',')} kn ${d > 0 ? 'zu viel' : 'zu wenig'} – FüG ist die Länge der KüG-Seite im Stromdreieck (eine Stunde)` };
    } else {
      const v = parseTime(text);
      if (v === null) { out[k] = { state: 'wrong', msg: 'Uhrzeit als hh:mm' }; continue; }
      const speed = (b: (k: Key) => number) => (L.rows.includes('FueG') ? b('FueG') : T.fdw!);
      const f = (b: (k: Key) => number) => T.dep! + (b('dist') / speed(b)) * 60;
      const d = Math.abs(adiff(v / 4, f(B) / 4)) * 4; // Minuten, über Mitternacht hinweg
      res = d <= 2 ? (Math.abs(f(B) - f(R)) <= 2 ? { state: 'ok' } : { state: 'follow', msg: `folgerichtig – mit der richtigen Distanz ${fmtTime(f(R))}` })
        : { state: 'wrong', msg: `Fahrzeit = Distanz ÷ ${L.rows.includes('FueG') ? 'Fahrt über Grund' : 'Fahrt'}; mit deinen Werten ${Math.round((B('dist') / speed(B)) * 60)} min, Ankunft ${fmtTime(f(B))}` };
    }
    out[k] = res;
  }
  return out;
}

/** Grad und Minuten mit E/W, z. B. 3°24′ E */
const dm = (v: number) => { const a = Math.abs(v), d = Math.floor(a), m = Math.round((a - d) * 60); return `${d}°${String(m).padStart(2, '0')}′ ${v >= 0 ? 'E' : 'W'}`; };

/** Reihenfolge, in der man die Werte ermittelt */
function workOrder(L: Lesson): Key[] {
  if (L.order) return L.order;
  return L.dir === 'down' ? ['KueG', 'dist', 'KdW', 'BS', 'FueG', 'BW', 'rwK', 'Mw', 'mwK', 'Abl', 'MgK', 'eta'] : ['MgK', 'Abl', 'mwK', 'Mw', 'rwK'];
}

function fmtValue(k: Key, v: number): string {
  const kind = ROWS[k].kind;
  return kind === 'course' ? fmtCourse(v) : kind === 'signed' ? `${fmtSigned(v)}${v && (k === 'Mw' || k === 'Abl') ? ` (${fmtEW(v).split(' ')[1]})` : ''}` : kind === 'nm' ? fmtNm(v) : kind === 'kn' ? fmtKn(v) : `${fmtTime(v)} Uhr`;
}

// ── Seezeichen als Start und Ziel ──────────────────────────────────────
const CARD: Record<string, string> = { north: 'Nord', east: 'Ost', south: 'Süd', west: 'West' };
function markName(m: Mark): string | null {
  const kind = m.type === 'buoy_lateral' ? (m.cat === 'port' ? 'rote Backbordtonne' : m.cat === 'starboard' ? 'grüne Steuerbordtonne' : null)
    : m.type === 'buoy_cardinal' ? (CARD[m.cat ?? ''] ? `${CARD[m.cat!]}-Kardinaltonne` : null)
    : m.type === 'buoy_safe_water' ? 'Ansteuerungstonne'
    : m.type === 'buoy_isolated_danger' ? 'Einzelgefahrentonne'
    : m.type === 'buoy_special_purpose' ? 'gelbe Sondertonne' : null;
  if (!kind) return null;
  return `${kind}${m.name ? ` „${m.name}“` : ''} auf ${fmtLat(m.lat)}, ${fmtLon(m.lon)}`;
}

// ── Oberfläche ─────────────────────────────────────────────────────────
export interface LessonHost {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  sheet: { x0: number; y0: number; w: number; h: number };
  focus(pts: V[]): void;
  onClose(): void;
  openBook(id: string): void;
}

export class Lessons {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  private L = LESSONS[0];
  private T: Task | null = null;
  private inputs = new Map<Key, HTMLInputElement>();
  private notes = new Map<Key, HTMLElement>();
  private body: HTMLElement;
  private intro = el('details', { class: 'l-intro' });
  private solution = el('div', { class: 'l-solution' });
  private progress: Record<string, number>;
  private pairs: { a: Mark; b: Mark }[] | null = null;
  private ctx: Ctx;
  private lessonSel: HTMLSelectElement;
  private summary: HTMLElement;
  private probeBtn: HTMLButtonElement;
  private devBtn: HTMLButtonElement;
  private probing = 0;

  constructor(private h: LessonHost) {
    this.layer = spriteSvg('task', h.sheet.x0, h.sheet.y0, h.sheet.w, h.sheet.h);
    this.progress = JSON.parse(localStorage.getItem('karte.lektionen') ?? '{}');
    const now = new Date();
    this.ctx = {
      meta: h.meta, year: now.getFullYear(),
      date: now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }),
      route: () => this.route(),
    };
    this.lessonSel = el('select', { class: 'l-select', title: 'Lektion wählen' });
    this.lessonSel.addEventListener('change', () => this.open(LESSONS.find((l) => l.id === this.lessonSel.value)!));
    const close = el('button', { type: 'button', class: 'm-close', title: 'Aufgaben schließen (U)' }, '×');
    close.addEventListener('click', () => h.onClose());
    this.body = el('div', { class: 'l-body' });
    this.summary = el('div', { class: 'l-summary' });
    const btn = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; };
    this.probeBtn = btn('⛵ Probefahrt', 'chip', () => void this.probe(), 'Das Boot steuert deinen MgK – wo kommt es an?');
    this.devBtn = btn('📚 Ablenkungstabelle', 'chip', () => h.openBook('abl'), 'aus dem Bücherschapp holen');
    this.panel = el('div', { class: 'panel lesson-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Kursbeschickung'), close),
      this.lessonSel, this.body, this.summary,
      el('div', { class: 'm-row l-actions' },
        btn('Prüfen', 'chip primary', () => this.check(), 'Enter'),
        btn('Lösung', 'chip', () => this.solve()),
        btn('Wiederholen', 'chip', () => this.retry(), 'Dieselbe Aufgabe noch einmal, Felder leer'),
        btn('Neue Aufgabe', 'chip', () => this.next()),
        this.probeBtn, this.devBtn),
      this.solution, this.intro);
    this.panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); this.check(); } });
    this.fillSelect();
  }

  /** beim ersten Öffnen mit der ersten noch nicht gelösten Lektion beginnen */
  start() {
    if (this.T) { this.drawTask(); return; }
    const i = LESSONS.findIndex((l) => !this.progress[l.id]);
    this.open(LESSONS[i < 0 ? 0 : i]);
  }
  hide() { this.layer.replaceChildren(); }

  private fillSelect() {
    this.lessonSel.replaceChildren(...LESSONS.map((l, i) => {
      const n = this.progress[l.id] ?? 0;
      const o = el('option', { value: l.id }, `${i + 1} · ${l.title}${n ? `  ✓${n > 1 ? ` ${n}` : ''}` : ''}`);
      if (l === this.L) o.selected = true;
      return o;
    }));
  }

  private open(L: Lesson) {
    this.L = L;
    this.fillSelect();
    this.intro.replaceChildren(...[el('summary', {}, `Grundlagen: ${L.title}`),
      ...L.intro.map((p) => el('p', {}, p)),
      L.rule ? el('p', { class: 'l-rule' }, L.rule) : null,
      L.example ? el('p', { class: 'l-example' }, L.example) : null].filter((x): x is HTMLElement => !!x));
    this.intro.open = false;
    this.body.replaceChildren(el('div', { class: 'l-task' }));
    this.devBtn.hidden = !L.dev;
    this.next();
  }

  private next() {
    this.T = this.L.make(this.ctx);
    this.renderTask();
  }
  /** dieselbe Aufgabe noch einmal, Felder leer */
  private retry() { if (this.T) this.renderTask(); }

  private renderTask() {
    if (!this.T) return;
    this.probing++;
    const task = this.body.querySelector('.l-task')!;
    this.inputs.clear(); this.notes.clear();
    // gesucht: nur die gesuchten Werte, in der Reihenfolge, in der man sie ermittelt – kein Schema, keine Rechenrichtung
    const asked = workOrder(this.L).filter((k) => this.L.rows.includes(k) && this.T!.given[k] === undefined);
    const table = el('div', { class: 'l-schema' }, el('div', { class: 'l-head' }, 'Gesucht'));
    for (const k of asked) {
      const R = ROWS[k];
      const i = el('input', { type: 'text', inputmode: R.kind === 'signed' ? 'text' : 'decimal', placeholder: R.ph, autocomplete: 'off', spellcheck: 'false' });
      this.inputs.set(k, i);
      const note = el('div', { class: 'l-note' });
      this.notes.set(k, note);
      table.append(el('div', { class: 'l-row' },
        el('span', { class: 'l-long' }, `${R.long[0].toUpperCase()}${R.long.slice(1)}`),
        el('b', { class: 'l-key' }, R.short),
        i), note);
    }
    task.replaceChildren(el('div', { class: 'l-given-text' }, ...this.T.text.map((p) => el('p', {}, p))), table);
    this.solution.replaceChildren();
    this.intro.open = false;
    this.summary.textContent = '';
    this.summary.className = 'l-summary';
    this.probeBtn.hidden = !this.L.probe;
    this.drawTask();
    if (this.T.a) this.h.focus(this.T.b ? [this.T.a, this.T.b]
      : [this.T.a, ...[0, 90, 180, 270].map((d) => { const v = this.mmVec(d, (this.T!.fdw ?? 5) + 1, this.T!.a!); return [this.T!.a![0] + v[0], this.T!.a![1] + v[1]] as V; })]);
    this.inputs.values().next().value?.focus({ preventScroll: true });
  }

  private check() {
    if (!this.T) return;
    const raw: Partial<Record<Key, string>> = {};
    for (const [k, i] of this.inputs) raw[k] = i.value;
    const res = check(this.L, this.T, raw, this.h.meta, this.ctx.year);
    let all = true, any = false;
    for (const [k, i] of this.inputs) {
      const r = res[k] ?? { state: 'empty' as State };
      i.dataset.state = r.state;
      const n = this.notes.get(k)!;
      n.textContent = r.msg ?? '';
      n.dataset.state = r.state;
      if (r.state !== 'ok') all = false;
      if (r.state !== 'empty') any = true;
    }
    if (all) {
      this.progress[this.L.id] = (this.progress[this.L.id] ?? 0) + 1;
      localStorage.setItem('karte.lektionen', JSON.stringify(this.progress));
      this.fillSelect();
      this.summary.textContent = this.L.probe ? 'Alles richtig! Jetzt die Probefahrt – oder eine neue Aufgabe.' : 'Alles richtig!';
      this.summary.className = 'l-summary ok';
    } else if (any) {
      this.summary.textContent = 'Noch nicht ganz – die markierten Felder ansehen.';
      this.summary.className = 'l-summary';
    }
  }

  /** Lösung auf Anforderung: Rechenschema mit allen Werten, Rechenweg Schritt für Schritt, Merkregel */
  private solve() {
    const T = this.T;
    if (!T) return;
    const L = this.L;
    const schema = el('div', { class: 'l-sol-schema' });
    const keys = SCHEMA.filter((k) => L.rows.includes(k) && !['dist', 'eta', 'FueG'].includes(k));
    if (T.current && T.a) this.drawTriangle();
    keys.forEach((k, i) => {
      const v = T.given[k] ?? T.truth[k]!;
      schema.append(el('div', { class: `l-sol-row${T.given[k] !== undefined ? ' given' : ''}` },
        el('span', { class: 'l-op' }, i > 0 && ['Abl', 'Mw', 'BW', 'BS'].includes(k) ? '+' : i > 0 ? '=' : ''),
        el('b', {}, ROWS[k].short), el('span', { class: 'l-sol-v' }, fmtValue(k, v)),
        el('span', { class: 'l-sol-tag' }, T.given[k] !== undefined ? 'gegeben' : '')));
    });
    const dir = keys.length > 1 ? el('p', { class: 'l-sol-dir' }, L.dir === 'down'
      ? '↑ Von der Karte (unten) zum Kompass (oben) wird gerechnet: die Beschickungen werden abgezogen.'
      : '↓ Vom Kompass (oben) zur Karte (unten) wird gerechnet: die Beschickungen werden addiert.') : null;
    const steps = el('ol', { class: 'l-steps' }, ...workOrder(L).filter((k) => L.rows.includes(k) && T.given[k] === undefined)
      .map((k) => el('li', {}, el('b', {}, `${ROWS[k].short} = ${fmtValue(k, T.truth[k]!)}`), ` – ${this.explain(k)}`)));
    const more = el('button', { type: 'button', class: 'linkish' }, 'Grundlagen dazu lesen');
    more.addEventListener('click', () => { this.intro.open = true; this.scrollPanelTo(this.intro); });
    this.solution.replaceChildren(...[el('div', { class: 'l-head' }, 'Lösung'),
      keys.length > 1 ? schema : null, dir, steps,
      L.rule ? el('p', { class: 'l-rule' }, L.rule) : null, more].filter((x) => x !== null) as HTMLElement[]);
    this.scrollPanelTo(this.solution);
  }
  /** nur im Aufgabenfeld rollen – scrollIntoView würde auch die Karte verschieben */
  private scrollPanelTo(target: HTMLElement) {
    const P = this.panel, top = target.getBoundingClientRect().top - P.getBoundingClientRect().top + P.scrollTop - 8;
    P.scrollTo({ top, behavior: 'smooth' });
  }

  private explain(k: Key): string {
    const T = this.T!, t = T.truth, g = (x: Key) => T.given[x] ?? t[x]!;
    const m = this.h.meta;
    switch (k) {
      case 'rwK': return this.L.fromChart?.includes('rwK') ? 'aus der Karte abgenommen' : this.L.dir === 'up' ? `${fmtCourse(g('mwK'))} ${fmtSigned(g('Mw'))} = ${fmtCourse(t.rwK!)}` : `${fmtCourse(g('KdW'))} − (${fmtSigned(g('BW'))}) = ${fmtCourse(t.rwK!)}`;
      case 'KdW': return T.current ? 'Stromdreieck: Strom von A für eine Stunde antragen, Zirkel mit FdW ins Stromende, Kurslinie schneiden – die Richtung vom Stromende zum Schnittpunkt' : 'aus der Karte abgenommen (ohne Strom = Kurslinie)';
      case 'KueG': return this.L.fromChart?.includes('KueG') ? 'Kurslinie A–B aus der Karte' : 'Stromdreieck: KdW mit FdW, daran der Strom – die Richtung von A zum Endpunkt';
      case 'BS': return `${fmtCourse(g('KueG'))} − ${fmtCourse(g('KdW'))} = ${fmtSigned(t.BS!)}`;
      case 'FueG': return 'Länge der KüG-Seite im Stromdreieck (eine Stunde) in sm';
      case 'dist': return 'mit dem Zirkel an der Breitenskala abgegriffen';
      case 'Mw': { const y = this.ctx.year - m.variationYear, v = variationIn(m, this.ctx.year); return `${m.variationYear}: ${dm(m.variation)}, + ${y} × ${Math.round(m.annualChange * 60)}′ = ${dm(v)} → ${fmtSigned(t.Mw!)}`; }
      case 'mwK': return this.L.dir === 'up' ? `${fmtCourse(g('MgK'))} ${fmtSigned(g('Abl'))} = ${fmtCourse(t.mwK!)}` : `${fmtCourse(g('rwK'))} − (${fmtSigned(g('Mw'))}) = ${fmtCourse(t.mwK!)}`;
      case 'Abl': return `Tabelle bei ${fmtCourse(Math.round(norm(this.L.dir === 'up' ? g('MgK') : t.MgK!) / 15) * 15)}`;
      case 'MgK': return `${fmtCourse(g('mwK'))} − (${fmtSigned(g('Abl'))}) = ${fmtCourse(t.MgK!)}`;
      case 'BW': return `Wind von ${windSide(T.wind!.from, g('KdW'))} → ${fmtSigned(t.BW!)}`;
      case 'eta': { const v = t.FueG ?? T.fdw!; return `${fmtNm(t.dist!)} ÷ ${fmtKn(v)} = ${Math.round((t.dist! / v) * 60)} min`; }
    }
  }

  // ── Karte: Start, Ziel, Probefahrt ──
  private drawTask(extra: SVGElement[] = []) {
    this.layer.replaceChildren();
    const T = this.T;
    if (!T?.a) return;
    for (const [p, label] of ([[T.a, 'A'], [T.b, 'B']] as const).filter(([q]) => q)) {
      if (!p) continue;
      this.layer.append(
        s('circle', { cx: p[0], cy: p[1], r: 3.2, fill: 'none', stroke: '#8a1f7a', 'stroke-width': 0.45 }),
        s('text', { x: p[0] + 4, y: p[1] - 3.2, 'font-size': 5, 'font-weight': 700, fill: '#8a1f7a', 'font-family': 'Inter, system-ui, sans-serif' }, label));
    }
    this.layer.append(...extra);
  }

  /** Vektor in Seemeilen (Richtung, Länge) → Kartenmillimeter */
  private mmVec(deg: number, nm: number, at: V): V {
    const r = (deg * Math.PI) / 180, k = this.h.proj.mmPerNm(at[1]) * nm;
    return [Math.sin(r) * k, -Math.cos(r) * k];
  }
  private arrow(a: V, b: V, colour: string, label: string, dash = false): SVGElement[] {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: V = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], n: V = [-u[1], u[0]];
    const h = 2.2;
    const mid: V = [(a[0] + b[0]) / 2 + n[0] * 3, (a[1] + b[1]) / 2 + n[1] * 3];
    return [
      s('path', { d: `M${a.join(' ')}L${b.join(' ')}`, stroke: colour, 'stroke-width': 0.45, fill: 'none', ...(dash ? { 'stroke-dasharray': '1.4 1' } : {}) }),
      s('path', { d: `M${b[0] - u[0] * h + n[0] * h * 0.45} ${b[1] - u[1] * h + n[1] * h * 0.45}L${b.join(' ')}L${b[0] - u[0] * h - n[0] * h * 0.45} ${b[1] - u[1] * h - n[1] * h * 0.45}`, stroke: colour, 'stroke-width': 0.45, fill: 'none' }),
      s('text', { x: mid[0], y: mid[1], 'font-size': 3, 'font-weight': 700, fill: colour, 'text-anchor': 'middle', 'font-family': 'Inter, system-ui, sans-serif' }, label),
    ];
  }
  /** Stromdreieck der Lösung in die Karte zeichnen (eine Stunde) */
  private drawTriangle() {
    const T = this.T!, c = T.current!, A = T.a!, t = T.truth, fdw = T.fdw!;
    const KdW = T.given.KdW ?? t.KdW!, KueG = T.given.KueG ?? t.KueG!;
    const cur = this.mmVec(c.set, c.rate, A), wat = this.mmVec(KdW, fdw, A), grd = this.mmVec(KueG, t.FueG!, A);
    const add = (p: V, v: V): V => [p[0] + v[0], p[1] + v[1]];
    const blue = '#1d4f86', green = '#1f7a3a', mag = '#8a1f7a';
    const els = this.L.fromChart?.includes('KueG')
      // vorhalten: Strom von A, KdW vom Stromende zum Schnittpunkt, KüG von A
      ? [...this.arrow(A, add(A, cur), blue, 'Strom'), ...this.arrow(add(A, cur), add(A, grd), green, 'KdW'), ...this.arrow(A, add(A, grd), mag, 'KüG')]
      // vorwärts: KdW von A, daran der Strom, KüG von A
      : [...this.arrow(A, add(A, wat), green, 'KdW'), ...this.arrow(add(A, wat), add(A, grd), blue, 'Strom'), ...this.arrow(A, add(A, grd), mag, 'KüG')];
    this.drawTask(els);
    this.h.focus([A, add(A, grd), add(A, wat), add(A, cur)]);
  }

  /** Probefahrt: das Boot steuert den eingegebenen Kurs (MgK, sonst KdW) – mit Ablenkung, Missweisung, Abdrift und Strom */
  private async probe() {
    const T = this.T;
    if (!T?.a) return;
    const run = ++this.probing;
    const P = this.h.proj;
    const num = (k: Key) => { const v = parseCourse(this.inputs.get(k)?.value ?? ''); return v === null ? undefined : Math.round(v) % 360; };
    let head: number, track: number, what: string;
    if (this.L.rows.includes('MgK')) {
      const MgK = num('MgK') ?? T.truth.MgK!;
      head = norm(MgK + ablAt(MgK) + mwFor(this.h.meta, this.ctx.year));
      track = norm(head + (T.wind ? bwFor(T.wind.from, head, T.wind.leeway) : 0));
      what = `Kompass ${fmtCourse(MgK)} → Bug zeigt rechtweisend ${fmtCourse(head)}${track !== head ? `, durchs Wasser ${fmtCourse(track)}` : ''}`;
    } else {
      track = head = T.given.KdW ?? num('KdW') ?? T.truth.KdW!;
      what = `KdW ${fmtCourse(track)}`;
    }
    const fdw = T.fdw ?? 5;
    const g = T.current ? overGround(track, fdw, T.current) : { kueg: track, fueg: fdw };
    // Fahrzeit: bis zum geplanten Ziel (Distanz ÷ geplante Fahrt über Grund), ohne Ziel eine Stunde
    const hours = T.b ? T.nm! / (T.truth.FueG ?? fdw) : Math.min(1, (T.nm ?? Infinity) / g.fueg);
    let L = g.fueg * hours * P.mmPerNm(T.a[1]);
    const r = (g.kueg * Math.PI) / 180;
    let aground = false;
    for (let i = 1; i <= 200; i++) {
      const d = (L * i) / 200, x = T.a[0] + Math.sin(r) * d, y = T.a[1] - Math.cos(r) * d;
      if (!(this.h.depth.at(P.lon(x), P.lat(y)) >= DRAFT)) { L = d; aground = true; break; }
    }
    const end: V = [T.a[0] + Math.sin(r) * L, T.a[1] - Math.cos(r) * L];
    this.summary.className = 'l-summary';
    this.summary.textContent = `Probefahrt: ${what}${T.current ? `, über Grund ${fmtCourse(g.kueg)} mit ${fmtKn(g.fueg)}` : ''} …`;
    const hr = (head * Math.PI) / 180;
    const boat = (q: V) => {
      const f: V = [Math.sin(hr), -Math.cos(hr)], sd: V = [-f[1], f[0]], z = 4.2;
      const pts = [[q[0] + f[0] * z, q[1] + f[1] * z], [q[0] - f[0] * z * 0.7 + sd[0] * z * 0.45, q[1] - f[1] * z * 0.7 + sd[1] * z * 0.45], [q[0] - f[0] * z * 0.7 - sd[0] * z * 0.45, q[1] - f[1] * z * 0.7 - sd[1] * z * 0.45]];
      return s('path', { d: `M${pts.map((x) => x.join(' ')).join('L')}Z`, fill: '#8a1f7a', stroke: '#fff', 'stroke-width': 0.3 });
    };
    const plan = T.b ? s('path', { d: `M${T.a.join(' ')}L${T.b.join(' ')}`, stroke: '#8a1f7a', 'stroke-width': 0.3, 'stroke-dasharray': '1.2 1', fill: 'none', opacity: 0.6 }) : null;
    const extra = (q: V) => [...(plan ? [plan] : []), s('path', { d: `M${T.a!.join(' ')}L${q.join(' ')}`, stroke: '#8a1f7a', 'stroke-width': 0.55, fill: 'none' }), boat(q)];
    if (!T.b) this.h.focus([T.a, end]);
    const ms = 4500, t0 = performance.now();
    await new Promise<void>((res) => {
      const tick = (now: number) => {
        if (run !== this.probing) return res();
        const t = Math.min(1, (now - t0) / ms);
        this.drawTask(extra([T.a![0] + (end[0] - T.a![0]) * t, T.a![1] + (end[1] - T.a![1]) * t]));
        if (t < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    if (run !== this.probing) return;
    const mmNm = P.mmPerNm(T.a[1]);
    if (aground) {
      this.summary.className = 'l-summary bad';
      this.summary.textContent = `Grundberührung nach ${(L / mmNm).toFixed(1).replace('.', ',')} sm – hier ist es flacher als der Tiefgang des Übungsboots (${String(DRAFT).replace('.', ',')} m).`;
      this.drawTask([...extra(end), s('circle', { cx: end[0], cy: end[1], r: 5, fill: 'none', stroke: '#c0271d', 'stroke-width': 0.6 })]);
      return;
    }
    this.drawTask(extra(end));
    if (!T.b) {
      this.summary.className = 'l-summary ok';
      this.summary.textContent = `Nach ${Math.round(hours * 60)} min: ${fmtNm(L / mmNm)} über Grund in Richtung ${fmtCourse(g.kueg)} – also KüG ${fmtCourse(g.kueg)}, FüG ${fmtKn(g.fueg)}. Vergleiche mit deiner Konstruktion.`;
      return;
    }
    const off = rhumb(P, T.b[0], T.b[1], end[0], end[1]);
    const where = off.nm < 0.05 ? 'genau im Ziel' : `${off.nm.toFixed(2).replace('.', ',')} sm (${(off.nm * 10).toFixed(1).replace('.', ',')} kbl) ${windName(off.course).split(' ')[0]} vom Ziel`;
    this.summary.className = `l-summary ${off.nm < 0.1 ? 'ok' : 'warn'}`;
    this.summary.textContent = `Nach ${Math.round(hours * 60)} min: ${where}.` + (off.nm >= 0.1 ? ' Jedes Grad Kursfehler versetzt um etwa 1/60 der Distanz.' : '');
  }

  // ── Startpunkte ──
  private route(): Route {
    const P = this.h.proj, D = this.h.depth;
    if (!this.pairs) {
      const ms = this.h.data.marks.filter((m) => markName(m) && D.at(m.lon, m.lat) >= 2);
      const pairs: { a: Mark; b: Mark }[] = [];
      for (const a of ms) for (const b of ms) {
        if (a === b) continue;
        const r = rhumb(P, P.x(a.lon), P.y(a.lat), P.x(b.lon), P.y(b.lat));
        if (r.nm < 1.5 || r.nm > 6) continue;
        let clear = true;
        for (let i = 1; i < 40 && clear; i++) {
          const t = i / 40, d = D.at(a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t);
          if (!(d >= 2.5)) clear = false;
        }
        if (clear) pairs.push({ a, b });
      }
      this.pairs = pairs;
    }
    const { a, b } = pick(this.pairs);
    const A: V = [P.x(a.lon), P.y(a.lat)], Bp: V = [P.x(b.lon), P.y(b.lat)];
    const r = rhumb(P, A[0], A[1], Bp[0], Bp[1]);
    return { a: A, b: Bp, aName: markName(a)!, bName: markName(b)!, course: r.course, nm: r.nm };
  }

}

/** Ablenkungstabelle des Übungsboots als Blatt für den Bücherschapp */
export function deviationBook(): HTMLElement {
  const half = DEVIATION.length / 2;
  const fmt = (a: number) => (a === 0 ? '0°' : `${Math.abs(a)}° ${a > 0 ? 'E' : 'W'}`);
  const rows = Array.from({ length: half }, (_, i) => el('tr', {},
    ...[DEVIATION[i], DEVIATION[i + half]].flatMap((d) => [el('td', {}, fmtCourse(d.mgk)), el('td', { class: 'dv' }, fmt(d.abl))])));
  return el('div', { class: 'dev-book' },
    el('div', { class: 'book-head' },
      el('div', { class: 'book-title' }, 'Ablenkungstabelle'),
      el('div', { class: 'book-sub' }, 'Übungsboot · Steuerkompass · aufgestellt im März 2026 nach Kompensierung')),
    el('table', { class: 'dev-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'MgK'), el('th', {}, 'Abl'), el('th', {}, 'MgK'), el('th', {}, 'Abl'))),
      el('tbody', {}, ...rows)),
    el('p', { class: 'dev-foot' }, 'E = östlich (+), W = westlich (−). Die Ablenkung gilt für den anliegenden Magnetkompasskurs (MgK); zwischen den Einträgen den nächstgelegenen Wert nehmen. Gilt nur, solange an Bord nichts Magnetisches umgestellt wird (Lautsprecher, Werkzeug, Konserven nahe dem Kompass).'));
}
