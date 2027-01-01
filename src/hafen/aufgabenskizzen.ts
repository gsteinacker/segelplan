// Kleine Skizzen von oben, für die Kacheln der Übungsauswahl (startbild.ts): je Aufgabe im Hafen und je Übung mit Enno eine. Hellblau = Wind oder Strom.
// Boot fährt nach rechts oder oben, Pfeil = Weg.
import type { TaskId } from './harbor';

/** Rumpf von oben um (x, y), Bug nach rechts, gedreht um w Grad im Uhrzeigersinn; Länge 34 */
const boot = (x: number, y: number, w = 0, art = '') => `<path class="ak-boot ${art}" transform="translate(${x} ${y}) rotate(${w})" d="M-17-4.5Q-6-7 4-5.6 13-4 17 0 13 4 4 5.6-6 7-17 4.5Z"/>`;
const land = (x: number, y: number, b: number, h: number) => `<rect class="ak-land" x="${x}" y="${y}" width="${b}" height="${h}"/>`;
const pfahl = (x: number, y: number) => `<circle class="ak-pfahl" cx="${x}" cy="${y}" r="2.6"/>`;
const leine = (d: string) => `<path class="ak-leine" d="${d}"/>`;
/** Weg mit Spitze an (x, y), Richtung w Grad */
const weg = (d: string, x: number, y: number, w: number) => `<path class="ak-weg" d="${d}"/><path class="ak-spitze" transform="translate(${x} ${y}) rotate(${w})" d="M4 0-5-4.5V4.5Z"/>`;

const BILD: Record<TaskId, string> = {
  frei: boot(32, 46, -28) + weg('M52 36C64 30 70 21 86 20', 90, 20, 0),
  ablegen: land(0, 0, 120, 14) + boot(38, 24) + weg('M60 27C74 29 80 38 92 47', 94, 49, 40),
  laengsseits: land(0, 0, 120, 14) + boot(80, 24) + leine('M65 20 58 14M95 21 102 14') + weg('M14 54C28 50 36 38 50 31', 53, 29.5, -26),
  box: land(0, 0, 120, 12) + boot(30, 32, -90, 'fremd') + boot(90, 32, -90, 'fremd') + pfahl(45, 50) + pfahl(75, 50) + weg('M16 62C40 64 60 62 60 44V28', 60, 24, -90),
  boje: boot(38, 34) + leine('M55 34H82') + '<circle class="ak-boje" cx="88" cy="34" r="6"/>',
  paeckchen: land(0, 0, 120, 12) + boot(62, 21, 0, 'fremd') + boot(62, 35, 0, 'fremd') + boot(62, 49) + leine('M48 45 46 40M76 46 79 39'),
  quer: land(0, 0, 120, 12) + boot(38, 28, -90, 'fremd') + boot(82, 28, -90, 'fremd') + pfahl(24, 47) + pfahl(52, 47) + pfahl(68, 47) + pfahl(96, 47) + boot(60, 56) + leine('M46 52 52 47M74 52 68 47'),
  traube: '<rect class="ak-land" x="54" y="0" width="12" height="26"/>' + boot(60, 34, 0, 'fremd') + boot(34, 22, -62, 'fremd') + boot(86, 22, -118, 'fremd') + boot(60, 49),
  ankern: '<path class="ak-land" d="M0 0H120V12C100 26 84 10 62 15 40 20 22 30 0 22Z"/>' + boot(38, 46) + leine('M55 46 86 38') + '<path class="ak-anker" transform="translate(94 36)" d="M0-9V9M-8 2C-7 8-3 9 0 9S7 8 8 2M-4-4H4"/>',
  ankerauf: '<path class="ak-land" d="M0 0H120V12C100 26 84 10 62 15 40 20 22 30 0 22Z"/>' + boot(56, 46) + leine('M73 46 82 40') + '<path class="ak-anker" transform="translate(88 38)" d="M0-9V9M-8 2C-7 8-3 9 0 9S7 8 8 2M-4-4H4"/>' + weg('M88 24V18', 88, 14, -90),
  fels: '<path class="ak-land" d="M0 0H120V14C96 22 76 24 60 24 44 24 24 22 0 14Z"/>' + boot(60, 44, -90) + leine('M58 28 44 18M62 28 76 18M60 61V64') + '<path class="ak-anker" transform="translate(60 58) scale(.7)" d="M0-9V9M-8 2C-7 8-3 9 0 9S7 8 8 2M-4-4H4"/>',
  mob: boot(34, 44, -20) + weg('M52 36C70 26 88 24 92 40', 92, 46, 95) + '<circle class="ak-ring" cx="92" cy="56" r="6"/>',
};
const huelle = (inhalt: string) => `<svg viewBox="0 0 120 66" preserveAspectRatio="xMidYMid slice">${inhalt}</svg>`;
export const skizze = (id: TaskId) => huelle(BILD[id]);

