import { KN, RUDDER_MAX as R } from '../physics/maneuver';
import { runTrial } from '../physics/trials';
import { linesDone } from './crew';
import { ENTRANCE_Y, MED_X, QUAY_Y, STEG_X, TURN_PILE, type LineId } from './harbor';
import type { LessonApi } from './lessons';

// Autopiloten für die Vorführungen: je Lektion einer. Sie fahren das Manöver so, wie es die
// Schritte der Lektion beschreiben – mit Gashebel, Ruder und Kommandos an die Crew – damit man
// zusehen und es danach selbst nachfahren kann. Aufgerufen in jedem Physikschritt.

export interface PilotOut { throttle: number; rudder: number; /** Bugstrahlruder −1 … 1, + = Bug nach Bb */ bow?: number; /** Rettungsring werfen */ ring?: boolean; /** Handlampe auf diesen Ort (m) */ lampe?: [number, number] }
/** step: aktueller Lektionsschritt, mem: Gedächtnis des Piloten, dt: Zeitschritt */
export type Pilot = (a: LessonApi, step: number, mem: Record<string, any>, dt: number) => PilotOut;

const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rad = (d: number) => (d * Math.PI) / 180;
/** ab diesem Drehkreis (m) gelten die weiten Fahrwege: Vindö 40 (22 m) ja, Folkeboot (20,8 m) und HR 352 (20,4 m) nein */
const WEIT = 21.5;
const STOP: PilotOut = { throttle: 0, rudder: 0 };

/** Boot mit großem Drehkreis (Langkieler, Schoner): braucht mehr Anlauf und weitere Bögen. Die Abstände in den Fahrwegen dafür sind
 *  mit scripts/hafen-lektionen.ts erprobt (Modell); auch mit 5 % Abweichung klappt es fast immer */
const weit = (a: LessonApi, mem: Record<string, any>) => (mem.turnD ??= runTrial(a.p, 'turn')) > WEIT;
/** kleiner Langkieler (Vindö 40): großer Drehkreis ohne Bugstrahlruder; eigene Werte für Anlauf, Aufstoppen und Gas, ebenso erprobt */
const klein = (a: LessonApi, mem: Record<string, any>) => weit(a, mem) && a.p.loa < 10;
/** Bugstrahlruder, wo eins an Bord ist: Kurs psi halten, wenn das Ruder ohne Fahrt nichts ausrichtet; unter 5° Abweichung bleibt es aus */
function bug(a: LessonApi, psi: number): number {
  const e = wrap(psi - a.sim.psi);
  return a.p.bowThrust > 0 && Math.abs(e) > rad(5) ? clamp(4 * e - 8 * a.sim.r, 1) : 0;
}

/** Wegpunktsteuerung voraus: Kurs auf (tx,ty), Fahrt vt (kn); psi erzwingt einen Kurs */
function goTo(a: LessonApi, tx: number, ty: number, vt: number, psi?: number, kick = false): PilotOut {
  const want = psi ?? Math.atan2(ty - a.sim.y, tx - a.sim.x);
  const err = wrap(want - a.sim.psi);
  let throttle = clamp(0.25 + 1.2 * (vt * KN - a.sim.u), 1);
  // Gasstoß bei hart gelegtem Ruder: Der Schraubenstrahl dreht das Boot auch bei wenig Fahrt
  if (kick && Math.abs(err) > 0.4) throttle = Math.max(throttle, 0.6);
  return { throttle, rudder: clamp(2.5 * err - 6 * a.sim.r, R) };
}
/** Linie durch (lx,ly) mit Richtung psi folgen: Zielpunkt etwa eine Bootslänge voraus auf der Linie (weiches Einschwenken) */
function follow(a: LessonApi, lx: number, ly: number, psi: number, vt: number, kick = true, look = 0): PilotOut {
  const c = Math.cos(psi), s = Math.sin(psi);
  const along = (a.sim.x - lx) * c + (a.sim.y - ly) * s + Math.max(7, a.p.loa * 0.8, look);
  return goTo(a, lx + c * along, ly + s * along, vt, undefined, kick);
}
const near = (a: LessonApi, x: number, y: number, d: number) => Math.hypot(a.sim.x - x, a.sim.y - y) < d;
/** Wegpunkte nacheinander abfahren; true, solange noch einer offen ist */
function route(a: LessonApi, mem: Record<string, any>, wps: [number, number, number][], out: { v?: PilotOut }) {
  mem.wp ??= 0;
  if (mem.wp >= wps.length) return false;
  const [x, y, v] = wps[mem.wp];
  // erreicht: nah dran – oder dicht vorbei und es wird wieder weiter (nicht um den Punkt kreisen)
  const d = Math.hypot(a.sim.x - x, a.sim.y - y);
  mem.dmin = Math.min(mem.dmin ?? Infinity, d);
  if (d < 4 || (mem.dmin < 10 && d > mem.dmin + 0.5)) { mem.wp++; mem.dmin = Infinity; }
  out.v = goTo(a, x, y, v);
  return true;
}
/** alle k Sekunden etwas tun (Kommandos wiederholen, falls die Crew noch nicht konnte) */
function every(mem: Record<string, any>, key: string, k: number, dt: number) {
  mem[key] = (mem[key] ?? 0) + dt;
  if (mem[key] < k) return false;
  mem[key] = 0;
  return true;
}

/**
 * Mooringboje mit großem Drehkreis (Langkieler, Schoner), Wind aus Nord: im Becken ausholen. Mit 3 kn greift das Ruder besser, der Bogen wird
 * ein Fünftel enger als mit 1,8 kn. Phasen: kurz nach Norden, hart Backbord herum, an der Südmole nach Osten, im Linksbogen unter die Boje.
 * Die Strecken sind Anteile des Drehkreises (durchprobiert: der letzte Bogen darf beim 0,68- bis 0,86-fachen beginnen).
 */
