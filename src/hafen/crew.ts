import type { LineAttach, ManeuverParams, ManeuverState, Obstacle } from '../physics/maneuver';
import { KN, LINE_BREAK } from '../physics/maneuver';
import type { Harbor, LineId, ShorePoint, Task } from './harbor';

// Leinen und Crew. Die Crew geht an Deck zur Klampe und bringt die Leine an Land:
//  – übersteigen, wenn die Bordwand nah genug am Kai/Steg ist und das Boot kaum Fahrt macht,
//  – einem Crewmitglied an Land zuwerfen,
//  – mit dem Lasso über einen Dalben legen (nur auf kurze Distanz).
// Dalben-Leinen und die Leinen zu Beginn des Ablegens liegen „auf Slip“ (um den Festpunkt und
// zurück an Bord) und lassen sich von Bord loswerfen; sonst muss jemand an Land sie lösen.

const STEP_GAP = 1.0;        // m: so weit kann man vom Boot an Land steigen (und umgekehrt)
const STEP_SPEED = 0.45;     // m/s (≈ 0,9 kn): schneller ist Übersteigen zu gefährlich
const LASSO_REACH = 3.0;     // m
const HOOK_REACH = 2.0;      // m – Bootshaken an der Boje
const HOOK_SPEED = 0.35;     // m/s
const LASSO_SPEED = 0.6;     // m/s
const THROW_REACH = 9;       // m
const SHORE_HELP = 30;       // m – so weit läuft jemand an Land, um eine Leine anzunehmen
const MAX_LINE = 15;         // m Leinenlänge
const WALK_DECK = 1.0;       // m/s an Deck
const WALK_LAND = 1.2;       // m/s an Land
const HAUL_MAX = 1500;       // N: mehr kann die Crew (mit Winsch) nicht dichtholen

export interface LineDef { id: LineId; label: string; cleat: 'bug' | 'heck' | 'bugseite' | 'heckseite'; side: 1 | -1 | 0; ideal: (L: number) => [number, number] }

export const LINE_DEFS: LineDef[] = [
  { id: 'vor-bb', label: 'Vorleine Bb', cleat: 'bug', side: 1, ideal: () => [2.0, 2.0] },
  { id: 'vor-stb', label: 'Vorleine Stb', cleat: 'bug', side: -1, ideal: () => [2.0, 2.0] },
  { id: 'achter-bb', label: 'Achterleine Bb', cleat: 'heck', side: 1, ideal: () => [-2.5, 2.0] },
  { id: 'achter-stb', label: 'Achterleine Stb', cleat: 'heck', side: -1, ideal: () => [-2.5, 2.0] },
  // Springs gehen zur Landseite: Vorspring vom Vorschiff nach achtern, Achterspring vom Achterschiff nach vorn
  { id: 'vorspring', label: 'Vorspring', cleat: 'bugseite', side: 0, ideal: (L) => [-0.45 * L, 1.6] },
  { id: 'achterspring', label: 'Achterspring', cleat: 'heckseite', side: 0, ideal: (L) => [0.45 * L, 1.6] },
];

export interface LineState {
  def: LineDef;
  side: 1 | -1;
  att: LineAttach | null;
  anchor: ShorePoint | null;
  slip: boolean;
  /** läuft aus: die Crew fiert die Leine (auf Slip), während das Boot weiterfährt – bis „belegen“ */
  running: boolean;
  broken: boolean;
  /** gerade in Arbeit (Crew unterwegs) */
  busy: boolean;
}

type Phase = 'gehen' | 'warten' | 'lasso' | 'werfen' | 'steigen' | 'anLand' | 'belegen' | 'loesen';
type Job =
  | { kind: 'fest'; line: LineId; phase: Phase; t: number; anchor: ShorePoint | null }
  | { kind: 'los'; line: LineId; phase: Phase; t: number }
  | { kind: 'anLand'; phase: Phase; t: number }
  | { kind: 'anBord'; phase: Phase; t: number }
  | { kind: 'belegen'; line: LineId; phase: Phase; t: number; anchor: ShorePoint };

