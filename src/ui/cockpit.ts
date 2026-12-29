// Trimm-Cockpit: Segel direkt am Boot trimmen – mit den Leinen, die es an Bord wirklich gibt.
// Jede Leine verändert die Modellgrößen (Schotwinkel, Twist, Profiltiefe, Bauchlage, Mastbiegung)
// so, wie sie in der Praxis wirkt.
import type { BoatPreset, SailRole, SailTrim, Trims, WindState } from '../model/types';
import type { SailGeom } from '../model/rig';
import type { VppLite } from '../physics/protocol';
import { el } from './controls';
import { SCHOT_MAX } from '../model/rig';

export type ChangeKind = 'trim' | 'wind' | 'rig';

export interface CockpitHost {
  sails(): SailGeom[];
  trims(): Trims;
  boat(): BoatPreset;
  wind(): WindState;
  color(role: SailRole): string;
  changed(kind: ChangeKind, label: string, detail: string): void;
  selected(role: SailRole): void;
}

interface Line {
  id: string;
  name: string;
  minus: string; // Beschriftung der „verringernden“ Richtung
  plus: string;
  keys?: [string, string];
  value(): string;
  act(dir: -1 | 1): { label: string; detail: string; kind: ChangeKind };
}

const LIM: Record<keyof SailTrim, [number, number]> = {
  sheet: [-5, 95], twist: [0, 35], camber: [0.03, 0.22], draft: [0.28, 0.6],
};
const clamp = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, v));

export class Cockpit {
  root = el('div', { id: 'cockpit', class: 'cockpit' });
  private chips = el('div', { class: 'ck-chips' });
  private rows = el('div', { class: 'ck-rows' });
  private status = el('div', { class: 'ck-status' });
  private role: SailRole = 'main';
  private chipKey = '';
  private lines: Line[] = [];
  private valueEls = new Map<string, HTMLElement>();
  private verdeckt = false;
  private keys = el('div', { class: 'ck-keys' });
  private fold: HTMLButtonElement;
  /** Darf der Kopf das Cockpit einklappen? (Im Bottom-Sheet auf dem Smartphone nicht.) */
  canFold: () => boolean = () => true;

  constructor(private host: CockpitHost) {
    const head = el('div', { class: 'ck-head' }, el('b', {}, 'Trimm am Boot'), el('span', { class: 'ck-hint' }, matchMedia('(pointer: coarse)').matches ? 'Segel im Bild antippen' : 'Segel im Bild anklicken'));
    this.fold = el('button', { type: 'button', class: 'ck-fold', title: 'Ein-/ausklappen' }, '▾');
    head.addEventListener('click', () => { if (this.canFold()) this.setCollapsed(!this.root.classList.contains('collapsed')); });
    head.style.cursor = 'pointer';
    head.append(this.fold);
    this.keys.innerHTML = '<kbd>W</kbd><kbd>S</kbd> Schot · <kbd>E</kbd><kbd>D</kbd> Twist · <kbd>R</kbd><kbd>F</kbd> Achterstag · <kbd>←</kbd><kbd>→</kbd> Kurs · <kbd>Tab</kbd> Segel';
    this.root.append(head, this.chips, this.rows, this.status, this.keys);
  }

  get selectedRole(): SailRole { return this.role; }

  setCollapsed(c: boolean) {
    this.root.classList.toggle('collapsed', c);
    this.fold.textContent = c ? '▸' : '▾';
    window.dispatchEvent(new CustomEvent('ui-layout'));
  }

  /** Leinen und Werte wegnehmen (Diagnose einer Aufgabe). Segel wählen und Fäden ansehen geht weiter */
  setVerdeckt(v: boolean) {
    if (v === this.verdeckt) return;
    this.verdeckt = v;
    this.keys.hidden = v;
    this.chipKey = '';
    this.render();
  }

  select(role: SailRole) {
    if (!this.host.sails().some((s) => s.role === role)) return;
    this.role = role;
    this.chipKey = '';
    this.render();
    this.host.selected(role);
  }

  /** Nach jedem neuen Ergebnis: Chips, Werte und Fadenbild aktualisieren. */
  update(r: VppLite | null) {
    const sails = this.host.sails();
    if (!sails.some((s) => s.role === this.role) && sails[0]) {
      this.role = sails[0].role;
      this.host.selected(this.role);
    }
    this.render();
    if (!r) return;
    const sr = r.aero.sails.find((s) => s.geom.role === this.role);
    if (!sr) { this.status.innerHTML = ''; return; }
    const n = Math.max(1, sr.strips.length);
    const share = (st: string) => Math.round((sr.strips.filter((x) => x.telltale === st).length / n) * 100);
    const gut = share('gut'), lee = share('lee'), luv = share('luv'), killt = share('killt');
    const parts = [`<i class="tt gut"></i>${gut} % sauber`];
    if (lee) parts.push(`<i class="tt lee"></i>${lee} % Lee reißt ab`);
    if (luv) parts.push(`<i class="tt luv"></i>${luv} % Luv steigt`);
    if (killt) parts.push(`<i class="tt killt"></i>${killt} % killt`);
    this.status.innerHTML = `<div class="ck-tt">${parts.join(' ')}</div><div class="ck-drive">Vortrieb <b>${Math.round(sr.drive)} N</b> · Seitenkraft ${Math.round(sr.side)} N</div>`;
  }