function weiterBogen(a: LessonApi, mem: Record<string, any>, bz: { x: number; y: number }, up: number): PilotOut | null {
  const m = a.mooring, s = a.sim, v = 3, gas = (kn: number) => clamp(0.25 + 1.2 * (kn * KN - s.u), 1);
  mem.bogen ??= 0;
  if (mem.bogen === 0) { if (s.y > -31) mem.bogen = 1; else return follow(a, s.x, 0, Math.PI / 2, v, false); }
  if (mem.bogen === 1) { if (Math.sin(s.psi) < 0 && Math.cos(s.psi) > 0.85) mem.bogen = 2; else return { throttle: gas(v), rudder: R }; }
  if (mem.bogen === 2) {
    if (s.x > bz.x - 0.78 * mem.turnD) mem.bogen = 3;
    else return follow(a, 0, bz.y - m.cleat(m.lines['vor-stb'])[0] - 6 - 0.57 * mem.turnD, 0, v, false, 16);
  }
  // Crew schon vor dem letzten Bogen nach vorn
  if (!mem.c) { mem.c = true; m.command('vor-stb', 'fest'); }
  if (mem.bogen === 3) {
    // Bogen, der genau auf der Windlinie unter der Boje endet; das Ruder folgt der Strecke, die noch bleibt
    const rest = wrap(up - s.psi), radius = Math.max(5, (bz.x - s.x) / Math.max(0.01, 1 - Math.cos(rest)));
    if (rest < Math.max(0.15, 4 * s.r)) mem.bogen = 4;
    else return { throttle: gas(rest < 0.6 ? 2.6 : v), rudder: clamp((R * 0.55 * mem.turnD) / radius + 4 * (s.u / radius - s.r), R) };
  }
  return null;
}

/** Verholen: so viele Meter (wie in der Lektion) */
const VERHOL_P = 4;

/**
 * Längsseits mit einer ersten Leine, die das Boot allein hält (Mittelleine, Bucht): schräg heran, Crew steigt
 * mittschiffs über, dann wenig Gas voraus und mit dem Ruder parallel halten; zum Schluss Vor- und Achterleine.
 */
function alongsidePilot(a: LessonApi, s: number, mem: Record<string, any>, dt: number, first: LineId): PilotOut {
  const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!;
  // kleinster Abstand des Rumpfs zur Kaikante
  const c = Math.cos(a.sim.psi), sn = Math.sin(a.sim.psi);
  const gap = Math.min(...a.p.outline.map(([bx, by]) => QUAY_Y - (a.sim.y + bx * sn + by * c)));
  if (s === 0) {
    if (!mem.c) { mem.c = true; m.command(first, 'fest'); }
    // gut 20° schräg auf den Platz zu; liegt der Bug am Kai, aufstoppen – die Crew steigt über
    const L = a.p.loa;
    // 1,4 m vorher: Wer später aufstoppt, dem drückt der ablandige Wind den Bug weg, bevor die Crew belegt hat (Avenir)
    const eng = klein(a, mem), aus = eng ? a.sim.u ** 2 / 0.32 - 0.9 : 0; // läuft lange aus: aufstoppen, bevor der Bug das Nachbarboot erreicht
    if (gap < 1.4 || a.sim.x + aus > z.x + 0.15 * L || mem.stop) {
      mem.stop = true;
      // steht das Boot noch zu weit weg (der Wind drückt es ab), mit wenig Gas nachschieben
      mem.still = Math.abs(a.sim.u) < 0.06 ? (mem.still ?? 0) + dt : 0;
      if (gap > 1.0 && mem.still > 3) return { throttle: 0.12, rudder: 0.3 * R };
      return { throttle: a.sim.u > 0.12 ? (eng ? -1 : -0.4) : 0, rudder: 0 };
    }
    // mit gut 1,5 kn: darunter greift das Ruder kaum, und der Wind nimmt den Bug mit
    return goTo(a, z.x - 0.1 * L, QUAY_Y, Math.min(1.4, 0.6 + 0.3 * gap));
  }
  // eindampfen (Kurs Ost, Kai an Backbord): Bug zum Kai → Ruder nach Stb (negativ), Bug weg → nach Bb.
  // Die Mittelleine verträgt kräftiges Gegenruder, die Bucht nur sanftes, sonst fällt der Bug ab.
  const l = m.lines[first];
  const k = first === 'bucht' ? 3 : 8;
  const rudder = clamp(-k * wrap(a.sim.psi) - 14 * a.sim.r, R);
  // kleiner Langkieler: erst sanft in die Leine, kommt das Heck dann nicht heran, langsam mehr Gas
  let gas = 0.5;
  if (klein(a, mem)) {
    mem.ein = (mem.ein ?? 0) + dt;
    if (Math.abs(wrap(a.sim.psi)) > rad(5) && Math.abs(a.sim.r) < rad(0.5)) mem.mehr = Math.min(0.4, (mem.mehr ?? 0) + dt / 20);
    gas = (mem.ein < 12 ? 0.2 : 0.5) + (mem.mehr ?? 0);
  }
  if (s === 1) { if (l.att && l.att.tension < 600 && gap > 0.35 && a.sim.u > -0.1) m.haul(first, -1, dt);
    // zieht die Leine das Boot zurück (Poller achterlicher als die Klampe), mehr Gas statt weiter dichtholen
    return { throttle: Math.min(0.9, gas + clamp(Math.max(0, -a.sim.u - 0.05) * 2, 0.4)), rudder, bow: bug(a, 0) };
  }
  if (every(mem, 'k', 2, dt)) for (const id of ['vor-bb', 'achter-bb'] as LineId[]) if (!m.isFast(id)) {
    // nach einer Weile den nächsten Poller nennen: Die übliche Wahl liegt bei langen Booten außer Wurfweite des Skippers
    mem.n = (mem.n ?? 0) + 1;
    const c = a.sim.x + m.cleat(m.lines[id])[0], pol = a.harbor.points.filter((p) => p.kind === 'poller' && p.y >= QUAY_Y).sort((p, q) => Math.abs(p.x - c) - Math.abs(q.x - c))[0];
    if (mem.n > 8 && pol) { if (m.lines[id].queued) m.cancel(id); m.command(id, 'fest', { anchor: pol }); } else m.command(id, 'fest');
  }
  return { throttle: m.isFast('vor-bb') && m.isFast('achter-bb') ? 0 : gas, rudder, bow: bug(a, 0) };
}

