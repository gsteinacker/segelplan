// Reiter „Aufgaben“ im Segelplan: Liste mit Sternen, laufende Aufgabe mit Live-Zielen, Hinweisen, Abgabe und Ergebnis.
// Die Seite verdrahtet Zustand, Worker und Ansicht über AufgabenHost.

import { cloneBoat } from '../model/boats';
import type { Grenzen } from '../model/grenzen';
import type { BoatPreset, SailRole, Trims, WindState } from '../model/types';
import { KN } from '../physics/aero';
import type { VppLite } from '../physics/protocol';
import { limitPenalty } from '../physics/vpp';
import {
  AUFGABEN, FORTSCHRITT_KEY, GRUPPEN, bestwertWind, bewerte, grenzenFuer, lageZustand, leseFortschritt, pruefeZiel,
  reffStufen, trageEin, type Aufgabe, type Fortschritt,
} from './aufgaben';
import { el } from './controls';

export interface AufgabenHost {
  /** Lage übernehmen: Boot, Wind, Trimm, Ansicht – und rechnen */
  lade(z: { boat: BoatPreset; wind: WindState; trims: Trims }, a: Aufgabe): void;
  zustand(): { boat: BoatPreset; wind: WindState; result: VppLite | null };
  /** bester Trimm für Boot und Wind (im Hintergrund), mit Ergebnis */
  optimiere(boat: BoatPreset, trims: Trims, wind: WindState): Promise<{ trims: Trims; result: VppLite }>;
  /** Trimm und Reff übernehmen (Bestwert ansehen) */
  zeige(reff: number, trims: Trims): void;
  experiment(id: string): { titel: string; starte: () => void } | null;
  zaehle(art: string, detail?: string, nurEinmal?: boolean): void;
}

interface Lauf {
  a: Aufgabe;
  g: Grenzen;
  boot: string;
  wind: Pick<WindState, 'tws' | 'twa'>;
  reff: number;
  best: { result: VppLite; trims: Trims; reff: number } | null;
  hinweise: number;
  abgegeben: boolean;
  nr: number;
}

const STERNE = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const kn = (v: number) => (v / KN).toFixed(2);

export class AufgabenPanel {
  readonly root = el('div', { class: 'dpane lessons aufgaben' });
  private list = el('div', { class: 'lesson-list' });
  private detail = el('div', { class: 'lesson-detail' });
  private goals = el('div', { class: 'auf-ziele' });
  private warn = el('div', { class: 'auf-warn' });
  private lauf: Lauf | null = null;
  private laufNr = 0;
  private fortschritt: Fortschritt;

  constructor(private host: AufgabenHost) {
    this.fortschritt = leseFortschritt(localStorage.getItem(FORTSCHRITT_KEY));
    this.root.append(this.list, this.detail);
    this.renderList();
    this.detail.innerHTML = '<p class="muted">Wähle eine Aufgabe. Das Boot startet falsch getrimmt – trimme selbst mit den Reglern oder am Boot und gib ab, wenn du zufrieden bist. Bewertet wird im Vergleich zum besten Trimm, den das Modell für diese Lage findet.</p>';
  }

  /** Läuft gerade eine Aufgabe? (z. B. um sie beim Start eines Experiments zu beenden) */
  get aktiv(): boolean { return !!this.lauf; }

  /** „Perfekter Trimm“ während der Aufgabe: zählt wie alle Hinweise */
  perfekterTrimm() {
    const l = this.lauf;
    if (!l || l.abgegeben || l.hinweise >= l.a.hinweise.length) return;
    l.hinweise = l.a.hinweise.length;
    this.host.zaehle('aufgabe-hinweis', `${l.a.id}:auto`);
    this.detail.querySelector('.auf-hinweise')?.append(el('p', {}, '✦ Perfekter Trimm benutzt – zählt wie alle Hinweise (höchstens ein Stern).'));
    this.detail.querySelectorAll<HTMLButtonElement>('.auf-hinweis-btn').forEach((b) => (b.disabled = true));
  }

  stop() {
    this.lauf = null;
    this.renderList();
  }

  onResult(r: VppLite) {
    const l = this.lauf;
    if (!l || l.abgegeben) return;
    this.renderZiele(r);
  }

  private renderList() {
    this.list.innerHTML = '';
    const summe = AUFGABEN.reduce((s, a) => s + (this.fortschritt.aufgaben[a.id]?.sterne ?? 0), 0);
    this.list.append(el('div', { class: 'auf-summe' }, `${summe} von ${AUFGABEN.length * 3} Sternen`));
    for (const [g, name] of GRUPPEN) {
      const as = AUFGABEN.filter((a) => a.gruppe === g);
      if (!as.length) continue;
      this.list.append(el('div', { class: 'auf-gruppe' }, name));
      for (const a of as) {
        const n = this.fortschritt.aufgaben[a.id]?.sterne ?? 0;
        const b = el('button', { type: 'button', class: 'lesson' + (this.lauf?.a === a ? ' on' : '') },
          el('span', { class: 'tag' }, a.thema), el('b', {}, a.titel), el('span', { class: 'auf-sterne', title: `${n} von 3 Sternen` }, STERNE(n)));
        b.addEventListener('click', () => this.start(a));
        this.list.append(b);
      }
    }
  }