export interface CrewMember {
  name: string;
  color: string;
  aboard: boolean;
  /** an Bord: Lage an Deck (bootsfest, x längs, side ±1) */
  x: number; side: 1 | -1;
  /** an Land: Weltposition */
  wx: number; wy: number;
  job: Job | null;
  status: string;
}

const CREW_NAMES: [string, string][] = [['Anna', '#ff5a36'], ['Ben', '#ffd23f'], ['Carla', '#3dff8b']];

const fmt = (v: number, d = 1) => v.toFixed(d).replace('.', ',');

export class Mooring {
  lines = {} as Record<LineId, LineState>;
  crew: CrewMember[] = [];
  private p: ManeuverParams;
  private h: Harbor;
  private sim!: ManeuverState;
  private events: string[] = [];

  constructor(p: ManeuverParams, h: Harbor, crewCount: number) {
    this.p = p;
    this.h = h;
    this.setCrew(crewCount);
    for (const d of LINE_DEFS) this.lines[d.id] = { def: d, side: d.side === 0 ? -1 : d.side, att: null, anchor: null, slip: false, running: false, broken: false, busy: false };
  }

  setCrew(n: number) {
    const L = this.p.loa;
    this.crew = CREW_NAMES.slice(0, n).map(([name, color], i) => ({
      name, color, aboard: true, x: -0.2 * L + i * 0.5, side: (i % 2 ? 1 : -1) as 1 | -1, wx: 0, wy: 0, job: null, status: 'an Bord, frei',
    }));
  }

  /** Neustart einer Aufgabe: Leinen lose (oder wie vorgegeben belegt), Crew an Bord */
  reset(task: Task, sim: ManeuverState, crewCount: number) {
    this.sim = sim;
    this.setCrew(crewCount);
    for (const l of Object.values(this.lines)) { l.att = null; l.anchor = null; l.slip = false; l.running = false; l.broken = false; l.busy = false; l.side = l.def.side === 0 ? -1 : l.def.side; }
    for (const sl of task.startLines ?? []) {
      const l = this.lines[sl.id];
      l.side = sl.side;
      const a = this.pickAnchor(l, false);
      if (a) this.makeFast(l, a, true, 0.05);
    }
  }

  setSim(sim: ManeuverState) { this.sim = sim; }

