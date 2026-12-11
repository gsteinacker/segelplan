// Törn in Wachen: eine Fahrt von Ansteuerung zu Ansteuerung mit Logbuch. Das Boot fährt verdeckt – mit der wahren
// (nicht gerundeten) Ablenkung, Abdrift und einem Strom, der von der Vorhersage abweicht. Navigiert wird wie an Bord:
// Kurs anlegen oder auf ein Objekt in Sicht zuhalten, Zeit vergehen lassen, peilen, koppeln, Orte eintragen.
// Bei Tag, bei Nacht (nur Feuer) oder im Nebel (kurze Sicht, Kompass und Echolot). Die Nachbesprechung zeigt den wahren Track.
// Gefahren wird im Fahrkern (fahrt.ts); hier sind Bedienung, Logbuch, Karte und Nachbesprechung.

import { fmtLat, fmtLon, rhumb, s, type ChartData, type ChartMeta, type DepthGrid, type Mark, type Projection } from './chart';
import { spriteSvg } from './tools';
import { el } from '../ui/controls';
import { fmtCourse, fmtKn, fmtNm, fmtTime, mwFor, norm, parseCourse, variationIn, windName } from './course';
import { markName, peilName, posSymbol, POS_COLOUR, type Sym } from './lessons';
import { Panorama } from './panorama';
import { BEZUG, heightAt } from '../physics/tide';
import { checkTss } from './vtg';
import { BOATS, Fahrt, kn1, rnd, seenLight, type BoatId, type Bord, type Ende, type Entry, type PlanKind, type Sicht, type Sight, type Trip, type V } from './fahrt';
import { zaehle } from '../ui/zaehler';

export type { Sicht } from './fahrt';

export interface ToernHost {
  proj: Projection; meta: ChartMeta; data: ChartData; depth: DepthGrid;
  onLand(lon: number, lat: number): boolean;
  sheet: { x0: number; y0: number; w: number; h: number };
  focus(pts: V[]): void;
  pick(cb: (p: V) => void, onCancel?: () => void): void;
  onClose(): void;
  openBook(id: string): void;
  /** Kartentisch bei Nacht (Rotlicht) */
  setNight(on: boolean): void;
}

const MAG = '#8a1f7a', BLUE = '#1d4f86', RED = '#c0271d', FONT = 'Inter, system-ui, sans-serif';

export class Toern {
  readonly layer: SVGSVGElement;
  readonly panel: HTMLElement;
  private trip: Trip | null = null;
  private boatNext: BoatId = 'mittel';
  private boatSel: HTMLSelectElement;
  private f: Fahrt;
  /** Logbuch und Sicht für den Fahrkern */
  /** Logbuch: Textzelle je Eintrag (für zusammengefasste Meldungen) */
  private rows = new WeakMap<Entry, HTMLElement>();
  private io: Bord = { entry: (kind, text, extra) => this.addEntry(kind, text, extra), amend: (e) => this.rows.get(e)?.replaceChildren(e.text), sees: (pos, m) => this.pano.sees(pos, m) };
  /** Rundumblick vom Boot (bei Tag) */
  readonly pano: Panorama;
  /** Art des nächsten eingetragenen Orts – bestimmt das Kartensymbol */
  private ortArt = (() => {
    const sel = el('select', { class: 't-ortart', title: 'Wie hast du den Ort bestimmt? Danach richtet sich das Zeichen in der Karte.' },
      el('option', { value: 'ko' }, '| gekoppelt (KO)'), el('option', { value: 'go' }, '△ gegisst (GO)'), el('option', { value: 'ob' }, '⊙ beobachtet (Ob)'));
    return sel;
  })();
  private brief = el('div', { class: 't-brief' });
  private status = el('div', { class: 't-status' });
  private msg = el('div', { class: 'l-summary' });
  private logBody = el('tbody', {});
  private debrief = el('div', { class: 't-debrief' });
  private controls: HTMLElement;
  private mgkIn: HTMLInputElement;
  private planIn: HTMLInputElement;
  private planKind: HTMLSelectElement;
  private weatherNext: Sicht = 'tag';
  /** Echolot im Cockpit */
  private sounder = el('div', { class: 'pano-sounder', title: 'Echolot: Wassertiefe unter der Oberfläche, darunter der Verlauf der letzten Viertelstunde' });
  /** Tag/Nacht, Törn-Ende, Rundumblick – damit die Kopfleiste ihre Schalter nachführt */
  onChange: (() => void) | null = null;
  /** Hilfe: per Shift-Klick gezeigtes Objekt (Karten-mm) */
  private revealed: { p: V; label: string } | null = null;
  private lightRow = el('div', { class: 't-row t-lights' });

