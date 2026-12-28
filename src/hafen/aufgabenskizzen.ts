// Kleine Skizzen der Aufgaben von oben, für die Kacheln im Startbildschirm (startbild.ts). Boot fährt nach rechts oder oben, Pfeil = Weg.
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
};
export const skizze = (id: TaskId) => `<svg viewBox="0 0 120 66" preserveAspectRatio="xMidYMid slice">${BILD[id]}</svg>`;
