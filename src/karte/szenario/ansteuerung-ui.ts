// Planung „Ansteuerung nach Sicht“ im Szenario, in fünf Schritten: Route → Leitlinien → Abbiegen → Gefahren →
// Passage Plan. Je Schritt ein Satz Anleitung, ein „?“ zum Spickzettel und eine Statuszeile; Marken werden in der
// Karte angeklickt. Rechnung und Prüfung stecken in pilotage.ts, Zustand und Fahrt im Szenario.

import { el } from '../../ui/controls';
import type { Projection } from '../chart';
import { fmtNm } from '../course';
import { checkPilot, pilotBrg, pilotNm, type Clearing, type Gefahr, type PilotLeg, type PilotMark } from './pilotage';
import type { V } from '../fahrt';

export const SCHRITTE = ['Route', 'Leitlinien', 'Abbiegen', 'Gefahren', 'Passage Plan'] as const;

export interface AnsteuerungCtx {
  P: Projection;
  wps: V[]; closed: boolean;
  legs: { pilot: PilotLeg }[];
  marks: PilotMark[]; gefahren: Gefahr[]; clearing: Clearing[];
  uebung: boolean;
  schritt: number;
  /** Beispiel: diese Strecken sind vorgemacht (nur ansehen) */
  vorgemacht: Set<number>;
  setSchritt(n: number): void;
  btn(label: string, cls: string, f: () => void, title?: string): HTMLButtonElement;
  /** Marke in der Karte anklicken; cb mit ihrem Index */
  pickMark(cb: (k: number) => void): void;
  routeTools(): HTMLElement[];
  passage(): HTMLElement;
  pruefen(): void;
  uebergeben(): void;
  hilfe(): void;
  redraw(): void;
}

const fmt3 = (b: number) => String(Math.round(b) % 360).padStart(3, '0');

/** Status einer Zeile: ✓ (in Ordnung), leer (noch offen) oder ✗ mit Grund (nur im Übungsmodus nach „Prüfen“) */
function status(fehler: string[], fertig: boolean, zeigen: boolean): HTMLElement {
  if (zeigen && fehler.length) return el('span', { class: 'sz-st t-bad', title: fehler.join(' · ') }, `✗ ${fehler[0]}`);
  return el('span', { class: `sz-st ${fertig ? 't-ok' : ''}` }, fertig ? (zeigen ? '✓' : '●') : 'offen');
}

