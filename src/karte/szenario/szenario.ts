// Szenario: Der Navigator plant, der Steuermann fährt (ADR 0010). Phasen: Vorlage wählen → Planung (Wegpunkte, rwK,
// Distanz, MgK je Strecke) → vor dem Ablegen (Wetter des Tages) → unterwegs (Zeitraffer bis zur nächsten Meldung
// des Steuermanns) → Nachbesprechung. Im Übungsmodus wird die Planung vor dem Ablegen geprüft, im Ernstfall nicht –
// dann zeigen sich Fehler erst unterwegs in den Meldungen des Steuermanns und können dort korrigiert werden.

import { fmtLat, fmtLon, rhumb, s, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from '../chart';
import { spriteSvg } from '../tools';
import { el } from '../../ui/controls';
import { ablAt, ablSet, adiff, fmtCourse, fmtKn, fmtNm, fmtTime, holdAgainst, mwFor, norm, parseCourse, parseKn, parseNm, parseSigned, parseTime, variationIn, windName } from '../course';
import { markName, peilName, posSymbol, POS_COLOUR, type Sym } from '../lessons';
import { Panorama } from '../panorama';
import { revier } from '../reviere';
import { heightAt } from '../../physics/tide';
import { Fahrt, kn1, rint, rnd, seenLight, type Bord, type Diag, type Ende, type Entry, type Point, type Trip, type V } from '../fahrt';
import { VORLAGEN, type Vorlage } from './vorlagen';
import { abdriftSkizze, stromSkizze, type Skizze } from './skizze';
import { zaehle } from '../../ui/zaehler';
import { autoClearing, autoPlan, checkPilot, clear, findGefahren, legBack, pilotBrg, pilotNm, samples, type Clearing, type Gefahr, type PilotLeg, type PilotMark } from './pilotage';
import { renderAnsteuerung, SCHRITTE } from './ansteuerung-ui';
import { beschreibe, markeBei, waehlbar } from '../marken';

export interface SzenarioHost {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  onLand(lon: number, lat: number): boolean;
  sheet: { x0: number; y0: number; w: number; h: number };
  focus(pts: V[]): void;
  pick(cb: (p: V) => void, onCancel?: () => void): void;
  /** laufendes Anklicken in der Karte abbrechen */
  cancelPick(): void;
  onClose(): void;
  openBook(id: string): void;
}

type Phase = 'wahl' | 'plan' | 'ablegen' | 'fahrt' | 'ende';
type Modus = 'uebung' | 'ernst';
/** Eingaben je Strecke, wie getippt */
interface Leg { rwk: string; dist: string; mgk: string; sch: Partial<Record<SchKey, string>>;
  /** auf Sicht dem Tonnenstrich folgen statt Kompasskurs (nur kurze Strecken) */
  sicht: boolean;
  /** Hilfen, die der Navigator im Schema aufgerufen hat */
  help: Set<'KdW' | 'BW'>;
  /** Pilotage: Leitmarke und Abbiegepeilung */
  pilot: PilotLeg }
/** Beschickungsschema von der Karte zum Kompass (KüG ist der Kurs der Strecke, MgK die Spalte MgK) */
type SchKey = 'KdW' | 'BW' | 'rwK' | 'Mw' | 'mwK' | 'Abl' | 'FueG' | 'Zeit' | 'ETA';
const SCHEMA: { k: SchKey | 'KueG' | 'MgK'; label: string; hint: string; signed?: boolean }[] = [
  { k: 'KueG', label: 'KüG', hint: 'Kurs der Strecke aus der Karte' },
  { k: 'KdW', label: 'KdW', hint: 'Stromdreieck: Strom vorhalten' },
  { k: 'BW', label: 'BW', hint: 'Abdrift (Wind von Bb +, von Stb −)', signed: true },
  { k: 'rwK', label: 'rwK', hint: '= KdW − BW' },
  { k: 'Mw', label: 'Mw', hint: 'Missweisung (E +, W −)', signed: true },
  { k: 'mwK', label: 'mwK', hint: '= rwK − Mw' },
  { k: 'Abl', label: 'Abl', hint: 'Ablenkungstabelle (E +, W −)', signed: true },
  { k: 'MgK', label: 'MgK', hint: '= mwK − Abl → Steuermann' },
  { k: 'FueG', label: 'FüG', hint: 'Fahrt über Grund (Stromdreieck: A bis B)' },
  { k: 'Zeit', label: 'Zeit', hint: 'Fahrzeit = Distanz ÷ FüG' },
  { k: 'ETA', label: 'ETA', hint: 'Ankunft = Abfahrt bzw. ETA davor + Zeit' },
];
const PLACEHOLDER: Partial<Record<SchKey, string>> = { FueG: '0,0', Zeit: '0:00', ETA: '00:00' };
/** Fahrzeit lesen: „120“ (min), „2:05“, „2 h 5“, „2h05“ → Minuten */
function parseDauer(x: string): number | null {
  const t = x.trim().replace(/\s*min$/i, '');
  let m = t.match(/^(\d+)\s*(?:h|:|\s)\s*(\d{1,2})$/);
  if (m) return +m[1] * 60 + +m[2];
  m = t.match(/^(\d+)\s*h$/);
  if (m) return +m[1] * 60;
  m = t.match(/^\d+$/);
  return m ? +m[0] : null;
}
const fmtDauer = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
type AufgabeArt = 'wegpunkt' | 'kontrolle' | 'abweichung' | 'nebel' | 'flach' | 'alarm' | 'planende' | 'abbiegen' | 'gefahr';
/** Was der Steuermann vom Navigator will; die Zeit steht, bis es erledigt ist */
interface Aufgabe { art: AufgabeArt; t: number; text: string; needOrt: boolean; needKurs: boolean; ortDone: boolean; kursDone: boolean }
/** Prüfung einer Strecke des Plans */
interface LegCheck { rwk: boolean; dist: boolean; mgk: Diag | null; land: boolean; flach: boolean; trueRwk: number; trueNm: number; filled: boolean }

const MAG = '#8a1f7a', RED = '#c0271d', BLUE = '#1d4f86', FONT = 'Inter, system-ui, sans-serif';
const ART_TXT: Record<AufgabeArt, string> = { wegpunkt: 'Wegpunkt', kontrolle: 'Ortskontrolle', abweichung: 'Abweichung gemeldet', nebel: 'Nebel', flach: 'Wasser wird flach', alarm: 'Echolot-Alarm', planende: 'Ende des Plans', abbiegen: 'Abbiegen', gefahr: 'Gefahrenpeilung verletzt' };
/** Toleranzen der Planprüfung (Modell): KüG ±2°, Distanz ±0,1 sm bzw. 3 %; im Schema KdW ±3°, BW ±2,5°, Rechenschritte ±1° */
const TOL_RWK = 2;
const tolNm = (nm: number) => Math.max(0.1, nm * 0.03);
/** Der Steuermann meldet eine Abweichung, wenn das Boot so weit (sm) neben der geplanten Linie steht und eine Peilung um so viele Grad abweicht (Modell) */
const XTRACK = 0.2, DEV_DEG = 8;
/** auf Sicht im Tonnenstrich nur Strecken bis zu dieser Länge (sm, Modell: im engen Fahrwasser sind die Tonnen nah beieinander) */
const SICHT_NM = 2;
/** Der Steuermann meldet abnehmende Tiefe, wenn unter dem Kiel weniger als so viel (m) ist und das Echolot seit 3 min fällt (Modell) */
const FLACH_UKC = 1.5;
const STUFE = { 1: 'leicht', 2: 'mittel', 3: 'schwer' } as const;
/** Schritte der Planung klassischer Szenarien (wie die Ansteuerung nach Sicht) */
const SCHRITTE_KL = ['Briefing', 'Route', 'Kurse', 'Passage Plan', 'Übergeben'] as const;
/** wie oft je Vorlage das Ziel erreicht wurde (Ende „ziel“: angekommen, ohne Grundberührung) */
const ERFOLGE_KEY = 'kt-szenario-erfolge';
function szErfolge(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(ERFOLGE_KEY) ?? '{}') as Record<string, number>; } catch { return {}; }
}
function zaehleErfolg(id: string) {
  const e = szErfolge(); e[id] = (e[id] ?? 0) + 1;
  try { localStorage.setItem(ERFOLGE_KEY, JSON.stringify(e)); } catch { /* privater Modus */ }
}

export class Szenario {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  readonly pano: Panorama;
  /** Schmierzettel: Skizzen zu Stromdreieck und Abdrift */
  readonly sketch = el('div', { class: 'panel sz-sketch', hidden: '' });
  private f: Fahrt;
  /** Logbuch: Textzelle je Eintrag (für zusammengefasste Meldungen) */
  private rows = new WeakMap<Entry, HTMLElement>();
  private io: Bord = { entry: (kind, text, extra) => this.addEntry(kind, text, extra), amend: (e) => this.rows.get(e)?.replaceChildren(e.text), sees: (pos, m) => this.pano.sees(pos, m) };

  private phase: Phase = 'wahl';
  private modus: Modus = 'uebung';
  private v: Vorlage | null = null;
  private T: Trip | null = null;
  private wps: V[] = [];
  private closed = false;
  private legs: Leg[] = [];
  private planWind: Trip['wind'] | null = null;
  private leg = 0;
  private legLog = 0;
  /** Abweichung je Strecke gemeldet? Nach einer Korrektur wieder scharf, ab dem dann bestehenden Querabstand */
  private devBase: (number | null)[] = [];
  private fogAt: number | null = null;
  /** zuletzt abnehmende Tiefe gemeldet (Bordzeit) */
  private flachAt = -1e9;
  /** Wassertiefe je Minute, wie der Steuermann sie am Echolot sieht */
  private depths: number[] = [];
  private lastOrt = 0;
  private task: Aufgabe | null = null;
  private results: { t: number; art: AufgabeArt | 'frei'; err: number; sym: Sym }[] = [];
  private meldungen: { t: number; leg: number; art: AufgabeArt; text: string }[] = [];
  private korrekturen: { t: number; leg: number; mgk: number }[] = [];
  private handover: LegCheck[] = [];
  /** Strecken, die auf Sicht geplant waren und in den Nebel gerieten */
  private nebelSicht = new Set<number>();
  /** Auswahl für das freie Szenario */
  private frei: { a: Point | null; b: Point | null; strom: 1 | 2 | 3; nebel: boolean; wind: boolean } = { a: null, b: null, strom: 2, nebel: false, wind: false };
  /** Standlinien, die die Demo vorführt */
  private demoLines: { a: V; b: V; label: string }[] = [];
  /** von der Demo gestartet – nicht zählen */
  private ausDemo = false;
  private picking = false;
  /** gewählter Eintrag in der Szenario-Liste (Vorlage oder FREI) */
  private wahl = '';
  // ── Pilotage ──
  private pMarks: PilotMark[] = [];
  private gefahren: Gefahr[] = [];
  private clearing: Clearing[] = [];
  /** Verletzungen der Gefahrenpeilungen unterwegs (je Linie nur einmal je Episode gemeldet) */
  private verletzt: { t: number; k: number; text: string }[] = [];
  private verletztAktiv = new Set<number>();
  /** Abbiegen: Peilung zur Abbiegemarke minus Soll, zuletzt; tatsächliche Abbiegepunkte */
  private abPrev: number | null = null;
  private turns: { leg: number; t: number; p: V; auto: boolean }[] = [];
  private get pilot() { return !!this.v?.pilotage; }
  /** Ansteuerung nach Sicht: Schritt der Planung, geprüft?, vorgemachte Strecken (Beispiel; −1−k: Gefahr k) */
  private schritt = 0;
  /** Start und Ziel des freien Szenarios (für „Nochmal“) */
  private pts: { a: Point; b: Point } | undefined;
  private geprueft = false;
  private vorgemacht = new Set<number>();
  /** Vorführung läuft (Pausen zwischen den Schritten, ms) */
  private vorfuehrung: { pause: number } | null = null;
  /** Passage Plan (RYA, SKS-Fahrtplanung): Fluchthafen und – im Gezeitenrevier – Gezeitentor am Ziel */
  private pp = { flucht: '', ab: '', bis: '', frei: false };
  private head = el('div', { class: 'sz-head' });
  private body = el('div', { class: 'sz-body' });
  private msg = el('div', { class: 'l-summary' });
  private logBody = el('tbody', {});
  private logBox = el('div', {},
    el('div', { class: 'l-head' }, 'Logbuch'),
    el('div', { class: 't-logwrap' }, el('table', { class: 't-log' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Zeit'), el('th', {}, 'Logge'), el('th', {}, 'Eintrag'))), this.logBody)));
  private legTable = el('tbody', {});
  private legInputs: HTMLInputElement[][] = [];
  private legSicht: HTMLButtonElement[] = [];
  private legStatus: HTMLElement[] = [];
  /** je Strecke: Schema-Zeile, ihre Eingaben und Prüfzeichen */
  private legSchema: { row: HTMLTableRowElement; ins: HTMLInputElement[]; marks: Map<string, HTMLElement>; mgk: HTMLInputElement }[] = [];
  private ortArt = el('select', { class: 't-ortart', title: 'Wie hast du den Ort bestimmt? Danach richtet sich das Zeichen in der Karte.' },
    el('option', { value: 'ob' }, '⊙ beobachtet (Ob)'), el('option', { value: 'ko' }, '| gekoppelt (KO)'), el('option', { value: 'go' }, '△ gegisst (GO)'));
  private mgkIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk' });

  constructor(private h: SzenarioHost) {
    this.f = new Fahrt(h);
    this.layer = spriteSvg('szenario', h.sheet.x0, h.sheet.y0, h.sheet.w, h.sheet.h);
    this.pano = new Panorama({ proj: h.proj, data: h.data, depth: h.depth, onLand: h.onLand,
      variation: () => variationIn(this.h.meta, this.f.year), onBearing: (b) => this.panoBearing(b),
      night: () => false, lightSeen: (m, brg, nm) => seenLight(m, brg, nm)?.colour ?? null, fog: () => this.T?.fog ?? null });
    const lot = el('button', { type: 'button', class: 'chip', title: 'Echolot ablesen und ins Logbuch schreiben' }, 'Lotung');
    lot.addEventListener('click', () => this.sounding());
    this.pano.addTool(lot);
    this.mgkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setKurs(); } });
    const close = this.btn('×', 'm-close', () => h.onClose(), 'Szenario schließen (N) – es bleibt erhalten');
    this.panel = el('div', { class: 'panel lesson-panel toern-panel sz-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Szenario'), close),
      this.head, this.body, this.msg, this.logBox);
  }

  private btn(label: string, cls: string, f: () => void, title = '') { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; }
  private say(text: string, cls = '') { this.msg.textContent = text; this.msg.className = `l-summary ${cls}`; }

  /** Für die Demo: dieselben Schritte wie die Knöpfe, von außen ausgelöst */
  readonly demo = {
    begin: (v: Vorlage) => this.begin(v, 'uebung', undefined, true),
    route: (wps: V[]) => { this.wps = wps.slice(0, -1); this.closed = false; this.buildLegTable(); this.schritt = 2; this.closeRoute(); },
    state: () => ({ phase: this.phase, T: this.T!, task: this.task, leg: this.leg, legs: this.legs, wps: this.wps }),
    fields: (i: number) => ({ main: this.legInputs[i], schema: this.legSchema[i] }),
    sicht: (i: number) => this.legSicht[i].click(),
    leg: (i: number) => this.checkLeg(i),
    check: () => { if (!this.pilot && this.schritt < 4) { this.schritt = 4; this.render(); } return this.checkPlan(true); },
    handOver: () => this.handOver(),
    castOff: () => this.castOff(),
    weiter: () => this.weiter(),
    ort: (q: V) => this.placeOrt(q, 'ob'),
    kurs: (mgk: number) => { this.mgkIn.value = String(mgk).padStart(3, '0'); this.setKurs(); },
    sketch: (i: number, k: 'KdW' | 'BW') => this.openSketch(i, k),
    rechner: (i: number) => this.openRechner(i),
    message: () => this.msg.textContent ?? '',
    fahrt: () => this.f,
    focus: (pts: V[]) => this.h.focus(pts),
    /** Peilkompass im Rundumblick, Blick auf die Richtung brg; danach Peilung nehmen */
    compass: () => this.optic('compass'),
    closePano: () => this.pano.close(),
    /** Standlinien zeichnen (Demo): vom Objekt über den Ort hinaus */
    lines: (ls: { a: V; b: V; label: string }[]) => { this.demoLines = ls; this.draw(); },
    chart: () => ({ proj: this.h.proj, data: this.h.data, meta: this.h.meta }),
    reset: () => { this.demoLines = []; this.phase = 'wahl'; this.T = null; this.sketch.hidden = true; this.pano.close(); this.say(''); this.render(); this.draw(); },
  };