  // ── Geometrie ───────────────────────────────────────────────────────
  halfBeamAt(x: number): number {
    const o = this.p.outline;
    // obere Hälfte des Umrisses (y ≥ 0) ist nach x absteigend sortiert
    for (let i = 1; i < o.length; i++) {
      const [x0, y0] = o[i - 1], [x1, y1] = o[i];
      if (y0 < 0 || y1 < 0) break;
      if (x <= x0 && x >= x1) return y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0);
    }
    return 0.1;
  }

  cleat(l: LineState): [number, number] {
    const L = this.p.loa, s = l.side;
    switch (l.def.cleat) {
      case 'bug': return [L / 2 - 0.4, s * 0.3];
      case 'heck': return [-L / 2 + 0.45, s * this.halfBeamAt(-L / 2 + 0.45) * 0.8];
      case 'bugseite': return [L / 2 - 1.1, s * this.halfBeamAt(L / 2 - 1.1) * 0.85];
      case 'heckseite': return [-L / 2 + 0.9, s * this.halfBeamAt(-L / 2 + 0.9) * 0.85];
    }
  }

  toWorld(bx: number, by: number): [number, number] {
    const s = this.sim, c = Math.cos(s.psi), n = Math.sin(s.psi);
    return [s.x + bx * c - by * n, s.y + bx * n + by * c];
  }

  toBoat(wx: number, wy: number): [number, number] {
    const s = this.sim, c = Math.cos(s.psi), n = Math.sin(s.psi);
    const dx = wx - s.x, dy = wy - s.y;
    return [dx * c + dy * n, -dx * n + dy * c];
  }

  /** Geschwindigkeit (Betrag, m/s) eines Bootspunkts über Grund */
  pointSpeed(bx: number, by: number): number {
    const s = this.sim;
    return Math.hypot(s.u - s.r * by, s.v + s.r * bx);
  }

  /** Abstand eines Weltpunkts zum nächsten Land (0 = auf Land) und der nächste Landpunkt */
  nearestLand(px: number, py: number): { d: number; x: number; y: number } {
    let best = { d: Infinity, x: px, y: py };
    for (const o of this.h.land) {
      const r = polyDist(o, px, py);
      if (r.d < best.d) best = r;
    }
    return best;
  }

  /** Seite (±1) und Längsposition an Deck, die dem Land am nächsten liegt */
  landSide(): { side: 1 | -1; x: number; gap: number } {
    const L = this.p.loa;
    let best = { side: -1 as 1 | -1, x: 0, gap: Infinity };
    for (const side of [1, -1] as const) {
      for (let x = -0.4 * L; x <= 0.45 * L; x += 0.5) {
        const [wx, wy] = this.toWorld(x, side * this.halfBeamAt(x));
        const g = this.nearestLand(wx, wy).d;
        if (g < best.gap) best = { side, x, gap: g };
      }
    }
    return best;
  }

  /** passender Festpunkt für eine Leine (nächster zum Ideal, in Reichweite, auf der richtigen Seite) */
  pickAnchor(l: LineState, pilesOnly: boolean | null): ShorePoint | null {
    if (l.def.side === 0) l.side = this.landSide().side;
    const [cx, cy] = this.cleat(l);
    const [ix, iy] = l.def.ideal(this.p.loa);
    const [gx, gy] = this.toWorld(cx + ix, cy + iy * l.side);
    const [wx, wy] = this.toWorld(cx, cy);
    let best: ShorePoint | null = null, bd = Infinity;
    for (const pt of this.h.points) {
      // „vom Boot aus“: Dalben (Lasso) und Bojen (Bootshaken); sonst Festpunkte an Land
      const fromBoat = pt.kind === 'dalbe' || pt.kind === 'boje';
      if (pilesOnly === true && !fromBoat) continue;
      if (pilesOnly === false && fromBoat) continue;
      if (Math.hypot(pt.x - wx, pt.y - wy) > MAX_LINE) continue;
      const [, by] = this.toBoat(pt.x, pt.y);
      if (by * l.side < -0.8) continue; // nicht quer übers Boot
      if (this.crossesLand(wx, wy, pt.x, pt.y)) continue; // nicht quer über Steg oder Kai
      // Dalben (Lasso): der nächste an der Klampe; sonst der Punkt nahe der idealen Leinenrichtung
      const d = pilesOnly === true ? Math.hypot(pt.x - wx, pt.y - wy) : Math.hypot(pt.x - gx, pt.y - gy);
      if (d < bd) { bd = d; best = pt; }
    }
    return best;
  }

  /** führt die Leine über Land? Erlaubt ist nur das letzte Stück zu einem Festpunkt nahe der Kante. */
  private crossesLand(x0: number, y0: number, x1: number, y1: number): boolean {
    for (const o of this.h.land) {
      const n = o.pts.length;
      for (let i = 0; i < n; i++) {
        const [ax, ay] = o.pts[i], [bx, by] = o.pts[(i + 1) % n];
        const t = segCross(x0, y0, x1, y1, ax, ay, bx, by);
        if (t === null) continue;
        // wie tief hinter der überquerten Kante liegt der Festpunkt? (Poller 0,6 m – ok; Klampe auf der anderen Stegseite – nicht)
        const el = Math.hypot(bx - ax, by - ay) || 1;
        if (Math.abs((bx - ax) * (y1 - ay) - (by - ay) * (x1 - ax)) / el > 1.0) return true;
      }
    }
    return false;
  }

  /** auslaufende Leine belegen (Länge bleibt, ab jetzt hält sie) */
  belay(id: LineId) { this.lines[id].running = false; }

  private makeFast(l: LineState, a: ShorePoint, slip: boolean, slack = 0.3) {
    l.running = false;
    const [cx, cy] = this.cleat(l);
    const [wx, wy] = this.toWorld(cx, cy);
    l.anchor = a;
    l.slip = slip;
    l.att = { bx: cx, by: cy, ax: a.x, ay: a.y, length: Math.hypot(a.x - wx, a.y - wy) + slack, tension: 0 };
  }

  // ── Befehle ─────────────────────────────────────────────────────────
  /** Leine festmachen oder loswerfen. Gibt eine Meldung zurück, wenn es nicht geht. */
  command(id: LineId, what: 'fest' | 'los'): string | null {
    const l = this.lines[id];
    if (l.busy) return `${l.def.label}: Crew ist schon dabei`;
    if (what === 'fest') {
      if (l.att) return null;
      // Wer macht es? Freie Crew an Bord, sonst niemand (an Land kann man die Leine nicht holen)
      const c = this.freeCrew(true, this.cleat(l)[0]);
      if (!c) return this.crew.some((m) => m.aboard) ? 'Die Crew an Bord ist beschäftigt' : 'Niemand mehr an Bord, der die Leine bringen kann';
      l.broken = false;
      c.job = { kind: 'fest', line: id, phase: 'gehen', t: 0, anchor: null };
      l.busy = true;
      return null;
    }
    if (!l.att) return null;
    if (l.slip) {
      const c = this.freeCrew(true, this.cleat(l)[0]);
      if (!c) return 'Niemand an Bord frei, um die Leine einzuholen';
      c.job = { kind: 'los', line: id, phase: 'gehen', t: 0 };
    } else {
      const c = this.freeCrew(false, 0, l.anchor);
      if (!c) return `${l.def.label} ist an Land belegt (nicht auf Slip) – jemand muss an Land sein, um sie loszuwerfen`;
      c.job = { kind: 'los', line: id, phase: 'gehen', t: 0 };
    }
    l.busy = true;
    return null;
  }

  crewCommand(i: number): string | null {
    const c = this.crew[i];
    if (!c || c.job) return c ? `${c.name} ist beschäftigt` : null;
    c.job = { kind: c.aboard ? 'anLand' : 'anBord', phase: 'gehen', t: 0 };
    return null;
  }

  /** Leine dichtholen (dir < 0) oder fieren (dir > 0) */
  haul(id: LineId, dir: number, dt: number) {
    const l = this.lines[id];
    if (!l.att) return;
    if (dir < 0) l.running = false; // dichtholen heißt: die Crew hält die Leine
    if (dir < 0 && l.att.tension > HAUL_MAX) return;
    l.att.length = Math.max(0.3, Math.min(MAX_LINE + 3, l.att.length + dir * (dir < 0 ? 0.3 : 0.5) * dt));
  }

  private freeCrew(aboard: boolean, x: number, near?: ShorePoint | null): CrewMember | null {
    let best: CrewMember | null = null, bd = Infinity;
    for (const c of this.crew) {
      if (c.job || c.aboard !== aboard) continue;
      const d = aboard ? Math.abs(c.x - x) : near ? Math.hypot(c.wx - near.x, c.wy - near.y) : 0;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  attachments(): LineAttach[] {
    const out: LineAttach[] = [];
    for (const l of Object.values(this.lines)) if (l.att) out.push(l.att);
    return out;
  }

  isFast(id: LineId) { return !!this.lines[id].att; }
  anyFast() { return Object.values(this.lines).some((l) => l.att); }
  allAboard() { return this.crew.every((c) => c.aboard); }

  /** Meldungen seit dem letzten Abruf */
  drain(): string[] { const e = this.events; this.events = []; return e; }

  // ── Ablauf ──────────────────────────────────────────────────────────
  update(dt: number) {
    // Leinen reißen bei Überlast; auslaufende Leinen geben nach
    for (const l of Object.values(this.lines)) {
      if (l.att && l.running) {
        const [wx, wy] = this.toWorld(l.att.bx, l.att.by);
        l.att.length = Math.max(l.att.length, Math.hypot(l.att.ax - wx, l.att.ay - wy) + 0.3);
        if (l.att.length > MAX_LINE + 3) { l.att = null; l.anchor = null; l.running = false; this.events.push(`${l.def.label}: Leine ausgerauscht`); continue; }
      }
      if (l.att && l.att.tension > LINE_BREAK) {
        this.events.push(`${l.def.label} gerissen! (${fmt(l.att.tension / 1000, 0)} kN)`);
        l.att = null; l.anchor = null; l.broken = true;
      }
    }
    for (const c of this.crew) this.updateCrew(c, dt);
  }

  private walkDeck(c: CrewMember, x: number, side: 1 | -1, dt: number): boolean {
    c.side = side;
    const d = x - c.x;
    const stepLen = WALK_DECK * dt;
    if (Math.abs(d) <= stepLen) { c.x = x; return true; }
    c.x += Math.sign(d) * stepLen;
    return false;
  }

  private walkLand(c: CrewMember, x: number, y: number, dt: number): boolean {
    const dx = x - c.wx, dy = y - c.wy;
    const d = Math.hypot(dx, dy);
    const stepLen = WALK_LAND * dt;
    if (d <= stepLen) { c.wx = x; c.wy = y; return true; }
    c.wx += (dx / d) * stepLen; c.wy += (dy / d) * stepLen;
    return false;
  }

  /** kann die Crew an Deckposition x/side jetzt an Land steigen? */
  private stepCheck(x: number, side: 1 | -1): { ok: boolean; why: string; land: { x: number; y: number } } {
    // über die Bordwand – oder vorn/achtern über Bug bzw. Heck (Box, Heck zum Steg)
    const cand: [number, number][] = [[x, side * this.halfBeamAt(x)]];
    const xs = this.p.outline.map((o) => o[0]);
    if (x > this.p.loa / 2 - 1.5) cand.push([Math.max(...xs), 0]);
    if (x < -this.p.loa / 2 + 1.5) cand.push([Math.min(...xs), 0]);
    let n = { d: Infinity, x: 0, y: 0 }, bx = x, by = 0;
    for (const [cx, cy] of cand) {
      const m = this.nearestLand(...this.toWorld(cx, cy));
      if (m.d < n.d) { n = m; bx = cx; by = cy; }
    }
    const v = this.pointSpeed(bx, by);
    if (n.d > STEP_GAP) return { ok: false, why: `wartet: ${fmt(n.d)} m bis zum Land`, land: n };
    if (v > STEP_SPEED) return { ok: false, why: `wartet: zu viel Fahrt (${fmt(v / KN)} kn)`, land: n };
    return { ok: true, why: '', land: n };
  }

  private goAshore(c: CrewMember, land: { x: number; y: number }) {
    // ein halber Meter landeinwärts vom nächsten Landpunkt
    const [bx, by] = this.toWorld(c.x, c.side * this.halfBeamAt(c.x));
    const dx = land.x - bx, dy = land.y - by, d = Math.hypot(dx, dy) || 1;
    c.wx = land.x + (dx / d) * 0.5; c.wy = land.y + (dy / d) * 0.5;
    c.aboard = false;
  }

  private updateCrew(c: CrewMember, dt: number) {
    const j = c.job;
    if (!j) { c.status = c.aboard ? 'an Bord, frei' : 'an Land, frei'; return; }
    const L = this.p.loa;
    if (j.kind === 'fest') {
      const l = this.lines[j.line];
      const [cx] = this.cleat(l);
      if (j.phase === 'gehen') {
        if (l.def.side === 0) l.side = this.landSide().side;
        c.status = `geht zur Klampe (${l.def.label})`;
        if (this.walkDeck(c, cx, l.side, dt)) j.phase = 'warten';
        return;
      }
      const [cwx, cwy] = this.toWorld(...this.cleat(l));
      if (j.phase === 'warten') {
        // 1) Dalben in Lasso-Reichweite?
        //    bzw. Boje in Reichweite des Bootshakens?
        const pile = this.pickAnchor(l, true);
        const buoy = pile?.kind === 'boje';
        const reach = buoy ? HOOK_REACH : LASSO_REACH;
        if (pile && Math.hypot(pile.x - cwx, pile.y - cwy) <= (buoy ? 15 : LASSO_REACH * 2.2)) {
          const d = Math.hypot(pile.x - cwx, pile.y - cwy);
          const v = this.pointSpeed(...this.cleat(l));
          const what = buoy ? 'mit dem Bootshaken: Boje' : 'mit dem Lasso: Dalben';
          if (d > reach) { c.status = `wartet ${what} ${fmt(d)} m entfernt`; return; }
          if (v > (buoy ? HOOK_SPEED : LASSO_SPEED)) { c.status = `wartet ${what.split(':')[0]}: zu viel Fahrt (${fmt(v / KN)} kn)`; return; }
          j.anchor = pile; j.phase = 'lasso'; j.t = 0;
          return;
        }
        // 2) jemand an Land, der die Leine annehmen kann?
        //    Sie geht auf dem Kai/Steg zum Festpunkt, dann wird geworfen.
        const shore = this.crew.find((m) => !m.aboard && !m.job && Math.hypot(m.wx - cwx, m.wy - cwy) <= SHORE_HELP);
        if (shore) {
          const a = this.pickAnchor(l, false);
          if (a && Math.hypot(a.x - cwx, a.y - cwy) <= THROW_REACH) {
            j.anchor = a; j.phase = 'werfen'; j.t = 0;
            shore.job = { kind: 'belegen', line: l.def.id, phase: 'anLand', t: 0, anchor: a };
            return;
          }
        }
        // 3) selbst übersteigen
        const chk = this.stepCheck(cx, l.side);
        // weit weg vom Land, aber eine freie Boje im Becken: dafür steht die Crew mit dem Bootshaken bereit
        const boje = !chk.ok && chk.land && Math.hypot(chk.land.x - cwx, chk.land.y - cwy) > 8
          ? this.h.points.find((pt) => pt.kind === 'boje') : undefined;
        if (boje) { c.status = `wartet mit dem Bootshaken: Boje ${fmt(Math.hypot(boje.x - cwx, boje.y - cwy))} m entfernt`; return; }
        c.status = `${l.def.label}: ${chk.why || 'steigt über'}`;
        if (chk.ok) { j.phase = 'steigen'; j.t = 0; }
        return;
      }
      j.t += dt;
      if (j.phase === 'lasso' && j.anchor?.kind === 'boje') {
        c.status = `pickt die Boje auf, ${l.def.label} durch den Ring`;
        // währenddessen darf das Boot nicht wegtreiben
        if (Math.hypot(j.anchor.x - cwx, j.anchor.y - cwy) > HOOK_REACH + 0.6) {
          j.phase = 'warten'; this.events.push(`${c.name}: Boje verloren – zu weit weg`); return;
        }
        if (j.t > 4) {
          this.makeFast(l, j.anchor, true, 1.5); // Leine auf Slip durch den Ring, etwa 1,5 m Lose
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} an der Boje ✓`);
        }
        return;
      }
      if (j.phase === 'lasso') {
        c.status = `legt die ${l.def.label} über den Dalben`;
        if (j.t > 3) {
          this.makeFast(l, j.anchor!, true, 0.5);
          l.running = true; // läuft aus, bis „belegen“
          l.busy = false; c.job = null;
          this.events.push(`${l.def.label} über den Dalben ✓ – läuft aus bis „belegen“`);
        }
        return;
      }
      if (j.phase === 'werfen') {
        const helper = this.crew.find((m) => m.job?.kind === 'belegen' && m.job.line === l.def.id);
        if (helper?.job?.phase === 'anLand') { c.status = `wartet, bis ${helper.name} am Festpunkt ist`; j.t = 0; return; }
        c.status = `wirft die ${l.def.label} an Land`;
        if (j.t > 2) {
          c.job = null; // Rest übernimmt die Crew an Land
          const shore = this.crew.find((m) => m.job?.kind === 'belegen' && m.job.line === l.def.id);
          if (shore && shore.job) shore.job.phase = 'gehen';
        }
        return;
      }
      if (j.phase === 'steigen') {
        c.status = 'steigt über';
        if (j.t > 1.5) {
          // während des Übersteigens kann das Boot weggetrieben sein
          const chk = this.stepCheck(cx, l.side);
          if (!chk.ok && chk.why.includes('bis zum Land')) { j.phase = 'warten'; this.events.push(`${c.name}: zu weit zum Übersteigen`); return; }
          this.goAshore(c, chk.land);
          j.phase = 'anLand'; j.t = 0;
          j.anchor = this.pickAnchor(l, false);
          if (!j.anchor) { c.job = null; l.busy = false; this.events.push(`${l.def.label}: kein Festpunkt in Reichweite`); }
        }
        return;
      }
      if (j.phase === 'anLand') {
        const a = j.anchor!;
        c.status = `geht zum ${a.kind === 'poller' ? 'Poller' : 'Steg'} (${l.def.label})`;
        if (this.walkLand(c, a.x, a.y, dt)) { j.phase = 'belegen'; j.t = 0; }
        return;
      }
      if (j.phase === 'belegen') {
        c.status = `belegt die ${l.def.label}`;
        if (j.t > 2.5) { this.makeFast(l, j.anchor!, false); l.busy = false; c.job = null; this.events.push(`${l.def.label} belegt ✓`); }
        return;
      }
      return;
    }
    if (j.kind === 'belegen') {
      const l = this.lines[j.line];
      if (j.phase === 'anLand') {
        c.status = `kommt, um die ${l.def.label} anzunehmen`;
        if (this.walkLand(c, j.anchor.x, j.anchor.y, dt)) j.phase = 'warten';
        return;
      }
      if (j.phase === 'warten') { c.status = `nimmt die ${l.def.label} an`; return; }
      if (j.phase === 'gehen') {
        c.status = `bringt die ${l.def.label} zum ${j.anchor.kind === 'poller' ? 'Poller' : 'Steg'}`;
        if (this.walkLand(c, j.anchor.x, j.anchor.y, dt)) { j.phase = 'belegen'; j.t = 0; }
        return;
      }
      j.t += dt;
      c.status = `belegt die ${l.def.label}`;
      if (j.t > 2.5) { this.makeFast(l, j.anchor, false); l.busy = false; c.job = null; this.events.push(`${l.def.label} belegt ✓`); }
      return;
    }
    if (j.kind === 'los') {
      const l = this.lines[j.line];
      if (!l.att) { l.busy = false; c.job = null; return; }
      if (j.phase === 'gehen') {
        if (c.aboard) {
          c.status = `geht zur ${l.def.label}`;
          if (this.walkDeck(c, l.att.bx, l.side, dt)) { j.phase = 'loesen'; j.t = 0; }
        } else {
          c.status = `geht zum Festpunkt (${l.def.label})`;
          if (this.walkLand(c, l.att.ax, l.att.ay, dt)) { j.phase = 'loesen'; j.t = 0; }
        }
        return;
      }
      j.t += dt;
      c.status = c.aboard ? `holt die ${l.def.label} ein` : `wirft die ${l.def.label} los`;
      if (j.t > 2) { l.att = null; l.anchor = null; l.busy = false; c.job = null; this.events.push(`${l.def.label} los`); }
      return;
    }
    if (j.kind === 'anLand') {
      if (j.phase === 'gehen') {
        const ls = this.landSide();
        c.status = 'geht zur Landseite';
        if (this.walkDeck(c, ls.x, ls.side, dt)) j.phase = 'warten';
        return;
      }
      const chk = this.stepCheck(c.x, c.side);
      if (j.phase === 'warten') {
        c.status = chk.why || 'steigt über';
        if (chk.ok) { j.phase = 'steigen'; j.t = 0; }
        else if (chk.why.includes('bis zum Land')) {
          // vielleicht ist eine andere Stelle an Deck näher
          const ls = this.landSide();
          if (Math.abs(ls.x - c.x) > 0.5 || ls.side !== c.side) j.phase = 'gehen';
        }
        return;
      }
      j.t += dt;
      c.status = 'steigt über';
      if (j.t > 1.5) {
        if (!chk.ok && chk.why.includes('bis zum Land')) { j.phase = 'warten'; return; }
        this.goAshore(c, chk.land); c.job = null; this.events.push(`${c.name} ist an Land`);
      }
      return;
    }
    if (j.kind === 'anBord') {
      // nächste Stelle der Bordwand suchen
      let best = { x: 0, side: -1 as 1 | -1, d: Infinity, wx: 0, wy: 0 };
      for (const side of [1, -1] as const) for (let x = -0.4 * L; x <= 0.45 * L; x += 0.5) {
        const [wx, wy] = this.toWorld(x, side * this.halfBeamAt(x));
        const d = Math.hypot(wx - c.wx, wy - c.wy);
        if (d < best.d) best = { x, side, d, wx, wy };
      }
      if (j.phase === 'gehen' || j.phase === 'warten') {
        const n = this.nearestLand(best.wx, best.wy);
        const reached = this.walkLand(c, n.x, n.y, dt);
        const v = this.pointSpeed(best.x, best.side * this.halfBeamAt(best.x));
        if (!reached) { c.status = 'geht zum Boot'; return; }
        if (n.d > STEP_GAP) { c.status = `wartet an Land: Boot ${fmt(n.d)} m weg`; return; }
        if (v > STEP_SPEED) { c.status = `wartet an Land: Boot zu schnell (${fmt(v / KN)} kn)`; return; }
        j.phase = 'steigen'; j.t = 0;
        return;
      }
      j.t += dt;
      c.status = 'steigt an Bord';
      if (j.t > 1.5) {
        if (best.d > STEP_GAP + 0.6) { j.phase = 'warten'; return; }
        c.aboard = true; c.x = best.x; c.side = best.side; c.job = null;
        this.events.push(`${c.name} ist an Bord`);
      }
    }
  }
}

/** Abstand eines Punkts zu einem geschlossenen Polygon (0 innen) und nächster Randpunkt */
function polyDist(o: Obstacle, px: number, py: number): { d: number; x: number; y: number } {
  const pts = o.pts, n = pts.length;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  let best = { d: Infinity, x: px, y: py };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1)));
    const cx = ax + t * ex, cy = ay + t * ey;
    const d = Math.hypot(px - cx, py - cy);
    if (d < best.d) best = { d, x: cx, y: cy };
  }
  if (inside) best.d = 0;
  return best;
}

/** Aufgabe erfüllt, was die Leinen angeht? */
export function linesDone(m: Mooring, task: Task): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const group of task.needLines ?? []) {
    if (!group.some((id) => m.isFast(id))) missing.push(group.map((id) => m.lines[id].def.label).join(' oder '));
  }
  return { ok: missing.length === 0, missing };
}

function segCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number | null {
  // Schnittparameter t auf AB, falls AB die Strecke CD schneidet
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}