  start(a: Aufgabe) {
    this.host.zaehle('aufgabe-start', a.id);
    const z = lageZustand(a);
    const g = grenzenFuer(a, z.boat);
    const nr = ++this.laufNr;
    this.lauf = { a, g, boot: z.boat.id, wind: { tws: z.wind.tws, twa: z.wind.twa }, reff: z.boat.rig.mainReef ?? 0, best: null, hinweise: 0, abgegeben: false, nr };
    this.host.lade(z, a);
    this.renderList();
    this.renderDetail();
    this.berechneBestwert(z.boat, z.trims, z.wind, g, nr);
  }

  private berechneBestwert(boat: BoatPreset, trims: Trims, wind: WindState, g: Grenzen, nr: number) {
    const l = this.lauf!;
    const bw = bestwertWind(wind, g);
    const laeufe = reffStufen(l.a, boat).map((reff) => {
      const b = cloneBoat(boat);
      b.rig.mainReef = reff;
      return this.host.optimiere(b, trims, bw).then((x) => ({ ...x, reff }));
    });
    Promise.all(laeufe).then((rs) => {
      if (this.lauf?.nr !== nr) return;
      const score = (r: VppLite) => r.speed - limitPenalty(r, bw);
      const best = rs.reduce((a, b) => (score(b.result) > score(a.result) ? b : a));
      this.lauf.best = best;
      const r = this.host.zustand().result;
      if (r && !this.lauf.abgegeben) this.renderZiele(r);
    }).catch(() => { /* Worker-Fehler: Ziele bleiben bei „wird berechnet“ */ });
  }

  /** Hat der Schüler die Lage selbst verändert (Boot, Wind, Kurs, ggf. Reff)? */
  private lageVerlassen(): string | null {
    const l = this.lauf!;
    const { boat, wind } = this.host.zustand();
    if (boat.id !== l.boot) return 'Du hast das Boot gewechselt.';
    if (wind.mode !== 'segeln') return 'Die Aufgabe gilt im Modus „Segeln“, nicht im Windkanal.';
    if (Math.abs(wind.tws - l.wind.tws) > 0.01 || Math.abs(wind.twa - l.wind.twa) > 0.01) return 'Du hast Wind oder Kurs verändert – die Aufgabe gilt für die Ausgangslage.';
    if (!l.a.reffWahl && (boat.rig.mainReef ?? 0) !== l.reff) return 'In dieser Aufgabe bleibt das Reff, wie es ist.';
    return null;
  }

  private renderDetail() {
    const l = this.lauf!;
    const a = l.a;
    this.detail.innerHTML = '';
    this.detail.append(el('h3', {}, a.titel), el('p', {}, a.intro));
    const exp = a.experiment ? this.host.experiment(a.experiment) : null;
    if (exp) {
      const b = el('button', { type: 'button', class: 'ghost auf-exp' }, `Erst ansehen: Experiment „${exp.titel}“`);
      b.addEventListener('click', () => { this.stop(); exp.starte(); });
      this.detail.append(b);
    }
    this.detail.append(
      el('p', { class: 'muted auf-grenzen' }, `Grenzen für dieses Boot (${l.g.typ}): Krängung ${l.g.heel}°, Ruder ${l.g.helm}° nach Luv – Faustregel, Modell.`),
      this.warn, this.goals,
    );
    const hints = el('div', { class: 'auf-hinweise' });
    const hintBtn = el('button', { type: 'button', class: 'ghost auf-hinweis-btn' }, 'Hinweis (kostet einen Stern)');
    hintBtn.addEventListener('click', () => {
      if (l.hinweise >= a.hinweise.length) return;
      hints.append(el('p', {}, `💡 ${a.hinweise[l.hinweise]}`));
      l.hinweise++;
      this.host.zaehle('aufgabe-hinweis', `${a.id}:${l.hinweise}`);
      if (l.hinweise >= a.hinweise.length) hintBtn.disabled = true;
    });
    const abgeben = el('button', { type: 'button', class: 'primary' }, 'Abgeben');
    abgeben.addEventListener('click', () => this.abgeben());
    const neu = el('button', { type: 'button', class: 'ghost' }, 'Neu beginnen');
    neu.addEventListener('click', () => this.start(a));
    this.detail.append(el('div', { class: 'btnrow' }, abgeben, hintBtn, neu), hints);
    const r = this.host.zustand().result;
    if (r) this.renderZiele(r);
  }

