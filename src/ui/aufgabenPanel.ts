// Reiter „Aufgaben“ im Segelplan: Liste mit Sternen, laufende Aufgabe mit Live-Zielen, Hinweisen, Abgabe und Ergebnis.
// Dazu eine schmale Zielleiste über der Szene, damit man beim Trimmen (auch auf dem Smartphone) die Ziele sieht.
// Die Seite verdrahtet Zustand, Worker und Ansicht über AufgabenHost.

import { cloneBoat } from '../model/boats';
import type { Grenzen } from '../model/grenzen';
import type { BoatPreset, Trims, WindState } from '../model/types';
import { KN } from '../physics/aero';
import type { VppLite } from '../physics/protocol';
import { limitPenalty } from '../physics/vpp';
import {
  AUFGABEN, FORTSCHRITT_KEY, GRUPPEN, bestwertWind, bewerte, grenzenFuer, lageZustand, leseFortschritt, pruefeZiel,
  reffStufen, segelName, trageEin, type Aufgabe, type Bewertung, type Fortschritt,
} from './aufgaben';
import { el } from './controls';

export interface AufgabenHost {
  /** Lage übernehmen: Boot, Wind, Trimm, Ansicht, Segel im Cockpit auswählen – und rechnen */
  lade(z: { boat: BoatPreset; wind: WindState; trims: Trims }, a: Aufgabe): void;
  zustand(): { boat: BoatPreset; wind: WindState; result: VppLite | null };
  /** bester Trimm für Boot und Wind (im Hintergrund), mit Ergebnis */
  optimiere(boat: BoatPreset, trims: Trims, wind: WindState): Promise<{ trims: Trims; result: VppLite }>;
  /** Trimm und Reff übernehmen (Bestwert ansehen) */
  zeige(reff: number, trims: Trims): void;
  /** Reiter „Aufgaben“ zeigen (auf dem Smartphone als Blatt) */
  oeffne(): void;
  /** Smartphone-Layout (Blätter statt Panels)? */
  kompakt(): boolean;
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
  ergebnis: Bewertung | null;
  nr: number;
}

const STERNE = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const kn = (v: number) => (v / KN).toFixed(2);

export class AufgabenPanel {
  readonly root = el('div', { class: 'dpane lessons aufgaben' });
  /** Zielleiste über der Szene – die Seite hängt sie in den Viewport */
  readonly leiste = el('div', { class: 'auf-leiste', hidden: '' });
  private list = el('div', { class: 'lesson-list' });
  private detail = el('div', { class: 'lesson-detail' });
  private goals = el('div', { class: 'auf-ziele' });
  private warn = el('div', { class: 'auf-warn' });
  private hints = el('div', { class: 'auf-hinweise' });
  private lauf: Lauf | null = null;
  private laufNr = 0;
  private fortschritt: Fortschritt;

  constructor(private host: AufgabenHost) {
    this.fortschritt = leseFortschritt(localStorage.getItem(FORTSCHRITT_KEY));
    this.root.append(this.list, this.detail);
    this.renderList();
    this.leer();
  }

  /** Läuft gerade eine Aufgabe? (z. B. um sie beim Start eines Experiments zu beenden) */
  get aktiv(): boolean { return !!this.lauf; }

  /** „Perfekter Trimm“ während der Aufgabe: zählt wie alle Hinweise */
  perfekterTrimm() {
    const l = this.lauf;
    if (!l || l.ergebnis || l.hinweise >= l.a.hinweise.length) return;
    l.hinweise = l.a.hinweise.length;
    this.host.zaehle('aufgabe-hinweis', `${l.a.id}:auto`);
    this.hints.append(el('p', {}, '✦ Perfekter Trimm benutzt – zählt wie alle Hinweise (höchstens ein Stern).'));
    this.detail.querySelectorAll<HTMLButtonElement>('.auf-hinweis-btn').forEach((b) => (b.disabled = true));
  }

  stop() {
    this.lauf = null;
    this.root.classList.remove('laeuft');
    this.leiste.hidden = true;
    this.renderList();
    this.leer();
  }

  onResult(r: VppLite) {
    if (!this.lauf || this.lauf.ergebnis) return;
    this.renderZiele(r);
  }