  start() { this.render(); this.draw(); if (this.T) this.h.focus(this.focusPts()); }
  /** Lage des Boots für das Radar; null außerhalb der Fahrt */
  lage(): { pos: V; head: number } | null { return this.T && this.phase === 'fahrt' ? { pos: this.T.pos, head: this.f.trueHead(this.T) } : null; }
  hide() { this.layer.replaceChildren(); this.pano.close(); this.sketch.hidden = true; }

  // ── Phasen ──
  private render() {
    this.head.replaceChildren(...this.phaseBar());
    this.body.replaceChildren(...(this.phase === 'wahl' ? this.renderWahl() : this.phase === 'plan' ? this.renderPlan() : this.phase === 'ablegen' ? this.renderAblegen() : this.phase === 'fahrt' ? this.renderFahrt() : this.renderEnde()));
    this.logBox.hidden = this.phase === 'wahl' || this.phase === 'plan' || this.phase === 'ablegen';
  }
  private phaseBar(): HTMLElement[] {
    if (this.phase === 'wahl') return [];
    const names: [Phase, string][] = [['plan', 'Planung'], ['ablegen', 'Vor dem Ablegen'], ['fahrt', 'Unterwegs'], ['ende', 'Nachbesprechung']];
    const at = names.findIndex(([p]) => p === this.phase);
    // Abbrechen: in Planung, vor dem Ablegen und unterwegs; in der Nachbesprechung stehen die Knöpfe unten
    const abbrechen = this.phase === 'ende' || this.vorfuehrung ? null : this.btn('✕ Abbrechen', 'chip sz-abbrechen', () => this.abbrechen(), 'Dieses Szenario abbrechen und ein anderes wählen');
    return [el('div', { class: 'sz-phases' }, ...names.map(([, n], i) => el('span', { class: i === at ? 'on' : i < at ? 'done' : '' }, n))),
      el('div', { class: 'sz-title' }, el('span', {}, `${this.v!.titel} · ${this.modus === 'uebung' ? 'Übungsmodus' : 'Ernstfall'}`), ...(abbrechen ? [abbrechen] : []))];
  }

  /** Abbrechen mit Rückfrage, wenn schon etwas geplant oder gefahren ist */
  private abbrechen() {
    const geplant = this.phase !== 'plan' || (!this.v?.beispiel && this.wps.length > 1) || this.legs.some((L) => L.rwk || L.dist || L.mgk) || !!this.pp.flucht;
    if (geplant && !confirm(this.phase === 'fahrt' ? 'Fahrt abbrechen? Es gibt dann keine Nachbesprechung.' : 'Szenario abbrechen? Die Planung geht verloren.')) return;
    this.zurAuswahl();
  }

  /** Szenario verwerfen und zur Auswahl */
  private zurAuswahl() {
    if (this.picking) { this.picking = false; this.h.cancelPick(); }
    this.phase = 'wahl'; this.T = null; this.v = null; this.task = null;
    this.sketch.hidden = true; this.pano.close(); this.say('');
    this.render(); this.draw();
  }
  private renderWahl(): HTMLElement[] {
    const mine = VORLAGEN.filter((x) => x.revier === revier.id);
    const radio = (name: string, value: string, checked: boolean, f: () => void) => {
      const r = el('input', { type: 'radio', name, value }); r.checked = checked;
      r.addEventListener('change', () => { if (r.checked) f(); });
      return r;
    };
    const mod = el('div', { class: 'sz-modus' }, ...([['uebung', 'Übung', 'Planung wird vor dem Ablegen geprüft'], ['ernst', 'Ernstfall', 'der Steuermann fährt deinen Plan, wie er ist']] as const).map(([m, n, t]) =>
      el('label', { class: 'sz-radio', title: t }, radio('sz-modus', m, this.modus === m, () => { this.modus = m; }), ` ${n}`, el('small', {}, ` – ${t}`))));
    const out: HTMLElement[] = [
      el('p', {}, 'Du planst als Navigator den Törn, der Steuermann fährt ihn und meldet sich, wenn er dich braucht.'),
      el('details', { class: 'l-intro' }, el('summary', {}, 'Wie der Steuermann reagiert (Modell)'),
        el('p', { class: 't-howto' }, `Modell: Den Wegpunkt meldet der Steuermann nach der Logge. Abnehmende Tiefe meldet er ab ${kn1(FLACH_UKC)} m unter dem Kiel. Eine Abweichung fällt ihm auf, wenn das Boot mehr als ${kn1(XTRACK)} sm neben der geplanten Linie steht und ein Seezeichen in Sicht um ${DEV_DEG}° oder mehr anders peilt als erwartet. Bei jeder Meldung steht die Zeit, bis du entschieden hast.`)),
      el('div', { class: 't-row' }, el('label', {}, 'Modus'), mod),
    ];
    // vorbereitete Szenarien des Reviers und das freie Szenario in einer Liste
    const FREI = '__frei';
    if (this.wahl !== FREI && !mine.some((x) => x.id === this.wahl)) this.wahl = mine[0]?.id ?? FREI;
    const erfolge = szErfolge();
    const pick = (id: string) => () => { this.wahl = id; this.say(''); this.render(); this.draw(); };
    const liste = el('div', { class: 'sz-liste' },
      ...mine.map((x) => el('label', { class: `sz-radio sz-zeile${x.id === this.wahl ? ' on' : ''}` }, radio('sz-wahl', x.id, x.id === this.wahl, pick(x.id)),
        el('span', {}, x.titel, el('small', { class: 'sz-meta' }, `${'●'.repeat(x.stufe)}${'○'.repeat(3 - x.stufe)} ${STUFE[x.stufe]}${erfolge[x.id] ? ` · ${erfolge[x.id]}× geschafft` : ''}`)))),
      el('label', { class: `sz-radio sz-zeile${this.wahl === FREI ? ' on' : ''}` }, radio('sz-wahl', FREI, this.wahl === FREI, pick(FREI)),
        el('span', {}, '✎ Freies Szenario', el('small', { class: 'sz-meta' }, 'Start, Ziel und Bedingungen selbst wählen'))));
    out.push(el('div', { class: 'l-head' }, 'Szenario'), liste);
    if (this.wahl === FREI) {
      if (!mine.length) out.push(el('p', { class: 't-howto' }, `Für das Revier „${revier.name}“ gibt es noch keine vorbereiteten Szenarien – lege ein freies an.`));
      out.push(...this.renderFrei());
    } else {
      const v = mine.find((x) => x.id === this.wahl)!;
      out.push(el('p', { class: 't-howto' }, v.text),
        el('div', { class: 'm-row l-actions' }, this.btn('Beginnen', 'chip primary', () => this.begin(v, this.modus)),
          ...(v.pilotage ? [this.btn('🎬 Vorführen', 'chip', () => void this.vorfuehren(v), 'Ein ganzer Plan wird Schritt für Schritt vorgeführt und gefahren'), this.btn('? Wie geht das', 'chip', () => this.h.openBook('ansteuerung'))] : [])));
    }
    return out;
  }

  /** Freies Szenario: Start und Ziel aus den Häfen des Reviers oder per Klick in die Karte, dazu die Bedingungen */
  private renderFrei(): HTMLElement[] {
    const ap = this.f.approachPoints(), F = this.frei;
    const pointSel = (which: 'a' | 'b') => {
      const cur = F[which], wer = which === 'a' ? 'Start' : 'Ziel';
      const sel = el('select', { class: 'sz-select' },
        el('option', { value: '' }, '– wählen –'),
        ...ap.map((x, k) => el('option', { value: String(k) }, x.see ? `🌊 ${x.harbour}` : `⚓ ${x.harbour}`)),
        ...(cur?.eigen ? [el('option', { value: 'eigen' }, `📍 ${cur.name}`)] : []));
      sel.value = !cur ? '' : cur.eigen ? 'eigen' : String(ap.indexOf(cur));
      sel.addEventListener('change', () => {
        if (sel.value === 'eigen') return;
        F[which] = sel.value === '' ? null : ap[+sel.value];
        this.draw();
      });
      // Punkt in der Karte: bleibt scharf, bis ein brauchbarer Punkt getroffen ist oder Esc
      const pin = this.btn('📍 in der Karte', 'chip', () => {
        this.say(`${wer}: in die Karte klicken – der Punkt rastet auf freies Wasser in der Nähe ein (Esc bricht ab).`);
        pin.classList.add('on');
        const go = () => this.h.pick((q) => {
          const p = this.f.pointNear(q, which === 'a' ? 'Startpunkt' : 'Zielpunkt');
          if (!p) { this.say(`Dort ist kein freies, tiefes Wasser in der Nähe – näher an ein Fahrwasser klicken (Esc bricht ab).`, 'warn'); go(); return; }
          F[which] = p; this.say(''); this.render(); this.draw();
        }, () => { pin.classList.remove('on'); this.say(''); });
        go();
      }, `${wer} per Klick in die Karte setzen`);
      return el('span', { class: 'sz-point' }, sel, pin);
    };
    const strom = el('select', { class: 'sz-select' }, el('option', { value: '1' }, 'gering'), el('option', { value: '2' }, 'mittel'), el('option', { value: '3' }, 'stark'));
    strom.value = String(F.strom);
    strom.addEventListener('change', () => { F.strom = +strom.value as 1 | 2 | 3; });
    const box = (label: string, key: 'nebel' | 'wind') => {
      const c = el('input', { type: 'checkbox' }); c.checked = F[key];
      c.addEventListener('change', () => { F[key] = c.checked; });
      return el('label', { class: 'sz-check' }, c, ` ${label}`);
    };
    return [
      el('p', { class: 't-howto' }, 'Start und Ziel selbst festlegen – einen Hafen, einen Einstieg von See oder mit 📍 einen Punkt in der Karte.'),
      el('div', { class: 't-row' }, el('label', {}, 'Start'), pointSel('a')),
      el('div', { class: 't-row' }, el('label', {}, 'Ziel'), pointSel('b')),
      el('div', { class: 't-row' }, el('label', {}, 'Strom weicht ab'), strom),
      el('div', { class: 't-row' }, el('label', {}, 'Bedingungen'), box('Nebel unterwegs', 'nebel'), box('Wind dreht über Nacht', 'wind')),
      el('div', { class: 'm-row l-actions' }, this.btn('Freies Szenario beginnen', 'chip primary', () => this.beginFrei(this.modus))),
    ];
  }

  private beginFrei(modus: Modus) {
    const F = this.frei;
    if (!F.a || !F.b) { this.say('Erst Start und Ziel wählen.', 'warn'); return; }
    if (F.a === F.b || Math.hypot(F.a.p[0] - F.b.p[0], F.a.p[1] - F.b.p[1]) < 1) { this.say('Start und Ziel liegen zu dicht beieinander.', 'warn'); return; }
    if (F.a.see && F.b.see) { this.say('Von See nach See ist kein Szenario – einen Hafen oder Punkt an der Küste wählen.', 'warn'); return; }
    // Abweichung des Stroms von der Vorhersage (Modell): Richtung ±, Stärke als Faktor
    const dev = { 1: { set: 10, rate: [0.9, 1.2] as [number, number] }, 2: { set: 20, rate: [1.2, 1.5] as [number, number] }, 3: { set: 35, rate: [1.5, 1.9] as [number, number] } }[F.strom];
    const v: Vorlage = {
      id: 'frei', revier: revier.id, titel: `Frei: ${F.a.harbour} → ${F.b.harbour}`,
      text: `Dein eigenes Szenario von ${F.a.name} nach ${F.b.name}. Strom weicht ${['', 'gering', 'mittel', 'stark'][F.strom]} von der Vorhersage ab${F.nebel ? ', unterwegs kann Nebel aufziehen' : ''}${F.wind ? ', der Wind kann über Nacht drehen' : ''}.`,
      von: F.a.harbour, nach: F.b.harbour, stufe: F.strom,
      strom: dev, kontrolle: 30,
      ...(F.nebel ? { nebel: { ab: [30, 80] as [number, number], sicht: 200 } } : {}),
      ...(F.wind ? { windAmTag: { dreht: 70, bft: 1 } } : {}),
    };
    try { this.begin(v, modus, { a: F.a, b: F.b }); }
    catch { this.say('Zwischen Start und Ziel findet sich kein Weg mit genug Wasser – anderen Start oder anderes Ziel wählen.', 'warn'); }
  }

  private begin(v: Vorlage, modus: Modus, pts?: { a: Point; b: Point }, ausDemo = false) {
    this.v = v; this.modus = modus; this.ausDemo = ausDemo; this.pts = pts;
    if (!ausDemo) zaehle('szenario-start', `${v.id}-${modus}`);
    const T = this.f.create('mittel', 'tag', pts ?? { from: v.von, to: v.nach });
    // Strom am Tag weicht von der Vorhersage ab, wie die Vorlage es will (Richtung mit zufälligem Vorzeichen);
    // im Gezeitenrevier über die Abweichung vom Gezeitenstrom-Modell
    const sgn = Math.random() < 0.5 ? -1 : 1, fac = rnd(v.strom.rate[0], v.strom.rate[1]);
    T.current = { set: norm(T.forecast.set + sgn * v.strom.set), rate: T.forecast.rate * fac };
    if (T.tide) { T.tide.setErr = sgn * v.strom.set; T.tide.rateErr = fac; }
    this.T = T;
    this.planWind = { ...T.wind };
    this.wps = [T.from.p]; this.closed = false; this.legs = [];
    this.leg = 0; this.task = null; this.results = []; this.meldungen = []; this.korrekturen = []; this.handover = []; this.devBase = [];
    this.fogAt = null; this.flachAt = -1e9; this.depths = [];
    this.logBody.replaceChildren();
    this.phase = 'plan';
    this.pp = { flucht: '', ab: '', bis: '', frei: false };
    this.clearing = []; this.verletzt = []; this.verletztAktiv.clear(); this.turns = []; this.abPrev = null;
    this.schritt = 0;
    if (v.pilotage) {
      const P = this.h.proj;
      // Marken: gleicher Index wie in den Kartendaten; wählbar sind Seezeichen, Feuer und Landmarken
      this.pMarks = this.h.data.marks.map((m) => ({ m, p: [P.x(m.lon), P.y(m.lat)] as V, name: waehlbar(m) ? beschreibe(m, false) : '' }));
      // Gefahr: flacher als Tiefgang (im Watt: fällt mehr als 0,5 m trocken)
      this.gefahren = findGefahren(P, (q) => this.f.chartDepth(q), T.route, revier.gezeiten ? -0.5 : T.draft, this.pMarks.filter((x) => x.name));
      this.clearing = this.gefahren.map(() => ({ mark: -1, side: 'max' as const, rwp: '' }));
      this.schritt = 0; this.geprueft = false; this.vorgemacht.clear();
      if (v.beispiel) this.beispiel();
      this.say('');
    } else
    this.say('');
    this.buildLegTable();
    this.render(); this.draw();
    this.h.focus([T.from.p, T.to.p]);
  }