/** Schleuse: rechts an die Mauer, festmachen, aufwärts (vz = 1) dichtholen, abwärts (vz = -1) fieren, bei Grün hinaus */
function schleusenPilot(vz: 1 | -1): Pilot {
  return (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!, up = (vz * Math.PI) / 2;
    if (s === 1) {
      const rest = vz * (z.y - a.sim.y), x = rest > 26 ? vz * 0.4 : z.x - vz * 0.1;
      if (rest < 24 && !mem.l) { mem.l = true; m.command('vor-stb', 'fest', { slip: true }); m.command('achter-stb', 'fest', { slip: true }); }
      const o = follow(a, x, 0, up, Math.min(1.9, Math.max(0, 0.45 + rest * 0.09)), false, 9);
      if (rest < 0.6) return { throttle: clamp(-2.5 * a.sim.u, 0.5), rudder: 0, bow: bug(a, up) };
      return { ...o, bow: a.sim.u < 0.8 ? bug(a, up) : 0 };
    }
    if (s === 3) {
      m.crew.forEach((c, i) => { if (!c.aboard && !c.job) m.crewCommand(i); });
      for (const id of ['vor-stb', 'achter-stb'] as const) {
        const l = m.lines[id];
        if (!l.att) continue;
        if (vz > 0 ? l.att.tension < 150 : false) m.haul(id, -1, dt);
        // abwärts: fieren, sobald sie Zug bekommt, aber nicht so weit, dass das Boot vertreibt
        else if (vz < 0 && l.att.tension > 400) m.haul(id, 1, dt);
        else if (vz < 0 && l.att.tension < 30) m.haul(id, -1, dt);
      }
      return STOP;
    }
    if (s === 4) {
      if (!mem.los) { mem.los = true; m.command('achter-stb', 'los'); m.command('vor-stb', 'los'); }
      if (m.anyFast() || a.wet || !m.allAboard()) return STOP;
      return follow(a, vz * a.sim.y < 8 ? vz * Math.min(vz * a.sim.x, 1.5) : 0, 0, up, 1.8, false, 12);
    }
    return STOP;
  };
}