const klein = (x: number, y: number, w: number) => `<path class="ak-boot" transform="translate(${x} ${y}) rotate(${w}) scale(.55)" d="M-17-4.5Q-6-7 4-5.6 13-4 17 0 13 4 4 5.6-6 7-17 4.5Z"/>`;
const wind = (x: number, y: number, w: number) => `<path class="ak-wind" transform="translate(${x} ${y}) rotate(${w})" d="M-9 0H6M1-5 6 0 1 5"/>`;
const kreuz = (x: number, y: number) => `<path class="ak-nein" d="M${x - 7} ${y - 7}l14 14m0-14-14 14"/>`;
const person = (x: number, y: number) => `<circle class="ak-ring" cx="${x}" cy="${y}" r="6"/>`;
const wort = (x: number, y: number, t: string) => `<text class="ak-wort" x="${x}" y="${y}">${t}</text>`;
const kai = land(0, 0, 120, 14), steg = land(0, 0, 120, 12), oben = wind(60, 10, 90);
const nachbarn = boot(30, 32, -90, 'fremd') + boot(90, 32, -90, 'fremd'), dalben = pfahl(45, 50) + pfahl(75, 50), luecke = boot(8, 23, 0, 'fremd') + boot(114, 23, 0, 'fremd');
const wellen = (y: number) => `<path class="ak-wind" d="M4 ${y}q7-6 14 0t14 0 14 0 14 0 14 0 14 0 14 0 14 0" opacity=".6"/>`;

