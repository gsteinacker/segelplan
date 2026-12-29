// Reiter „Aufgaben“ im Segelplan: Liste mit Sternen, laufende Aufgabe mit Live-Zielen, Hinweisen, Abgabe und Ergebnis.
// Bei Diagnosen („Was stimmt nicht?“) kommt vorher die Frage nach der Ursache, so lange sind die Regler verdeckt.
// Dazu eine schmale Zielleiste über der Szene, damit man beim Trimmen (auch auf dem Smartphone) die Ziele sieht.
// Die Seite verdrahtet Zustand, Worker und Ansicht über AufgabenHost.

import { cloneBoat } from '../model/boats';
import type { Grenzen } from '../model/grenzen';
import type { BoatPreset, SailRole, Trims, WindState } from '../model/types';
import { KN } from '../physics/aero';
import type { VppLite } from '../physics/protocol';
import { limitPenalty } from '../physics/vpp';
import {
  AUFGABEN, FORTSCHRITT_KEY, GRUPPEN, bestwertWind, bewerte, grenzenFuer, kursStufen, lageZustand, leseFortschritt, mass, mitFehler, pruefeZiel,
  reffStufen, segelName, trageEin, type Antwort, type Aufgabe, type Bewertung, type Fortschritt,
} from './aufgaben';
import { el, segmented } from './controls';

export interface AufgabenHost {
  /** Lage übernehmen: Boot, Wind, Trimm, Ansicht, Segel im Cockpit auswählen – und rechnen */
  lade(z: { boat: BoatPreset; wind: WindState; trims: Trims }, a: Aufgabe): void;
  zustand(): { boat: BoatPreset; wind: WindState; result: VppLite | null };
  /** bester Trimm für Boot und Wind (im Hintergrund), mit Ergebnis */
  optimiere(boat: BoatPreset, trims: Trims, wind: WindState, eilig?: boolean): Promise<{ trims: Trims; result: VppLite }>;
  /** Trimm, Reff und ggf. Kurs übernehmen (Bestwert ansehen, automatischer Trimm bei Kurswahl) */
  zeige(reff: number, trims: Trims, twa?: number): void;
  /** Regler sperren und ihre Werte verdecken (Diagnose) bzw. freigeben, dann mit diesem Segel im Cockpit */
  verdecke(zu: boolean, segel?: SailRole): void;
  /** Reff im Groß setzen, Trimm bleibt */
  reffe(reff: number): void;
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
  best: { result: VppLite; trims: Trims; reff: number; twa: number } | null;
  /** Kurs, für den zuletzt automatisch getrimmt wurde (Aufgaben mit Kurswahl) */
  trimTwa: number;
  autoLaeuft: boolean;
  hinweise: number;
  /** Diagnose: Boot segelt mit dem Fehler, die Frage kann beantwortet werden */
  bereit: boolean;
  /** Ursache gefunden, Regler frei (ohne Diagnose von Anfang an) */
  geloest: boolean;
  /** falsch gewählte Antworten, jede kostet einen Stern */
  falsch: Set<Antwort>;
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
  /** Diagnose: Rückmeldung zur letzten Antwort, wird Vorlesern angesagt */
  private meldung = el('div', { class: 'auf-meldung', role: 'status' });
  /** Diagnose mit Reff: Wahl des Reffs in der Aufgabe, der Regler am Rigg ist nur in „Pro“ zu sehen */
  private reffSeg: { root: HTMLElement; set: (v: string) => void } | null = null;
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
  /** Läuft eine Diagnose? Dann bleibt die Tab-Taste in der Aufgabe bei den Knöpfen */
  get diagnose(): boolean { return !!this.lauf?.a.diagnose; }
  /** Titel der laufenden Aufgabe (Feedback) */
  get titel(): string | undefined { return this.lauf?.a.titel; }