export const PILOTS: Record<string, Pilot> = {
  // Schleuse: rechts an die Mauer, festmachen, beim Füllen dichtholen, bei Grün hinaus
  schleuse: schleusenPilot(1),
  'schleuse-auf-strom': schleusenPilot(1),
  'schleuse-ab-strom': schleusenPilot(-1),
  'schleuse-ab-wenig': schleusenPilot(-1),
  radeffekt: (a, s, mem) =>
    s === 0 ? { throttle: -0.5, rudder: 0 }
      // nur so viel Fahrt achteraus wie nötig (ein Motorboot läuft rückwärts schnell, das Becken ist klein)
      : s === 1 ? { throttle: a.sim.u < -(weit(a, mem) ? 2.2 : 1.7) * KN ? -0.3 : -1, rudder: -0.6 * a.p.hand }
        : { throttle: a.sim.u > 0.08 ? -0.3 : Math.max(0, clamp(-a.sim.u * 3, 0.8)), rudder: 0 },

  aufstoppen: (a, _s, mem) => {
    const bowY = a.sim.y + Math.sin(a.sim.psi) * a.p.loa / 2;
    mem.stop4 ??= runTrial(a.p, 'stop');
    if (!mem.rev && bowY > -12.8 - mem.stop4 * Math.pow(a.sim.u / (4 * KN), 1.6)) mem.rev = true;
    if (mem.rev) return { throttle: a.sim.u > 0.15 ? -1 : clamp(-a.sim.u * 4, 1), rudder: 0 };
    return { throttle: 0.55, rudder: clamp(-2 * wrap(a.sim.psi - Math.PI / 2), R) };
  },

  teller: (a, _s, mem) => {
    mem.ph ??= 0;
    if (mem.ph === 0 && a.sim.u > 0.3) mem.ph = 1;
    if (mem.ph === 1 && a.sim.u < (a.boat.hull.doppelruder ? -0.3 : -0.15)) mem.ph = 0;
    return { throttle: mem.ph === 0 ? 1 : -1, rudder: -R * a.p.hand };
  },

  vorspring: (a, s, mem, dt) => {
    const m = a.mooring;
    if (s === 0) { m.command('vor-stb', 'los'); m.command('achter-stb', 'los'); return STOP; }
    if (s === 1) { m.command('achterspring', 'los'); return STOP; }
    // Gas langsam steigern, bis das Heck kommt (ein Langkiel braucht deutlich mehr als 30 %)
    if (s === 2) { if (a.wet) return STOP; mem.t2 = (mem.t2 ?? 0) + dt; return { throttle: Math.min(0.8, 0.35 + 0.02 * mem.t2), rudder: -R }; }
    if (m.isFast('vorspring')) { m.command('vorspring', 'los'); return STOP; }
    // erst einkuppeln, wenn die Leine an Bord ist
    return a.wet ? STOP : { throttle: -0.6, rudder: 0 };
  },

  achterspring: (a, s) => {
    const m = a.mooring;
    if (s === 0) { m.command('vor-stb', 'los'); m.command('achter-stb', 'los'); return STOP; }
    if (s === 1) { m.command('vorspring', 'los'); return STOP; }
    if (s === 2) return a.wet ? STOP : { throttle: -1, rudder: 0 };
    if (m.isFast('achterspring')) { m.command('achterspring', 'los'); return STOP; }
    return a.wet ? STOP : { throttle: 0.5, rudder: 0.2 };
  },

  ablandig: (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!;
    // Anlaufpunkt mit Abstand zum Heck des hinteren Nachbarn
    mem.wp ??= 0;
    // großer Drehkreis: weiter westlich nach Norden, früh eindrehen und schon gerade ausgerichtet auf den Platz zulaufen
    if (weit(a, mem) && mem.wp < 2) {
      const w = rad(32.8), D = 32.5, lx = z.x - 5.2, ly = QUAY_Y - 1, ax = lx - D * Math.cos(w), ay = ly - D * Math.sin(w);
      if (mem.wp === 0) { if (a.sim.y > ay - 0.96 * mem.turnD) mem.wp = 1; else return follow(a, ax - 0.04 * mem.turnD, 0, Math.PI / 2, 2.8, false); }
      // erst kurz vor dem Platz, sonst steigt die Crew unterwegs auf einen anderen Steg über
      if (!mem.cmd && Math.hypot(lx - a.sim.x, ly - a.sim.y) < 14) { mem.cmd = true; m.command('vorspring', 'fest'); }
      const d = Math.hypot(lx - a.sim.x, ly - a.sim.y);
      // kleiner Langkieler: mit Fahrt heran, sonst drückt der Wind den Bug weg, und erst kurz vor dem Platz voll aufstoppen
      if (s === 0 && klein(a, mem)) { const g = follow(a, lx, ly, w, 2.6, false); return a.sim.u ** 2 / 0.22 > d - 1.7 ? { ...g, throttle: -1 } : g; }
      if (s === 0) return follow(a, lx, ly, w, clamp(0.12 * d, 2.6), false);
      mem.wp = 2;
    }
    if (mem.wp === 0) { if (near(a, z.x - 18, QUAY_Y - 14, 8)) mem.wp = 1; return goTo(a, z.x - 18, QUAY_Y - 14, 2.5); }
    if (s === 0) {
      if (!mem.cmd) { mem.cmd = true; m.command('vorspring', 'fest'); }
      const d = Math.hypot(z.x - 2 - a.sim.x, QUAY_Y - 1 - a.sim.y);
      return goTo(a, z.x - 2, QUAY_Y - 1, Math.min(1.5, 0.1 * d));
    }
    // Mit Fahrt bis an den Kai (sonst greift das Ruder nicht), dort aufstoppen, damit die Crew übersteigen kann
    if (s === 1) {
      const c = Math.cos(a.sim.psi), sn = Math.sin(a.sim.psi);
      const gap = Math.min(...a.p.outline.map(([bx, by]) => QUAY_Y - (a.sim.y + bx * sn + by * c)));
      return goTo(a, a.sim.x + 6, QUAY_Y + 1, gap > 1 ? 0.8 : 0.3);
    }
    // langsam einkuppeln, damit der Bug sanft in den Fender drückt; kommt das Heck nicht, Gas weiter steigern (Langkiel)
    if (s === 2) { mem.ramp = Math.min(3, (mem.ramp ?? 0) + ((mem.ramp ?? 0) < 1 ? dt / 4 : dt / 15)); return { throttle: 0.1 + 0.3 * mem.ramp, rudder: -R }; }
    if (every(mem, 'k', 2, dt)) for (const id of ['vor-bb', 'achter-bb'] as const) if (!m.isFast(id)) m.command(id, 'fest');
    return { throttle: m.isFast('vor-bb') && m.isFast('achter-bb') ? 0 : 0.4, rudder: clamp(-R + 4 * wrap(-a.sim.psi) * R, R) };
  },

  'box-seitenwind': (a, _s, mem) => {
    const m = a.mooring, z = a.harbor.tasks.box.zone!, pileX = a.harbor.piles[0].x;
    const o: { v?: PilotOut } = {};
    // durchs Westbecken im weiten Bogen nach Norden, dann auf der Linie der Box nach Osten
    // Vindö 50, Schoner: Für einen Bogen ist das Westbecken zu schmal. Schräg hinüber, südlich der Box fast auf dem Teller drehen (der Wind
    // aus Süd versetzt dabei nach Norden) und gerade anlaufen
    if (weit(a, mem) && !mem.gedreht) {
      if (a.sim.x < -49) mem.teller = true;
      if (!mem.teller) return goTo(a, -57, z.y - 5.4, 2.4);
      if (Math.abs(wrap(a.sim.psi)) > 0.4) return PILOTS.teller(a, 0, mem, 0);
      mem.gedreht = true;
    }
    // großer Drehkreis (Langkiel): weiter südlich und früher abbiegen, sonst schießt der Bogen über die Gasse hinaus
    const early = Math.max(0, 0.5 * mem.turnD - 9);
    if (!mem.gedreht && route(a, mem, [[-12, -10 - early, 2.5], [-38 + early, -6 - early / 2, 2.5 - early / 20], [-50, -1 - early, 2], [-53, 6 - early, 1.8]], o)) return o.v!;
    // träge Boote (großer Drehkreis) weicher einschwenken, sonst pendeln sie über die Linie
    if (a.sim.x < pileX - 9) return follow(a, pileX - 10, z.y - (klein(a, mem) ? 2 : 1.4), 0, mem.gedreht ? 1.4 : 1.5, true, mem.gedreht ? 14 : 0.6 * mem.turnD);
    if (!mem.c) { mem.c = true; m.command('achter-stb', 'fest'); m.command('achter-bb', 'fest'); }
    const gap = STEG_X - (a.sim.x + Math.cos(a.sim.psi) * a.p.loa / 2);
    if (gap < 2.5 && !mem.v) { mem.v = true; m.command('vor-stb', 'fest'); }
    if (m.isFast('vor-stb') || m.isFast('vor-bb')) { m.belay('achter-stb'); m.belay('achter-bb'); return STOP; }
    // Luv (Süd) vorhalten: Ziel etwas nach Luv versetzt
    // zwischen den Dalben langsam, Bug gegen den Wind (Süd) vorhalten
    const g = goTo(a, STEG_X + 4, z.y - 0.9 + 1.5 * (z.y - a.sim.y), gap < 3 ? 0.4 : 0.8);
    if (gap < 3 && a.sim.u > 0.3) g.throttle = -0.5;
    return g;
  },

  // wie „Box mit Seitenwind“, aber der Wind kommt vom Ausleger: am Bügel aufstoppen, Mittelleine, eindampfen, dann über den Bug
  'box-ausleger': (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.box.zone!, spitze = a.harbor.ausleger![0].bis[0], S = a.sim;
    if (s === 0) return STOP;
    if (s === 1) {
      const linie = z.y + 0.45, luv = linie + clamp(1.6 * (linie - S.y), 2.5); // der Wind drückt vom Ausleger weg: vorhalten
      if (!mem.c) { mem.c = true; m.command('mittel-bb', 'fest'); }
      const rest = spitze + 0.6 - S.x; // Mitte neben den Bügel
      const g = follow(a, spitze, luv, 0, clamp(0.3 + 0.09 * Math.max(0, rest), 1.6), rest > 14, rest > 12 ? 9 : 2);
      if (rest < 0.5) return { throttle: clamp(-3 * S.u, 0.6), rudder: 0, bow: bug(a, 0) };
      // die letzten Meter kräftig aufstoppen: neben dem Bügel nur noch 0,5 kn
      if (rest < 7) g.throttle = clamp(4 * ((0.4 + 0.13 * rest) * KN - S.u) + 0.05, 0.9);
      return { ...g, bow: bug(a, 0) };
    }
    const l = m.lines['mittel-bb'], rudder = clamp(-8 * wrap(S.psi) - 14 * S.r, R);
    if (l.att && l.att.tension < 600 && s === 2) m.haul('mittel-bb', -1, dt);
    // Bug noch zu weit vom Hauptsteg zum Übersteigen: die Mittelleine fieren, das Boot läuft langsam nach vorn
    if (s === 3 && l.att && !m.isFast('vor-bb') && !m.isFast('vor-stb') && STEG_X - S.x - a.p.loa / 2 > 0.7 && S.u < 0.25) m.haul('mittel-bb', 1, dt);
    if (s === 3 && every(mem, 'k', 2, dt)) for (const id of ['vor-bb', 'vor-stb'] as LineId[]) if (!m.isFast(id)) m.command(id, 'fest');
    return { throttle: m.isFast('vor-bb') && m.isFast('vor-stb') ? 0 : 0.3, rudder, bow: bug(a, 0) };
  },

  'box-rueckwaerts': (a, _s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.box.zone!;
    if (!mem.c) { mem.c = true; m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest'); }
    // Langkieler: erst voraus Raum holen und den Bug vorhalten – der Radeffekt dreht beim Anfahren achteraus zurück
    // nicht mit 16 m (Swede 55): Vor ihr liegt die Kaimauer, und mit Saildrive braucht sie keinen Vorhalt
    if (weit(a, mem) && !mem.vor && a.p.loa < 14) {
      mem.x0 ??= a.sim.x;
      if (a.sim.x < mem.x0 - (klein(a, mem) ? 4.2 : 4.7)) mem.vor = true;
      else return { throttle: 0.52, rudder: clamp(3 * wrap(Math.PI + rad(klein(a, mem) ? 24 : 22.3) * a.p.hand - a.sim.psi) - 6 * a.sim.r, R) };
    }
    const gap = STEG_X - (a.sim.x - Math.cos(a.sim.psi) * a.p.loa / 2);
    const e = wrap(Math.PI - clamp((mem.turnD > WEIT ? 0.07 : 0.12) * (a.sim.y - z.y), 0.5) - a.sim.psi);
    const rud = a.sim.u < -0.3 ? clamp(-3 * e + 6 * a.sim.r, R) : 0;
    // flott anfahren: Unter 1 kn steuert das Boot rückwärts kaum
    const vt = mem.turnD > WEIT && gap > 1.5 ? clamp(0.28 + 0.12 * gap, 1.6) : gap > 4 ? clamp(0.7 + 0.15 * gap, 2) : gap > 1.5 ? 0.6 : 0;
    let thr = clamp(-0.3 + 1.2 * (-vt * KN - a.sim.u), 1);
    if (gap < 1.5) {
      thr = a.sim.u < -0.25 ? 0.6 : -0.12;
      if (every(mem, 'k', 2, dt) && !m.isFast('achter-bb')) m.command('achter-bb', 'fest');
      if (m.isFast('vor-bb') && m.isFast('vor-stb')) { m.belay('vor-bb'); m.belay('vor-stb'); }
      if (m.isFast('achter-bb')) thr = 0;
    }
    return { throttle: thr, rudder: rud };
  },

  boje: (a, _s, mem) => {
    const m = a.mooring, bz = a.harbor.buoys.find((x) => x.free)!;
    // Anlauf gegen den Wind: erst 25 m in Lee der Boje, dann auf der Windlinie genau auf sie zu
    const up = mem.windFrom as number, ux = Math.cos(up), uy = Math.sin(up);
    // Anlaufpunkt schräg in Lee (auf der Seite, von der man kommt), von dort im Bogen auf die Windlinie
    if (mem.side == null) { const nx = -uy, ny = ux; mem.side = (a.sim.x - bz.x) * nx + (a.sim.y - bz.y) * ny > 0 ? 1 : -1; }
    // Abstände nach dem Drehkreis: ein Langkiel braucht für den Bogen auf die Windlinie viel mehr Raum
    mem.turnD ??= runTrial(a.p, 'turn');
    const back = Math.max(16, 0.75 * mem.turnD), lat = Math.max(12, 0.6 * mem.turnD);
    const ax = bz.x - ux * back - uy * lat * mem.side, ay = bz.y - uy * back + ux * lat * mem.side;
    // Fehlanlauf: erst rückwärts von der Boje frei, dann neue Runde (nicht über die Boje hinweg wenden)
    if (mem.back) {
      const [cx, cy] = m.toWorld(...m.cleat(m.lines['vor-stb']));
      if (Math.hypot(bz.x - cx, bz.y - cy) > 10) mem.back = false;
      else return { throttle: a.sim.u > -0.6 ? -0.6 : 0, rudder: 0 };
    }
    // Anlaufpunkt: erreicht, wenn nah dran oder vorbei (nicht um den Punkt kreisen).
    // Großer Drehkreis (Langkiel): im Becken ausholen – Linkskehre nach Süden, mit Abstand zur Südmauer
    // nach Osten und im Linksbogen auf die Windlinie unter der Boje (Wind aus Nord wie in der Lektion).
    const o: { v?: PilotOut } = {};
    const weit = mem.turnD > WEIT && Math.abs(wrap(up - Math.PI / 2)) < 0.3;
    if (weit) { const w = weiterBogen(a, mem, bz, up); if (w) return w; }
    const R = Math.min(0.6 * mem.turnD, 18); // Bogenradius mit Zuschlag (der Wind versetzt im Bogen), begrenzt durch das Becken
    const wps: [number, number, number][] = mem.turnD > 15 && Math.abs(wrap(up - Math.PI / 2)) < 0.3
      ? [[Math.max(-2 * R, -46), -40, 2], [bz.x - R, ENTRANCE_Y + 7, 1.8], [bz.x, ENTRANCE_Y + 7 + R, 1.5]]
      : [[ax, ay, 2.5]];
    if (!weit && route(a, mem, wps, o)) return o.v!;
    if (!mem.c) { mem.c = true; m.command('vor-stb', 'fest'); }
    if (m.isFast('vor-stb')) return STOP;
    // von der Bugklampe aus gemessen, dort steht die Crew mit dem Haken (beim Schoner weit hinter dem Klüverbaum)
    const [bowX, bowY] = m.toWorld(...m.cleat(m.lines['vor-stb']));
    const d = (bz.x - bowX) * ux + (bz.y - bowY) * uy; // Abstand Klampe–Boje entlang der Windlinie
    // Fehlanlauf: nah an der Boje, aber quer zum Wind oder seitlich daneben – neue Runde
    const off = Math.abs(-(bz.x - bowX) * uy + (bz.y - bowY) * ux);
    if (d < 6 && off < 10 && (Math.abs(wrap(up - a.sim.psi)) > 0.6 || off > 3 || d < -1)) { mem.wp = 0; mem.bogen = 0; mem.dmin = Infinity; mem.c = false; mem.back = true; m.command('vor-stb', 'los'); return STOP; }
    const g = follow(a, bz.x, bz.y, up, Math.min(1.5, 0.15 * Math.max(0, d - 0.5)), d > 5);
    // ein schweres Boot läuft lange aus: so früh aufstoppen, dass es vor der Boje steht (Bremsung 0,1 m/s², Richtwert)
    if (weit ? a.sim.u > 0.15 && a.sim.u ** 2 / 0.2 > d - 0.8 : d < 4 && a.sim.u > 0.3) g.throttle = weit ? -0.7 : -0.6;
    return g;
  },

  paeckchen: (a, _s, mem, dt) => {
    const m = a.mooring, t = a.harbor.tasks.paeckchen, z = t.zone!;
    const o: { v?: PilotOut } = {};
    // durchs Becken westlich der Boxen nach Norden, dann auf der Päckchenlinie einschwenken
    if (route(a, mem, weit(a, mem) ? [[-26, -10, 2.8], ...[klein(a, mem) ? [-42, 6.5, 2.7] : [-41.5, 4, 2.7]] as [number, number, number][]] : [[-28, -10, 2.5], [-38, -2, 2.2], [-40, z.y - 18, 1.8]], o)) return o.v!;
    if (!mem.c) { mem.c = true; m.command('achter-stb', 'fest'); m.command('vor-stb', 'fest'); }
    if (linesDone(m, t).ok) return STOP;
    const d = a.sim.x - z.x;
    // Vor- und Achterleine fest: auskuppeln, die Leinen halten das Boot am Nachbarn
    const held = (m.isFast('vor-stb') || m.isFast('vor-bb')) && (m.isFast('achter-stb') || m.isFast('achter-bb'));
    const g = follow(a, z.x, z.y + 0.15, z.psi, d > 8 ? (mem.turnD > WEIT && !klein(a, mem) ? 1.65 : 1.5) : 0.18 * Math.max(0, d), d > 5);
    if (d < 2 && a.sim.u > 0.2) g.throttle = -0.5;
    if (every(mem, 'k', 3, dt)) for (const id of ['vor-stb', 'achter-stb', 'vorspring'] as const) {
      if (!m.isFast(id) && (id !== 'vorspring' || Math.abs(d) < 3)) m.command(id, 'fest');
    }
    return held ? STOP : g;
  },

  'eindampfen-fehler': (a, s, mem, dt) => {
    const m = a.mooring;
    if (s === 0) { m.command('vor-stb', 'los'); m.command('achter-stb', 'los'); if (!m.isFast('vor-stb') && !m.isFast('achter-stb')) m.command('achterspring', 'los'); return STOP; }
    if (s === 1) return a.wet ? STOP : { throttle: 0.35, rudder: R };
    if (s === 2) { if (a.wet) return STOP; mem.t2 = (mem.t2 ?? 0) + dt; return { throttle: Math.min(0.8, 0.35 + 0.02 * mem.t2), rudder: -R }; }
    if (m.isFast('vorspring')) { m.command('vorspring', 'los'); return STOP; }
    return a.wet ? STOP : { throttle: -0.6, rudder: 0 };
  },

  'box-raus': (a, s, mem, dt) => {
    const m = a.mooring;
    // rückwärts gerade aus der Box (Kurs Ost halten), achteraus steuert das Ruder andersherum
    const back = (thr: number) => ({ throttle: thr, rudder: a.sim.u < -0.2 ? clamp(3 * wrap(a.sim.psi) + 6 * a.sim.r, R) : 0 });
    if (s === 0) { m.command('vor-bb', 'los'); m.command('achter-bb', 'los'); return STOP; }
    if (s === 1) { if (m.isFast('achter-stb')) m.haul('achter-stb', 1, dt); return back(a.wet ? 0 : -0.35); }
    if (m.isFast('achter-stb') && !mem.l) { mem.l = true; m.command('achter-stb', 'los'); }
    return back(a.wet || m.isFast('achter-stb') ? (a.sim.u < -0.2 ? 0.3 : 0) : -0.4);
  },

  klarmachen: (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!;
    if (s < 2) return STOP;
    if (every(mem, 'k', 2, dt)) for (const id of ['vor-bb', 'achter-bb'] as LineId[]) if (!m.isFast(id)) m.command(id, 'fest');
    if (m.isFast('vor-bb') && m.isFast('achter-bb')) return STOP;
    // parallel zum Kai auf Höhe der Lücke aufstoppen, den Rest macht der Wind
    if (a.sim.x > z.x - 1 || mem.stop) { mem.stop = true; return { throttle: a.sim.u > 0.1 ? -0.4 : 0, rudder: clamp(-2.5 * wrap(a.sim.psi) - 6 * a.sim.r, R) }; }
    return follow(a, z.x, a.sim.y, 0, Math.min(1.5, 0.15 * (z.x - a.sim.x) + 0.3), false);
  },

  'muring-ab': (a, s) => {
    const m = a.mooring;
    if (s === 0) { m.command('muring', 'los'); return STOP; }
    if (s === 1) { m.command('achter-bb', 'los'); m.command('achter-stb', 'los'); return STOP; }
    if (a.wet) return STOP;
    return goTo(a, MED_X, QUAY_Y - 40, 1.5);
  },

  mittelklampe: (a, s, mem, dt) => alongsidePilot(a, s, mem, dt, 'mittel-bb'),
  kraeftedreieck: (a, s, mem, dt) => alongsidePilot(a, s, mem, dt, 'bucht'),

  'slip-ablegen': (a, s) => {
    const m = a.mooring;
    if (s === 0) { m.command('vorspring', 'los'); m.command('achterspring', 'los'); return STOP; }
    if (s === 1) { if (!m.lines.vorspring.wet && !m.lines.achterspring.wet) { m.command('vor-stb', 'los'); m.command('achter-stb', 'los'); } return STOP; }
    if (s === 2 || a.wet) return STOP;
    // Kurs West, Kai an Steuerbord: voraus und mit etwas Ruder nach Backbord vom Kai weg
    return goTo(a, a.sim.x - 20, QUAY_Y - 14, 1.5);
  },

  verholen: (a, s, mem, dt) => {
    const m = a.mooring, L = a.p.loa;
    const poller = (x: number) => a.harbor.points.filter((p) => p.kind === 'poller').reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b));
    if (s === 0) { if (!mem.c) { mem.c = true; m.crewCommand(0); } return STOP; }
    if (s === 1) { if (!m.lines['vor-bb'].busy && every(mem, 'k', 2, dt)) {
      // der nächste Poller, der weit genug vorn steht – sonst reicht die Leine nicht für die ganze Strecke
      const vorn = a.harbor.points.filter((p) => p.kind === 'poller' && p.x > a.sim.x + L / 2 + VERHOL_P - 0.5).sort((p, q) => p.x - q.x)[0];
      m.shift('vor-bb', vorn ?? poller(a.sim.x + L / 2 + VERHOL_P + 1));
    } return STOP; }
    if (s === 2) {
      m.haul('vor-bb', -1, dt);
      if ((m.lines['achter-bb'].att?.tension ?? 0) > 80) m.haul('achter-bb', 1, dt);
      return STOP;
    }
    if (!mem.d) { mem.d = true; m.shift('achter-bb', poller(a.sim.x - L / 2)); }
    if (!m.lines['achter-bb'].busy) { m.haul('achter-bb', -1, dt); m.haul('vor-bb', -1, dt); }
    return STOP;
  },

  'einfahrt-seegang': (a, s) => {
    // auf die Mittellinie einschwenken, dann Kurs halten: früh stützen (Drehrate), sachte zur Mitte zurück
    if (s === 0 && Math.abs(a.sim.x) > 5) return follow(a, 0, 0, Math.PI / 2, 5, false, 25);
    const err = wrap(Math.PI / 2 - a.sim.psi);
    const rudder = clamp(1.8 * (err + clamp(0.03 * a.sim.x, 0.25)) - 2.5 * a.sim.r, R);
    if (s < 2) return { throttle: Math.max(0, clamp(0.5 + 0.9 * (5.2 * KN - a.sim.u), 1)), rudder };
    return { throttle: a.sim.u > 0.5 * KN ? -0.5 : 0, rudder: a.sim.u > KN ? rudder : 0 };
  },

  'einlaufen-nacht': (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!;
    if (s === 0 || s === 2 || s === 4) return STOP;
    if (s === 1) return follow(a, 0, 0, Math.PI / 2, 2.8, false, 15);
    if (s === 3) {
      // langsam weiter nach Norden, bis die Lampe hinreicht; sie schwenkt vom Bug aus zum Dalben
      mem.t = (mem.t ?? 0) + dt;
      const k = Math.min(1, mem.t / 4), vorX = a.sim.x, vorY = a.sim.y + 35;
      return { ...follow(a, 0, 0, Math.PI / 2, 1.2, false), lampe: [vorX + (TURN_PILE.x - vorX) * k, vorY + (TURN_PILE.y - vorY) * k] };
    }
    const licht: { lampe: [number, number] } = { lampe: [z.x, QUAY_Y + 0.3] };
    if (s === 5) {
      // früh auf eine schräge Linie (30°) zur Lücke einschwenken, so bleibt Abstand zum hinteren Nachbarn; in der Lücke gerade legen
      const schraeg = rad(30), d = z.x - a.sim.x, L = a.p.loa;
      if (!mem.linie && a.sim.y < z.y - 0.58 * (z.x - 2) - 1.8 * L) return { ...follow(a, 0, 0, Math.PI / 2, 1.8, false), ...licht };
      mem.linie = true;
      if (every(mem, 'k', 2, dt) && d < 2 * L) for (const id of ['vor-bb', 'achter-bb'] as LineId[]) if (!m.isFast(id)) m.command(id, 'fest');
      const halt = { throttle: a.sim.u > 0.1 ? -0.4 : 0, rudder: clamp(-2.5 * wrap(a.sim.psi) - 6 * a.sim.r, R), ...licht };
      // Bremsweg: die Strecke wächst mit der Fahrt
      if (d < 0.3 + 4 * a.sim.u || mem.stop) { mem.stop = true; return halt; }
      if (d < 0.6 * L) return { ...goTo(a, 0, 0, Math.min(0.9, 0.15 * d + 0.2), 0), ...licht };
      return { ...follow(a, z.x, z.y - 0.9, schraeg, Math.min(1.6, 0.08 * d + 0.35), true, 10), ...licht };
    }
    return { ...STOP, ...licht };
  },

  'wenden-dalben': (a, s, mem) => {
    const m = a.mooring;
    const pile = a.harbor.points.find((p) => p.kind === 'dalbe' && Math.hypot(p.x - TURN_PILE.x, p.y - TURN_PILE.y) < 0.1)!;
    const l = m.lines['vor-bb'];
    if (s === 0) {
      if (!mem.c) { mem.c = true; m.command('vor-bb', 'fest', { anchor: pile }); }
      // die Leine läuft aus: belegen, sobald gut drei Meter draußen sind
      if (l.att && l.running && l.att.length > 3.2) m.belay('vor-bb');
      if (l.att) return { throttle: 0, rudder: 0 };
      // auf einer Linie dicht am Dalben vorbei (er liegt an Backbord)
      return follow(a, TURN_PILE.x + a.p.beam / 2 + 0.9, TURN_PILE.y, Math.PI / 2, 0.6, false);
    }
    if (s === 1) return { throttle: 0.3, rudder: R };
    if (l.att && !mem.los) { mem.los = true; m.command('vor-bb', 'los'); }
    if (l.att || a.wet) return STOP;
    return { throttle: 0.4, rudder: clamp(-2 * a.sim.r, R) };
  },

  liegeplatz: (a, s, mem, dt) => (s === 0 ? STOP : PILOTS['box-seitenwind'](a, s - 1, mem, dt)),
  manoeverplan: (a, s, mem, dt) => (s < 3 ? STOP : PILOTS.ablandig(a, s - 3, mem, dt)),

  'leinen-reihenfolge': (a, s, mem, dt) => {
    const m = a.mooring, z = a.harbor.tasks.laengsseits.zone!;
    if (s === 0) return STOP;
    if (!mem.c) { mem.c = true; m.command('vor-bb', 'fest'); }
    if (!m.isFast('vor-bb')) {
      // gegen den Strom auf den Liegeplatz zu: über Grund langsam, das Ziel etwas am Kai
      const d = z.x - a.sim.x;
      return goTo(a, z.x + 4, z.y + 0.4, clamp(0.12 * d, 0.6) + 0.05, undefined, false);
    }
    if (every(mem, 'k', 2, dt) && !m.isFast('achter-bb')) m.command('achter-bb', 'fest');
    if (m.isFast('achter-bb')) return STOP;
    return { throttle: 0.15, rudder: clamp(-2.5 * wrap(a.sim.psi) - 6 * a.sim.r + 0.4, R) };
  },

  ankern: (a, s, mem, dt) => {
    const m = a.mooring, z = { x: 0, y: -135 };
    const bowY = a.sim.y + Math.sin(a.sim.psi) * a.p.loa / 2;
    if (s === 0) {
      if (bowY > z.y - 6 || mem.stop) { mem.stop = true; return { throttle: a.sim.u > 0.1 ? -0.6 : 0, rudder: 0 }; }
      return goTo(a, z.x, z.y, Math.min(2, 0.1 * (z.y - bowY) + 0.6), Math.PI / 2);
    }
    // achteraus vom Anker weg: Bug zeigt zum Anker (Ruder wirkt erst mit Fahrt achteraus, Pinne andersherum)
    const l = m.lines.anker;
    const toAnchor = l.att ? Math.atan2(l.att.ay - a.sim.y, l.att.ax - a.sim.x) : Math.PI / 2;
    const e = wrap(toAnchor - a.sim.psi);
    const rudder = a.sim.u < -0.2 ? clamp(-3 * e + 6 * a.sim.r, R) : 0;
    if (s === 1) {
      if (!mem.c) { mem.c = true; m.command('anker', 'fest'); }
      if (l.att && l.running && l.att.length >= 20) m.belay('anker');
      return { throttle: -0.4, rudder };
    }
    // Anker einfahren: Gas langsam steigern, eine kleine Maschine braucht mehr
    if (s === 2) { mem.zug = Math.min(0.9, (mem.zug ?? 0.45) + 0.02 * dt); return { throttle: -mem.zug, rudder }; }
    return STOP;
  },

  muring: (a, s, mem, dt) => {
    const m = a.mooring, L = a.p.loa;
    // Heckabstand zur Pier, gemessen am Spiegel
    const gap = QUAY_Y - (a.sim.y - Math.sin(a.sim.psi) * L / 2);
    const want = -Math.PI / 2 + clamp(0.15 * (a.sim.x - MED_X), 0.4);
    const e = wrap(want - a.sim.psi);
    const rud = a.sim.u < -0.25 ? clamp(-3 * e + 6 * a.sim.r, R) : 0;
    if (s === 0) {
      // Langkieler: erst etwas voraus und den Bug vorhalten, dann dreht der Radeffekt das Boot gerade
      if (weit(a, mem) && !mem.vor) {
        mem.y0 ??= a.sim.y;
        if (a.sim.y < mem.y0 - (klein(a, mem) ? 2.6 : 2.6)) mem.vor = true;
        else return { throttle: 0.45, rudder: clamp(3 * wrap(-Math.PI / 2 + rad(klein(a, mem) ? 25 : 14.5) * a.p.hand - a.sim.psi) - 6 * a.sim.r, R) };
      }
      const vt = gap > (mem.turnD > WEIT ? 9.9 : 5) ? (klein(a, mem) ? 1.6 : 1.2) : gap > 2 ? 0.7 : 0;
      let thr = clamp(-0.3 + 1.2 * (-vt * KN - a.sim.u), 1);
      // kurz vor der Pier mit Gas voraus aufstoppen; das Ruder steht dabei im Schraubenstrahl (wirkt wie voraus)
      if (gap < 2) return { throttle: a.sim.u < -0.12 ? 0.5 : -0.05, rudder: a.sim.u < -0.12 ? clamp(3 * e - 6 * a.sim.r, R) : rud };
      return { throttle: thr, rudder: rud };
    }
    if (s === 1) {
      if (every(mem, 'k', 2, dt)) for (const id of ['achter-bb', 'achter-stb'] as LineId[]) if (!m.isFast(id)) m.command(id, 'fest');
      // Bug mit dem Bugstrahlruder halten; treibt das Boot von der Pier weg, sacht zurück
      const weg = (a.p.bowThrust > 0 || mem.turnD > WEIT) && gap > 1 && a.sim.u > -0.1;
      return { throttle: weg ? (klein(a, mem) ? -0.45 : -0.2) : a.sim.u < -0.05 ? 0.2 : 0, rudder: 0, bow: bug(a, -Math.PI / 2) };
    }
    if (s === 2) {
      if (!m.isFast('muring') && every(mem, 'm', 2, dt)) m.command('muring', 'fest');
      if (m.isFast('muring')) m.haul('muring', -1, dt);
      return STOP;
    }
    if (gap < 0.5) { m.haul('muring', -1, dt); m.haul('achter-bb', 1, dt); m.haul('achter-stb', 1, dt); }
    return STOP;
  },

  gegenverkehr: (a) => {
    const t = a.traffic, lane = -48;
    // früh und deutlich nach Steuerbord (Osten), langsamer; nach der Begegnung zurück zur Mitte
    if (t && !t.passed) {
      const near = Math.hypot(t.x - a.sim.x, t.y - a.sim.y) < 70;
      return goTo(a, lane + (near ? 4.5 : 0), a.sim.y + 18, near ? 1.5 : 2.2);
    }
    return goTo(a, lane, a.sim.y + 18, 2);
  },

  // Mensch über Bord unter Motor: Ring werfen, Heck weg von der Person, Bogen in Lee von ihr,
  // gegen den Wind auf sie zu, so dass sie an der Bordwand entlang bis zur Mitte kommt, auskuppeln
  'mob-motor': (a, _s, mem, dt) => {
    const m = a.mob;
    if (!m?.inWater) return { throttle: 0.6, rudder: 0 };
    if (m.ring === 'none') { mem.t0 = (mem.t0 ?? 0) + dt; return { throttle: 0.4, rudder: m.fell * R, ring: mem.t0 > 1 }; }
    mem.tt = (mem.tt ?? 0) + dt;
    if (mem.tt < 4) return { throttle: 0.4, rudder: m.fell * R };
    const up = mem.windFrom as number, ux = Math.cos(up), uy = Math.sin(up);
    const L = a.p.loa, off = a.p.beam / 2 + 0.6;
    // Ziel: Person an Backbord – Anlauflinie gegen den Wind, um off nach Stb versetzt
    const lx = m.x + uy * off, ly = m.y - ux * off;
    const along = (lx - a.sim.x) * ux + (ly - a.sim.y) * uy; // Abstand bis querab entlang der Windlinie
    // vorbeigelaufen oder kurz vor ihr seitlich weit daneben: neuer Anlauf
    const side = -(lx - a.sim.x) * uy + (ly - a.sim.y) * ux;
    if (mem.lined && (along < -L || (along < L && Math.abs(side) > 4))) mem.lined = false;
    if (!mem.lined) {
      // Anlaufpunkt weit in Lee und seitlich versetzt: Die Kehre auf die Anlauflinie braucht Platz (Drehkreis)
      const wx = lx - ux * 7 * L + uy * 2.5 * L, wy = ly - uy * 7 * L - ux * 2.5 * L;
      if (Math.hypot(a.sim.x - wx, a.sim.y - wy) < 1.5 * L) mem.lined = true;
      else return goTo(a, wx, wy, 4, undefined, true);
    }
    const g = follow(a, lx, ly, up, Math.min(2.5, 0.12 * Math.max(0, along - 0.3 * L)), along > 2 * L, Math.abs(side) > 3 ? 2.5 * L : 0);
    if (along < 0.6 * L) g.throttle = a.sog > 0.25 * KN && m.propDist > 4 ? -0.5 : 0;
    if (m.propDist < 4) g.throttle = 0;
    return g;
  },

};