  // ── Planung ──
  private briefing(open: boolean): HTMLElement {
    const T = this.T!, v = this.v!, w = this.planWind!;
    if (v.pilotage) return el('div', { class: 'as-briefing' },
      el('p', {}, el('b', {}, `${T.from.harbour} → ${T.to.harbour}`), ` – ${v.beispiel ? 'Beispiel: die erste Strecke ist vorgemacht.' : 'ohne Kompasskurse, nur nach Marken.'}`),
      el('p', {}, this.gefahren.length ? `Untiefen nahe der Route: ${this.gefahren.map((g) => g.name).join(', ')} – in der Karte rot markiert.` : 'Keine Untiefen dicht an der Route.'),
      el('details', { class: 'l-intro', ...(open ? {} : {}) }, el('summary', {}, 'Boot, Wetter, Strom'),
        el('p', {}, `${T.date}, Ablegen ${fmtTime(T.start)} Uhr. Boot: ${T.boat}, Tiefgang ${kn1(T.draft)} m, ${kn1(T.fdw)} kn. Wind ${windName(w.from)} ${w.bft} Bft. Strom etwa ${fmtCourse(T.forecast.set)} mit ${kn1(T.forecast.rate)} kn.`)));
    return el('details', { class: 'l-intro t-briefing', ...(open ? { open: '' } : {}) },
      el('summary', {}, `Briefing: ${T.from.harbour} → ${T.to.harbour}`),
      el('div', { class: 'l-given-text' },
        el('p', {}, v.text),
        el('p', {}, `${T.date}, Ablegen ${fmtTime(T.start)} Uhr am ${T.from.name}. Ziel: ${T.to.name}. Einen Fluchthafen wählst du im Passage Plan.`),
        el('p', {}, `Boot: ${T.boat}, Tiefgang ${kn1(T.draft)} m, ${kn1(T.fdw)} kn durchs Wasser. Abdrift bei halbem Wind etwa ${w.bft + 1}°, hoch am Wind etwas mehr, vor dem Wind keine.`),
        el('p', {}, `Wetterbericht (Vorabend): Wind ${windName(w.from)} ${w.bft} Bft (${w.txt}).`),
        el('p', {}, `Stromvorhersage: setzt etwa ${fmtCourse(T.forecast.set)} mit ${kn1(T.forecast.rate)} kn – Angaben ohne Gewähr.`),
        el('p', {}, `Wasserstand: ${T.levelFc === 0 ? 'etwa normal (Kartennull)' : `${T.levelFc > 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm gegenüber Kartennull`}. Kompass: Ablenkungstabelle im Bücherschapp.`),
        ...(v.pilotage ? [el('p', {}, `Untiefen nahe der Route (in der Karte rot umkreist): ${this.gefahren.map((g) => `${g.name} bei ${fmtLat(this.h.proj.lat(g.p[1]))}, ${fmtLon(this.h.proj.lon(g.p[0]))}`).join('; ') || 'keine auffälligen'}. Halte dich mit Gefahrenpeilungen davon frei.`)] : [])));
  }

  private renderPlan(): HTMLElement[] {
    const P = this.h.proj;
    const wpRow = el('div', { class: 't-row' },
      ...(this.closed ? [] : [
        ...(this.picking ? [] : [this.btn('➕ Wegpunkte setzen', 'chip', () => this.togglePick(), 'In die Karte klicken setzt Wegpunkte nacheinander; Esc unterbricht')]),
        this.btn('✓ Route fertig', 'chip primary', () => this.closeRoute(), 'Setzen beenden – die letzte Strecke führt zum Ziel')]),
      this.btn('↶ Letzten löschen', 'chip', () => this.dropWp(), this.closed ? 'Das Ziel wieder abhängen, um die Route zu ändern' : 'Den letzten Wegpunkt löschen'));
    const list = el('p', { class: 't-howto' }, this.wps.length < 2 && !this.closed ? 'Noch keine Wegpunkte. Start ist der Ansteuerungspunkt – setze Wegpunkte, die du sicher erkennen kannst (Tonnen, Leitfeuer). „✓ Route fertig“ hängt das Ziel an.'
      : `Wegpunkte: ${this.wps.slice(1, this.closed ? -1 : undefined).map((p, i) => `WP${i + 1} ${fmtLat(P.lat(p[1]))} ${fmtLon(P.lon(p[0]))}`).join(' · ') || '–'}${this.closed ? ' · Ziel' : this.picking ? ' – weiter in die Karte klicken, dann „✓ Route fertig“' : ''}`);
    if (this.pilot) return [this.briefing(true), ...this.renderAnsteuerungPlan(wpRow, list)];
    return this.renderKlassischPlan(wpRow, list);
  }

  /** Klassisches Szenario: Planung in Schritten Briefing → Route → Kurse → Passage Plan → Übergeben; zurück jederzeit */
  private renderKlassischPlan(wpRow: HTMLElement, list: HTMLElement): HTMLElement[] {
    const n = SCHRITTE_KL.length, at = Math.min(this.schritt, n - 1);
    const go = (k: number) => { if (this.picking) { this.picking = false; this.h.cancelPick(); } this.schritt = Math.max(0, Math.min(n - 1, k)); this.render(); this.draw(); };
    const leiste = el('div', { class: 'as-schritte' }, ...SCHRITTE_KL.map((name, i) => {
      const b = this.btn(`${i + 1} ${name}`, `as-schritt${i === at ? ' on' : ''}`, () => go(i));
      b.disabled = i > 1 && !this.closed;
      return b;
    }));
    let inhalt: HTMLElement[];
    switch (at) {
      case 0:
        inhalt = [this.briefing(true)];
        break;
      case 1:
        inhalt = [el('p', { class: 'as-anleitung' }, 'Wegpunkte in die Karte setzen – frei von Land und Flachs, an Stellen, die du sicher erkennst. Dann „✓ Route fertig“.'), wpRow, list];
        break;
      case 2: {
        const table = el('table', { class: 'sz-legs' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Strecke'), el('th', { title: 'Kurs über Grund aus der Karte (KüG)' }, 'KüG'), el('th', { title: 'Distanz in sm' }, 'Distanz'), el('th', { title: 'Steuerkurs für den Steuermann: mit Strom, Abdrift, Missweisung und Ablenkung beschickt. ✎ öffnet das Beschickungsschema.' }, 'MgK ✎'), el('th', {}, ''))),
          this.legTable);
        inhalt = [el('p', { class: 'as-anleitung' }, 'Je Strecke Kurs (KüG) und Distanz aus der Karte, dazu den MgK für den Steuermann – das Schema dazu öffnet ✎. Kurze Strecken im Tonnenstrich mit 👁 auf Sicht.'),
          table, el('div', { class: 't-row' }, this.btn('📒', 'chip', () => this.h.openBook('schema'), 'Spickzettel Beschickung'), this.btn('Ablenkungstabelle', 'chip', () => this.h.openBook('abl'))),
          ...(this.modus === 'uebung' ? [el('p', { class: 't-howto' }, `Toleranzen (Modell): KüG ±${TOL_RWK}°, Distanz ±0,1 sm bzw. 3 %, MgK wie im Törn. Was du im Schema einträgst, wird Schritt für Schritt geprüft.`)] : [])];
        break;
      }
      case 3:
        inhalt = [this.renderPassage()];
        break;
      default:
        inhalt = [el('p', { class: 'as-anleitung' }, this.modus === 'uebung' ? '„Plan prüfen“ zeigt, was noch nicht stimmt – über die Schritte oben springst du zurück und besserst nach. Dann den Plan übergeben.' : 'Im Ernstfall prüft niemand deinen Plan – der Steuermann fährt ihn, wie er ist. Im Zweifel über die Schritte oben noch einmal nachsehen.')];
    }
    const weiter = at < n - 1 ? this.btn('Weiter ▶', 'chip primary', () => go(at + 1)) : this.btn('Plan übergeben', 'chip primary', () => this.handOver(), 'Den Plan dem Steuermann übergeben');
    if (at === 1) weiter.disabled = !this.closed;
    return [leiste, el('div', { class: 'as-inhalt' }, ...inhalt),
      el('div', { class: 'm-row l-actions' },
        ...(at > 0 ? [this.btn('◀ Zurück', 'chip', () => go(at - 1))] : []),
        ...(this.modus === 'uebung' && at === n - 1 ? [this.btn('Plan prüfen', 'chip', () => this.checkPlan(true))] : []),
        weiter)];
  }

  private togglePick() {
    if (this.picking) { this.picking = false; this.h.cancelPick(); this.render(); return; }
    if (this.closed) { this.say('Die Route ist fertig – zum Ändern erst mit „↶ Letzten löschen“ das Ziel abhängen.', 'warn'); return; }
    this.picking = true; this.render();
    const next = () => this.h.pick((q) => {
      if (!this.picking) return;
      this.wps.push(q); this.buildLegTable(); this.draw(); this.render();
      next();
    }, () => { this.picking = false; this.render(); });
    next();
  }
  private dropWp() {
    if (this.closed) this.closed = false;
    else if (this.wps.length > 1) this.wps.pop();
    this.buildLegTable(); this.draw(); this.render();
  }
  private closeRoute() {
    if (this.closed) return;
    if (this.picking) { this.picking = false; this.h.cancelPick(); }
    this.wps.push(this.T!.to.p); this.closed = true;
    this.buildLegTable(); this.draw(); this.render();
    this.h.focus(this.wps);
  }
  /** Strecken: nur bei geschlossener Route alle, sonst bis zum letzten Wegpunkt */
  private buildLegTable() {
    const n = this.wps.length - 1, old = this.legs;
    this.legs = Array.from({ length: n }, (_, i) => old[i] ?? { rwk: '', dist: '', mgk: '', sch: {}, sicht: false, help: new Set(), pilot: { mark: -1, rwp: '', ab: -1, abRwp: '' } });
    this.legInputs = []; this.legStatus = []; this.legSchema = []; this.legSicht = [];
    const field = (ph: string) => el('input', { type: 'text', inputmode: 'decimal', placeholder: ph, autocomplete: 'off', spellcheck: 'false', class: 't-mgk' });
    this.legTable.replaceChildren(...this.legs.flatMap((L, i) => {
      const clear = () => { this.legStatus[i].textContent = ''; this.legSchema[i]?.marks.forEach((m) => { m.textContent = ''; m.title = ''; }); };
      const inp = (k: 'rwk' | 'dist' | 'mgk', ph: string) => {
        const x = field(ph);
        x.value = L[k];
        x.addEventListener('input', () => { L[k] = x.value; if (k === 'mgk') sm.value = x.value; if (k === 'rwk') kueg.textContent = x.value || '—'; clear(); });
        return x;
      };
      const ins = [inp('rwk', '000'), inp('dist', '0,0'), inp('mgk', '000')];
      this.legInputs.push(ins);
      const st = el('td', { class: 'sz-st' });
      this.legStatus.push(st);
      // Schema: aufklappbar unter der Strecke; MgK ist mit der Spalte verbunden
      const marks = new Map<string, HTMLElement>(), schIns: HTMLInputElement[] = [];
      const kueg = el('span', { class: 'sz-sch-ro' }, L.rwk || '—');
      const sm = field('000'); sm.value = L.mgk;
      sm.addEventListener('input', () => { L.mgk = sm.value; ins[2].value = sm.value; clear(); });
      const grid = el('div', { class: 'sz-schema' }, ...SCHEMA.map((r) => {
        const mark = el('span', { class: 'sz-st' }); marks.set(r.k, mark);
        let ctl: HTMLElement;
        if (r.k === 'KueG') ctl = kueg;
        else if (r.k === 'MgK') ctl = sm;
        else {
          const key = r.k, x = field(PLACEHOLDER[key] ?? (r.signed ? '±0' : '000'));
          x.value = L.sch[key] ?? '';
          x.addEventListener('input', () => { L.sch[key] = x.value; clear(); });
          schIns.push(x); ctl = x;
        }
        const help = r.k === 'Zeit' ? this.btn('🧮', 'sz-help', () => this.openRechner(i), 'Fahrzeit und ETA rechnen – mit der 6-Minuten-Regel oder dem Rechner')
          : r.k === 'KdW' || r.k === 'BW' ? this.btn('📐', 'sz-help', () => this.openSketch(i, r.k as 'KdW' | 'BW'), r.k === 'KdW' ? 'Stromdreieck auf dem Schmierzettel skizzieren – Hilfe, wird in der Nachbesprechung erwähnt' : 'Abdrift auf dem Schmierzettel skizzieren – Hilfe, wird in der Nachbesprechung erwähnt') : el('span', {});
        return el('div', { class: 'sz-sch-row' }, el('b', {}, r.label), ctl, el('small', {}, r.hint), help, mark);
      }));
      const row = el('tr', { class: 'sz-sch', hidden: '' }, el('td', { colspan: '5' }, grid));
      this.legSchema.push({ row, ins: schIns, marks, mgk: sm });
      const toggle = el('button', { type: 'button', class: 'sz-schbtn', title: 'Beschickungsschema für diese Strecke auf- und zuklappen' }, '✎');
      toggle.addEventListener('click', () => { if (!L.sicht) row.hidden = !row.hidden; });
      const len = rhumb(this.h.proj, this.wps[i][0], this.wps[i][1], this.wps[i + 1][0], this.wps[i + 1][1]).nm;
      const eye = el('button', { type: 'button', class: 'sz-schbtn', title: len <= SICHT_NM ? 'Auf Sicht: Der Steuermann folgt dem Tonnenstrich bis zum nächsten Wegpunkt – ohne Kompasskurs. Nur bei Sicht!' : `Auf Sicht nur für Strecken bis ${SICHT_NM} sm (Modell)` }, '👁');
      const showSicht = () => {
        eye.classList.toggle('on', L.sicht);
        ins.forEach((x) => { x.hidden = L.sicht; });
        toggle.hidden = L.sicht;
        if (L.sicht) row.hidden = true;
        sichtTxt.hidden = !L.sicht;
      };
      const sichtTxt = el('span', { class: 'sz-sicht', hidden: '' }, 'auf Sicht im Tonnenstrich');
      eye.disabled = len > SICHT_NM && !L.sicht;
      eye.addEventListener('click', () => { L.sicht = !L.sicht; showSicht(); clear(); });
      this.legSicht.push(eye);
      const to = this.closed && i === n - 1 ? 'Ziel' : `WP${i + 1}`;
      const tr = el('tr', {}, el('td', {}, `${i === 0 ? 'Start' : `WP${i}`} → ${to}`), el('td', {}, ins[0]), el('td', {}, ins[1]), el('td', { class: 'sz-mgkcell' }, ins[2], sichtTxt, toggle, eye), st);
      showSicht();
      return [tr, row];
    }));
    this.lockLegs();
  }
  /** unterwegs: erledigte und laufende Strecken fest; kommende darf der Navigator noch ändern */
  private lockLegs() {
    this.legInputs.forEach((row, i) => row.forEach((x, k) => { x.disabled = this.phase === 'ende' || (this.phase === 'fahrt' && (k < 2 || i <= this.leg)); }));
    this.legSchema.forEach((sc, i) => [...sc.ins, sc.mgk].forEach((x) => { x.disabled = this.phase === 'ende' || (this.phase === 'fahrt' && i <= this.leg); }));
    this.legSicht.forEach((b, i) => { if (this.phase === 'ende' || (this.phase === 'fahrt' && i <= this.leg)) b.disabled = true; });
  }

  private checkLeg(i: number): LegCheck {
    const T = this.T!, P = this.h.proj, a = this.wps[i], b = this.wps[i + 1], L = this.legs[i];
    const r = rhumb(P, a[0], a[1], b[0], b[1]);
    const rwk = parseCourse(L.rwk), dist = parseNm(L.dist), mgk = parseCourse(L.mgk);
    // Land und Flachs entlang der Strecke (Kartentiefe + Wasserstand gegen Tiefgang + 0,3 m). Im Gezeitenrevier mit der
    // vorausberechneten Höhe der Gezeit und dem angesagten Windstau zur ungefähren Uhrzeit an der Stelle (Fahrt durchs Wasser ab Abfahrt)
    let land = false, flach = false;
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3));
    const before = this.wps.slice(0, i).reduce((s, q, k) => s + rhumb(P, q[0], q[1], this.wps[k + 1][0], this.wps[k + 1][1]).nm, 0);
    for (let k = 1; k < n; k++) {
      const q: V = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      if (this.h.onLand(P.lon(q[0]), P.lat(q[1]))) { land = true; continue; }
      let level = T.level;
      if (T.tide) { const t = T.start + ((before + (r.nm * k) / n) / T.fdw) * 60; level = heightAt(P.lon(q[0]), P.lat(q[1]), this.f.abs(T, t)) + T.tide.setupFc; }
      if (this.f.chartDepth(q) + level < T.draft + 0.3) flach = true;
    }
    return {
      rwk: L.sicht || (rwk !== null && Math.abs(adiff(rwk, r.course)) <= TOL_RWK),
      dist: L.sicht || (dist !== null && Math.abs(dist - r.nm) <= tolNm(r.nm)),
      mgk: L.sicht || mgk === null ? null : this.f.diagnose(T, Math.round(mgk) % 360, Math.round(rwk ?? r.course) % 360, 'KueG', { p: a, t: T.start }),
      land, flach, trueRwk: r.course, trueNm: r.nm, filled: L.sicht || (rwk !== null && dist !== null && mgk !== null),
    };
  }
  /** Schema einer Strecke Schritt für Schritt prüfen – nur ausgefüllte Felder; Rechenschritte gegen die eigenen Werte,
   *  Strom, Abdrift, Missweisung und Ablenkung gegen Vorhersage, Briefing und Tabelle. Liefert Feld → Hinweis */
  private checkSchema(i: number): Map<string, string> {
    const T = this.T!, L = this.legs[i], a = this.wps[i], out = new Map<string, string>();
    const c = (k: SchKey) => (L.sch[k]?.trim() ? parseCourse(L.sch[k]!) : null);
    const sg = (k: SchKey) => (L.sch[k]?.trim() ? parseSigned(L.sch[k]!) : null);
    const has = (k: SchKey) => !!L.sch[k]?.trim();
    const arith = (got: number | null, want: number | null, k: string, how: string) => { if (got !== null && want !== null && Math.abs(adiff(got, want)) > 1) out.set(k, `nachrechnen: ${how}`); };
    for (const k of ['KdW', 'rwK', 'mwK'] as SchKey[]) if (has(k) && c(k) === null) out.set(k, 'dreistellig in Grad, z. B. 047');
    for (const k of ['BW', 'Mw', 'Abl'] as SchKey[]) if (has(k) && sg(k) === null) out.set(k, 'mit Vorzeichen, z. B. +3 oder −2');
    const kueg = parseCourse(L.rwk), kdw = c('KdW'), bw = sg('BW'), rwk = c('rwK'), mw = sg('Mw'), mwk = c('mwK'), abl = sg('Abl'), mgk = parseCourse(L.mgk);
    // KdW aus dem Stromdreieck mit der Vorhersage am Start der Strecke
    if (kdw !== null && kueg !== null) {
      const ha = holdAgainst(kueg, T.fdw, this.f.currentAt(T, a, T.start, false));
      if (ha && Math.abs(adiff(kdw, ha.kdw)) > 3) out.set('KdW', Math.abs(adiff(kdw, kueg)) <= 1 ? 'Strom nicht vorgehalten – der KüG ist kein KdW' : 'passt nicht zum Stromdreieck mit der Stromvorhersage');
    }
    if (bw && kdw !== null) {
      const want = this.f.bwForKdw(T, kdw), side = adiff(T.wind.from, norm(kdw - want)) < 0 ? 'Backbord' : 'Steuerbord';
      if (bw.noSign && bw.v !== 0) out.set('BW', 'Vorzeichen fehlt');
      else if (want !== 0 && Math.sign(bw.v) === -Math.sign(want)) out.set('BW', `Vorzeichen verdreht – der Wind kommt von ${side}`);
      else if (Math.abs(bw.v - want) > 2.5) out.set('BW', want === 0 ? 'vor dem Wind gibt es keine Abdrift' : 'Betrag passt nicht – Abdrift nach Briefing und Windeinfall');
    }
    if (bw && !bw.noSign) arith(rwk, kdw === null ? null : norm(kdw - bw.v), 'rwK', 'rwK = KdW − BW');
    if (mw) {
      const want = mwFor(this.h.meta, this.f.year);
      if (mw.noSign && mw.v !== 0) out.set('Mw', 'Vorzeichen fehlt (E +, W −)');
      else if (Math.abs(mw.v - want) > 0.5) out.set('Mw', Math.abs(mw.v + want) <= 0.5 ? 'Vorzeichen verdreht – Ost ist +' : 'Wert aus der Kompassrose der Karte, aufs Jahr umgerechnet');
      else arith(mwk, rwk === null ? null : norm(rwk - mw.v), 'mwK', 'mwK = rwK − Mw');
    }
    if (abl && mwk !== null) {
      const ok = [ablAt(mwk), ...(mgk !== null ? ablSet(mgk) : [])];
      if (abl.noSign && abl.v !== 0) out.set('Abl', 'Vorzeichen fehlt (E +, W −)');
      else if (!ok.some((v) => Math.abs(v - abl.v) < 0.5)) out.set('Abl', ok.some((v) => Math.abs(v + abl.v) < 0.5) ? 'Vorzeichen verdreht – so steht es in der Tabelle' : 'Wert aus der Ablenkungstabelle beim Kompasskurs ablesen');
      else arith(mgk, norm(mwk - abl.v), 'MgK', 'MgK = mwK − Abl');
    }
    // Fahrt über Grund, Fahrzeit, ETA
    const fueg = has('FueG') ? parseKn(L.sch.FueG!) : null, zeit = has('Zeit') ? parseDauer(L.sch.Zeit!) : null, eta = has('ETA') ? parseTime(L.sch.ETA!) : null;
    if (has('FueG') && fueg === null) out.set('FueG', 'in Knoten, z. B. 5,4');
    if (has('Zeit') && zeit === null) out.set('Zeit', 'als h:mm oder in Minuten, z. B. 1:20');
    if (has('ETA') && eta === null) out.set('ETA', 'als Uhrzeit, z. B. 11:35');
    if (fueg !== null && kueg !== null) {
      const ha = holdAgainst(kueg, T.fdw, this.f.currentAt(T, a, T.start, false));
      if (ha && Math.abs(fueg - ha.fueg) > 0.3) out.set('FueG', Math.abs(fueg - T.fdw) < 0.05 ? 'das ist die Fahrt durchs Wasser – über Grund kommt der Strom dazu (A bis B im Stromdreieck)' : 'passt nicht zum Stromdreieck (A bis B)');
    }
    const dist = parseNm(L.dist);
    if (zeit !== null && fueg && dist !== null && Math.abs(zeit - (dist / fueg) * 60) > Math.max(2, zeit * 0.03)) out.set('Zeit', 'nachrechnen: Zeit = Distanz ÷ FüG');
    if (eta !== null && zeit !== null) {
      const prev = this.prevEta(i);
      if (prev !== null && Math.abs(adiffMin(eta, prev + zeit)) > 2) out.set('ETA', `nachrechnen: ${i === 0 ? 'Abfahrt' : 'ETA davor'} ${fmtTime(prev)} + Zeit`);
    }
    return out;
  }
  /** Hilfe im Schema: Stromdreieck (KdW) oder Abdrift (BW) Schritt für Schritt auf dem Schmierzettel */
  private openSketch(i: number, k: 'KdW' | 'BW') {
    const T = this.T!, L = this.legs[i], kueg = parseCourse(L.rwk);
    const title = `📐 ${k === 'KdW' ? 'Stromdreieck' : 'Abdrift'} – Strecke ${i + 1}`;
    if (kueg === null) { this.showSketch(title, null, 'Erst den Kurs der Strecke (KüG) aus der Karte eintragen.'); return; }
    const cur = this.f.currentAt(T, this.wps[i], T.start, false), ha = holdAgainst(kueg, T.fdw, cur);
    L.help.add(k);
    if (k === 'KdW') {
      const sk = stromSkizze(kueg, T.fdw, cur);
      this.showSketch(title, sk, sk ? `Stromvorhersage am Start der Strecke: ${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn. Fahrt durchs Wasser ${kn1(T.fdw)} kn.` : `Der vorhergesagte Strom (${fmtCourse(cur.set)}, ${kn1(cur.rate)} kn) ist zu stark für ${kn1(T.fdw)} kn Fahrt auf diesem Kurs.`);
    } else {
      const kdw = parseCourse(L.sch.KdW ?? '') ?? ha?.kdw ?? kueg;
      this.showSketch(title, abdriftSkizze(kdw, T.wind.from, this.f.bwForKdw(T, kdw)), `Wind ${windName(T.wind.from)} ${T.wind.bft} Bft. Abdrift laut Briefing ${T.leeway}° bei halbem Wind, hoch am Wind etwas mehr, vor dem Wind keine (Modell). ${parseCourse(L.sch.KdW ?? '') === null ? 'Gezeichnet mit dem KdW aus dem Stromdreieck – trag deinen KdW ein, dann nimmt die Skizze ihn.' : 'Gezeichnet mit deinem KdW.'}`);
    }
  }
  /** Schmierzettel zeigen: Schritt für Schritt aufdecken */
  private showSketch(title: string, sk: Skizze | null, intro: string, extra: HTMLElement[] = []) {
    const text = el('p', { class: 'sz-steptext' });
    let at = 0;
    const show = () => {
      sk!.steps.forEach((st, n) => st.show.forEach((e) => { e.style.display = n <= at ? '' : 'none'; }));
      text.textContent = sk!.steps[at].text;
      prev.disabled = at === 0; next.disabled = at === sk!.steps.length - 1;
    };
    const prev = this.btn('◀ Schritt', 'chip', () => { at--; show(); }), next = this.btn('Schritt ▶', 'chip primary', () => { at++; show(); });
    const all = this.btn('Alles', 'chip', () => { at = sk!.steps.length - 1; show(); });
    this.sketch.replaceChildren(
      el('div', { class: 'm-title' }, el('span', {}, title), this.btn('×', 'm-close', () => { this.sketch.hidden = true; }, 'Schmierzettel weglegen')),
      el('p', { class: 't-howto' }, intro),
      ...(sk ? [el('div', { class: 'sz-paperwrap' }, sk.svg), text, el('div', { class: 'm-row l-actions' }, prev, next, all)] : []),
      ...extra,
      ...(extra.length ? [] : [el('p', { class: 't-howto' }, 'Am Kartentisch zeichnet man das Stromdreieck meist direkt in die Karte, am Startpunkt der Strecke, mit Kursdreieck und Zirkel; die Seemeilen nimmt man an der Breitenskala ab. Ist dort kein Platz oder der Maßstab zu klein, nimmt man ein Koppelblatt oder Millimeterpapier mit eigenem Maßstab (z. B. 1 kn = 1 cm) und überträgt nur die Richtung mit dem Kursdreieck in die Karte.')]));
    this.sketch.hidden = false;
    if (sk) show();
  }