  /** „Perfekter Trimm“ während der Aufgabe: zählt wie alle Hinweise */
  perfekterTrimm() {
    const l = this.lauf;
    // bei Kurswahl trimmt das Modell ohnehin selbst – kein Abzug
    if (!l || l.ergebnis || !l.geloest || l.a.kursWahl || l.hinweise >= l.a.hinweise.length) return;
    l.hinweise = l.a.hinweise.length;
    this.host.zaehle('aufgabe-hinweis', `${l.a.id}:auto`);
    this.hints.append(el('p', {}, '✦ Perfekter Trimm benutzt – zählt wie alle Hinweise (höchstens ein Stern).'));
    this.detail.querySelectorAll<HTMLButtonElement>('.auf-hinweis-btn').forEach((b) => (b.disabled = true));
  }

  stop() {
    if (this.lauf && !this.lauf.geloest) this.host.verdecke(false);
    this.lauf = null;
    this.root.classList.remove('laeuft');
    this.leiste.hidden = true;
    this.renderList();
    this.leer();
  }

  onResult(r: VppLite) {
    const l = this.lauf;
    if (!l || l.ergebnis) return;
    this.renderZiele(r);
    if (l.a.kursWahl) this.trimmeAuto();
  }

  /** Aufgaben mit Kurswahl: nach jedem Kurswechsel den Trimm optimieren (es geht um die Höhe, nicht um den Trimm) */
  private trimmeAuto() {
    const l = this.lauf!;
    const { boat, wind } = this.host.zustand();
    // immer nur eine Optimierung zugleich; beim Ziehen am Kursregler danach für den dann aktuellen Kurs
    if (l.autoLaeuft || this.lageVerlassen() || Math.abs(wind.twa - l.trimTwa) < 0.5) return;
    const twa = wind.twa, nr = l.nr;
    l.trimTwa = twa;
    l.autoLaeuft = true;
    this.zeigeAuto();
    const trims = JSON.parse(JSON.stringify(this.host.zustand().result?.trims ?? {})) as Trims;
    const fertig = () => {
      if (this.lauf?.nr !== nr) return;
      this.lauf.autoLaeuft = false;
      this.zeigeAuto();
      if (!this.lauf.ergebnis) this.trimmeAuto();
    };
    this.host.optimiere(cloneBoat(boat), trims, bestwertWind({ ...wind }, l.g), true).then((x) => {
      const jetzt = this.host.zustand().wind;
      if (this.lauf?.nr === nr && !this.lauf.ergebnis && Math.abs(jetzt.twa - twa) <= 0.01) this.host.zeige(boat.rig.mainReef ?? 0, x.trims);
      fertig();
    }).catch(fertig);
  }

  /** Hinweis, solange der automatische Trimm läuft */
  private zeigeAuto() {
    const an = !!this.lauf?.autoLaeuft && !this.lauf.ergebnis;
    for (const box of [this.detail, this.leiste]) {
      box.querySelector('.auf-auto')?.remove();
      if (!an) continue;
      const t = el('span', { class: 'auf-auto' }, el('span', { class: 'auf-spin' }), box === this.leiste ? 'trimmt …' : 'Segel werden für den neuen Kurs getrimmt …');
      if (box === this.leiste) this.leiste.querySelector('.auf-l-ab')?.before(t);
      else this.goals.after(t);
    }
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
    const faustregel = z.trims;
    const g = grenzenFuer(a, z.boat);
    if (a.diagnose) {
      // bis der beste Trimm gerechnet ist, segelt das Boot mit demselben Fehler im Faustregel-Trimm – sonst sähe man vorher und nachher
      const f = mitFehler({ trims: z.trims, reff: z.boat.rig.mainReef ?? 0 }, a.diagnose.fehler);
      z.trims = f.trims;
      z.boat.rig.mainReef = f.reff;
    }
    const nr = ++this.laufNr;
    this.root.classList.add('laeuft');
    this.lauf = { a, g, boot: z.boat.id, wind: { tws: z.wind.tws, twa: z.wind.twa }, reff: z.boat.rig.mainReef ?? 0, best: null, hinweise: 0, bereit: false, geloest: !a.diagnose, falsch: new Set(), ergebnis: null, nr, trimTwa: z.wind.twa, autoLaeuft: false };
    this.renderList();
    this.renderDetail();
    this.host.verdecke(!!a.diagnose);
    this.host.lade(z, a);
    this.berechneBestwert(z.boat, faustregel, z.wind, g, nr);
    // der angeklickte Eintrag ist neu gezeichnet und hat den Fokus verloren: mit der Tastatur bei der Frage weitermachen
    this.detail.querySelector<HTMLElement>('.auf-frage')?.focus({ preventScroll: true });
  }