  /** Tastatur; gibt true zurück, wenn die Taste verbraucht wurde. */
  handleKey(e: KeyboardEvent): boolean {
    if (this.verdeckt) return false;
    const k = e.key;
    if (k === 'Tab') {
      const sails = this.host.sails();
      const i = sails.findIndex((s) => s.role === this.role);
      const next = sails[(i + (e.shiftKey ? sails.length - 1 : 1)) % sails.length];
      if (next) this.select(next.role);
      return true;
    }
    for (const line of this.lines) {
      if (!line.keys) continue;
      const [kMinus, kPlus] = line.keys;
      if (k === kMinus || k === kMinus.toLowerCase()) { this.fire(line, -1); return true; }
      if (k === kPlus || k === kPlus.toLowerCase()) { this.fire(line, 1); return true; }
    }
    return false;
  }

  private fire(line: Line, dir: -1 | 1) {
    const res = line.act(dir);
    this.refreshValues();
    this.host.changed(res.kind, res.label, res.detail);
  }

  private render() {
    const sails = this.host.sails();
    const key = sails.map((s) => s.role).join(',') + '|' + this.role + '|' + this.host.wind().mode;
    if (key !== this.chipKey) {
      this.chipKey = key;
      this.chips.innerHTML = '';
      for (const s of sails) {
        const b = el('button', { type: 'button', class: 'ck-chip' + (s.role === this.role ? ' on' : '') },
          el('i', { class: 'dot', style: `background:${this.host.color(s.role)}` }), shortName(s));
        b.addEventListener('click', () => this.select(s.role));
        this.chips.append(b);
      }
      this.buildLines();
    }
    this.refreshValues();
  }

  private refreshValues() {
    for (const l of this.lines) this.valueEls.get(l.id)!.textContent = l.value();
  }