  /** Abfahrt (erste Strecke) bzw. ETA der Strecke davor; null, wenn die nicht eingetragen ist */
  private prevEta(i: number): number | null {
    if (i === 0) return this.T!.start;
    const p = this.legs[i - 1];
    // ist die ETA davor schon falsch, wird von ihr aus nicht weiter geprüft – der Folgefehler zählt nicht doppelt
    return p.sicht || !p.sch.ETA?.trim() || this.checkSchema(i - 1).has('ETA') ? null : parseTime(p.sch.ETA);
  }
  /** Rechenhilfe für Fahrzeit und ETA: 6-Minuten-Regel und ein kleiner Rechner (zählt nicht als Hilfe) */
  private openRechner(i: number) {
    const L = this.legs[i], prev = this.prevEta(i);
    const dIn = el('input', { type: 'text', inputmode: 'decimal', class: 't-mgk', placeholder: '0,0' }), vIn = el('input', { type: 'text', inputmode: 'decimal', class: 't-mgk', placeholder: '0,0' });
    dIn.value = L.dist; vIn.value = L.sch.FueG ?? '';
    const out = el('div', { class: 'sz-calc' });
    const calc = () => {
      const d = parseNm(dIn.value), v = parseKn(vIn.value);
      if (d === null || !v) { out.replaceChildren(el('p', {}, 'Distanz (sm) und Fahrt über Grund (kn) eintragen.')); return; }
      const six = v / 10, n = d / six, min = (d / v) * 60, perNm = 60 / v;
      out.replaceChildren(
        el('p', {}, el('b', {}, '6-Minuten-Regel: '), `In 6 Minuten – einer Zehntelstunde – legt man ein Zehntel der Fahrt zurück: bei ${kn1(v)} kn also ${fmt2(six)} sm. ${kn1(d)} sm ÷ ${fmt2(six)} sm = ${fmt1(n)} Abschnitte × 6 min = ${Math.round(min)} min.`),
        el('p', {}, el('b', {}, 'Minuten je Seemeile: '), `60 ÷ ${kn1(v)} ≈ ${fmt1(perNm)} min je sm; × ${kn1(d)} sm ≈ ${Math.round(min)} min.`),
        el('p', { class: 'sz-result' }, `Fahrzeit ${fmtDauer(min)}${prev !== null ? ` · ETA ${fmtTime(prev)} + ${fmtDauer(min)} = ${fmtTime(prev + min)}` : ''}`));
    };
    dIn.addEventListener('input', calc); vIn.addEventListener('input', calc); calc();
    this.showSketch(`🧮 Fahrzeit und ETA – Strecke ${i + 1}`, null, `Fahrzeit = Distanz ÷ Fahrt über Grund. ${prev !== null ? `${i === 0 ? 'Abfahrt' : 'ETA davor'}: ${fmtTime(prev)}.` : 'Die ETA davor fehlt noch.'} Am Kartentisch rechnet man im Kopf, mit der Fahrtrechenscheibe oder dem Taschenrechner – das zählt nicht als Hilfe.`,
      [el('div', { class: 't-row' }, el('label', {}, 'Distanz (sm)'), dIn), el('div', { class: 't-row' }, el('label', {}, 'FüG (kn)'), vIn), out]);
  }

  /** Prüfzeichen im Schema setzen (✓ für ausgefüllte, richtige Felder) und bei Fehlern aufklappen */
  private markSchema(i: number, errs: Map<string, string>) {
    const sc = this.legSchema[i], L = this.legs[i];
    if (!sc) return;
    for (const [k, m] of sc.marks) {
      const filled = k === 'KueG' ? false : k === 'MgK' ? !!L.mgk.trim() : !!L.sch[k as SchKey]?.trim();
      const e = errs.get(k);
      m.textContent = e ? '✗' : filled ? '✓' : ''; m.title = e ?? ''; m.className = `sz-st ${e ? 't-bad' : 't-ok'}`;
    }
    if (errs.size) sc.row.hidden = false;
  }

  /** Plan prüfen; full: alles (Übungsmodus), sonst nur Vollständigkeit und Land (immer) */
  private checkPlan(full: boolean): boolean {
    if (!this.closed) { this.say('Erst die Route fertigstellen: „✓ Route fertig“.', 'warn'); return false; }
    if (this.pilot) return this.checkPilotPlan(full);
    let ok = true;
    const notes: string[] = [];
    this.legs.forEach((_, i) => {
      const c = this.checkLeg(i), st = this.legStatus[i], name = `Strecke ${i + 1}`;
      const bad: string[] = [];
      if (!c.filled) bad.push('Werte fehlen');
      if (c.land) bad.push('führt über Land');
      if (full && c.flach) bad.push('zu flach');
      if (full && !this.legs[i].sicht) {
        const sch = this.checkSchema(i);
        this.markSchema(i, sch);
        for (const [k, t] of sch) bad.push(`${k}: ${t}`);
        if (c.filled && !c.rwk) bad.push('KüG');
        if (c.filled && !c.dist) bad.push('Distanz');
        if (c.mgk && !c.mgk.ok) bad.push('MgK');
      }
      st.textContent = bad.length ? '✗' : full ? '✓' : '';
      st.className = `sz-st ${bad.length ? 't-bad' : 't-ok'}`;
      st.title = bad.join(', ');
      // stimmt das Schema nicht, zeigt es den Fehler genauer als die Diagnose des MgK
      if (bad.length) { ok = false; notes.push(`${name}: ${bad.join(', ')}${full && c.mgk && !c.mgk.ok && !bad.some((b) => b.includes(':')) ? ` – ${c.mgk.text}` : ''}`); }
    });
    // Passage Plan: Hinweise, die die Übergabe nicht aufhalten (die Nachbesprechung führt sie auf)
    const pp = full ? this.checkPassage().map((x) => `Passage Plan: ${x}`) : [];
    if (ok) this.say(full ? (pp.length ? `Kurse in Ordnung. ${pp.join(' · ')}` : 'Plan geprüft: alles in Ordnung.') : '', full ? (pp.length ? 'warn' : 'ok') : '');
    else this.say([...notes, ...pp].join(' · '), 'warn');
    return ok;
  }

  private handOver() {
    if (this.picking) { this.picking = false; this.h.cancelPick(); }
    if (!this.checkPlan(this.modus === 'uebung')) return;
    this.handover = this.legs.map((_, i) => this.checkLeg(i));
    this.phase = 'ablegen';
    const T = this.T!, v = this.v!;
    if (v.windAmTag && T.wind.from === this.planWind!.from) {
      const bft = Math.max(2, Math.min(6, T.wind.bft + v.windAmTag.bft));
      T.wind = { from: norm(T.wind.from + (Math.random() < 0.5 ? -1 : 1) * v.windAmTag.dreht), bft, txt: bft <= 3 ? 'schwach' : bft === 4 ? 'mäßig' : bft === 5 ? 'frisch' : 'stark' };
      T.leeway = bft + 1;
    }
    this.render();
  }

  // ── Vor dem Ablegen ──
  private renderAblegen(): HTMLElement[] {
    const T = this.T!, w = this.planWind!, changed = T.wind.from !== w.from || T.wind.bft !== w.bft;
    return [
      this.briefing(false),
      el('p', {}, `Wetterbericht am Morgen: Wind ${windName(T.wind.from)} ${T.wind.bft} Bft (${T.wind.txt}).`),
      changed ? el('div', { class: 'l-summary warn' }, `Steuermann: „Der Wind ist anders als gestern Abend angesagt (${windName(w.from)} ${w.bft} Bft). Stimmen die Kurse noch? Die Abdrift ist jetzt etwa ${T.leeway}° bei halbem Wind.“`)
        : el('div', { class: 'l-summary' }, 'Steuermann: „Wetter wie angesagt. Von mir aus kann es losgehen.“'),
      el('div', { class: 'm-row l-actions' },
        this.btn('Plan anpassen', 'chip', () => { this.phase = 'plan'; this.legStatus.forEach((x) => { x.textContent = ''; }); this.render(); }, 'Zurück zur Planung'),
        this.btn('Leinen los', 'chip primary', () => this.castOff())),
    ];
  }