  constructor(private h: ToernHost) {
    this.f = new Fahrt(h);
    this.layer = spriteSvg('toern', h.sheet.x0, h.sheet.y0, h.sheet.w, h.sheet.h);
    this.pano = new Panorama({ proj: h.proj, data: h.data, depth: h.depth, onLand: h.onLand,
      variation: () => variationIn(this.h.meta, this.year), onBearing: (b) => this.panoBearing(b),
      onReveal: (b) => this.reveal([this.h.proj.x(b.at[0]), this.h.proj.y(b.at[1])], b.label),
      night: () => !!this.trip?.night, lightSeen: (m, brg, nm) => seenLight(m, brg, nm)?.colour ?? null,
      fog: () => this.trip?.fog ?? null, onSteer: (b) => this.steerTo(b) });
    this.pano.onChange = () => this.onChange?.();
    this.pano.addInstrument(this.sounder);
    const lotBtn = el('button', { type: 'button', class: 'chip', title: 'Echolot ablesen und ins Logbuch schreiben – zum Vergleich mit den Tiefen in der Karte' }, 'Lotung');
    lotBtn.addEventListener('click', () => this.sounding());
    this.pano.addTool(lotBtn);
    const btn = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', f); return b; };
    const close = btn('×', 'm-close', () => h.onClose(), 'Törn schließen (T) – er bleibt erhalten');
    this.mgkIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk' });
    this.mgkIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setCourse(); } });
    this.planIn = el('input', { type: 'text', inputmode: 'decimal', placeholder: '000', autocomplete: 'off', spellcheck: 'false', class: 't-mgk t-plan', title: 'Optional: dein Kurs aus der Karte. Die Nachbesprechung prüft dann deine Beschickung.' });
    this.planIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.setCourse(); } });
    this.planKind = el('select', { class: 't-ortart', title: 'Welchen Kurs hast du aus der Karte genommen?' },
      el('option', { value: 'KueG' }, 'KüG'), el('option', { value: 'KdW' }, 'KdW'), el('option', { value: 'rwK' }, 'rwK'));
    this.controls = el('div', { class: 't-controls' },
      el('div', { class: 't-row' }, el('label', {}, 'Steuerkurs MgK'), this.mgkIn, btn('Kurs anlegen', 'chip primary', () => this.setCourse(), 'Enter')),
      el('div', { class: 't-row t-planrow' }, el('label', { title: 'Optional – für die Diagnose in der Nachbesprechung' }, 'aus der Karte'), this.planKind, this.planIn,
        btn('📒', 'chip', () => this.h.openBook('schema'), 'Spickzettel Beschickung (im Bücherschapp)')),
      el('div', { class: 't-row' }, el('label', {}, 'Zeit vergehen lassen'),
        btn('+1', 'chip', () => this.run(1), '1 Minute'), btn('+3', 'chip', () => this.run(3), '3 Minuten'), btn('+10', 'chip', () => this.run(10), '10 Minuten'), btn('+30 min', 'chip', () => this.run(30), '30 Minuten'),
        btn('▶ bis Meldung', 'chip', () => this.run(60, true), 'Weiterfahren, bis etwas passiert: Tonne passiert, Ziel erreicht oder außer Sicht, Echolot-Alarm – höchstens eine Stunde')),
      el('div', { class: 't-row' },
        btn('🎯 Peilen', 'chip', () => this.bearing(), 'Schnell peilen: ein Objekt in der Karte anklicken. Wirklichkeitsnäher: Rundumblick mit Peilkompass (P, im Cockpit)'),
        btn('📍 Ort eintragen', 'chip', () => this.plot(), 'Dann deinen Ort in die Karte setzen'), this.ortArt));
    this.boatSel = el('select', { class: 't-boat', title: 'Boot für den Törn: Tiefgang und Fahrt. Ein frischer Törn beginnt gleich mit dem neuen Boot, ein laufender bleibt.' },
      ...BOATS.map((b) => el('option', { value: b.id }, `⛵ ${b.name} · ${kn1(b.draft)} m`)));
    this.boatSel.value = this.boatNext;
    this.boatSel.addEventListener('change', () => this.setBoat(this.boatSel.value as BoatId));
    this.panel = el('div', { class: 'panel lesson-panel toern-panel' },
      el('div', { class: 'm-title' }, el('span', {}, 'Törn'), close),
      this.brief, this.status, this.controls, this.lightRow, this.msg,
      el('div', { class: 'l-head' }, 'Logbuch'),
      el('div', { class: 't-logwrap' }, el('table', { class: 't-log' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Zeit'), el('th', {}, 'Logge'), el('th', {}, 'Eintrag'))), this.logBody)),
      el('div', { class: 'm-row l-actions' }, btn('Törn beenden', 'chip', () => this.finish('ende')), btn('Neuer Törn', 'chip', () => this.newTrip(), 'Neuer Törn – bei Tag oder Nacht, wie oben in der Kopfleiste gewählt'), this.boatSel),
      this.debrief);
  }

  start() { if (!this.trip) this.newTrip(); else { this.draw(); this.h.setNight(this.trip.night); this.h.focus(this.focusPts()); } }
  hide() { this.layer.replaceChildren(); this.h.setNight(false); this.pano.close(); }

  /** Tag, Nacht oder Nebel: der laufende Törn bzw. der nächste */
  get weather(): Sicht { const T = this.trip; return T ? (T.night ? 'nacht' : T.fog ? 'nebel' : 'tag') : this.weatherNext; }
  /** Sicht aus der Kopfleiste. Ein frischer oder beendeter Törn beginnt gleich neu; ein laufender wird nicht ungefragt verworfen. */
  setWeather(v: Sicht) {
    this.weatherNext = v;
    const T = this.trip, name = { tag: 'bei Tag', nacht: 'bei Nacht', nebel: 'im Nebel' };
    if (T && this.weather !== v) {
      const fresh = T.over || (T.mgk === null && !T.steer && T.entries.length <= 1);
      if (fresh) { this.newTrip(); return; }
      this.say(`Der laufende Törn ist ${name[this.weather]}. „Neuer Törn“ beginnt einen ${name[v]}.`, 'warn');
    }
    this.onChange?.();
  }
  /** Boot wählen: ein frischer oder beendeter Törn beginnt gleich neu, ein laufender bleibt */
  private setBoat(id: BoatId) {
    this.boatNext = id;
    const T = this.trip;
    if (!T) return;
    if (T.over || (T.mgk === null && !T.steer && T.entries.length <= 1)) { this.newTrip(); return; }
    this.say(`Der laufende Törn bleibt mit „${T.boat}“. „Neuer Törn“ beginnt mit dem gewählten Boot.`, 'warn');
  }
  /** Rundumblick möglich? (laufender Törn, bei Tag und bei Nacht) */
  get canLook() { const T = this.trip; return !!T && !T.over; }
  /** Cockpit: Rundumblick öffnen, der Ausguck meldet gleich, was in Sicht ist – oder wieder unter Deck */
  cockpit(on: boolean) {
    if (!on) { this.pano.close(); return; }
    if (!this.canLook) return;
    this.lookout();
    this.pano.focus();
    this.onChange?.();
  }
  get cockpitOpen() { return this.pano.isOpen; }
  /** Fernglas oder Peilkompass aus dem Cockpit: öffnet den Rundumblick, falls nötig */
  optic(kind: 'binos' | 'compass', on: boolean) {
    if (on && !this.canLook) return;
    if (on && !this.pano.isOpen) this.pano.open(this.trip!.pos, this.trueHead());
    if (kind === 'binos') this.pano.setBinos(on); else this.pano.setCompass(on);
    if (on) this.pano.focus();
  }
  private get year() { return this.f.year; }
  private trueHead() { return this.f.trueHead(this.trip!); }
  /** Lage des Boots für Radar und Co.; null ohne laufenden Törn */
  lage(): { pos: [number, number]; head: number } | null { return this.trip && !this.trip.over ? { pos: this.trip.pos, head: this.trueHead() } : null; }
  private compassFor(rw: number) { return this.f.compassFor(rw); }

  // ── Törn anlegen ──
  private newTrip() {
    const T = this.f.create(this.boatNext, this.weatherNext), a = T.from, b = T.to, night = T.night, fog = T.fog;
    this.logBody.replaceChildren();   // neues Logbuch für den neuen Törn
    this.trip = T;
    zaehle('toern-start', night ? 'nacht' : fog ? 'nebel' : 'tag');
    this.addEntry('start', a.see ? `Von See: ${a.name}. Ziel: ${b.name}.` : `Ausgelaufen aus ${a.harbour}, jetzt am ${a.name}. Ziel: ${b.name}.`, { pos: a.p, truth: a.p });
    this.mgkIn.value = '';
    this.pano.close();
    this.debrief.replaceChildren();
    this.lightRow.replaceChildren();
    this.h.setNight(night);
    this.revealed = null;
    this.onChange?.();
    this.renderBrief();
    this.renderStatus();
    this.renderSounder();
    this.say(fog ? 'Plane zuerst mit Bleistift und Kursdreieck – im Nebel steuerst du nach Kompass und Echolot.' : 'Plane zuerst mit Bleistift und Kursdreieck – dann den ersten Kurs anlegen oder im Cockpit auf eine Tonne zuhalten.', '');
    this.draw();
    this.h.focus(this.focusPts());
  }

  private renderBrief() {
    const T = this.trip!;
    const leeTxt = `bei halbem Wind etwa ${T.leeway}°, hoch am Wind etwas mehr, vor dem Wind keine`;
    this.brief.replaceChildren(el('details', { class: 'l-intro t-briefing', open: '' },
      el('summary', {}, `${T.night ? '🌙 ' : T.fog ? '🌫️ ' : ''}${T.from.harbour} → ${T.to.harbour}`),
      el('div', { class: 'l-given-text' },
        el('p', {}, T.from.see ? `${T.date}, ${fmtTime(T.start)} Uhr${this.zone()}: ${T.from.see.von} Position: ${T.from.name}.` : `${T.date}, ${fmtTime(T.start)} Uhr${this.zone()}: Du bist aus ${T.from.harbour} ausgelaufen und stehst am ${T.from.name}.`),
        el('p', {}, T.to.see ? `Ziel: ${T.to.name}. ${T.to.see.nach}` : `Ziel: ${T.to.name}.`),
        el('p', {}, `Boot: ${T.boat}, Tiefgang ${kn1(T.draft)} m, unter Segeln und Maschine ${kn1(T.fdw)} kn durchs Wasser. Abdrift ${leeTxt}. Das Echolot im Cockpit zeigt die Wassertiefe; unter ${kn1(T.draft + 0.5)} m gibt es Alarm.`),
        T.tide ? el('p', {}, `Gezeiten: Hoch- und Niedrigwasser findest du im Gezeitenkalender (${BEZUG.name}, Zeiten in MEZ) und mit den Gezeitenunterschieden; den Strom im Stromatlas – alles im Bücherschapp. Die Karte zeigt Tiefen unter Seekartennull, grüne Flächen fallen trocken. Wasserstandsvorhersage: ${Math.abs(T.tide.setupFc) < 0.05 ? 'Wasserstand wie vorausberechnet' : `etwa ${Math.round(Math.abs(T.tide.setupFc) * 100)} cm ${T.tide.setupFc > 0 ? 'höher' : 'niedriger'} als vorausberechnet (${T.tide.setupFc > 0 ? 'Wind von See staut Wasser in die Deutsche Bucht' : 'ablandiger Wind drückt Wasser hinaus'})`}.`) : el('p', {}, `Wasserstand: ${T.levelFc === 0 ? 'etwa normal (Kartennull)' : `${T.levelFc > 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm gegenüber Kartennull ${T.levelFc < 0 ? '– der Westwind der letzten Tage hat Wasser aus der Ostsee gedrückt' : '– nach Ostwind ist mehr Wasser in der westlichen Ostsee'}`}. Die Karte zeigt Tiefen bei Kartennull.`),
        el('p', {}, `Wetterbericht: Wind ${windName(T.wind.from)} ${T.wind.bft} Bft (${T.wind.txt}).`),
        T.tide ? null : el('p', {}, `Stromvorhersage: setzt etwa ${fmtCourse(T.forecast.set)} mit ${kn1(T.forecast.rate)} kn – Angaben ohne Gewähr.`),
        el('p', {}, 'Kompass: Ablenkungstabelle im Bücherschapp. Peilungen mit dem Handpeilkompass (ohne Ablenkung).'),
        T.fog ? el('p', {}, `Nebel: Sicht etwa ${T.fog} m. Was weiter weg ist, sieht niemand – Tonnen tauchen erst kurz vorher auf. Nach Kompass steuern, koppeln und mit dem Echolot die Tiefenlinien der Karte prüfen.`) : null,
        T.night ? el('p', {}, 'Nachtfahrt: Zu sehen sind nur Feuer. Der Ausguck meldet Farbe und Richtung; den Takt beobachtest du selbst im Rundumblick und stoppst die Wiederkehr – welches Feuer es ist, findest du mit Karte und Leuchtfeuerverzeichnis (L) heraus. Unbeleuchtete Tonnen sieht niemand.') : null),
      el('p', { class: 't-howto' }, 'So geht es: Route planen (Bleistift, Kursdreieck). Dann entweder einen Kurs beschicken (Spickzettel im Bücherschapp) und als MgK anlegen – trägst du den Kurs aus der Karte mit ein, prüft die Nachbesprechung deine Beschickung – oder im Cockpit (C) mit dem Peilkompass eine Tonne, ein Feuer oder eine Landmarke anvisieren und „Darauf zuhalten“: der Rudergänger korrigiert laufend, nur der Strom versetzt dich noch. Zeit vergehen lassen, im engen Fahrwasser in kleinen Schritten oder „bis Meldung“. Nach Kompass gesteuert heißt: koppeln, peilen, Orte eintragen. Im Cockpit meldet der Ausguck, was in Sicht ist – seine Meldung steht als Standlinie (Peilung und geschätzter Abstand) in der Karte, zwei Objekte geben eine Kreuzpeilung –, und das Echolot zeigt die Tiefe. Am Ziel (oder bei „Törn beenden“) zeigt die Nachbesprechung, wo du wirklich warst.')));
  }

  private renderStatus() {
    const T = this.trip!;
    this.status.replaceChildren(
      el('span', {}, el('b', {}, fmtTime(T.t)), ' Uhr'),
      el('span', {}, 'Logge ', el('b', {}, `${kn1(T.log)} sm`)),
      T.steer ? el('span', {}, 'Kurs ', el('b', {}, `auf ${T.steer.label}`), ` (liegt an ${fmtCourse(this.compassFor(T.head))})`)
        : el('span', {}, 'MgK ', el('b', {}, T.mgk === null ? '—' : fmtCourse(T.mgk))));
    this.controls.querySelectorAll('button, input, select').forEach((b) => { (b as HTMLButtonElement).disabled = !!T.over && !(b as HTMLElement).textContent?.includes('Ablenkung'); });
  }

  private chartDepth(p: V) { return this.f.chartDepth(p); }
  private waterAt(p: V) { return this.f.waterAt(this.trip!, p); }
  private abs(t: number) { return this.f.abs(this.trip!, t); }
  /** Zeitzone der Bordzeit im Gezeitenrevier */
  private zone(): string { const T = this.trip!; return T.tide ? (T.tide.summer ? ' MESZ' : ' MEZ') : ''; }

  /** Echolot: aktuelle Tiefe groß, darunter der Verlauf; rot unter der Alarmschwelle */
  private renderSounder() {
    const T = this.trip;
    if (!T) return;
    const d = Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)), alarm = T.draft + 0.5;
    const hs = T.sound.slice(-15), max = Math.max(alarm + 2, ...hs) * 1.1, W = 120, H = 34;
    const x = (i: number) => (hs.length < 2 ? W : (i / (hs.length - 1)) * W), y = (v: number) => (Math.max(0, v) / max) * H;
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'snd-graph');
    // Grund von oben (Oberfläche) nach unten: je tiefer, desto weiter unten
    const ground = `M0 ${H}` + hs.map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('') + `L${W} ${H}Z`;
    svg.innerHTML = `<path d="${ground}" fill="#7a5a32"/><line x1="0" x2="${W}" y1="${y(alarm)}" y2="${y(alarm)}" stroke="#ff5a4a" stroke-dasharray="3 2" stroke-width="0.8"/>`;
    this.sounder.classList.toggle('alarm', d < alarm);
    this.sounder.replaceChildren(el('div', { class: 'snd-label' }, 'Echolot'), el('div', { class: 'snd-val' }, kn1(d), el('small', {}, ' m')), svg);
  }
  private sounding() {
    const T = this.trip;
    if (!T || T.over) return;
    this.addEntry('info', T.tide ? `Lotung: ${kn1(Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)))} m Wassertiefe` : `Lotung: ${kn1(Math.max(0, T.sound[T.sound.length - 1] ?? this.waterAt(T.pos)))} m Wassertiefe (Wasserstand ${T.levelFc >= 0 ? '+' : '−'}${Math.round(Math.abs(T.levelFc) * 100)} cm vorhergesagt)`, { truth: T.pos });
    this.say('Lotung im Logbuch. Wassertiefe minus Wasserstand ergibt die Kartentiefe – passt sie zu deinem Ort?', '');
  }

  private say(text: string, cls: string) { this.msg.textContent = text; this.msg.className = `l-summary ${cls}`; }

  /** Hilfe: Objekt in der Karte zeigen (Ring, Name, Linie vom Boot) */
  private reveal(p: V, label: string) {
    const T = this.trip;
    if (!T) return;
    this.revealed = { p, label };
    this.draw();
    this.h.focus([T.pos, p]);
  }

  private addEntry(kind: Entry['kind'], text: string, extra: Partial<Entry> = {}) {
    const T = this.trip!;
    const e: Entry = { t: T.t, log: T.log, text, kind, ...extra };
    T.entries.push(e);
    const del = kind === 'ort' ? el('button', { type: 'button', class: 't-del', title: 'Eintrag streichen' }, '×') : null;
    const cell = el('td', {}, text, del);
    this.rows.set(e, cell);
    const row = el('tr', { class: `t-${kind}` }, el('td', {}, fmtTime(e.t)), el('td', {}, kn1(e.log)), cell);
    del?.addEventListener('click', () => { if (T.over) return; T.entries.splice(T.entries.indexOf(e), 1); row.remove(); this.draw(); });
    // Hilfe: Shift-Klick auf eine Peilung zeigt das gepeilte Objekt
    if (kind === 'peil' && e.obj) {
      row.title = 'Shift-Klick: gepeiltes Objekt in der Karte zeigen (Hilfe)';
      row.addEventListener('click', (ev) => { if (ev.shiftKey) { ev.preventDefault(); this.reveal(e.obj!, text.replace(/^Peilung /, '').split(':')[0]); } });
    }
    this.logBody.append(row);
    const wrap = this.logBody.closest('.t-logwrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  }

  // ── an Bord ──
  private setCourse() {
    const T = this.trip;
    if (!T || T.over) return;
    const v = parseCourse(this.mgkIn.value);
    if (v === null) { this.say('Kurs dreistellig in Grad, z. B. 047 – als Kompasskurs (MgK).', 'warn'); return; }
    const pv = this.planIn.value.trim() ? parseCourse(this.planIn.value) : null;
    if (this.planIn.value.trim() && pv === null) { this.say('Kurs aus der Karte dreistellig in Grad, z. B. 052 – oder das Feld leer lassen.', 'warn'); return; }
    T.mgk = Math.round(v) % 360;
    T.steer = null;
    this.mgkIn.value = fmtCourse(T.mgk).replace('°', '');
    const kind = this.planKind.value as PlanKind;
    const diag = pv === null ? undefined : this.diagnose(T.mgk, Math.round(pv) % 360, kind);
    this.planIn.value = '';
    this.addEntry('kurs', `Kurs angelegt: MgK ${fmtCourse(T.mgk)}${diag ? ` (${diag.plan})` : ''}`, { diag });
    const det = this.brief.querySelector('details');
    if (det && T.entries.filter((e) => e.kind === 'kurs').length === 1) det.open = false;
    this.say(`MgK ${fmtCourse(T.mgk)} liegt an. Zeit vergehen lassen, unterwegs koppeln und peilen.`, '');
    this.renderStatus();
  }

  private diagnose(mgk: number, plan: number, kind: PlanKind) { return this.f.diagnose(this.trip!, mgk, plan, kind); }

  /** aus dem Rundumblick: Rudergänger hält auf das Objekt zu */
  private steerTo(b: { at: [number, number]; mark: Mark; label: string }) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, p: V = [P.x(b.at[0]), P.y(b.at[1])];
    T.steer = { p, m: b.mark, label: b.label };
    T.head = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]).course;
    this.addEntry('kurs', `Halten auf ${b.label} zu (liegt an ${fmtCourse(this.compassFor(T.head))})`, { obj: p, blind: true });
    const det = this.brief.querySelector('details');
    if (det && det.open) det.open = false;
    this.say(`Der Rudergänger hält auf ${b.label} zu. Zeit vergehen lassen – angehalten wird, wenn es erreicht ist oder außer Sicht gerät.`, '');
    this.renderStatus();
    this.draw();
  }
  /** dt Minuten segeln (Fahrkern); mit untilEvent bis zur nächsten Meldung */
  private run(dt: number, untilEvent = false) {
    const T = this.trip;
    if (!T || T.over) return;
    this.revealed = null;
    if (T.mgk === null && !T.steer) { this.say('Erst einen Kurs anlegen (MgK) – oder im Cockpit mit dem Peilkompass auf ein Objekt zuhalten.', 'warn'); this.mgkIn.focus(); return; }
    const t0 = T.t, steered = !!T.steer;
    const r = this.f.run(T, dt, untilEvent, this.io);
    if (steered && !T.steer) this.mgkIn.value = fmtCourse(T.mgk!).replace('°', '');
    if (r.alarm) {
      this.renderStatus(); this.renderSounder(); this.draw();
      this.say('Echolot-Alarm! Sofort Kurs ändern – Richtung tieferes Wasser.', 'bad');
      return;
    }
    if (r.end) this.finish(r.end);
    if (!T.over) this.say(r.stop ? `${fmtTime(T.t)} Uhr – ${r.stop}` : `${fmtTime(T.t)} Uhr – ${Math.round(T.t - t0)} min vergangen. Wo stehst du jetzt?`, '');
    this.renderStatus();
    this.renderSounder();
    this.draw();
  }

  private bugTxt() { const T = this.trip!; return T.steer ? ` (Bug liegt an ${fmtCourse(this.compassFor(T.head))})` : T.mgk === null ? '' : ` (Bug liegt an MgK ${fmtCourse(T.mgk)})`; }

  private bearing() {
    const T = this.trip;
    if (!T || T.over) return;
    if (T.night) { this.say('Nachts erst ins Cockpit (C), der Ausguck meldet die Feuer – dann die gemeldeten Feuer (L1 …) peilen.', 'warn'); return; }
    this.say('Peilobjekt in der Karte anklicken (Leuchtturm, Kirche, Windrad, Tonne …).', '');
    this.h.pick((q) => {
      const r = this.f.peilKarte(T, q, this.io);
      this.say(r.msg, r.ok ? '' : 'warn');
      if (r.ok) this.draw();
    }, () => this.say('', ''));
  }

  /** Peilung aus dem Rundumblick: abgelesene Richtung; welches Objekt es ist, bleibt bis zum Schluss verborgen */
  private panoBearing(b: { aim: number; at: [number, number]; mark: Mark | null; label: string }) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, mwP = Math.round(norm(b.aim - variationIn(this.h.meta, this.year))) % 360;   // was die Rose zeigt; der Fehler ist das eigene Zielen
    this.addEntry('peil', `Peilung ${b.label}: ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: [P.x(b.at[0]), P.y(b.at[1])], truth: T.pos, blind: true });
    this.say(`${b.label} peilt ${fmtCourse(mwP)} missweisend. In der Karte herausfinden, ${b.mark ? 'welches Objekt' : 'welche Küste'} das ist, beschicken (+ Mw) und als Standlinie zeichnen.`, '');
    this.draw();
  }

  /** Ausguck: Tonnen in Sicht (bis 1 sm) mit Seitenpeilung und geschätztem Abstand; in der Karte markiert */
  private lookout() {
    const T = this.trip;
    if (!T || T.over) return;
    const head = this.trueHead();
    if (T.night) { this.pano.open(T.pos, head); return this.nightLookout(head); }
    this.pano.open(T.pos, head);
    const parts = this.f.lookoutDay(T, head, this.io);
    if (!parts.length) { this.addEntry('info', T.fog ? 'Ausguck: nichts in Sicht – nur Nebel.' : 'Ausguck: keine Tonne in Sicht.'); this.say(T.fog ? `Nichts in Sicht – die Sicht reicht nur etwa ${T.fog} m.` : 'Keine Tonne in Sicht (weiter als etwa 1 sm).', ''); return; }
    this.addEntry('info', `Ausguck${this.bugTxt()}: ${parts.map((x) => x.text).join(' · ')}`, { seen: parts.map((x) => x.p), lines: parts.map((x) => x.line) });
    this.say('Unten der Rundumblick vom Boot – findest du dort, was der Ausguck meldet? Seitenpeilung vom Bug aus, Abstand geschätzt; die Tonnen sind auch in der Karte markiert.', '');
    this.draw();
  }

  /** Nachts: sichtbare Feuer mit Farbe, Kennung und Seitenpeilung – ohne Namen; peilbar über L1 … */
  private nightLookout(head: number) {
    const T = this.trip!, msg = this.f.lookoutNight(T, head, this.io);
    if (msg === null) { this.addEntry('info', 'Ausguck: kein Feuer in Sicht.'); this.say('Kein Feuer in Sicht.', ''); this.lightRow.replaceChildren(); return; }
    this.addEntry('info', `Ausguck${this.bugTxt()}: ${msg}`);
    this.lightRow.replaceChildren(el('label', {}, 'Feuer peilen'), ...T.lights.map((l) => {
      const b = el('button', { type: 'button', class: 'chip', title: l.text }, `🔭 L${l.no}`);
      b.addEventListener('click', () => this.bearLight(l.no));
      return b;
    }));
    this.say('Im Rundumblick blinken die Feuer im Takt ihrer Kennung: Farbe merken, Wiederkehr mit der Uhr stoppen, im Leuchtfeuerverzeichnis (L) und in der Karte suchen. Peilen mit dem Peilkompass (P) – oder schnell mit „🔭 L…“.', '');
  }

  private bearLight(no: number) {
    const T = this.trip;
    if (!T || T.over) return;
    const P = this.h.proj, m = T.sighted.get(no)!, p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
    const seen = seenLight(m, r.course, r.nm);
    if (!seen) { this.say(`L${no} ist nicht mehr zu sehen.`, 'warn'); return; }
    const mwP = Math.round(norm(r.course - variationIn(this.h.meta, this.year) + rnd(-1, 1))) % 360;
    this.addEntry('peil', `Peilung L${no} (Feuer ${seen.text.split(',')[0]}): ${fmtCourse(mwP)} (Handpeilkompass)`, { obj: p, truth: T.pos });
    this.say(`L${no} peilt ${fmtCourse(mwP)} missweisend.`, '');
  }

  private plot() {
    const T = this.trip;
    if (!T || T.over) return;
    this.say('Deinen Ort in die Karte setzen.', '');
    this.h.pick((q) => {
      const P = this.h.proj;
      const sym = this.ortArt.value as Sym;
      this.addEntry('ort', `${sym === 'ko' ? 'KO' : sym === 'go' ? 'GO' : 'Ob'} ${fmtLat(P.lat(q[1]))} ${fmtLon(P.lon(q[0]))}`, { pos: q, truth: T.pos, sym, mgk: T.mgk ?? undefined });
      this.say('Ort eingetragen.', '');
      this.draw();
    }, () => this.say('', ''));
  }

  // ── Ende und Nachbesprechung ──
  private finish(how: Ende) {
    const T = this.trip!;
    if (T.over) return;
    T.over = how;
    zaehle('toern-ende', how);
    this.lightRow.replaceChildren();
    this.onChange?.();
    const P = this.h.proj, nm = (a: V, b: V) => rhumb(P, a[0], a[1], b[0], b[1]).nm;
    const orte = T.entries.filter((e) => e.kind === 'ort');
    const errs = orte.map((e) => ({ e, d: nm(e.pos!, e.truth!) }));
    const mean = errs.length ? errs.reduce((a, x) => a + x.d, 0) / errs.length : 0;
    const worst = errs.reduce<{ e: Entry; d: number } | null>((a, x) => (!a || x.d > a.d ? x : a), null);
    const peil = T.entries.filter((e) => e.kind === 'peil').length;
    const dur = T.t - T.start;
    const times = [T.start, ...orte.map((e) => e.t), T.t];
    const gap = Math.max(...times.slice(1).map((t, i) => t - times[i]));
    const head = how === 'ziel' ? ['Angekommen!', 'ok'] : how === 'grund' ? ['Grundberührung – Törn beendet.', 'bad'] : how === 'rand' ? ['Kartenrand – Törn beendet.', 'warn'] : ['Törn beendet.', ''];
    this.say(head[0], head[1]);
    const tips: string[] = [];
    if (how === 'grund' && T.tide) {
      const P0 = this.h.proj, end = T.track[T.track.length - 1].p, kt = this.chartDepth(end), hh = heightAt(P0.lon(end[0]), P0.lat(end[1]), this.abs(T.t));
      tips.push(`Dort ${kt < 0 ? `fällt der Grund ${kn1(-kt)} m trocken` : `ist die Kartentiefe ${kn1(kt)} m`}, die Höhe der Gezeit war ${kn1(hh)} m${Math.abs(T.tide.setup) >= 0.05 ? `, dazu ${T.tide.setup > 0 ? '+' : '−'}${Math.round(Math.abs(T.tide.setup) * 100)} cm Windstau` : ''}. Benötigte Höhe der Gezeit = Tiefgang + Sicherheit − Kartentiefe: hier ${kn1(T.draft + 0.5 - kt)} m. Mit Gezeitenkalender, Gezeitenunterschieden und Zwölferregel ausrechnen, wann genug Wasser ist – oder außen herum.`);
    }
    if (how === 'grund' && !T.tide && T.level < -0.15) tips.push(`Der Wasserstand lag ${Math.round(-T.level * 100)} cm unter Kartennull – überall war es so viel flacher als in der Karte. Mindest-Kartentiefe = Tiefgang + Sicherheitsabstand − Wasserstand: hier ${kn1(T.draft + 0.5 - T.level)} m.`);
    if (how === 'grund') tips.push('Vor dem Anlegen eines Kurses die ganze Kurslinie auf Flachs prüfen und Abstand halten – Strom und Abdrift versetzen dich seitlich. Gefährliche Seiten mit einer Sicherheitslinie (z. B. der 5-m-Linie) abgrenzen.');
    // Koppel-Hinweise nur, wenn ein guter Teil der Fahrt nach Kompass gesteuert war; nach Sicht genügt gelegentlich ein Ort
    const koppel = T.mgkMin >= 30;
    if (koppel && !orte.length) tips.push('Kein einziger Ort im Logbuch. Koppeln heißt: regelmäßig – mindestens stündlich und bei jeder Kursänderung – einen Ort eintragen.');
    else if (koppel && gap > 65) tips.push(`Die längste Zeit ohne eingetragenen Ort waren ${Math.round(gap)} min. Nach Kompass gesteuert: mindestens stündlich und bei jeder Kursänderung einen Ort eintragen.`);
    else if (!koppel && !orte.length && dur > 30) tips.push('Kein Ort im Logbuch. Auch beim Fahren nach Sicht gelegentlich den Ort eintragen (z. B. „Tonne querab“) – falls Nebel aufzieht, ist das der Startpunkt fürs Koppeln.');
    if (koppel && !peil) tips.push('Keine Peilung genommen. Ein Koppelort wird mit jeder Stunde ungenauer; zwei Peilungen geben einen beobachteten Ort.');
    if (T.fog && koppel) tips.push('Im Nebel hilft das Echolot: eine Lotung mit der Karte vergleichen (Wasserstand abziehen) oder einer Tiefenlinie folgen.');
    if (worst && worst.d > 0.3) tips.push(`Am weitesten daneben warst du um ${fmtTime(worst.e.t)} Uhr: ${fmtNm(worst.d)}. Strom und Abdrift mitgekoppelt? Den Ort mit Peilungen bestätigt?`);
    if (this.h.data.tss?.length) tips.push(...checkTss(this.h.data.tss, P, T.track.map((x) => x.p)));
    const diags = T.entries.filter((e) => e.diag).map((e) => e.diag!);
    if (!diags.length && T.mgkMin >= 30) tips.push('Tipp: beim Kurs anlegen den Kurs aus der Karte (KüG, KdW oder rwK) mit eintragen – dann prüft die Nachbesprechung deine Beschickung.');
    if (orte.length && worst && worst.d <= 0.3) tips.push('Deine Orte lagen alle innerhalb von 0,3 sm vom wahren Ort – saubere Navigation.');
    this.debrief.replaceChildren(
      el('div', { class: 'l-head' }, 'Nachbesprechung'),
      el('div', { class: 't-stats' },
        el('div', {}, 'Fahrzeit', el('b', {}, `${Math.floor(dur / 60)} h ${String(Math.round(dur % 60)).padStart(2, '0')} min`)),
        el('div', {}, 'Logge', el('b', {}, fmtNm(T.log - T.entries[0].log))),
        el('div', {}, 'Orte', el('b', {}, String(orte.length))),
        el('div', {}, 'Peilungen', el('b', {}, String(peil))),
        el('div', {}, 'nach Kompass', el('b', {}, `${Math.round(T.mgkMin)} min`)),
        el('div', {}, 'mittlere Abweichung', el('b', {}, orte.length ? fmtNm(mean) : '—')),
        el('div', {}, 'größte Abweichung', el('b', {}, worst ? fmtNm(worst.d) : '—'))),
      el('p', {}, T.tide ? `Der Strom wechselte mit der Tide; das Modell im Stromatlas lag um ${Math.round(Math.abs(T.tide.rateErr - 1) * 100)} % in der Stärke und ${Math.round(Math.abs(T.tide.setErr))}° in der Richtung daneben. Missweisung ${this.year}: ${fmtCourse(mwFor(this.h.meta, this.year)).replace(/^0+/, '')} E gerundet.` : `Der Strom setzte tatsächlich ${fmtCourse(T.current.set)} mit ${fmtKn(T.current.rate)} (Vorhersage ${fmtCourse(T.forecast.set)}, ${kn1(T.forecast.rate)} kn). Missweisung ${this.year}: ${fmtCourse(mwFor(this.h.meta, this.year)).replace(/^0+/, '')} E gerundet.`),
      el('ul', { class: 't-tips' }, ...tips.map((x) => el('li', {}, x))),
      ...(diags.length ? [el('div', { class: 'l-head' }, 'Beschickung'), el('ul', { class: 't-tips' },
        ...diags.map((d) => el('li', { class: d.ok ? 't-ok' : 't-bad' }, `${d.ok ? '✓' : '✗'} ${d.text}`)))] : []),
      ...(T.night && T.sighted.size ? [el('div', { class: 'l-head' }, 'Gesichtete Feuer'), el('ul', { class: 't-tips' },
        ...[...T.sighted].map(([no, m]) => el('li', {}, `L${no}: ${peilName(m) ?? markName(m)?.split(' auf ')[0] ?? 'Feuer'}${m.name && !(peilName(m) ?? '').includes(m.name) ? ` (${m.name})` : ''} – ${fmtLat(m.lat)}, ${fmtLon(m.lon)}`)))] : []),
      el('p', { class: 't-legend' }, `In der Karte: rot der wahre Track (Punkte zur vollen Stunde), orange deine Orte (Strich: gekoppelt, Dreieck: gegisst, Kreis: beobachtet) – die dünnen roten Linien verbinden sie mit dem wahren Ort zur selben Zeit. Grün gestrichelt: ein Vorschlag für eine sichere Route (überall mindestens ${kn1(T.minDepth)} m Kartentiefe, mit etwas Abstand zum Flachen).`));
    this.renderStatus();
    this.draw();
    this.h.focus([...T.track.map((x) => x.p), ...orte.map((e) => e.pos!), T.to.p]);
    const P0 = this.panel;
    requestAnimationFrame(() => P0.scrollTo({ top: P0.scrollHeight, behavior: 'smooth' }));
  }

  /** Standlinie vom Objekt zurück zum Boot (Gegenpeilung), Abstandsbogen am geschätzten Abstand */
  private sightLine(l: Sight): SVGElement[] {
    const mm = this.h.proj.mmPerNm(l.obj[1]), back = ((l.rw + 180) * Math.PI) / 180;
    const at = (nm: number, a = back): V => [l.obj[0] + Math.sin(a) * nm * mm, l.obj[1] - Math.cos(a) * nm * mm];
    const len = Math.max(l.nm * 1.6, l.nm + 0.15), end = at(len), r = l.nm * mm, da = (10 * Math.PI) / 180;
    const a0 = at(l.nm, back - da), a1 = at(l.nm, back + da), mid = at(len * 0.55);
    const col = '#b26b00';
    return [
      s('path', { d: `M${l.obj.join(' ')}L${end.join(' ')}`, stroke: col, 'stroke-width': 0.35, 'stroke-dasharray': '1.6 0.8', fill: 'none' }),
      s('path', { d: `M${a0.join(' ')}A${r} ${r} 0 0 1 ${a1.join(' ')}`, stroke: col, 'stroke-width': 0.45, fill: 'none' }),
      s('text', { x: mid[0] + 1.2, y: mid[1] - 1, 'font-size': 2.6, fill: col, stroke: '#fff', 'stroke-width': 0.5, 'paint-order': 'stroke', 'font-family': FONT },
        `${l.label} ${fmtCourse(l.rw)} rw · ${kn1(l.nm * 10)} kbl`),
    ];
  }

  // ── Karte ──
  private focusPts(): V[] {
    const T = this.trip!;
    const own = T.entries.filter((e) => e.kind === 'ort').map((e) => e.pos!);
    return [T.from.p, T.to.p, ...own.slice(-3)];
  }

  private draw() {
    if (this.trip) this.pano.update(this.trip.pos, this.trueHead());
    const T = this.trip;
    this.layer.replaceChildren();
    if (!T) return;
    const label = (p: V, text: string, colour: string, dy = -3.4) => s('text', { x: p[0] + 3.2, y: p[1] + dy, 'font-size': 3.4, 'font-weight': 700, fill: colour, stroke: '#fff', 'stroke-width': 0.6, 'paint-order': 'stroke', 'font-family': FONT }, text);
    // Start und Ziel
    for (const [pt, txt] of [[T.from, `Start ${T.from.see ? T.from.name.split(' (')[0] : T.from.harbour}`], [T.to, `Ziel ${T.to.see ? T.to.name.split(' (')[0] : T.to.harbour}`]] as const) {
      this.layer.append(s('circle', { cx: pt.p[0], cy: pt.p[1], r: 3.2, fill: 'none', stroke: MAG, 'stroke-width': 0.45 }), label(pt.p, txt, MAG, -3.8));
    }
    // Hilfe: gezeigtes Objekt
    if (this.revealed) {
      const { p, label: txt } = this.revealed;
      this.layer.append(
        s('path', { d: `M${T.pos.join(' ')}L${p.join(' ')}`, stroke: '#d6249f', 'stroke-width': 0.3, 'stroke-dasharray': '1.5 1', fill: 'none' }),
        s('circle', { cx: p[0], cy: p[1], r: 3, fill: 'none', stroke: '#d6249f', 'stroke-width': 0.6 }),
        s('circle', { cx: p[0], cy: p[1], r: 5, fill: 'none', stroke: '#d6249f', 'stroke-width': 0.3, opacity: 0.6 }),
        label(p, `Hilfe: ${txt}`, '#d6249f', -5.4));
    }
    // gepeilte Objekte
    for (const e of T.entries) if (e.kind === 'peil' && e.obj && ((!T.night && !e.blind) || T.over)) this.layer.append(s('circle', { cx: e.obj[0], cy: e.obj[1], r: 1.8, fill: 'none', stroke: BLUE, 'stroke-width': 0.35, 'stroke-dasharray': '0.8 0.6' }));
    // zuletzt vom Ausguck gemeldete Tonnen
    const look = [...T.entries].reverse().find((e) => e.seen);
    look?.seen!.forEach((q, i) => this.layer.append(s('circle', { cx: q[0], cy: q[1], r: 2.2, fill: 'none', stroke: '#b26b00', 'stroke-width': 0.4 }), label(q, `T${i + 1}`, '#b26b00', -2.6)));
    // Meldungen des Ausgucks als Standlinien: Peilung (Seitenpeilung + anliegender Kurs) und geschätzter Abstand –
    // die letzte Meldung; mit zwei Objekten ergibt das eine Kreuzpeilung. Gezeichnet werden die gemeldeten, gerundeten Werte.
    const last = [...T.entries].reverse().find((e) => e.lines);
    if (last && !T.over) for (const l of last.lines!) this.layer.append(...this.sightLine(l));
    // eigene Orte
    const orte = T.entries.filter((e) => e.kind === 'ort' || e.kind === 'start');
    if (orte.length > 1) this.layer.append(s('path', { d: `M${orte.map((e) => e.pos!.join(' ')).join('L')}`, stroke: POS_COLOUR, 'stroke-width': 0.3, 'stroke-dasharray': '1.2 0.9', fill: 'none' }));
    for (const e of orte.filter((x) => x.kind === 'ort')) {
      const along: V | undefined = e.mgk !== undefined ? [Math.sin((e.mgk * Math.PI) / 180), -Math.cos((e.mgk * Math.PI) / 180)] : undefined;
      this.layer.append(...posSymbol(e.pos!, e.sym ?? 'ob', POS_COLOUR, along, true), label(e.pos!, `${fmtTime(e.t)} · ${kn1(e.log)}`, POS_COLOUR, 4.4));
    }
    if (!T.over) return;
    // Nachbesprechung: sichere Route als Vorschlag, wahrer Track, Fehlervektoren
    this.layer.append(s('path', { d: `M${T.route.map((q) => q.join(' ')).join('L')}`, stroke: '#1f7a3a', 'stroke-width': 0.45, 'stroke-dasharray': '2 1.2', fill: 'none', opacity: 0.8 }));
    this.layer.append(s('path', { d: `M${T.track.map((x) => x.p.join(' ')).join('L')}`, stroke: RED, 'stroke-width': 0.55, fill: 'none', opacity: 0.85 }));
    for (const e of T.entries) {
      if (e.kind === 'ort') {
        this.layer.append(s('path', { d: `M${e.pos!.join(' ')}L${e.truth!.join(' ')}`, stroke: RED, 'stroke-width': 0.25, fill: 'none' }), s('circle', { cx: e.truth![0], cy: e.truth![1], r: 0.6, fill: RED }));
      }
      if (e.kind === 'peil' && e.obj && e.truth) this.layer.append(s('path', { d: `M${e.obj.join(' ')}L${e.truth.join(' ')}`, stroke: BLUE, 'stroke-width': 0.2, fill: 'none', opacity: 0.6 }));
    }
    const end = T.track[T.track.length - 1].p;
    if (T.over === 'grund') this.layer.append(s('circle', { cx: end[0], cy: end[1], r: 4, fill: 'none', stroke: RED, 'stroke-width': 0.6 }));
    // Stundenmarken auf dem wahren Track
    for (const x of T.track) if (Math.abs(x.t / 60 - Math.round(x.t / 60)) < 0.01 && x.t > T.start) this.layer.append(s('circle', { cx: x.p[0], cy: x.p[1], r: 0.7, fill: RED }), label(x.p, fmtTime(x.t), RED, -1.6));
  }
}