  private renderZiele(r: VppLite) {
    const l = this.lauf!;
    const weg = this.lageVerlassen();
    this.warn.innerHTML = '';
    if (weg) {
      const b = el('button', { type: 'button', class: 'ghost' }, 'Ausgangslage wiederherstellen');
      b.addEventListener('click', () => this.start(l.a));
      this.warn.append(el('p', {}, `⚠ ${weg}`), b);
    }
    this.goals.innerHTML = '';
    for (const z of l.a.ziele) {
      const s = pruefeZiel(z, r, l.best?.result ?? null, l.g);
      this.goals.append(el('div', { class: 'goal' + (s.ok ? ' ok' : s.nah ? ' nah' : '') }, (s.ok ? '✓ ' : '') + s.text));
    }
  }

  private abgeben() {
    const l = this.lauf;
    const r = this.host.zustand().result;
    if (!l || !r || l.abgegeben) return;
    if (this.lageVerlassen()) { this.renderZiele(r); return; }
    if (!l.best) { this.warn.innerHTML = '<p class="muted">Der Bestwert wird noch berechnet – einen Moment.</p>'; return; }
    l.abgegeben = true;
    const b = bewerte(l.a, r, l.best.result, l.g, l.hinweise);
    this.fortschritt = trageEin(this.fortschritt, l.a.id, b, new Date().toISOString().slice(0, 10));
    localStorage.setItem(FORTSCHRITT_KEY, JSON.stringify(this.fortschritt));
    this.host.zaehle('aufgabe-abgegeben', `${l.a.id}:${b.sterne}`);
    this.renderList();

    const best = l.best;
    const { boat } = this.host.zustand();
    const rows: [string, string, string][] = [
      ['Fahrt', `${kn(r.speed)} kn`, `${kn(best.result.speed)} kn`],
      ['Krängung', `${r.heel.toFixed(0)}°`, `${best.result.heel.toFixed(0)}°`],
      ['Ruder', `${(r.res?.helm ?? 0).toFixed(1)}°`, `${(best.result.res?.helm ?? 0).toFixed(1)}°`],
    ];
    if (l.a.reffWahl) rows.push(['Reff im Groß', String(boat.rig.mainReef ?? 0), String(best.reff)]);
    const name: Partial<Record<SailRole, string>> = { main: 'Großschot', jib: 'Genuaschot', jib2: 'Fockschot', mizzen: 'Besanschot', foresail: 'Schonersegelschot' };
    for (const s of r.aero.sails) {
      const role = s.geom.role;
      rows.push([`${name[role] ?? role} (Winkel)`, `${r.trims[role].sheet.toFixed(0)}°`, `${best.trims[role].sheet.toFixed(0)}°`]);
      rows.push([`Twist ${s.geom.label}`, `${r.trims[role].twist.toFixed(0)}°`, `${best.trims[role].twist.toFixed(0)}°`]);
    }
    const tab = el('table', { class: 'cmp' });
    tab.innerHTML = '<thead><tr><th></th><th>du</th><th>bester Trimm</th></tr></thead><tbody>' + rows.map(([n, a, c]) => `<tr><td>${n}</td><td>${a}</td><td>${c}</td></tr>`).join('') + '</tbody>';
    const text = !b.alleOk ? 'Noch nicht alle Ziele erreicht – schau dir die Ziele oben an und versuch es nochmal.'
      : b.sterne === 3 ? 'Ausgezeichnet getrimmt!' : 'Ziele erreicht.';
    const zeige = el('button', { type: 'button', class: 'ghost' }, 'Besten Trimm ansehen');
    zeige.addEventListener('click', () => this.host.zeige(best.reff, best.trims));
    const nochmal = el('button', { type: 'button', class: 'ghost' }, 'Nochmal');
    nochmal.addEventListener('click', () => this.start(l.a));
    const i = AUFGABEN.indexOf(l.a);
    const weiter = el('button', { type: 'button', class: 'primary' }, 'Nächste Aufgabe');
    weiter.disabled = i >= AUFGABEN.length - 1;
    weiter.addEventListener('click', () => this.start(AUFGABEN[i + 1]));
    const box = el('div', { class: 'auf-ergebnis' },
      el('div', { class: 'auf-sterne gross' }, STERNE(b.sterne)),
      el('p', {}, `${text} Fahrt ${Math.round(b.prozent)} % der Bestfahrt${l.hinweise ? `, ${l.hinweise} Hinweis${l.hinweise > 1 ? 'e' : ''} genutzt` : ''}.`),
      tab,
      el('p', { class: 'muted' }, 'Bester Trimm: Modell – optimiert für diese Lage innerhalb der Grenzen des Bootes.'),
      el('div', { class: 'btnrow' }, weiter, nochmal, zeige),
    );
    this.detail.querySelector('.btnrow')?.remove();
    this.detail.append(box);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}