  private berechneBestwert(boat: BoatPreset, trims: Trims, wind: WindState, g: Grenzen, nr: number) {
    const l = this.lauf!;
    const bw = bestwertWind(wind, g);
    const laeufe = kursStufen(l.a, wind).flatMap((twa) => reffStufen(l.a, boat).map((reff) => {
      const b = cloneBoat(boat);
      b.rig.mainReef = reff;
      return this.host.optimiere(b, trims, { ...bw, twa }).then((x) => ({ ...x, reff, twa }));
    }));
    Promise.all(laeufe).then((rs) => {
      if (this.lauf?.nr !== nr) return;
      // Maßstab (Fahrt oder VMG) abzüglich der Strafe für überschrittene Grenzen
      const score = (r: VppLite) => mass(l.a, r) - limitPenalty(r, bw);
      this.lauf.best = rs.reduce((a, b) => (score(b.result) > score(a.result) ? b : a));
      if (l.a.diagnose) {
        // jetzt der eigentliche Fehler: Abweichung vom besten Trimm
        const f = mitFehler(this.lauf.best, l.a.diagnose.fehler);
        l.reff = f.reff;
        l.bereit = true;
        this.host.zeige(f.reff, f.trims);
        this.zeigeBereit();
      }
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
    if (Math.abs(wind.tws - l.wind.tws) > 0.01) return 'Du hast die Windstärke verändert – die Aufgabe gilt für die Ausgangslage.';
    if (!l.a.kursWahl && Math.abs(wind.twa - l.wind.twa) > 0.01) return 'Du hast den Kurs verändert – die Aufgabe gilt für die Ausgangslage.';
    if (!l.a.reffWahl && (boat.rig.mainReef ?? 0) !== l.reff) return 'In dieser Aufgabe bleibt das Reff, wie es ist.';
    return null;
  }

  /** Frage nach der Ursache; die Antworten gehen erst, wenn das Boot mit dem Fehler segelt */
  private frage(): HTMLElement {
    const l = this.lauf!, d = l.a.diagnose!;
    const liste = el('div', { class: 'auf-antworten', role: 'group', 'aria-labelledby': 'auf-frage' });
    for (const w of d.antworten) {
      const b = el('button', { type: 'button', class: 'ghost' }, w.text);
      b.disabled = true;
      b.addEventListener('click', () => this.antworte(w, b));
      liste.append(b);
    }
    return el('div', {}, el('h4', { class: 'auf-frage', id: 'auf-frage', tabindex: '-1' }, d.frage), liste);
  }

  private zeigeBereit() {
    this.meldung.replaceChildren();
    this.detail.querySelectorAll<HTMLButtonElement>('.auf-antworten button').forEach((b) => (b.disabled = false));
  }

  private antworte(w: Antwort, b: HTMLButtonElement) {
    const l = this.lauf;
    if (!l || !l.bereit || l.geloest || l.falsch.has(w)) return;
    this.host.zaehle('aufgabe-diagnose', `${l.a.id}:${w.richtig ? 'richtig' : 'falsch'}`);
    if (!w.richtig) {
      l.falsch.add(w);
      // nicht „disabled“: Der Knopf behält den Fokus, und Vorleser lesen ihn weiter vor
      b.setAttribute('aria-disabled', 'true');
      b.classList.add('falsch');
      this.meldung.replaceChildren(el('p', { class: 'auf-falsch' }, el('b', {}, 'Das ist es nicht. '), w.warum));
      this.meldung.scrollIntoView({ block: 'nearest' }); // auf dem Smartphone sonst unter dem Rand
      return;
    }
    l.geloest = true;
    this.renderDetail(false);
    this.host.verdecke(false, l.a.segel);
    const box = el('div', { class: 'auf-gefunden', tabindex: '-1' }, el('b', {}, `✓ ${w.text}. `), w.warum);
    this.meldung.replaceChildren(box);
    box.focus({ preventScroll: true });
    this.detail.querySelector('h3')?.scrollIntoView({ block: 'nearest' });
  }

  private renderDetail(neu = true) {
    const l = this.lauf!;
    const a = l.a;
    this.detail.innerHTML = '';
    if (neu) { this.hints.innerHTML = ''; this.meldung.innerHTML = ''; }
    this.reffSeg = null;
    this.goals.innerHTML = '';
    this.warn.innerHTML = '';
    this.detail.append(el('h3', {}, a.titel), el('p', {}, a.intro));
    if (!l.geloest) {
      this.detail.append(
        el('p', { class: 'auf-wie' }, 'Schau auf Segel, Fäden, Krängung und Ruder. Die Regler sind verdeckt, bis du die Ursache gefunden hast. Jede falsche Antwort kostet einen Stern.'),
        this.frage(), this.meldung, this.hints, el('div', { class: 'btnrow auf-knoepfe' }, this.hinweisKnopf(1), this.neuKnopf()));
      if (l.bereit) this.zeigeBereit();
      else this.meldung.replaceChildren(el('p', { class: 'muted' }, el('span', { class: 'auf-spin' }), 'Das Boot wird vorbereitet …'));
      this.renderLeiste(null);
      return;
    }
    if (a.diagnose) this.detail.append(this.meldung);
    if (a.diagnose && a.reffWahl) {
      this.reffSeg = segmented([['0', 'ungerefft'], ['1', '1. Reff'], ['2', '2. Reff']], String(this.host.zustand().boat.rig.mainReef ?? 0), (v) => this.host.reffe(Number(v)));
      this.reffSeg.root.setAttribute('role', 'group');
      this.reffSeg.root.setAttribute('aria-label', 'Reff im Groß');
      this.detail.append(el('div', { class: 'auf-reff' }, el('span', {}, 'Reff im Groß'), this.reffSeg.root));
    }
    const wo = a.wie ?? (this.host.kompakt()
      ? 'Trimmen: unten auf „⛵ Segel“, Segel wählen (oder im Bild antippen) und mit dicht/fieren verstellen. Die Ziele stehen oben über dem Boot.'
      : 'Trimmen: im Panel „Trimm am Boot“ oben das Segel wählen (oder im Bild anklicken) und mit dicht/fieren verstellen.');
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
    const abgeben = el('button', { type: 'button', class: 'primary' }, 'Abgeben');
    abgeben.addEventListener('click', () => this.abgeben());
    this.detail.append(el('h4', { class: 'auf-zwischen' }, 'Ziele'), this.warn, this.goals, this.hints, el('div', { class: 'btnrow auf-knoepfe' }, abgeben, this.hinweisKnopf(a.hinweise.length), this.neuKnopf()));
    const r = this.host.zustand().result;
    if (r && this.host.zustand().boat.id === l.boot) this.renderZiele(r);
    else this.renderLeiste(null);
  }

  /** Knopf für den nächsten Hinweis, höchstens `max` insgesamt (vor der Diagnose nur der erste, die anderen verraten die Ursache) */
  private hinweisKnopf(max: number): HTMLButtonElement {
    const l = this.lauf!, a = l.a;
    const b = el('button', { type: 'button', class: 'ghost auf-hinweis-btn' }, 'Hinweis (kostet einen Stern)');
    b.disabled = l.hinweise >= max;
    b.addEventListener('click', () => {
      if (l.hinweise >= max) return;
      this.hints.append(el('p', {}, `💡 ${a.hinweise[l.hinweise]}`));
      l.hinweise++;
      this.host.zaehle('aufgabe-hinweis', `${a.id}:${l.hinweise}`);
      if (l.hinweise >= max) b.disabled = true;
    });
    return b;
  }

  private neuKnopf(): HTMLButtonElement {
    const l = this.lauf!;
    const b = el('button', { type: 'button', class: 'ghost' }, 'Neu beginnen');
    b.addEventListener('click', () => this.start(l.a));
    return b;
  }

  private renderZiele(r: VppLite) {
    const l = this.lauf!;
    // die Ziele nennen das Segel – vor der Diagnose verrieten sie die Ursache
    if (!l.geloest) return;
    this.reffSeg?.set(String(this.host.zustand().boat.rig.mainReef ?? 0));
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
    if (!l.geloest) {
      const b = el('button', { type: 'button', class: 'primary auf-l-ab' }, 'Ursache wählen');
      b.addEventListener('click', () => { this.host.oeffne(); this.detail.querySelector<HTMLElement>('.auf-frage')?.focus(); });
      this.leiste.append(el('span', { class: 'auf-l-ziel' }, 'Regler verdeckt'), b);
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
    this.zeigeAuto();
  }

  private abgeben() {
    const l = this.lauf;
    const r = this.host.zustand().result;
    if (!l || !r || l.ergebnis || !l.geloest) return;
    if (this.lageVerlassen()) { this.renderZiele(r); return; }
    if (!l.best) { this.warn.innerHTML = '<p class="muted">Der beste Trimm wird noch berechnet – einen Moment.</p>'; return; }
    const b = bewerte(l.a, r, l.best.result, l.g, l.hinweise + l.falsch.size);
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
    if (l.a.kursWahl) rows.unshift(['Kurs zum wahren Wind', `${this.host.zustand().wind.twa.toFixed(0)}°`, `${best.twa}°`], ['VMG (nach Luv)', `${kn(Math.abs(r.vmg))} kn`, `${kn(Math.abs(best.result.vmg))} kn`]);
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
    zeige.addEventListener('click', () => this.host.zeige(best.reff, best.trims, l.a.kursWahl ? best.twa : undefined));
    const nochmal = el('button', { type: 'button', class: b.alleOk ? 'ghost' : 'primary' }, 'Nochmal');
    nochmal.addEventListener('click', () => this.start(l.a));
    const i = AUFGABEN.indexOf(l.a);
    const weiter = el('button', { type: 'button', class: b.alleOk ? 'primary' : 'ghost' }, 'Nächste Aufgabe');
    weiter.disabled = i >= AUFGABEN.length - 1;
    weiter.addEventListener('click', () => this.start(AUFGABEN[i + 1]));
    const box = el('div', { class: 'auf-ergebnis' },
      el('div', { class: 'auf-sterne gross' }, STERNE(b.sterne)),
      el('p', {}, `${text} ${l.a.kursWahl ? 'VMG' : 'Fahrt'} ${Math.round(b.prozent)} % des Möglichen${l.hinweise ? `, ${l.hinweise} Hinweis${l.hinweise > 1 ? 'e' : ''} genutzt` : ''}${l.falsch.size ? `, ${l.falsch.size} falsche Antwort${l.falsch.size > 1 ? 'en' : ''}` : ''}.`),
    );
    if (offen.length) box.append(el('ul', {}, ...offen.map((t) => el('li', {}, t))));
    if (l.a.kursWahl) box.append(el('p', { class: 'muted' }, `Bester Kurs im Modell: ${best.twa}° zum wahren Wind. Rund um den besten Kurs ändert sich die VMG kaum – ein paar Grad tiefer kosten wenig Höhe, bringen aber Fahrt und Ruhe ins Boot. Zu hoch dagegen bricht die Fahrt schnell ein.`));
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
    this.detail.querySelector('.auf-reff')?.remove();
    this.meldung.remove();
    box.scrollIntoView({ block: 'nearest' });
    // „Abgeben“ ist weg: mit der Tastatur beim Ergebnis weitermachen
    if (l.a.diagnose) { box.tabIndex = -1; box.focus({ preventScroll: true }); }
  }
}