export function renderAnsteuerung(c: AnsteuerungCtx, geprueft: boolean): HTMLElement[] {
  const { P } = c, chk = c.closed ? checkPilot(P, c.wps, c.legs.map((L) => L.pilot), c.marks, c.clearing, c.gefahren) : null;
  const leiste = el('div', { class: 'as-schritte' }, ...SCHRITTE.map((n, i) => {
    const b = c.btn(`${i + 1} ${n}`, `as-schritt${i === c.schritt ? ' on' : ''}`, () => c.setSchritt(i));
    b.disabled = i > 0 && !c.closed;
    return b;
  }));
  const hilfe = c.btn('? Wie geht das', 'chip', () => c.hilfe(), 'Spickzettel „Ansteuerung nach Sicht“ mit Skizzen');
  const markeKnopf = (k: number, set: (k: number) => void, gesperrt: boolean) => {
    const M = c.marks[k];
    const b = c.btn(M ? `🎯 ${M.name}` : '🎯 Marke anklicken', `chip as-marke${M ? ' gesetzt' : ''}`, () => c.pickMark((x) => { set(x); c.redraw(); }), M ? 'Andere Marke wählen' : 'Danach das Zeichen in der Karte anklicken');
    b.disabled = gesperrt;
    return b;
  };
  const feld = (v: string, f: (x: string) => void, gesperrt: boolean, title: string) => {
    const x = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk', title });
    x.value = v; x.disabled = gesperrt; x.addEventListener('input', () => { f(x.value); c.redraw(); }); return x;
  };
  const strecke = (i: number) => { const a = c.wps[i], b = c.wps[i + 1]; return `${i === 0 ? 'Start' : `WP${i}`} → ${i === c.legs.length - 1 ? 'Ziel' : `WP${i + 1}`} · ${fmt3(pilotBrg(P, a, b))}°, ${fmtNm(Math.round(pilotNm(P, a, b) * 10) / 10)}`; };
  const beispiel = (i: number) => c.vorgemacht.has(i) ? [el('div', { class: 'as-beispiel' }, 'Beispiel – so ist diese Strecke geplant. Die nächste machst du.')] : [];

  let inhalt: HTMLElement[];
  switch (c.schritt) {
    case 0:
      inhalt = [el('p', { class: 'as-anleitung' }, 'Setze Wegpunkte so, dass jede Strecke frei von Untiefen ist und auf eine gut sichtbare Marke zuläuft. Die Untiefen sind rot markiert.'),
        ...c.routeTools()];
      break;
    case 1:
      inhalt = [el('p', { class: 'as-anleitung' }, 'Je Strecke: Klick die Marke an, die genau in Verlängerung liegt (voraus oder achteraus). Dann ihre Peilung vom Wegpunkt mit dem Kursdreieck abnehmen.'),
        ...c.legs.flatMap((L, i) => {
          const f = (chk?.leg[i] ?? []).filter((x) => !/Abbieg/i.test(x)), fertig = L.pilot.mark >= 0 && !!L.pilot.rwp.trim(), lock = c.vorgemacht.has(i);
          return [el('div', { class: 'as-zeile' }, el('div', { class: 'as-kopf' }, el('b', {}, strecke(i)), status(f, fertig, geprueft)),
            el('div', { class: 'as-eingabe' }, markeKnopf(L.pilot.mark, (k) => { L.pilot.mark = k; }, lock), el('span', {}, 'rwP'), feld(L.pilot.rwp, (x) => { L.pilot.rwp = x; }, lock, 'Peilung vom Wegpunkt zur Leitmarke'))), ...beispiel(i)];
        })];
      break;
    case 2:
      inhalt = [el('p', { class: 'as-anleitung' }, 'Je Wegpunkt: Klick eine Marke an, die von dort etwa querab liegt, und miss ihre Peilung vom Wegpunkt. In dieser Peilung wird abgebogen.'),
        ...c.legs.slice(0, -1).flatMap((L, i) => {
          const f = (chk?.leg[i] ?? []).filter((x) => /Abbieg/i.test(x)), fertig = L.pilot.ab >= 0 && !!L.pilot.abRwp.trim(), lock = c.vorgemacht.has(i);
          return [el('div', { class: 'as-zeile' }, el('div', { class: 'as-kopf' }, el('b', {}, `an WP${i + 1}`), status(f, fertig, geprueft)),
            el('div', { class: 'as-eingabe' }, markeKnopf(L.pilot.ab, (k) => { L.pilot.ab = k; }, lock), el('span', {}, 'rwP'), feld(L.pilot.abRwp, (x) => { L.pilot.abRwp = x; }, lock, 'Peilung vom Wegpunkt zur Abbiegemarke'))), ...beispiel(i)];
        })];
      break;
    case 3:
      inhalt = [el('p', { class: 'as-anleitung' }, c.gefahren.length ? 'Je Untiefe: Klick eine Marke an, zieh von ihr eine Linie knapp am Flach vorbei und miss ihre Richtung. Dann wählen, ob die sichere Seite die kleinere oder die größere Peilung hat.' : 'Auf dieser Route liegen keine Untiefen dicht am Weg – nichts zu tun.'),
        ...c.gefahren.flatMap((g, k) => {
          const C = c.clearing[k], f = (chk?.global ?? []).filter((x) => x.startsWith(g.name) || x.startsWith(`Gefahrenpeilung ${k + 1}`)), fertig = C.mark >= 0 && !!C.rwp.trim(), lock = c.vorgemacht.has(-1 - k);
          const seite = el('select', { class: 'sz-select' }, el('option', { value: 'max' }, 'nicht mehr als'), el('option', { value: 'min' }, 'nicht weniger als'));
          seite.value = C.side; seite.disabled = lock; seite.addEventListener('change', () => { C.side = seite.value as 'max' | 'min'; c.redraw(); });
          return [el('div', { class: 'as-zeile' }, el('div', { class: 'as-kopf' }, el('b', {}, `⚠ ${g.name}`), status(f, fertig, geprueft)),
            el('div', { class: 'as-eingabe' }, markeKnopf(C.mark, (x) => { C.mark = x; }, lock)),
            el('div', { class: 'as-eingabe' }, seite, feld(C.rwp, (x) => { C.rwp = x; }, lock, 'Grenzpeilung zur Marke'))),
          ...(lock ? [el('div', { class: 'as-beispiel' }, 'Beispiel – so hält eine Gefahrenpeilung von diesem Flach frei.')] : [])];
        })];
      break;
    default:
      inhalt = [c.passage()];
  }
  const weiter = c.schritt < SCHRITTE.length - 1
    ? c.btn('Weiter ▶', 'chip primary', () => c.setSchritt(c.schritt + 1))
    : c.btn('Plan übergeben', 'chip primary', () => c.uebergeben(), 'Den Plan dem Steuermann übergeben');
  if (c.schritt === 0) weiter.disabled = !c.closed;
  return [leiste, el('div', { class: 'as-inhalt' }, ...inhalt),
    el('div', { class: 'm-row l-actions' },
      ...(c.schritt > 0 ? [c.btn('◀ Zurück', 'chip', () => c.setSchritt(c.schritt - 1))] : []),
      ...(c.uebung && c.closed ? [c.btn('Prüfen', 'chip', () => c.pruefen(), 'Den Plan prüfen (Übungsmodus)')] : []),
      hilfe, weiter)];
}