  private castOff() {
    const T = this.T!, v = this.v!;
    this.handover = this.legs.map((_, i) => this.checkLeg(i));
    this.phase = 'fahrt';
    this.leg = 0; this.legLog = T.log; this.lastOrt = T.t;
    this.devBase = this.legs.map(() => 0);
    this.fogAt = v.nebel ? T.t + rint(v.nebel.ab[0], v.nebel.ab[1]) : null;
    this.addEntry('start', `${T.from.eigen || T.from.see ? `Los am ${T.from.name}` : `Ausgelaufen aus ${T.from.harbour}, am ${T.from.name}`}. Ziel: ${T.to.name}. Wind ${windName(T.wind.from)} ${T.wind.bft} Bft.`, { pos: T.from.p, truth: T.from.p });
    this.nebelSicht.clear();
    this.startLeg(0, null);
    this.say('Der Steuermann fährt deinen Plan. „▶ Weiter“ lässt die Zeit laufen, bis er sich meldet.');
    this.lockLegs();
    this.render(); this.draw();
  }

  // ── Unterwegs ──
  private wpName(i: number) { return i >= this.wps.length - 1 ? 'Ziel' : `WP${i}`; }
  /** Strecke i beginnen: auf Sicht im Tonnenstrich oder nach Kompass – mgk: vom Navigator gegeben (sonst Plan) */
  private startLeg(i: number, mgk: number | null) {
    const T = this.T!, L = this.legs[i];
    this.leg = i; this.legLog = T.log;
    if (this.pilot && mgk === null) { this.startPilotLeg(i); this.lockLegs(); return; }
    if (L.sicht && !T.fog && mgk === null) {
      T.steer = { p: this.wps[i + 1], m: null, label: this.wpName(i + 1), line: this.wps[i] };
      this.addEntry('kurs', `Strecke ${i + 1}: auf Sicht im Tonnenstrich bis ${this.wpName(i + 1)}`);
    } else {
      T.steer = null;
      const plan = parseCourse(L.mgk);
      T.mgk = Math.round(mgk ?? plan ?? T.mgk ?? 0) % 360;
      if (L.sicht && T.fog) {
        this.nebelSicht.add(i);
        if (mgk === null) this.newTask('nebel', `Die nächste Strecke wollten wir auf Sicht fahren – im Nebel sehe ich die Tonnen nicht. Ich brauche einen Kompasskurs bis ${this.wpName(i + 1)}.`, false, true);
      }
      this.addEntry('kurs', `Strecke ${i + 1}: MgK ${fmtCourse(T.mgk)}${mgk !== null && plan !== null && plan !== mgk ? ` (Plan: ${L.mgk})` : ''}${L.sicht ? ' – geplant war auf Sicht' : ''}`);
      if (mgk !== null && (L.sicht || plan !== mgk)) this.korrekturen.push({ t: T.t, leg: i, mgk });
    }
    this.mgkIn.value = T.mgk === null ? '' : fmtCourse(T.mgk).replace('°', '');
    this.lockLegs();
  }
  /** Distanz der Strecke nach Plan; auf Sicht nach der Karte (der Steuermann braucht sie nur, wenn er doch nach Kompass fährt) */
  private legNm(i: number) { const L = this.legs[i]; return L.sicht ? this.handover[i]?.trueNm ?? 0 : parseNm(L.dist) ?? 0; }

  private renderFahrt(): HTMLElement[] {
    const T = this.T!, A = this.task;
    const status = el('div', { class: 't-status' },
      el('span', {}, el('b', {}, fmtTime(T.t)), ' Uhr'),
      el('span', {}, 'Logge ', el('b', {}, `${kn1(T.log)} sm`)),
      T.steer ? el('span', {}, 'Kurs ', el('b', {}, this.pilot ? 'Leitlinie' : 'auf Sicht'), ` ${this.pilot ? '' : 'bis '}${T.steer.label}`) : el('span', {}, 'MgK ', el('b', {}, T.mgk === null ? '—' : fmtCourse(T.mgk))),
      el('span', {}, `Strecke ${Math.min(this.leg + 1, this.legs.length)}/${this.legs.length}`),
      T.fog ? el('span', {}, '🌫️ Nebel') : null);
    const sm = A ? el('div', { class: 'sz-steuermann' },
      el('div', { class: 'sz-art' }, ART_TXT[A.art]), el('div', {}, `Steuermann: „${A.text}“`),
      el('div', { class: 'sz-todo' },
        A.needOrt ? el('span', { class: A.ortDone ? 'done' : '' }, `${A.ortDone ? '✓' : '○'} Ort eintragen`) : null,
        A.needKurs ? el('span', { class: A.kursDone ? 'done' : '' }, `${A.kursDone ? '✓' : '○'} Kurs freigeben`) : null)) : null;
    const tools = el('div', { class: 't-controls' },
      el('div', { class: 't-row' }, el('label', {}, 'Ort'), this.btn('📍 Ort eintragen', 'chip', () => this.plot()), this.ortArt),
      el('div', { class: 't-row' }, el('label', {}, 'Peilen'),
        this.btn('🎯 in der Karte', 'chip', () => this.bearing(), 'Schnell peilen: ein Objekt in der Karte anklicken'),
        this.btn('👀 Rundumblick', 'chip', () => this.look(), 'Rundumblick vom Boot (C)'),
        this.btn('🧭 Peilkompass', 'chip', () => this.optic('compass'), 'Handpeilkompass im Rundumblick (P)'),
        this.btn('🔭', 'chip', () => this.optic('binos'), 'Fernglas 7×50 (G)'),
        this.btn('Lotung', 'chip', () => this.sounding())),
      el('div', { class: 't-row' }, el('label', {}, 'Steuerkurs MgK'), this.mgkIn, this.btn('Kurs freigeben', 'chip', () => this.setKurs(), 'Dem Steuermann einen neuen Kompasskurs geben (Enter)')),
      ...(this.pilot ? [el('div', { class: 't-row' }, el('label', {}, 'Leitlinie'),
        ...(T.steer && this.leg < this.legs.length - 1 ? [this.btn('↷ Jetzt abbiegen', 'chip primary', () => this.jetztAbbiegen(), 'Die Abbiegemarke steht in der geplanten Peilung – auf die nächste Leitlinie')] : []),
        ...(!T.steer && this.leg < this.legs.length ? [this.btn('↩ Leitlinie wieder aufnehmen', 'chip', () => { this.task = null; this.startPilotLeg(this.leg); this.say('Der Steuermann hält wieder auf die Leitmarke.'); this.render(); this.draw(); }, 'Der Steuermann steuert zurück auf die Leitlinie dieser Strecke')] : []))] : []),
      el('div', { class: 't-row' }, el('label', {}, 'Zeit'),
        ...(this.pilot ? [this.btn('▶ 1 min', 'chip', () => this.weiter(1), 'Eine Minute weiter – dann die Abbiegemarke peilen'), this.btn('▶ 5 min', 'chip', () => this.weiter(5))] : []),
        this.btn(this.pilot ? '▶▶ bis Meldung' : '▶ Weiter', 'chip primary', () => this.weiter(), 'Weiterfahren, bis der Steuermann sich meldet')));
    const plan = el('details', { class: 'l-intro' }, el('summary', {}, 'Plan (kommende Strecken lassen sich noch ändern)'),
      el('table', { class: 'sz-legs' }, el('thead', {}, el('tr', {}, el('th', {}, 'Strecke'), el('th', {}, 'KüG'), el('th', {}, 'Distanz'), el('th', {}, 'MgK'), el('th', {}, ''))), this.legTable));
    return [this.briefing(false), status, ...(sm ? [sm] : []), tools, plan,
      el('div', { class: 'm-row l-actions' }, this.btn('Szenario beenden', 'chip', () => this.finish('ende')))];
  }

  private newTask(art: AufgabeArt, text: string, needOrt: boolean, needKurs: boolean) {
    const T = this.T!;
    this.task = { art, t: T.t, text, needOrt, needKurs, ortDone: false, kursDone: false };
    this.meldungen.push({ t: T.t, leg: this.leg, art, text });
    this.addEntry('info', `Steuermann: ${text}`);
  }
  private taskOpen(): string | null {
    const A = this.task;
    if (!A) return null;
    const miss = [A.needOrt && !A.ortDone ? 'einen Ort eintragen' : '', A.needKurs && !A.kursDone ? 'einen Kurs freigeben' : ''].filter(Boolean);
    return miss.length ? `Der Steuermann wartet: erst ${miss.join(' und ')}.` : null;
  }

  /** Zeit laufen lassen, minutenweise, bis der Steuermann etwas meldet (höchstens 4 h) */
  private weiter(limit = 240) {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    const open = this.taskOpen();
    if (open) { this.say(open, 'warn'); return; }
    const advance = (this.task?.art === 'wegpunkt' || this.task?.art === 'abbiegen') && !this.task.needKurs;
    this.task = null;
    if (advance) this.startLeg(this.leg + 1, null);
    if (this.task) { this.say(this.taskHint((this.task as Aufgabe).art)); this.render(); this.draw(); return; }
    if (T.mgk === null && !T.steer) { this.say('Erst einen Kurs freigeben.', 'warn'); return; }
    for (let m = 0; m < limit && !this.task; m++) {
      const r = this.f.run(T, 1, false, this.io);
      if (r.end) { this.finish(r.end); return; }
      // auf Sicht am Wegpunkt angekommen: der Ort ist bekannt, weiter mit der nächsten Strecke
      if (r.stop && !T.steer && this.legs[this.leg]?.sicht && !this.nebelSicht.has(this.leg)) {
        this.addEntry('ort', `${this.wpName(this.leg + 1)} auf Sicht erreicht`, { pos: this.wps[this.leg + 1], truth: T.pos, sym: 'ob' });
        this.lastOrt = T.t;
        if (this.leg + 1 < this.legs.length) this.startLeg(this.leg + 1, null);
      }
      this.depths.push(this.f.waterAt(T, T.pos));
      if (this.depths.length > 10) this.depths.shift();
      if (this.pilot && this.pilotStep()) break;
      if (r.alarm) { this.newTask('alarm', `Echolot-Alarm! Nur noch ${kn1(Math.max(0, T.sound[T.sound.length - 1]))} m. Ich brauche sofort einen neuen Kurs – wohin?`, false, true); break; }
      this.triggers();
    }
    const A = this.task as Aufgabe | null;
    if (!A && limit < 240) this.say(`${fmtTime(T.t)} Uhr.${this.pilot && T.steer && this.leg < this.legs.length - 1 ? ' Abbiegemarke peilen (🎯 in der Karte oder Peilkompass) – steht sie in der geplanten Peilung, „Jetzt abbiegen“.' : ''}`);
    else if (!A) this.say(`${fmtTime(T.t)} Uhr – vier Stunden ohne Meldung. Wo stehst du?`, 'warn');
    else this.say(this.taskHint(A.art), '');
    this.pano.update(T.pos, this.f.trueHead(T));
    this.render(); this.draw();
  }
  private taskHint(art: AufgabeArt): string {
    return {
      wegpunkt: 'Bestimme den Ort (peilen, Standlinien zeichnen) und trage ihn ein. Dann den Kurs für die nächste Strecke freigeben – passt der geplante noch?',
      kontrolle: 'Ort bestimmen und eintragen – am besten mit einer Kreuzpeilung.',
      abweichung: 'Ort bestimmen und eintragen. Dann entscheiden: Kurs korrigieren, um auf die geplante Linie zurückzukommen – und überlegen, woher die Abweichung kommt (Strom? Beschickung?).',
      nebel: 'Koppelort eintragen: vom letzten sicheren Ort mit Kurs, Fahrt, Abdrift und Strom. Ab jetzt nach Kompass und Echolot.',
      flach: this.T?.steer?.line ? 'Passt die Tiefe zur Karte? Im Tonnenstrich darf es flacher werden – „▶ Weiter“, oder einen Kompasskurs freigeben.' : 'Ort bestimmen oder mit der Lotung abgleichen. Dann Kurs freigeben – den bisherigen bestätigen oder Richtung tieferes Wasser ändern.',
      alarm: 'Neuen Kurs freigeben – Richtung tieferes Wasser.',
      planende: 'Ort bestimmen und eintragen, dann einen Kurs zum Ziel freigeben.',
      abbiegen: 'Im Rundumblick prüfen, ob Abbiegemarke und neue Leitmarke stimmen. „▶ Weiter“ – der Steuermann hält auf die nächste Leitmarke.',
      gefahr: 'Kurs freigeben, der vom Flach wegführt (Kompasskurs) – oder „↩ Leitlinie wieder aufnehmen“, wenn das Boot schon wieder frei ist.',
    }[art];
  }

  /** Meldungen des Steuermanns, Reihenfolge: Nebel, Wegpunkt laut Logge, Abweichung von der Linie, Ortskontrolle */
  private triggers() {
    const T = this.T!, v = this.v!, P = this.h.proj;
    if (this.fogAt !== null && T.t >= this.fogAt && !T.fog && v.nebel) {
      T.fog = v.nebel.sicht; this.fogAt = null;
      if (T.steer?.line) {
        T.mgk = this.f.compassFor(T.head); T.steer = null; this.nebelSicht.add(this.leg);
        this.mgkIn.value = fmtCourse(T.mgk).replace('°', '');
        this.newTask('nebel', `Nebel zieht auf, Sicht vielleicht ${v.nebel.sicht} m – die Tonnen sehe ich nicht mehr! Ich halte erst einmal MgK ${fmtCourse(T.mgk)}. Gib mir einen Koppelort und einen Kompasskurs bis ${this.wpName(this.leg + 1)}.`, true, true);
      } else this.newTask('nebel', `Nebel zieht auf, Sicht vielleicht ${v.nebel.sicht} m. Ich steuere weiter nach Kompass. Gib mir einen Koppelort für das Logbuch.`, true, false);
      return;
    }
    // Echolot: der Steuermann hat es im Blick und meldet, wenn es flacher wird (höchstens alle 10 min)
    const snd = this.depths, n = snd.length;
    if (n >= 4 && snd[n - 1] - T.draft < FLACH_UKC && snd[n - 1] < snd[n - 2] && snd[n - 2] < snd[n - 4] && T.t - this.flachAt >= 10) {
      this.flachAt = T.t;
      // auf Sicht bleibt er im Tonnenstrich, wenn man nichts anderes sagt; nach Kompass braucht er eine Entscheidung
      if (T.steer?.line) this.newTask('flach', `Das Echolot zeigt nur noch ${kn1(snd[n - 1])} m und es wird flacher. Ich bleibe im Tonnenstrich – oder soll ich einen Kompasskurs steuern?`, false, false);
      else this.newTask('flach', `Das Echolot zeigt nur noch ${kn1(snd[n - 1])} m und es wird flacher. Bleibe ich auf Kurs?`, false, true);
      return;
    }
    if (this.leg < this.legs.length && !T.steer && !this.pilot) {
      const d = this.legNm(this.leg);
      if (T.log - this.legLog >= d) {
        const last = this.leg === this.legs.length - 1, next = this.legs[this.leg + 1];
        // ETA im Plan? Dann vergleicht der Steuermann – Logge und Uhr zeigen, ob der Strom anders setzt als gedacht
        const eta = parseTime(this.legs[this.leg].sch.ETA ?? ''), dm = eta === null ? 0 : Math.round(adiffMin(T.t, eta));
        const etaTxt = eta === null ? '' : ` Deine ETA war ${fmtTime(eta)} – ${Math.abs(dm) <= 2 ? 'passt' : `wir sind ${Math.abs(dm)} min ${dm > 0 ? 'später' : 'früher'} dran`}.`;
        if (last) { this.leg++; this.newTask('planende', `Laut Logge sind wir am Ziel – ich sehe die Ansteuerung aber nicht.${etaTxt} Wo stehen wir, und welchen Kurs soll ich steuern?`, true, true); }
        else if (next.sicht && !T.fog) this.newTask('wegpunkt', `Laut Logge sind wir an WP${this.leg + 1}.${etaTxt} Bitte Ort bestätigen – danach folge ich auf Sicht dem Tonnenstrich bis ${this.wpName(this.leg + 2)}.`, true, false);
        else if (next.sicht) this.newTask('wegpunkt', `Laut Logge sind wir an WP${this.leg + 1}.${etaTxt} Die nächste Strecke wollten wir auf Sicht fahren – im Nebel sehe ich die Tonnen nicht. Ort bestätigen und einen Kompasskurs bis ${this.wpName(this.leg + 2)}, bitte.`, true, true);
        else this.newTask('wegpunkt', `Laut Logge sind wir an WP${this.leg + 1}.${etaTxt} Bitte Ort bestätigen. Laut Plan geht es weiter mit MgK ${next.mgk || '—'}.`, true, true);
        if (!last) this.mgkIn.value = next.sicht ? '' : next.mgk;
        return;
      }
      // Abweichung: steht das Boot neben der geplanten Linie, peilt ein Seezeichen in Sicht anders als erwartet
      const base = this.devBase[this.leg];
      if (base !== null && !T.fog) {
        const a = this.wps[this.leg], b = this.wps[this.leg + 1], x = cross(a, b, T.pos), mm = P.mmPerNm(T.pos[1]);
        if (Math.abs(x.off) / mm > base + XTRACK) {
          const want = x.foot, obj = this.seenObject(want);
          if (obj) {
            const real = rhumb(P, T.pos[0], T.pos[1], obj.p[0], obj.p[1]).course, exp = rhumb(P, want[0], want[1], obj.p[0], obj.p[1]).course;
            const dd = adiff(real, exp);
            if (Math.abs(dd) >= DEV_DEG) {
              this.devBase[this.leg] = null;
              const r5 = (z: number) => Math.round(norm(z) / 5) * 5 % 360;
              this.newTask('abweichung', `${obj.name} peilt ${fmtCourse(r5(real))} rechtweisend, auf der geplanten Linie müssten es etwa ${fmtCourse(r5(exp))} sein. Wir sind wohl nicht auf der Linie.`, true, true);
              return;
            }
          }
        }
      }
    }
    if (!T.fog && T.t - this.lastOrt >= v.kontrolle) {
      this.newTask('kontrolle', `Seit ${Math.round(T.t - this.lastOrt)} Minuten kein Ort im Logbuch. Wo stehen wir?`, true, false);
    }
  }
  /** nächstes benanntes Objekt in Sicht, 0,5 bis 2 sm entfernt (näher schwankt die Peilung zu stark), auch vom erwarteten Ort aus */
  private seenObject(want: V): { p: V; name: string } | null {
    const T = this.T!, P = this.h.proj;
    let best: { p: V; name: string; d: number } | null = null;
    for (const m of this.h.data.marks) {
      const name = peilName(m) ?? markName(m)?.split(' auf ')[0];
      if (!name) continue;
      const p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
      if (r.nm > 2 || r.nm < 0.5 || (best && r.nm >= best.d)) continue;
      if (rhumb(P, want[0], want[1], p[0], p[1]).nm < 0.5) continue;
      if (!this.pano.sees(T.pos, m)) continue;
      best = { p, name, d: r.nm };
    }
    return best;
  }