  private leer() {
    this.detail.innerHTML = '';
    this.detail.append(
      el('h3', {}, 'Aufgaben'),
      el('p', {}, 'Das Boot startet falsch getrimmt. Trimme selbst und gib ab, wenn du zufrieden bist – bewertet wird im Vergleich zum besten Trimm, den das Modell für genau diese Lage findet. Hinweise helfen, kosten aber einen Stern.'),
      el('p', { class: 'muted' }, 'Wähle links eine Aufgabe. Zum Ausprobieren ohne Bewertung gibt es die Experimente.'),
    );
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
        const b = el('button', { type: 'button', class: 'lesson auf-eintrag' + (this.lauf?.a === a ? ' on' : '') },
          el('span', { class: 'auf-titel' }, el('b', {}, a.titel), el('small', {}, a.thema)),
          el('span', { class: 'auf-sterne' + (n ? '' : ' leer'), title: `${n} von 3 Sternen` }, STERNE(n)));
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
    this.root.classList.add('laeuft');
    this.lauf = { a, g, boot: z.boat.id, wind: { tws: z.wind.tws, twa: z.wind.twa }, reff: z.boat.rig.mainReef ?? 0, best: null, hinweise: 0, ergebnis: null, nr };
    this.renderList();
    this.renderDetail();
    this.host.lade(z, a);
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
      this.lauf.best = rs.reduce((a, b) => (score(b.result) > score(a.result) ? b : a));
      const r = this.host.zustand().result;
      if (r && !this.lauf.ergebnis) this.renderZiele(r);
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
    this.hints.innerHTML = '';
    this.goals.innerHTML = '';
    this.warn.innerHTML = '';
    this.detail.append(el('h3', {}, a.titel), el('p', {}, a.intro));
    const wo = this.host.kompakt()
      ? 'Trimmen: unten auf „⛵ Segel“, Segel wählen (oder im Bild antippen) und mit dicht/fieren verstellen. Die Ziele stehen oben über dem Boot.'
      : 'Trimmen: im Panel „Trimm am Boot“ oben das Segel wählen (oder im Bild anklicken) und mit dicht/fieren verstellen.';
    this.detail.append(el('p', { class: 'auf-wie' }, wo));
    const exp = a.experiment ? this.host.experiment(a.experiment) : null;
    if (exp) {
      const b = el('button', { type: 'button', class: 'ghost auf-exp' }, `Erst ansehen: Experiment „${exp.titel}“`);
      b.addEventListener('click', () => { this.stop(); exp.starte(); });
      this.detail.append(b);
    }
    if (a.ziele.some((z) => z.art === 'kraengung' || z.art === 'ruder')) {
      this.detail.append(el('p', { class: 'muted auf-grenzen' }, `Grenzen für dieses Boot (${l.g.typ}): Krängung ${l.g.heel}°, Ruder ${l.g.helm}° – Faustregel, Modell.`));
    }
    const hintBtn = el('button', { type: 'button', class: 'ghost auf-hinweis-btn' }, 'Hinweis (kostet einen Stern)');
    hintBtn.addEventListener('click', () => {
      if (l.hinweise >= a.hinweise.length) return;
      this.hints.append(el('p', {}, `💡 ${a.hinweise[l.hinweise]}`));
      l.hinweise++;
      this.host.zaehle('aufgabe-hinweis', `${a.id}:${l.hinweise}`);
      if (l.hinweise >= a.hinweise.length) hintBtn.disabled = true;
    });
    const abgeben = el('button', { type: 'button', class: 'primary' }, 'Abgeben');
    abgeben.addEventListener('click', () => this.abgeben());
    const neu = el('button', { type: 'button', class: 'ghost' }, 'Neu beginnen');
    neu.addEventListener('click', () => this.start(a));
    this.detail.append(el('h4', { class: 'auf-zwischen' }, 'Ziele'), this.warn, this.goals, this.hints, el('div', { class: 'btnrow auf-knoepfe' }, abgeben, hintBtn, neu));
    const r = this.host.zustand().result;
    if (r && this.host.zustand().boat.id === l.boot) this.renderZiele(r);
    else this.renderLeiste(null);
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
      const d = el('div', { class: 'goal' + (s.ok ? ' ok' : s.nah ? ' nah' : ''), title: s.erklaerung }, (s.ok ? '✓ ' : '') + s.text);
      if (s.rechnet) d.prepend(el('span', { class: 'auf-spin' }));
      this.goals.append(d);
    }
    this.renderLeiste(weg ? null : r);
  }

  /** Schmale Leiste über der Szene: Titel, Ziele kurz, Abgeben */
  private renderLeiste(r: VppLite | null) {
    const l = this.lauf;
    this.leiste.innerHTML = '';
    if (!l) { this.leiste.hidden = true; return; }
    this.leiste.hidden = false;
    const titel = el('button', { type: 'button', class: 'auf-l-titel', title: 'Aufgabe ansehen' }, '🎯 ', l.a.titel);
    titel.addEventListener('click', () => this.host.oeffne());
    this.leiste.append(titel);
    if (l.ergebnis) {
      const b = el('button', { type: 'button', class: 'auf-l-erg' }, el('span', { class: 'auf-sterne' }, STERNE(l.ergebnis.sterne)), ' Ergebnis ansehen');
      b.addEventListener('click', () => this.host.oeffne());
      this.leiste.append(b);
      return;
    }
    if (!r) { this.leiste.append(el('span', { class: 'auf-l-ziel' }, this.lageVerlassen() ? '⚠ Lage verändert' : '…')); return; }
    for (const z of l.a.ziele) {
      const s = pruefeZiel(z, r, l.best?.result ?? null, l.g);
      this.leiste.append(el('span', { class: 'auf-l-ziel' + (s.ok ? ' ok' : s.nah ? ' nah' : ''), title: s.text }, (s.ok ? '✓ ' : '') + s.kurz));
    }
    const ab = el('button', { type: 'button', class: 'primary auf-l-ab' }, 'Abgeben');
    ab.addEventListener('click', () => { this.abgeben(); this.host.oeffne(); });
    this.leiste.append(ab);
  }

  private abgeben() {
    const l = this.lauf;
    const r = this.host.zustand().result;
    if (!l || !r || l.ergebnis) return;
    if (this.lageVerlassen()) { this.renderZiele(r); return; }
    if (!l.best) { this.warn.innerHTML = '<p class="muted">Der beste Trimm wird noch berechnet – einen Moment.</p>'; return; }
    const b = bewerte(l.a, r, l.best.result, l.g, l.hinweise);
    l.ergebnis = b;
    this.fortschritt = trageEin(this.fortschritt, l.a.id, b, new Date().toISOString().slice(0, 10));
    localStorage.setItem(FORTSCHRITT_KEY, JSON.stringify(this.fortschritt));
    this.host.zaehle('aufgabe-abgegeben', `${l.a.id}:${b.sterne}`);
    this.renderList();
    this.renderLeiste(r);

    const best = l.best;
    const { boat } = this.host.zustand();
    const rows: [string, string, string][] = [
      ['Fahrt', `${kn(r.speed)} kn`, `${kn(best.result.speed)} kn`],
      ['Krängung', `${r.heel.toFixed(0)}°`, `${best.result.heel.toFixed(0)}°`],
      ['Ruder', `${(r.res?.helm ?? 0).toFixed(1)}°`, `${(best.result.res?.helm ?? 0).toFixed(1)}°`],
    ];
    if (l.a.reffWahl) rows.push(['Reff im Groß', String(boat.rig.mainReef ?? 0), String(best.reff)]);
    for (const s of r.aero.sails) {
      const role = s.geom.role;
      const n = segelName(r, role);
      rows.push([`${n}: Schot (Winkel)`, `${r.trims[role].sheet.toFixed(0)}°`, `${best.trims[role].sheet.toFixed(0)}°`]);
      rows.push([`${n}: Twist`, `${r.trims[role].twist.toFixed(0)}°`, `${best.trims[role].twist.toFixed(0)}°`]);
    }
    const tab = el('table', { class: 'cmp' });
    tab.innerHTML = '<thead><tr><th></th><th>du</th><th>bester Trimm</th></tr></thead><tbody>' + rows.map(([n, a, c]) => `<tr><td>${n}</td><td>${a}</td><td>${c}</td></tr>`).join('') + '</tbody>';
    const offen = l.a.ziele.map((z) => pruefeZiel(z, r, best.result, l.g)).filter((s) => !s.ok).map((s) => s.text);
    const text = !b.alleOk ? 'Noch nicht alle Ziele erreicht:' : b.sterne === 3 ? 'Ausgezeichnet getrimmt!' : 'Ziele erreicht.';
    const zeige = el('button', { type: 'button', class: 'ghost' }, 'Besten Trimm ansehen');
    zeige.addEventListener('click', () => this.host.zeige(best.reff, best.trims));
    const nochmal = el('button', { type: 'button', class: b.alleOk ? 'ghost' : 'primary' }, 'Nochmal');
    nochmal.addEventListener('click', () => this.start(l.a));
    const i = AUFGABEN.indexOf(l.a);
    const weiter = el('button', { type: 'button', class: b.alleOk ? 'primary' : 'ghost' }, 'Nächste Aufgabe');
    weiter.disabled = i >= AUFGABEN.length - 1;
    weiter.addEventListener('click', () => this.start(AUFGABEN[i + 1]));
    const box = el('div', { class: 'auf-ergebnis' },
      el('div', { class: 'auf-sterne gross' }, STERNE(b.sterne)),
      el('p', {}, `${text} Fahrt ${Math.round(b.prozent)} % des Möglichen${l.hinweise ? `, ${l.hinweise} Hinweis${l.hinweise > 1 ? 'e' : ''} genutzt` : ''}.`),
    );
    if (offen.length) box.append(el('ul', {}, ...offen.map((t) => el('li', {}, t))));
    box.append(
      el('div', { class: 'btnrow' }, ...(b.alleOk ? [weiter, nochmal] : [nochmal, weiter]), zeige),
      tab,
      el('p', { class: 'muted' }, 'Bester Trimm: Modell – optimiert für diese Lage innerhalb der Grenzen des Bootes.'),
    );
    // Ergebnis ersetzt Ziele und Knöpfe; Hinweise bleiben lesbar
    this.goals.innerHTML = '';
    this.warn.innerHTML = '';
    this.detail.querySelector('.auf-knoepfe')?.remove();
    this.detail.querySelector('.auf-zwischen')?.remove();
    this.detail.querySelector('.auf-wie')?.remove();
    this.detail.querySelector('h3')?.after(box);
    box.scrollIntoView({ block: 'nearest' });
  }
}