  private buildLines() {
    const sail = this.host.sails().find((s) => s.role === this.role);
    this.lines = [];
    if (this.verdeckt) {
      this.valueEls.clear();
      this.rows.replaceChildren(el('p', { class: 'regler-zu' }, 'Regler verdeckt. Finde erst die Ursache, dann kannst du trimmen.'));
      return;
    }
    if (!sail) return;
    const role = this.role;
    const T = () => this.host.trims()[role];
    const passat = role === 'jib2' && this.host.boat().rig.secondJib === 'passat';
    const sheetLim: [number, number] = passat ? [-100, 0] : [LIM.sheet[0], sail.headsail ? SCHOT_MAX.vorn : SCHOT_MAX.achtern];
    const deg = (v: number) => `${v.toFixed(1)}°`;
    const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
    const name = shortName(sail);
    const trim = (label: string, detail: string) => ({ label, detail, kind: 'trim' as const });

    // Schot: dichter = Schotwinkel kleiner (bei der Passat-Fock: Betrag kleiner)
    const sheetBy = (dir: -1 | 1, step: number) => {
      const t = T();
      const s = passat ? -1 : 1;
      t.sheet = clamp(t.sheet + s * dir * step, sheetLim);
    };

    if (sail.headsail) {
      this.lines.push({
        id: 'sheet', name: `${name}schot`, minus: 'dicht', plus: 'fieren', keys: ['W', 'S'],
        value: () => deg(Math.abs(T().sheet)),
        act: (dir) => {
          sheetBy(dir, 1.5);
          T().twist = clamp(T().twist + dir * 0.8, LIM.twist);
          return dir < 0
            ? trim(`${name}schot dicht`, 'Schothorn kommt nach innen und unten: größerer Anstellwinkel, Achterliek schließt.')
            : trim(`${name}schot gefiert`, 'Schothorn geht nach außen und steigt: kleinerer Anstellwinkel, Achterliek öffnet.');
        },
      });
      if (!passat) this.lines.push({
        id: 'lead', name: 'Holepunkt', minus: 'vor', plus: 'achtern', keys: ['E', 'D'],
        value: () => `Twist ${deg(T().twist)}`,
        act: (dir) => {
          T().twist = clamp(T().twist + dir * 2.5, LIM.twist);
          T().camber = clamp(T().camber - dir * 0.006, LIM.camber);
          return dir < 0
            ? trim('Holepunkt nach vorn', 'Die Schot zieht mehr nach unten aufs Achterliek: oben schließt das Segel, unten wird es bauchiger.')
            : trim('Holepunkt nach achtern', 'Die Schot zieht mehr am Unterliek: unten flacher, oben öffnet das Achterliek (mehr Twist) – Druck geht aus dem Topp.');
        },
      });
      this.lines.push({
        id: 'halyard', name: 'Fall', minus: 'dicht', plus: 'los',
        value: () => `Bauch ${Math.round(T().draft * 100)} %`,
        act: (dir) => {
          T().draft = clamp(T().draft + dir * 0.02, LIM.draft);
          return dir < 0
            ? trim(`${name}: Fall dicht`, 'Vorliek gespannt: der Bauch wandert nach vorn, die runde Nase verzeiht Steuerfehler – gut bei Welle und Böen.')
            : trim(`${name}: Fall gefiert`, 'Bauch wandert nach achtern, das Vorliek wird flach: höher am Wind, aber empfindlicher.');
        },
      });
    } else {
      const main = role === 'main';
      this.lines.push({
        id: 'sheet', name: main ? 'Großschot' : `${name}schot`, minus: 'dicht', plus: 'fieren', keys: ['W', 'S'],
        value: () => deg(T().sheet),
        act: (dir) => {
          sheetBy(dir, 1.5);
          T().twist = clamp(T().twist + dir * 1.5, LIM.twist);
          return dir < 0
            ? trim(`${main ? 'Großschot' : name + 'schot'} dicht`, 'Der Baum kommt nach innen und wird heruntergezogen: mehr Anstellwinkel, Achterliek schließt.')
            : trim(`${main ? 'Großschot' : name + 'schot'} gefiert`, 'Der Baum geht nach Lee und steigt: weniger Anstellwinkel, der Kopf öffnet (Twist).');
        },
      });
      this.lines.push({
        id: 'traveller', name: 'Traveller', minus: 'Luv', plus: 'Lee',
        value: () => deg(T().sheet),
        act: (dir) => {
          sheetBy(dir, 2);
          return dir < 0
            ? trim('Traveller nach Luv', 'Der Baum wandert nach Luv, der Twist bleibt: das ganze Segel bekommt mehr Anstellwinkel – Leichtwind-Höhe.')
            : trim('Traveller nach Lee', 'Der Baum wandert nach Lee, ohne dass das Achterliek öffnet: der klassische Griff gegen Luvgierigkeit in der Bö.');
        },
      });
      this.lines.push({
        id: 'kicker', name: 'Kicker', minus: 'dicht', plus: 'los', keys: ['E', 'D'],
        value: () => `Twist ${deg(T().twist)}`,
        act: (dir) => {
          T().twist = clamp(T().twist + dir * 2.5, LIM.twist);
          return dir < 0
            ? trim('Kicker dicht', 'Der Baum wird nach unten gezogen: das Achterliek schließt, der Kopf steht dichter am Wind.')
            : trim('Kicker gelöst', 'Der Baum darf steigen: das Achterliek öffnet, oben fließt Druck ab (Twist).');
        },
      });
      this.lines.push({
        id: 'outhaul', name: 'Unterliekspannung', minus: 'dicht', plus: 'los',
        value: () => `Tiefe ${pct(T().camber)}`,
        act: (dir) => {
          T().camber = clamp(T().camber + dir * 0.008, LIM.camber);
          return dir < 0
            ? trim(`${name}: Unterliekspannung dicht`, 'Das Unterliek wird zum Baumende gestreckt: das Profil wird flacher, vor allem im unteren Drittel – weniger Kraft und Krängung, mehr Höhe.')
            : trim(`${name}: Unterliekspannung los`, 'Das Unterliek darf nach vorn kommen: unten bauchiger, mehr Kraft – gut bei wenig Wind und Welle.');
        },
      });
      this.lines.push({
        id: 'mhalyard', name: 'Fall', minus: 'dicht', plus: 'los',
        value: () => `Bauch ${Math.round(T().draft * 100)} %`,
        act: (dir) => {
          T().draft = clamp(T().draft + dir * 0.015, LIM.draft);
          T().camber = clamp(T().camber + dir * 0.003, LIM.camber);
          return dir < 0
            ? trim(`${name}: Fall dicht`, 'Das ganze Vorliek wird gespannt: der Bauch wandert über die volle Höhe nach vorn, das Profil wird etwas flacher. Dichtes Fall bei viel Wind, damit der Bauch nicht nach achtern rutscht.')
            : trim(`${name}: Fall gefiert`, 'Vorliek entspannt (Querfalten am Mast): der Bauch rutscht nach achtern, das Segel wird tiefer – mehr Kraft bei Leichtwind, aber ein geschlosseneres Achterliek.');
        },
      });
      this.lines.push({
        id: 'cunningham', name: 'Cunningham', minus: 'dicht', plus: 'los',
        value: () => `Bauch ${Math.round(T().draft * 100)} %`,
        act: (dir) => {
          T().draft = clamp(T().draft + dir * 0.02, LIM.draft);
          return dir < 0
            ? trim('Cunningham dicht', 'Der Cunningham spannt das untere Vorliek: der Bauch wandert nach vorn, wo er bei Wind hingehört – ohne das Fall anzufassen.')
            : trim('Cunningham gelöst', 'Bauch rutscht nach achtern: das Achterliek wird runder, mehr Druck – und mehr Luvgierigkeit.');
        },
      });
    }

    // Rigg: Achterstag
    this.lines.push({
      id: 'backstay', name: 'Achterstag', minus: 'los', plus: 'dicht', keys: ['F', 'R'],
      value: () => {
        const bend = this.host.sails().find((x) => x.role === 'main')?.luffBend ?? 0;
        return `${Math.round((this.host.boat().rig.backstay ?? 0.3) * 100)} % · ${Math.round(bend * 100)} cm Biegung`;
      },
      act: (dir) => {
        const r = this.host.boat().rig;
        r.backstay = Math.max(0, Math.min(1, Math.round(((r.backstay ?? 0.3) + dir * 0.1) * 10) / 10));
        return dir > 0
          ? { kind: 'rig', label: 'Achterstag dicht', detail: 'Der Mast biegt sich nach vorn: das Groß wird flacher und öffnet oben, das Vorstag strafft sich – weniger Krängung, mehr Höhe.' }
          : { kind: 'rig', label: 'Achterstag gefiert', detail: 'Der Mast steht gerader: Groß und Vorsegel werden bauchiger – mehr Kraft für Leichtwind und Welle.' };
      },
    });

    // Kurs
    const tunnel = this.host.wind().mode === 'windkanal';
    this.lines.push({
      id: 'course', name: tunnel ? 'Anströmung' : 'Kurs', minus: 'anluven', plus: 'abfallen', keys: ['ArrowLeft', 'ArrowRight'],
      value: () => (tunnel ? `AWA ${this.host.wind().awa}°` : `TWA ${this.host.wind().twa}°`),
      act: (dir) => {
        const w = this.host.wind();
        if (tunnel) w.awa = Math.max(10, Math.min(180, w.awa + dir * 2));
        else w.twa = Math.max(25, Math.min(180, w.twa + dir * 2));
        return dir < 0
          ? { kind: 'wind', label: 'Angeluvt', detail: 'Der Bug dreht zum Wind: der scheinbare Wind kommt spitzer ein. Ohne dichtere Schoten fängt das Vorliek an zu killen.' }
          : { kind: 'wind', label: 'Abgefallen', detail: 'Der Bug dreht vom Wind weg: der Wind kommt raumer. Jetzt Schoten fieren, sonst reißt die Strömung in Lee ab.' };
      },
    });

    // DOM
    this.rows.innerHTML = '';
    this.valueEls.clear();
    for (const l of this.lines) {
      const v = el('span', { class: 'ck-val' });
      this.valueEls.set(l.id, v);
      const bm = el('button', { type: 'button', class: 'ck-btn' }, l.minus);
      const bp = el('button', { type: 'button', class: 'ck-btn' }, l.plus);
      if (l.keys) { bm.title = `Taste ${keyName(l.keys[0])}`; bp.title = `Taste ${keyName(l.keys[1])}`; }
      bm.addEventListener('click', () => this.fire(l, -1));
      bp.addEventListener('click', () => this.fire(l, 1));
      this.rows.append(el('div', { class: 'ck-row' }, el('div', { class: 'ck-name' }, el('span', {}, l.name), v), el('div', { class: 'ck-pair' }, bm, bp)));
    }
  }
}

function keyName(k: string) {
  return k === 'ArrowLeft' ? '←' : k === 'ArrowRight' ? '→' : k;
}

function shortName(s: SailGeom): string {
  switch (s.role) {
    case 'main': return 'Groß';
    case 'mizzen': return 'Besan';
    case 'foresail': return 'Schonersegel';
    case 'jib2': return s.label.startsWith('Kutter') ? 'Kutterfock' : 'Zweite Fock';
    default: return s.label.startsWith('Genua') ? 'Genua' : s.label.startsWith('Yankee') ? 'Yankee' : 'Fock';
  }
}