  private setKurs() {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    const v = parseCourse(this.mgkIn.value);
    if (v === null) { this.say('Kurs dreistellig in Grad, z. B. 047 – als Kompasskurs (MgK).', 'warn'); return; }
    const mgk = Math.round(v) % 360, A = this.task, prev = T.steer ? null : T.mgk;
    T.mgk = mgk;
    this.mgkIn.value = fmtCourse(mgk).replace('°', '');
    if (A?.art === 'wegpunkt' && !A.kursDone) {
      this.startLeg(this.leg + 1, mgk);
    } else {
      T.steer = null;
      if (mgk === prev) { this.addEntry('kurs', `Kurs bleibt: MgK ${fmtCourse(mgk)}`); if (A) A.kursDone = true; this.say(this.taskOpen() ?? 'Erledigt. „▶ Weiter“, wenn du so weit bist.'); this.render(); return; }
      this.addEntry('kurs', `Neuer Kurs: MgK ${fmtCourse(mgk)}`);
      this.korrekturen.push({ t: T.t, leg: this.leg, mgk });
      // die Abweichung zählt ab jetzt vom bestehenden Querabstand
      if (this.leg < this.legs.length) {
        const a = this.wps[this.leg], b = this.wps[this.leg + 1];
        this.devBase[this.leg] = Math.abs(cross(a, b, T.pos).off) / this.h.proj.mmPerNm(T.pos[1]);
      }
    }
    if (A) A.kursDone = true;
    this.say(this.taskOpen() ?? (A ? 'Erledigt. „▶ Weiter“, wenn du so weit bist.' : `MgK ${fmtCourse(mgk)} liegt an.`), '');
    this.render(); this.draw();
  }