const UEBUNG: Record<string, string> = {
  radeffekt: boot(74, 30) + weg('M54 30C40 30 32 36 27 47', 25.5, 51, 112),
  aufstoppen: boot(36, 34) + weg('M56 34H74', 77, 34, 0) + '<path class="ak-nein" d="M92 14V54"/>',
  teller: boot(60, 33, -20) + weg('M83 16C96 24 98 40 86 50', 83, 52, 140) + weg('M37 50C24 42 22 26 34 16', 37, 14, -40),
  vorspring: kai + luecke + boot(60, 30, -24) + leine('M74 23 46 14') + weg('M44 40C40 48 34 53 27 56', 24, 57, 160) + wind(94, 50, -90),
  achterspring: kai + luecke + boot(58, 30, 24) + leine('M43 24 72 14') + weg('M75 41C83 47 90 51 97 54', 100, 55, 22) + wind(26, 50, -90),
  'eindampfen-fehler': kai + boot(60, 23) + leine('M75 21 46 14') + kreuz(60, 47),
  'box-raus': steg + nachbarn + dalben + boot(60, 30, -90) + weg('M60 49V57', 60, 60, 90) + wind(108, 58, 180),
  'slip-ablegen': kai + boot(64, 26) + leine('M80 24 94 14') + '<path class="ak-leine" stroke-dasharray="3 3" d="M46 27C38 28 38 38 30 40"/>' + kreuz(22, 46),
  'muring-ab': steg + boot(30, 31, 90, 'fremd') + boot(90, 31, 90, 'fremd') + boot(56, 32, 90) + leine('M56 49 46 63') + weg('M68 44C70 50 72 54 75 58', 77, 61, 52),
  ablandig: BILD.laengsseits + wind(24, 27, 90),
  mittelklampe: kai + boot(60, 27) + '<path class="ak-leine" stroke-width="3" d="M60 21V13"/>' + pfahl(60, 11) + wind(98, 34, 90),
  klarmachen: kai + boot(60, 40) + leine('M76 38C84 30 92 38 86 42M44 38C36 30 28 38 34 42') + [50, 60, 70].map((x) => `<circle class="ak-boje" cx="${x}" cy="31" r="3"/>`).join(''),
  manoeverplan: kai + luecke + boot(28, 52, -18) + weg('M46 45C54 40 58 34 60 27', 61, 23, -80) + wort(72, 46, '1 2 3'),
  'leinen-reihenfolge': kai + boot(60, 26) + leine('M75 23 92 14M45 22 28 14') + wort(97, 30, '1') + wort(17, 30, '2') + wind(60, 50, 180),
  'box-seitenwind': BILD.box + wind(106, 57, 180),
  'box-rueckwaerts': steg + nachbarn + dalben + boot(60, 47, 90) + weg('M60 28V22', 60, 18, -90),
  'box-ausleger': steg + '<rect class="ak-land" x="42" y="12" width="4" height="34"/>' + boot(56, 32, -90) + boot(86, 32, -90, 'fremd') + leine('M51 34 44 36') + wind(22, 40, 0),
  liegeplatz: steg + boot(24, 30, -90, 'fremd') + boot(96, 30, -90, 'fremd') + pfahl(42, 48) + pfahl(78, 48) + wort(54, 40, '?') + wind(60, 56, -90),
  muring: steg + boot(30, 31, 90, 'fremd') + boot(90, 31, 90, 'fremd') + boot(60, 32, 90) + leine('M56 16 50 8M64 16 70 8M60 49 52 63'),
  boje: BILD.boje + wind(109, 34, 180),
  'boje-segel': boot(32, 46, -18) + weg('M50 40C60 36 66 34 74 34', 78, 34, 0) + '<circle class="ak-boje" cx="90" cy="34" r="6"/>' + wind(109, 34, 180),
  ankern: BILD.ankern,
  paeckchen: BILD.paeckchen,
  kraeftedreieck: kai + boot(60, 30) + leine('M45 26 56 12 63 24') + pfahl(56, 11) + weg('M82 30H92', 95, 30, 0),
  verholen: kai + boot(38, 27) + leine('M54 25 102 12') + pfahl(102, 11) + weg('M44 46H74', 77, 46, 0),
  'wenden-dalben': boot(48, 38, -30) + leine('M62 29 73 21') + '<circle class="ak-pfahl" cx="76" cy="19" r="4"/>' + weg('M44 54C64 62 90 56 96 34', 97, 30, -80),
  kurse: oben + klein(84, 24, -45) + klein(98, 38, 0) + klein(84, 53, 45) + klein(36, 24, -135) + klein(22, 38, 180) + klein(36, 53, 135),
  wende: wind(84, 12, 90) + boot(34, 50, -45) + weg('M48 37C62 24 58 13 40 11', 36, 11, 184),
  halse: wind(84, 12, 90) + boot(32, 18, 45) + weg('M46 32C58 44 54 54 38 56', 34, 56.5, 175),
  aufschiesser: wind(82, 10, 90) + boot(28, 52) + weg('M48 52C70 52 82 46 82 30', 82, 26, -90),
  'mob-motor': person(26, 18) + boot(36, 42) + weg('M56 42C92 42 90 16 42 18', 38, 18, 180),
  'mob-williamson': person(14, 24) + boot(40, 24) + weg('M60 24C70 24 68 50 84 52 106 54 108 24 88 24H74', 70, 24, 180),
  'mob-q-wende': wind(112, 10, 90) + person(20, 50) + boot(42, 40, 14) + weg('M60 46C80 54 98 46 94 32 90 16 62 20 36 44', 33, 46, 140),
  'mob-rya': wind(112, 10, 90) + person(20, 32) + boot(44, 32) + weg('M64 32C96 34 98 14 80 14 66 14 60 52 32 44', 29, 42, 205),
  'mob-quickstop': wind(112, 10, 90) + person(62, 36) + boot(28, 50, -40) + weg('M42 38C46 8 92 10 90 36 88 58 70 58 66 48', 64.5, 45, -110),
  'mob-halbwind': wind(112, 10, 90) + person(20, 32) + boot(44, 26) + weg('M64 26C96 24 98 54 72 54 52 54 38 50 29 41', 27, 38, -130),
  'mob-hamburger': wind(60, 10, 90) + person(94, 26) + boot(34, 46, -14) + weg('M53 42C66 50 84 50 91 38', 93, 35, -65),
  'mob-muenchner': wind(24, 14, 45) + person(98, 50) + boot(54, 24, -20) + weg('M58 36C64 44 74 49 86 50', 90, 50, 0),
  schleuse: land(0, 0, 44, 24) + land(76, 0, 44, 24) + boot(60, 42, -90) + '<path class="ak-nein" d="M44 10H76"/><circle fill="#3ddc84" cx="38" cy="30" r="3"/><circle fill="#3ddc84" cx="82" cy="30" r="3"/>',
  // Schleusen mit Strom: Pfeil zeigt die Strömung zum Unterwasser
  'schleuse-auf-strom': land(0, 0, 44, 24) + land(76, 0, 44, 24) + boot(60, 50, -90) + '<path class="ak-nein" d="M44 10H76"/>' + weg('M60 14V26', 60, 29, 90),
  'schleuse-ab-strom': land(0, 26, 44, 24) + land(76, 26, 44, 24) + boot(60, 18, 90) + '<path class="ak-nein" d="M44 60H76"/>' + weg('M60 36V50', 60, 53, 90),
  'schleuse-ab-wenig': land(0, 26, 44, 24) + land(76, 26, 44, 24) + boot(60, 18, 90) + '<path class="ak-nein" d="M44 60H76"/>' + weg('M60 42V50', 60, 53, 90),
  gegenverkehr: land(0, 0, 120, 8) + land(0, 58, 120, 8) + boot(30, 43) + weg('M50 43H72', 75, 43, 0) + boot(90, 23, 180, 'fremd') + '<path class="ak-leine" stroke-dasharray="5 4" d="M70 23H50"/>',
  'einfahrt-seegang': land(0, 8, 42, 9) + land(78, 8, 42, 9) + wellen(40) + wellen(52) + wellen(64) + boot(60, 44, -90) + weg('M60 24V13', 60, 9, -90),
  'einlaufen-nacht': '<rect width="120" height="66" fill="#0b1c2c"/>' + land(0, 10, 42, 7) + land(78, 10, 42, 7) + '<circle fill="#ff5a4d" cx="40" cy="13" r="4"/><circle fill="#3ddc84" cx="80" cy="13" r="4"/><path fill="#ffe9a8" opacity=".35" d="M60 34 44 0H76Z"/>' + boot(60, 48, -90),
};
export const uebungsskizze = (id: string) => huelle(UEBUNG[id] ?? BILD.frei);
export const hatSkizze = (id: string) => id in UEBUNG;
/** Kacheln der Themen, die nicht einfach eine Aufgabe zeigen */
export const LEINEN_BILD = huelle(kai + boot(60, 30) + leine('M75 27 94 14M45 26 26 14M66 25 44 14M54 25 76 14') + [94, 26, 44, 76].map((x) => pfahl(x, 11)).join(''));