  private plot() {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    this.say('Deinen Ort in die Karte setzen.');
    this.h.pick((q) => this.placeOrt(q, this.ortArt.value as Sym), () => this.say(''));
  }
  /** Ort ins Logbuch und in die Karte; erledigt die Ortsaufgabe des Steuermanns */
  private placeOrt(q: V, sym: Sym) {
    const T = this.T!;
    const P = this.h.proj, err = rhumb(P, q[0], q[1], T.pos[0], T.pos[1]).nm;
    this.addEntry('ort', `${sym === 'ko' ? 'KO' : sym === 'go' ? 'GO' : 'Ob'} ${fmtLat(P.lat(q[1]))} ${fmtLon(P.lon(q[0]))}`, { pos: q, truth: T.pos, sym, mgk: T.mgk ?? undefined });
    this.results.push({ t: T.t, art: this.task?.art ?? 'frei', err, sym });
    this.lastOrt = T.t;
    if (this.task) this.task.ortDone = true;
    const fb = this.modus === 'uebung' ? ` Übungsmodus: dein Ort liegt ${err < 0.1 ? 'unter 0,1 sm' : `etwa ${fmtNm(err)}`} neben dem wahren.` : '';
    this.say(`Ort eingetragen.${fb} ${this.taskOpen() ?? (this.task ? '„▶ Weiter“, wenn du so weit bist.' : '')}`, this.modus === 'uebung' ? (err <= 0.2 ? 'ok' : err <= 0.5 ? '' : 'warn') : '');
    this.render(); this.draw();
  }
  private bearing() {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    this.say('Peilobjekt in der Karte anklicken (Leuchtturm, Kirche, Windrad, Tonne …).');
    this.h.pick((q) => { const r = this.f.peilKarte(T, q, this.io); this.say(r.msg, r.ok ? '' : 'warn'); this.draw(); }, () => this.say(''));
  }
  private look() {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    this.pano.open(T.pos, this.f.trueHead(T));
    this.pano.focus();
  }
  /** Rundumblick auf/zu (Taste C) */
  cockpit() { if (this.pano.isOpen) this.pano.close(); else this.look(); }
  /** Fernglas oder Peilkompass an/ab; öffnet den Rundumblick, falls nötig (Tasten G, P) */
  optic(kind: 'binos' | 'compass') {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    const on = !(kind === 'binos' ? this.pano.binosOn : this.pano.compassOn);
    if (on && !this.pano.isOpen) this.pano.open(T.pos, this.f.trueHead(T));
    if (kind === 'binos') this.pano.setBinos(on); else this.pano.setCompass(on);
    if (on) this.pano.focus();
  }
  private panoBearing(b: { aim: number; at: [number, number]; mark: Mark | null; label: string }) {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    const P = this.h.proj, mwP = Math.round(norm(b.aim - variationIn(this.h.meta, this.f.year))) % 360;
    this.addEntry('peil', `Peilung ${b.label}: ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: [P.x(b.at[0]), P.y(b.at[1])], truth: T.pos, blind: true });
    this.say(`${b.label} peilt ${fmtCourse(mwP)} missweisend. In der Karte herausfinden, ${b.mark ? 'welches Objekt' : 'welche Küste'} das ist, beschicken (+ Mw) und als Standlinie zeichnen.`);
  }
  private sounding() {
    const T = this.T;
    if (!T || this.phase !== 'fahrt') return;
    this.addEntry('info', `Lotung: ${kn1(Math.max(0, T.sound[T.sound.length - 1] ?? this.f.waterAt(T, T.pos)))} m Wassertiefe`, { truth: T.pos });
    this.say('Lotung im Logbuch. Wassertiefe minus Wasserstand ergibt die Kartentiefe – passt sie zu deinem Ort?');
  }

  private addEntry(kind: Entry['kind'], text: string, extra: Partial<Entry> = {}) {
    const T = this.T!;
    const e: Entry = { t: T.t, log: T.log, text, kind, ...extra };
    T.entries.push(e);
    const cell = el('td', {}, text);
    this.rows.set(e, cell);
    this.logBody.append(el('tr', { class: `t-${kind}` }, el('td', {}, fmtTime(e.t)), el('td', {}, kn1(e.log)), cell));
    const wrap = this.logBody.closest('.t-logwrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  }

  // ── Passage Plan ──
  /** Häfen des Reviers außer Start und Ziel */
  private fluchtHaefen() { const T = this.T!; return revier.harbours.filter((x) => x.name !== T.from.harbour && x.name !== T.to.harbour); }
  /** Zeitfenster (Bordzeit, min), in dem am Ziel mindestens Tiefgang + 0,5 m Wasser stehen, um die geplante Ankunft; null: immer genug */
  private gezeitentor(): { ab: number; bis: number; eta: number } | null | 'nie' {
    const T = this.T!;
    if (!T.tide) return null;
    const P = this.h.proj, q = T.to.p, need = T.draft + 0.5, kt = this.f.chartDepth(q);
    const eta = this.planEta();
    const ok = (t: number) => kt + heightAt(P.lon(q[0]), P.lat(q[1]), this.f.abs(T, t)) >= need;
    const span: number[] = []; for (let t = eta - 8 * 60; t <= eta + 8 * 60; t += 5) span.push(t);
    if (span.every(ok)) return null;
    // Fenster, das der geplanten Ankunft am nächsten liegt
    let best: { ab: number; bis: number } | null = null;
    for (let k = 0; k < span.length; k++) if (ok(span[k]) && (k === 0 || !ok(span[k - 1]))) {
      let e = k; while (e + 1 < span.length && ok(span[e + 1])) e++;
      const w = { ab: span[k], bis: span[e] }, dist = (x: { ab: number; bis: number }) => eta < x.ab ? x.ab - eta : eta > x.bis ? eta - x.bis : 0;
      if (!best || dist(w) < dist(best)) best = w;
    }
    return best ? { ...best, eta } : 'nie';
  }
  /** geplante Ankunft: ETA der letzten Strecke, sonst Abfahrt + Route ÷ Fahrt durchs Wasser */
  private planEta(): number {
    const T = this.T!, last = this.legs[this.legs.length - 1], eta = last ? parseTime(last.sch.ETA ?? '') : null;
    if (eta !== null) return eta;
    const P = this.h.proj, len = this.wps.slice(1).reduce((a, q, i) => a + rhumb(P, this.wps[i][0], this.wps[i][1], q[0], q[1]).nm, 0);
    return T.start + (len / T.fdw) * 60;
  }
  private renderPassage(): HTMLElement {
    const T = this.T!, flucht = el('select', { class: 'sz-select' }, el('option', { value: '' }, '– wählen –'), ...this.fluchtHaefen().map((x) => el('option', { value: x.name }, x.name)));
    flucht.value = this.pp.flucht; flucht.addEventListener('change', () => { this.pp.flucht = flucht.value; });
    const clk = (k: 'ab' | 'bis') => { const x = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'hh:mm', class: 't-mgk', autocomplete: 'off' }); x.value = this.pp[k]; x.addEventListener('input', () => { this.pp[k] = x.value; }); return x; };
    const frei = el('input', { type: 'checkbox' }); frei.checked = this.pp.frei; frei.addEventListener('change', () => { this.pp.frei = frei.checked; });
    return el('details', { class: 'l-intro sz-passage', open: '' }, el('summary', {}, 'Passage Plan'),
      el('p', { class: 't-howto' }, 'Zum Plan gehört mehr als Kurse: Wohin, wenn es nicht weitergeht? Wann ist am Ziel genug Wasser? (RYA Passage Planning, SKS-Fahrtplanung)'),
      el('div', { class: 't-row' }, el('label', {}, 'Fluchthafen'), flucht),
      el('p', { class: 't-howto' }, 'Ein Hafen nahe der Route, den du unterwegs erreichst, wenn es nicht weitergeht (Wetter, Schaden, Gezeit) – nicht Start oder Ziel. Modell: höchstens 4 sm oder die halbe Streckenlänge von der Route entfernt.'),
      ...(T.tide ? [el('div', { class: 't-row' }, el('label', { title: `Wann stehen am Ziel mindestens Tiefgang + 0,5 m = ${kn1(T.draft + 0.5)} m Wasser? Kartentiefe dort + Höhe der Gezeit.` }, 'Ziel erreichbar'), clk('ab'), el('span', {}, 'bis'), clk('bis')),
        el('div', { class: 't-row' }, el('label', {}, ''), el('label', { class: 'sz-check' }, frei, ' immer genug Wasser – kein Gezeitentor'))] : []));
  }
  private checkPassage(): string[] {
    const T = this.T!, P = this.h.proj, out: string[] = [];
    const H = revier.harbours.find((x) => x.name === this.pp.flucht);
    if (!H) out.push('Fluchthafen fehlt');
    else {
      const hp: V = [P.x(H.lon), P.y(H.lat)], d = Math.min(...samples(P, this.wps).map((q) => pilotNm(P, q, hp)));
      const len = this.wps.slice(1).reduce((a, q, i) => a + pilotNm(P, this.wps[i], q), 0);
      if (d > Math.max(4, len / 2)) out.push(`${H.name} liegt ${Math.round(d)} sm abseits der Route – als Fluchthafen zu weit`);
    }
    if (T.tide) {
      const g = this.gezeitentor(), ab = parseTime(this.pp.ab), bis = parseTime(this.pp.bis);
      if (g === null) { if (!this.pp.frei && (ab !== null || bis !== null)) out.push('am Ziel ist zur geplanten Zeit immer genug Wasser – kein Gezeitentor'); else if (!this.pp.frei) out.push('Gezeitentor am Ziel fehlt (oder „immer genug Wasser“)'); }
      else if (g === 'nie') out.push('am Ziel ist um die geplante Ankunft nie genug Wasser – andere Abfahrtszeit oder anderes Ziel');
      else if (this.pp.frei) out.push(`am Ziel ist nicht immer genug Wasser – etwa ${fmtTime(g.ab)} bis ${fmtTime(g.bis)}`);
      else if (ab === null || bis === null) out.push('Gezeitentor am Ziel: Uhrzeiten „von“ und „bis“ eintragen');
      else {
        if (Math.abs(adiffMin(ab, g.ab)) > 25 || Math.abs(adiffMin(bis, g.bis)) > 25) out.push(`Gezeitentor am Ziel etwa ${fmtTime(g.ab)} bis ${fmtTime(g.bis)} (Kartentiefe + Höhe der Gezeit ≥ Tiefgang + 0,5 m)`);
        if (adiffMin(g.eta, g.ab) < 0 || adiffMin(g.eta, g.bis) > 0) out.push(`die geplante Ankunft ${fmtTime(g.eta)} liegt außerhalb des Gezeitentors`);
      }
    }
    return out;
  }
  private passageReview(): HTMLLIElement[] {
    const errs = this.checkPassage(), T = this.T!;
    const items = errs.map((x) => el('li', { class: 't-bad' }, `✗ ${x}`));
    if (!errs.length) items.push(el('li', { class: 't-ok' }, `✓ Fluchthafen ${this.pp.flucht}${T.tide ? `, Gezeitentor ${this.pp.frei ? 'nicht nötig' : `${this.pp.ab}–${this.pp.bis}`}` : ''}.`));
    if (T.over === 'grund' && this.pp.flucht) items.push(el('li', {}, `Nach der Grundberührung wäre ${this.pp.flucht} der geplante Fluchthafen gewesen.`));
    return items;
  }

  // ── Ansteuerung nach Sicht: Planung in Schritten ──
  private renderAnsteuerungPlan(wpRow: HTMLElement, list: HTMLElement): HTMLElement[] {
    return renderAnsteuerung({
      P: this.h.proj, wps: this.wps, closed: this.closed, legs: this.legs, marks: this.pMarks, gefahren: this.gefahren, clearing: this.clearing,
      uebung: this.modus === 'uebung', schritt: this.schritt, vorgemacht: this.vorgemacht,
      setSchritt: (n) => { if (this.picking) { this.picking = false; this.h.cancelPick(); } this.schritt = Math.max(0, Math.min(SCHRITTE.length - 1, n)); this.render(); this.draw(); },
      btn: (l, c, f, t) => this.btn(l, c, f, t),
      pickMark: (cb) => this.pickMarke(cb),
      routeTools: () => [wpRow, list],
      passage: () => this.renderPassage(),
      pruefen: () => this.checkPlan(true),
      uebergeben: () => this.handOver(),
      hilfe: () => this.h.openBook('ansteuerung'),
      redraw: () => { this.draw(); if (this.geprueft) { this.geprueft = false; this.render(); } },
    }, this.geprueft);
  }
  /** Marke in der Karte anklicken (wie beim Peilen); bleibt scharf, bis ein Zeichen getroffen ist oder Esc */
  private pickMarke(cb: (k: number) => void) {
    this.say('Zeichen in der Karte anklicken (Tonne, Bake, Feuer, Landmarke) – Esc bricht ab.');
    const go = () => this.h.pick((q) => {
      const m = markeBei(this.h.proj, this.h.data.marks, q, 4);
      if (!m) { this.say('Dort ist kein Zeichen – genauer auf das Symbol klicken.', 'warn'); go(); return; }
      cb(this.h.data.marks.indexOf(m)); this.say(beschreibe(m)); this.render();
    }, () => this.say(''));
    go();
  }
  /** Beispiel: ein gültiger Plan der ganzen Route; die erste Strecke (und die erste Gefahrenpeilung) ist vorgemacht */
  private beispiel(full = false) {
    const T = this.T!, P = this.h.proj, need = revier.gezeiten ? 0.5 : T.draft + 0.8 - Math.min(0, T.level);
    // nur die Tiefe zählt (die gezeichnete Küste schneidet in Hafeneinfahrten mitunter das Fahrwasser);
    // geprüft wird ein Streifen von ±0,05 sm um die Linie – der Rudergänger hält sie nicht auf den Meter
    const linie = (a: V, b: V) => { const n = Math.max(2, Math.ceil(pilotNm(P, a, b) / 0.05)); for (let k = 0; k <= n; k++) { const q: V = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (!(this.f.chartDepth(q) >= need)) return false; } return true; };
    const frei = (a: V, b: V) => {
      if (!linie(a, b)) return false;
      const c = ((pilotBrg(P, a, b) + 90) * Math.PI) / 180, o = 0.05 * P.mmPerNm(a[1]), d: V = [Math.sin(c) * o, -Math.cos(c) * o];
      return linie([a[0] + d[0], a[1] + d[1]], [b[0] + d[0], b[1] + d[1]]) && linie([a[0] - d[0], a[1] - d[1]], [b[0] - d[0], b[1] - d[1]]);
    };
    const plan = autoPlan(P, this.pMarks, [T.from.p, ...T.route.slice(1, -1), T.to.p], frei);
    if (!plan) return false;
    this.wps = plan.wps; this.closed = true; this.buildLegTable();
    plan.legs.forEach((L, i) => { if (full || i === 0) { this.legs[i].pilot = { ...L }; this.vorgemacht.add(i); } });
    if (!full) for (const L of this.legs.slice(1)) L.pilot.ab = L.pilot.ab >= 0 ? L.pilot.ab : -1;
    // im Beispiel sind nur Strecke 1 und ihr Abbiegen vorgemacht; die Gefahren der ganzen Route bleiben
    let gemacht = 0;
    this.gefahren.forEach((g, k) => { if (!full && gemacht) return; const c = autoClearing(P, this.pMarks, this.wps, g); if (c) { this.clearing[k] = c; this.vorgemacht.add(-1 - k); gemacht++; } });
    if (full) this.vorgemacht.clear();
    return true;
  }
  /** Vorführung: plant alle Schritte, übergibt und fährt bis zur Nachbesprechung – mit Erklärung je Schritt */
  async vorfuehren(v: Vorlage, pause = 2600) {
    this.begin(v, 'uebung');
    this.vorfuehrung = { pause };
    const warte = (ms = pause) => new Promise((r) => setTimeout(r, ms));
    const sag = async (t: string) => { this.say(t, ''); await warte(); };
    try {
      await sag('Vorführung: Ansteuerung nach Sicht. Zuerst die Route – Wegpunkte so, dass jede Strecke frei ist und auf eine Marke zuläuft.');
      if (!this.beispiel(true)) { this.say('Für diese Route findet sich kein vorführbarer Plan.', 'warn'); return; }
      this.render(); this.draw(); this.h.focus(this.wps);
      await sag(`${this.legs.length} Strecken. Untiefen nahe der Route sind rot markiert.`);
      for (const [n, t] of [[1, 'Leitlinien: Für jede Strecke die Marke, die genau in Verlängerung liegt – voraus oder achteraus – mit ihrer Peilung vom Wegpunkt.'], [2, 'Abbiegen: An jedem Wegpunkt eine Marke etwa querab. Steht sie in dieser Peilung, wird abgebogen.'], [3, 'Gefahren: Von einer Marke eine Linie knapp am Flach vorbei – solange die Peilung auf der sicheren Seite bleibt, ist das Flach frei.'], [4, 'Passage Plan: Fluchthafen und – im Gezeitenrevier – wann am Ziel genug Wasser steht.']] as [number, string][]) {
        this.schritt = n; this.render(); this.draw(); await sag(t);
      }
      this.pp.flucht = this.fluchtHaefen()[0]?.name ?? '';
      const g = this.gezeitentor(); if (g === null) this.pp.frei = true; else if (g !== 'nie') { this.pp.ab = fmtTime(g.ab); this.pp.bis = fmtTime(g.bis); }
      this.handOver(); this.castOff();
      await sag('Unterwegs hält der Steuermann die Leitlinie. Der Navigator peilt die Abbiegemarke und sagt „Jetzt abbiegen“, wenn sie in der geplanten Peilung steht.');
      let letzte: { leg: number; d: number } | null = null;
      for (let n = 0; n < 400 && this.phase === 'fahrt'; n++) {
        const T = this.T!, P = this.h.proj, i = this.leg;
        if (this.task) {
          if (this.task.needOrt && !this.task.ortDone) this.placeOrt(T.pos, 'ob');
          if (this.task.needKurs && !this.task.kursDone) { this.mgkIn.value = fmtCourse(Math.round(pilotBrg(P, T.pos, T.to.p))).replace('°', ''); this.setKurs(); }
        }
        if (T.steer && i < this.legs.length - 1) {
          // der Navigator peilt jede Minute; wechselt die Abweichung von der Abbiegepeilung das Vorzeichen, ist es so weit
          const L = this.legs[i], A = this.pMarks[L.pilot.ab], soll = parseCourse(L.pilot.abRwp);
          if (A && soll !== null) {
            const d = adiff(pilotBrg(P, T.pos, A.p), soll);
            if (letzte && letzte.leg === i && Math.sign(d) !== Math.sign(letzte.d) && Math.abs(d) < 30) {
              this.say(`${A.name} peilt ${L.pilot.abRwp}° – jetzt abbiegen.`); await warte(pause / 2); this.jetztAbbiegen(); letzte = null; continue;
            }
            letzte = { leg: i, d };
          }
        }
        this.weiter(1);
        if (n % 3 === 0) await warte(pause / 8);
      }
      if (this.phase === 'fahrt') this.finish('ende');
    } finally { this.vorfuehrung = null; }
  }
  /** Navigator: die Abbiegemarke steht in der Peilung – auf die nächste Leitlinie */
  private jetztAbbiegen() {
    const T = this.T!, i = this.leg;
    if (this.phase !== 'fahrt' || i >= this.legs.length - 1) return;
    const L = this.legs[i], A = this.pMarks[L.pilot.ab], P = this.h.proj;
    this.turns.push({ leg: i, t: T.t, p: T.pos, auto: false });
    this.addEntry('ort', `Abbiegen${A ? ` – ${A.name} peilt ${fmtCourse(Math.round(pilotBrg(P, T.pos, A.p)) % 360)}` : ''}`, { pos: T.pos, truth: T.pos, sym: 'ob' });
    this.lastOrt = T.t; this.task = null;
    this.startPilotLeg(i + 1);
    this.say(`Abgebogen. Der Steuermann hält jetzt ${T.steer?.label ?? ''}.`);
    this.render(); this.draw();
  }

  // ── Pilotage ──
  private checkPilotPlan(full: boolean): boolean {
    const P = this.h.proj, chk = checkPilot(P, this.wps, this.legs.map((L) => L.pilot), this.pMarks, this.clearing, this.gefahren);
    if (full) { this.geprueft = true; if (this.phase === 'plan') this.render(); }
    let ok = true; const notes: string[] = [];
    this.legs.forEach((L, i) => {
      const c = this.checkLeg(i), bad = [...(full ? chk.leg[i] : chk.leg[i].filter((x) => x.endsWith('fehlt')))];
      if (c.land) bad.push('führt über Land');
      if (full && c.flach) bad.push('zu flach');
      const st = this.legStatus[i];
      if (st) { st.textContent = bad.length ? '✗' : full ? '✓' : ''; st.className = `sz-st ${bad.length ? 't-bad' : 't-ok'}`; st.title = bad.join(', '); }
      if (bad.length) { ok = false; notes.push(`Strecke ${i + 1}: ${bad.join(', ')}`); }
      void L;
    });
    if (full && chk.global.length) { ok = false; notes.push(...chk.global); }
    const pp = full ? this.checkPassage().map((x) => `Passage Plan: ${x}`) : [];
    if (ok) this.say(full ? (pp.length ? `Leitlinien und Gefahrenpeilungen in Ordnung. ${pp.join(' · ')}` : 'Plan geprüft: alles in Ordnung.') : '', full ? (pp.length ? 'warn' : 'ok') : ''); else this.say([...notes, ...pp].join(' · '), 'warn');
    return ok;
  }
  /** Strecke i: der Steuermann hält die Leitlinie (Deckpeilung zur Leitmarke bzw. Rückpeilung) */
  private startPilotLeg(i: number) {
    const T = this.T!, P = this.h.proj, L = this.legs[i], M = this.pMarks[L.pilot.mark], a = this.wps[i];
    this.leg = i; this.abPrev = null;
    if (!M) { T.steer = null; T.mgk = T.mgk ?? 0; this.newTask('gefahr', `Für Strecke ${i + 1} gibt es keine Leitmarke. Gib mir einen Kompasskurs.`, false, true); return; }
    const back = legBack(P, a, this.wps[i + 1], M);
    const dir = back ? norm(pilotBrg(P, a, M.p) + 180) : pilotBrg(P, a, M.p), mm = P.mmPerNm(a[1]);
    const far: V = [a[0] + Math.sin((dir * Math.PI) / 180) * 20 * mm, a[1] - Math.cos((dir * Math.PI) / 180) * 20 * mm];
    T.steer = back ? { p: far, m: null, label: `${M.name} achteraus`, line: M.p } : { p: M.p, m: M.m, label: `auf ${M.name}`, line: a };
    this.addEntry('kurs', `Strecke ${i + 1}: Leitlinie ${back ? 'mit Rückpeilung auf' : 'auf'} ${M.name}${L.pilot.rwp ? ` (rwP ${L.pilot.rwp})` : ''}`);
  }
  /** je Minute unterwegs: abbiegen bei der geplanten Peilung, Gefahrenpeilungen überwachen. true: Meldung, Zeit anhalten */
  private pilotStep(): boolean {
    const T = this.T!, P = this.h.proj, i = this.leg;
    // Gefahrenpeilungen
    for (const [k, c] of this.clearing.entries()) {
      const M = this.pMarks[c.mark], rwp = parseCourse(c.rwp);
      if (!M || rwp === null) continue;
      const b = pilotBrg(P, T.pos, M.p), ok = clear(b, { side: c.side, rwp });
      if (ok) { this.verletztAktiv.delete(k); continue; }
      if (this.verletztAktiv.has(k)) continue;
      this.verletztAktiv.add(k);
      const text = `${M.name} peilt ${fmtCourse(Math.round(b) % 360)} – ${c.side === 'max' ? 'mehr' : 'weniger'} als die Gefahrenpeilung ${c.rwp.padStart(3, '0')}°! Wir sind auf der Seite des Flachs.`;
      this.verletzt.push({ t: T.t, k, text });
      if (T.steer) { T.mgk = this.f.compassFor(T.head); T.steer = null; }
      this.newTask('gefahr', `${text} Ich halte MgK ${fmtCourse(T.mgk!)} – welchen Kurs soll ich steuern?`, false, true);
      return true;
    }
    if (i >= this.legs.length - 1 || !T.steer) return false;
    const L = this.legs[i], A = this.pMarks[L.pilot.ab], ab = parseCourse(L.pilot.abRwp), b = this.wps[i + 1];
    const along = (() => { const a = this.wps[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1; return (((T.pos[0] - a[0]) * dx + (T.pos[1] - a[1]) * dy) / L2) * pilotNm(P, a, b) - pilotNm(P, a, b); })();
    void A; void ab;
    // abbiegen sagt der Navigator („Jetzt abbiegen“); ist der Wegpunkt 0,3 sm überschritten, fragt der Steuermann nach
    if (along <= 0.3) return false;
    const turn = true, auto = true;
    void turn;
    this.turns.push({ leg: i, t: T.t, p: T.pos, auto });
    this.addEntry('ort', 'Abbiegen auf Nachfrage des Steuermanns', { pos: T.pos, truth: T.pos, sym: 'ob' });
    this.lastOrt = T.t;
    const next = this.pMarks[this.legs[i + 1].pilot.mark];
    this.newTask('abbiegen', `Wollten wir nicht abbiegen? Wir sind laut Karte schon gut ${fmtNm(Math.round(along * 10) / 10)} über WP${i + 1} hinaus. Ich biege jetzt ab${next ? ` und halte auf ${next.name}` : ''}.`, false, false);
    return true;
  }
  private pilotReview(): HTMLLIElement[] {
    const P = this.h.proj, T = this.T!, chk = checkPilot(P, this.wps, this.legs.map((L) => L.pilot), this.pMarks, this.clearing, this.gefahren);
    const items = this.legs.map((L, i) => {
      const issues = [...chk.leg[i]], c = this.handover[i];
      if (c?.flach) issues.push('die Strecke führt über zu flaches Wasser');
      const tr = this.turns.find((x) => x.leg === i), off = tr ? pilotNm(P, tr.p, this.wps[i + 1]) : null;
      const turnTxt = i === this.legs.length - 1 ? '' : !tr ? ' Abgebogen: nie.' : tr.auto ? ` Abbiegepeilung kam nicht – ${fmtNm(Math.round(off! * 10) / 10)} vom Wegpunkt abgebogen.` : ` Abgebogen ${fmtTime(tr.t)} Uhr, ${off! < 0.1 ? 'genau am Wegpunkt' : `${fmtNm(Math.round(off! * 10) / 10)} vom Wegpunkt`}.`;
      const M = this.pMarks[L.pilot.mark];
      return el('li', { class: issues.length ? 't-bad' : 't-ok' }, `${issues.length ? '✗' : '✓'} Strecke ${i + 1}${M ? ` (Leitmarke ${M.name})` : ''}: ${issues.length ? issues.join('; ') : 'Leitlinie und Abbiegepeilung passen'}.${turnTxt}`);
    });
    for (const g of chk.global) items.push(el('li', { class: 't-bad' }, `✗ ${g}`));
    for (const g of this.gefahren) {
      const d = Math.min(...T.track.map((x) => pilotNm(P, x.p, g.p)));
      items.push(el('li', { class: d < 0.1 ? 't-bad' : 't-ok' }, `${g.name}: am nächsten ${fmtNm(Math.round(d * 100) / 100)}${d < 0.1 ? ' – zu nah!' : ''}`));
    }
    for (const v of this.verletzt) items.push(el('li', { class: 't-bad' }, `${fmtTime(v.t)} Uhr: ${v.text}`));
    return items;
  }
  private drawPilot(label: (p: V, text: string, colour: string, dy?: number) => SVGElement) {
    const P = this.h.proj;
    for (const g of this.gefahren) this.layer.append(s('circle', { cx: g.p[0], cy: g.p[1], r: 2.6, fill: 'none', stroke: RED, 'stroke-width': 0.5 }), label(g.p, `⚠ ${g.name}`, RED, -3));
    const ring = (k: number, tag: string, col: string) => { const M = this.pMarks[k]; if (M) this.layer.append(s('circle', { cx: M.p[0], cy: M.p[1], r: 2.8, fill: 'none', stroke: col, 'stroke-width': 0.55 }), label(M.p, tag, col, 5)); };
    this.legs.forEach((L, i) => { ring(L.pilot.mark, `L${i + 1}`, '#1f7a3a'); ring(L.pilot.ab, `A${i + 1}`, BLUE); });
    this.clearing.forEach((c, k) => ring(c.mark, `G${k + 1}`, RED));
    this.legs.forEach((L, i) => {
      const M = this.pMarks[L.pilot.mark], a = this.wps[i];
      if (M) this.layer.append(s('path', { d: `M${a.join(' ')}L${M.p.join(' ')}`, stroke: '#1f7a3a', 'stroke-width': 0.3, 'stroke-dasharray': '0.6 0.8', fill: 'none' }));
      const A = this.pMarks[L.pilot.ab], b = this.wps[i + 1];
      if (A && b) this.layer.append(s('path', { d: `M${b.join(' ')}L${A.p.join(' ')}`, stroke: BLUE, 'stroke-width': 0.3, 'stroke-dasharray': '0.4 0.6', fill: 'none' }));
    });
    for (const c of this.clearing) {
      const M = this.pMarks[c.mark], rwp = parseCourse(c.rwp);
      if (!M || rwp === null) continue;
      const mm = P.mmPerNm(M.p[1]), back = ((rwp + 180) * Math.PI) / 180, e: V = [M.p[0] + Math.sin(back) * 4 * mm, M.p[1] - Math.cos(back) * 4 * mm];
      this.layer.append(s('path', { d: `M${M.p.join(' ')}L${e.join(' ')}`, stroke: RED, 'stroke-width': 0.35, 'stroke-dasharray': '1.4 0.5 0.3 0.5', fill: 'none' }), label(e, `${c.side === 'max' ? 'NMT' : 'NLT'} ${String(Math.round(rwp)).padStart(3, '0')}°`, RED, 1.5));
    }
    void samples;
  }

  // ── Nachbesprechung ──
  private finish(how: Ende) {
    const T = this.T!;
    if (T.over) return;
    T.over = how;
    if (!this.ausDemo) zaehle('szenario-ende', `${this.v!.id}-${how}`);
    if (!this.ausDemo && !this.vorfuehrung && how === 'ziel' && this.v!.id !== 'frei') zaehleErfolg(this.v!.id);
    this.phase = 'ende';
    this.task = null;
    this.pano.close();
    this.lockLegs();
    this.say(how === 'ziel' ? 'Angekommen!' : how === 'grund' ? 'Grundberührung – Szenario beendet.' : how === 'rand' ? 'Kartenrand – Szenario beendet.' : 'Szenario beendet.', how === 'ziel' ? 'ok' : how === 'grund' ? 'bad' : '');
    this.render(); this.draw();
    this.h.focus([...T.track.map((x) => x.p), T.to.p]);
  }

  private renderEnde(): HTMLElement[] {
    const T = this.T!, v = this.v!, dur = T.t - T.start;
    const errs = this.results.map((r) => r.err), mean = errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : 0;
    const planItems = this.handover.map((c, i) => {
      const L = this.legs[i], issues: string[] = [];
      if (!c.rwk) issues.push(`KüG ${L.rwk || '—'} statt etwa ${fmtCourse(c.trueRwk)}`);
      for (const [k, t] of this.checkSchema(i)) issues.push(`Schema ${k}: ${t}`);
      if (!c.dist) issues.push(`Distanz ${L.dist || '—'} statt ${fmtNm(c.trueNm)}`);
      if (c.mgk && !c.mgk.ok) issues.push(c.mgk.text);
      if (c.flach) issues.push('die Strecke führt über zu flaches Wasser');
      if (this.nebelSicht.has(i)) issues.push('auf Sicht geplant, aber im Nebel gefahren – den Tonnenstrich sieht dann niemand. Bei Nebelwarnung jede Strecke mit Kompasskurs vorbereiten');
      const seen = this.meldungen.filter((m) => m.leg === i && m.art === 'abweichung');
      const fixed = this.korrekturen.filter((k) => k.leg === i);
      const when = issues.length && this.modus === 'ernst'
        ? (seen.length ? ` Aufgefallen um ${fmtTime(seen[0].t)} Uhr (Meldung des Steuermanns)${fixed.length ? `, korrigiert um ${fmtTime(fixed[0].t)} Uhr` : ', nicht korrigiert'}.` : ' Unterwegs nicht aufgefallen.')
        : '';
      const help = [...L.help].map((k) => (k === 'KdW' ? 'Stromdreieck' : 'Abdrift'));
      // ETA gegen die wahre Ankunft (nächster Punkt des Tracks am Wegpunkt, höchstens 0,3 sm daneben)
      const eta = parseTime(L.sch.ETA ?? ''), at = this.arrival(i + 1);
      const etaTxt = eta === null ? '' : at === null ? ` ETA ${fmtTime(eta)} – den Wegpunkt nicht erreicht.` : ` ETA ${fmtTime(eta)}, tatsächlich ${fmtTime(at)} (${Math.abs(Math.round(adiffMin(at, eta))) <= 3 ? 'passt' : `${Math.abs(Math.round(adiffMin(at, eta)))} min ${adiffMin(at, eta) > 0 ? 'später' : 'früher'}`}).`;
      const what = L.sicht ? 'auf Sicht im Tonnenstrich' : 'sauber geplant';
      return el('li', { class: issues.length ? 't-bad' : 't-ok' }, `${issues.length ? '✗' : '✓'} Strecke ${i + 1}: ${issues.length ? issues.join('; ') : what}.${when}${etaTxt}${help.length ? ` Mit Hilfe: ${help.join(', ')}.` : ''}`);
    });
    if (this.pilot) planItems.splice(0, planItems.length, ...this.pilotReview());
    const taskItems = this.results.map((r) => el('li', { class: r.err <= 0.2 ? 't-ok' : r.err <= 0.5 ? '' : 't-bad' },
      `${fmtTime(r.t)} Uhr, ${r.art === 'frei' ? 'eigener Ort' : ART_TXT[r.art]} (${r.sym === 'ob' ? 'Ob' : r.sym === 'ko' ? 'KO' : 'GO'}): ${fmtNm(r.err)} neben dem wahren Ort`));
    const tips: string[] = [];
    if (this.legs.some((L) => L.help.size)) tips.push('Du hast im Schema die Skizzen auf dem Schmierzettel genutzt. Beim nächsten Mal das Stromdreieck und die Abdrift erst selbst zeichnen und dann mit 📐 vergleichen.');
    if (T.over === 'grund') tips.push(`Bei Grundberührung oder wenn das Ziel unsicher wird: rechtzeitig einen Fluchthafen ansteuern${this.pp.flucht ? ` – geplant war ${this.pp.flucht}` : ''}. Strecken vor der Übergabe auf Flachs prüfen und Sicherheitsabstand halten.`);
    if (this.results.some((r) => r.sym === 'ob' && r.err > 0.3)) tips.push('Ein beobachteter Ort sollte auf wenige Kabellängen stimmen. Peilungen beschickt (+ Mw)? Das richtige Objekt in der Karte erwischt?');
    if (this.results.some((r) => r.sym === 'ko' && r.err > 0.5)) tips.push('Beim Koppeln Strom und Abdrift mitnehmen: vom letzten sicheren Ort den KdW mit der Fahrt durchs Wasser, dann den Strom anhängen.');
    if (this.meldungen.some((m) => m.art === 'abweichung') && !this.korrekturen.length) tips.push('Der Steuermann hat eine Abweichung gemeldet, der Kurs wurde aber nicht geändert. Wer neben der Linie fährt, kommt nicht am Wegpunkt an.');
    if (!this.legs.some((L) => L.sch.ETA?.trim())) tips.push('Zu jedem Wegpunkt gehört eine ETA: Fahrzeit = Distanz ÷ FüG. Weicht die Ankunft deutlich ab, setzt der Strom anders als vorhergesagt – ein früher Hinweis, noch vor der ersten Peilung.');
    if (this.meldungen.some((m) => m.art === 'wegpunkt')) tips.push('Der Steuermann meldet Wegpunkte nach der Logge. Die Logge misst die Fahrt durchs Wasser – mit Strom von vorn oder achtern ist man noch nicht da oder schon vorbei. Darum den Ort am Wegpunkt bestätigen.');
    return [
      el('div', { class: 'l-head' }, 'Nachbesprechung'),
      el('div', { class: 't-stats' },
        el('div', {}, 'Fahrzeit', el('b', {}, `${Math.floor(dur / 60)} h ${String(Math.round(dur % 60)).padStart(2, '0')} min`)),
        el('div', {}, 'Logge', el('b', {}, fmtNm(T.log - (T.entries[0]?.log ?? T.log)))),
        el('div', {}, 'Orte', el('b', {}, String(this.results.length))),
        el('div', {}, 'mittlere Abweichung', el('b', {}, errs.length ? fmtNm(mean) : '—')),
        el('div', {}, 'Meldungen', el('b', {}, String(this.meldungen.length))),
        el('div', {}, 'Kurskorrekturen', el('b', {}, String(this.korrekturen.length))),
        el('div', {}, 'Hilfen genutzt', el('b', {}, String(this.legs.reduce((a, L) => a + L.help.size, 0)))),
        el('div', {}, 'auf Sicht', el('b', {}, `${this.legs.filter((L) => L.sicht).length} Strecken`))),
      el('p', {}, `Der Strom setzte tatsächlich ${fmtCourse(T.current.set)} mit ${fmtKn(T.current.rate)} (Vorhersage ${fmtCourse(T.forecast.set)}, ${kn1(T.forecast.rate)} kn). Wind am Tag ${windName(T.wind.from)} ${T.wind.bft} Bft.`),
      el('div', { class: 'l-head' }, 'Der Plan'), el('ul', { class: 't-tips' }, ...planItems),
      el('div', { class: 'l-head' }, 'Passage Plan'), el('ul', { class: 't-tips' }, ...this.passageReview()),
      ...(taskItems.length ? [el('div', { class: 'l-head' }, 'Deine Orte'), el('ul', { class: 't-tips' }, ...taskItems)] : []),
      ...(tips.length ? [el('ul', { class: 't-tips' }, ...tips.map((x) => el('li', {}, x)))] : []),
      el('p', { class: 't-legend' }, 'In der Karte: violett dein Plan (grün gestrichelt: auf Sicht), rot der wahre Track (Punkte zur vollen Stunde), orange deine Orte mit einer Linie zum wahren Ort zur selben Zeit.'),
      el('div', { class: 'm-row l-actions' },
        ...(this.ausDemo ? [] : [this.btn('↻ Nochmal', 'chip', () => this.begin(v, this.modus, this.pts), 'Dasselbe Szenario noch einmal – Wind und Strom werden neu gewürfelt')]),
        this.btn('Anderes Szenario', 'chip primary', () => this.zurAuswahl(), 'Zurück zur Auswahl der Szenarien')),
    ];
  }

  /** Bordzeit, zu der das Boot dem Wegpunkt n am nächsten kam (höchstens 0,3 sm daneben); null, wenn nie */
  private arrival(n: number): number | null {
    const T = this.T!, P = this.h.proj, w = this.wps[n];
    let best: { d: number; t: number } | null = null;
    for (const x of T.track) { const d = rhumb(P, x.p[0], x.p[1], w[0], w[1]).nm; if (d <= 0.3 && (!best || d < best.d)) best = { d, t: x.t }; }
    return best?.t ?? null;
  }

  // ── Karte ──
  private focusPts(): V[] { const T = this.T!; return this.phase === 'fahrt' ? [T.pos, ...this.wps.slice(this.leg, this.leg + 2)] : [T.from.p, T.to.p, ...this.wps]; }

  private draw() {
    const T = this.T;
    this.layer.replaceChildren();
    if (!T) {
      // freies Szenario: gewählte Punkte schon vor dem Beginn zeigen
      for (const [pt, txt] of [[this.frei.a, 'Start'], [this.frei.b, 'Ziel']] as const) if (pt && this.phase === 'wahl' && this.wahl === '__frei') this.layer.append(s('circle', { cx: pt.p[0], cy: pt.p[1], r: 3.2, fill: 'none', stroke: MAG, 'stroke-width': 0.45 }), s('text', { x: pt.p[0] + 3.2, y: pt.p[1] - 3.8, 'font-size': 3.2, 'font-weight': 700, fill: MAG, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': FONT }, `${txt} ${pt.eigen ? '' : pt.harbour}`.trim()));
      return;
    }
    const label = (p: V, text: string, colour: string, dy = -3.4) => s('text', { x: p[0] + 3.2, y: p[1] + dy, 'font-size': 3.2, 'font-weight': 700, fill: colour, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': FONT }, text);
    for (const [pt, txt] of [[T.from, T.from.eigen ? 'Start' : `Start ${T.from.harbour}`], [T.to, T.to.eigen ? 'Ziel' : `Ziel ${T.to.harbour}`]] as const) {
      this.layer.append(s('circle', { cx: pt.p[0], cy: pt.p[1], r: 3.2, fill: 'none', stroke: MAG, 'stroke-width': 0.45 }), label(pt.p, txt, MAG, -3.8));
    }
    // Plan: Strecken mit Wegpunkten
    // Plan: Kompass-Strecken violett, Strecken auf Sicht grün gestrichelt
    for (let i = 0; i + 1 < this.wps.length; i++) {
      const sicht = this.legs[i]?.sicht, a = this.wps[i], b = this.wps[i + 1];
      this.layer.append(s('path', { d: `M${a.join(' ')}L${b.join(' ')}`, stroke: sicht ? '#1f7a3a' : MAG, 'stroke-width': 0.4, fill: 'none', 'stroke-dasharray': sicht ? '1.2 0.8' : this.closed ? '' : '1.5 1' }));
    }
    this.wps.forEach((q, i) => {
      if (i === 0 || (this.closed && i === this.wps.length - 1)) return;
      this.layer.append(s('rect', { x: q[0] - 1.2, y: q[1] - 1.2, width: 2.4, height: 2.4, fill: 'none', stroke: MAG, 'stroke-width': 0.4 }), label(q, `WP${i}`, MAG, -2));
    });
    // eigene Orte
    for (const e of T.entries.filter((x) => x.kind === 'ort')) {
      const along: V | undefined = e.mgk !== undefined ? [Math.sin((e.mgk * Math.PI) / 180), -Math.cos((e.mgk * Math.PI) / 180)] : undefined;
      this.layer.append(...posSymbol(e.pos!, e.sym ?? 'ob', POS_COLOUR, along, true), label(e.pos!, `${fmtTime(e.t)}`, POS_COLOUR, 4.4));
    }
    if (this.pilot) this.drawPilot(label);
    for (const l of this.demoLines) this.layer.append(s('path', { d: `M${l.a.join(' ')}L${l.b.join(' ')}`, stroke: BLUE, 'stroke-width': 0.35, fill: 'none' }), label(l.b, l.label, BLUE, 1.5));
    for (const e of T.entries) if (e.kind === 'peil' && e.obj && (!e.blind || T.over)) this.layer.append(s('circle', { cx: e.obj[0], cy: e.obj[1], r: 1.8, fill: 'none', stroke: BLUE, 'stroke-width': 0.35, 'stroke-dasharray': '0.8 0.6' }));
    if (!T.over) return;
    this.layer.append(s('path', { d: `M${T.track.map((x) => x.p.join(' ')).join('L')}`, stroke: RED, 'stroke-width': 0.55, fill: 'none', opacity: 0.85 }));
    for (const e of T.entries) if (e.kind === 'ort') this.layer.append(s('path', { d: `M${e.pos!.join(' ')}L${e.truth!.join(' ')}`, stroke: RED, 'stroke-width': 0.25, fill: 'none' }), s('circle', { cx: e.truth![0], cy: e.truth![1], r: 0.6, fill: RED }));
    const end = T.track[T.track.length - 1].p;
    if (T.over === 'grund') this.layer.append(s('circle', { cx: end[0], cy: end[1], r: 4, fill: 'none', stroke: RED, 'stroke-width': 0.6 }));
    for (const x of T.track) if (Math.abs(x.t / 60 - Math.round(x.t / 60)) < 0.01 && x.t > T.start) this.layer.append(s('circle', { cx: x.p[0], cy: x.p[1], r: 0.7, fill: RED }), label(x.p, fmtTime(x.t), RED, -1.6));
  }
}

/** Lot von p auf die Strecke a→b: Fußpunkt (auf die Strecke begrenzt) und vorzeichenbehafteter Querabstand (mm, + rechts) */
const fmt1 = (v: number) => v.toFixed(1).replace('.', ',');
const fmt2 = (v: number) => v.toFixed(2).replace('.', ',');
/** Differenz zweier Uhrzeiten in Minuten, über Mitternacht hinweg (−720 … 720) */
const adiffMin = (a: number, b: number) => ((((a - b) % 1440) + 2160) % 1440) - 720;

function cross(a: V, b: V, p: V): { foot: V; off: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  const foot: V = [a[0] + u * dx, a[1] + u * dy];
  return { foot, off: (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.sqrt(L2) };
}
