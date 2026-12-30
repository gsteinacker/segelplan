// Leinen im Anlauf: Das Boot fährt auf den Liegeplatz zu, Vor- und Achterleinen sind schon befohlen. Wo macht die Crew fest, und wo gehört die Leine hin?
// Läuft über alle Häfen und Lagen: längsseits in der Lücke, Box vorwärts und rückwärts, quer vor den Dalben, Päckchen, Traube.
// npx tsx scripts/test-leinen.ts [hafen,…] [--alles] [--boot=hr352,…]
import { buildHarbor, type Harbor, type LineId, type ShorePoint, type Task, type TaskId } from '../src/hafen/harbor';
import { buildPlanHarbor } from '../src/hafen/planHarbor';
import { ladeAllePlaene, PLANS } from '../src/hafen/plans';
import { Mooring } from '../src/hafen/crew';
import { findBoat, HARBOR_BOATS } from '../src/model/boats';
import { punktIn } from '../src/model/umriss';
import { buildManeuverParams, initialState, step } from '../src/physics/maneuver';

type P = [number, number];
const arg = process.argv.slice(2), nur = arg.find((a) => !a.startsWith('--'))?.split(','), alles = arg.includes('--alles');
const boote = (arg.find((a) => a.startsWith('--boot='))?.slice(7) ?? 'hr352').split(',');
await ladeAllePlaene();
const DT = 0.2, grad = Math.PI / 180;
const zahl = new Map<string, [gut: number, alle: number]>(), fehler: string[] = [];

/** Lage relativ zum fertig liegenden Boot: a voraus, q nach Backbord */
const rel = (z: { x: number; y: number }, psi: number, p: { x: number; y: number }): P => { const c = Math.cos(psi), s = Math.sin(psi), x = p.x - z.x, y = p.y - z.y; return [x * c + y * s, -x * s + y * c]; };

/** Nur die Umgebung des Platzes: Küstenlinien haben Hunderte Ecken, die Crew braucht 100 m */
function umgebung(h: Harbor, z: { x: number; y: number }, r = 100): Harbor {
  const schneide = (pts: P[]) => { // Umriss auf ein Quadrat beschneiden, Seite für Seite
    for (const [a, w] of [[0, 1], [0, -1], [1, 1], [1, -1]] as const) {
      const g = (a ? z.y : z.x) + w * r, d = (p: P) => (g - p[a]) * w;
      pts = pts.flatMap((p, i): P[] => { const q = pts[(i + 1) % pts.length], u = d(p), v = d(q), t = u / (u - v), m: P = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]; return u >= 0 ? (v >= 0 ? [p] : [p, m]) : v >= 0 ? [m] : []; });
    }
    return pts;
  };
  return { ...h, land: h.land.map((o) => ({ ...o, pts: schneide(o.pts as P[]) })).filter((o) => o.pts.length > 2), points: h.points.filter((p) => Math.hypot(p.x - z.x, p.y - z.y) < r) };
}

/** auf Land oder höchstens 40 cm neben der Kante */
const anLand = (h: Harbor, x: number, y: number) => h.land.some((o) => punktIn(o.pts as P[], x, y) || o.pts.some(([ax, ay], i) => { const [bx, by] = o.pts[(i + 1) % o.pts.length], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(x - ax - t * ex, y - ay - t * ey) < 0.4; }));

/** Anlauf: s läuft von 0 (weit weg) bis 1 (am Platz). Längsseits im spitzen Winkel, in die Box gerade hinein */
function lauf(h: Harbor, task: Task, ziel: { x: number; y: number }, psi: number, land: 1 | -1 | 0, rueck: boolean, bootId: string, leinen: LineId[]) {
  const boot = findBoat(bootId, HARBOR_BOATS)!, mp = buildManeuverParams(boot), L = boot.hull.loa, m = new Mooring(mp, h, 2), weit = land ? 45 : 3.2 * L;
  const lage = (rest: number) => { // rest: Weg bis zum Platz
    const d = rueck ? -1 : 1, schraeg = land ? Math.min(1, rest / 5) * 28 * grad : 0, quer = land ? Math.max(0, rest - 1.5) * Math.tan(28 * grad) : 0, c = Math.cos(psi), s = Math.sin(psi);
    return { x: ziel.x - c * rest * d + s * land * quer, y: ziel.y - s * rest * d - c * land * quer, psi: psi + land * schraeg };
  };
  let rest = weit; const p0 = lage(rest), sim = initialState(p0.x, p0.y, p0.psi); sim.u = 1;
  m.reset(task, sim, 2);
  const meldungen: string[] = [];
  for (const id of leinen) { const e = m.command(id, 'fest'); if (e) meldungen.push(e); }
  let nass = 0, t = 0, da = NaN, fertig = NaN;
  for (; t < 260; t += DT) {
    const v = rest > 12 ? 1.2 : rest > 0.02 ? Math.max(0.12, land ? rest * 0.1 : Math.min(0.5, 0.1 + rest * 0.12)) : 0;
    rest = v ? Math.max(0, rest - v * DT) : 0; const q = lage(rest); Object.assign(sim, q, { u: v * (rueck ? -1 : 1), v: 0, r: 0 });
    m.update(DT);
    const ev = (m as unknown as { events: string[] }).events; meldungen.push(...ev.splice(0));
    if (m.crew.some((k) => !k.aboard && !anLand(h, k.wx, k.wy))) nass += DT;
    if (!rest && isNaN(da)) da = t;
    if (leinen.every((id) => m.lines[id].att)) { if (isNaN(fertig)) fertig = t; if (!rest) break; }
    if (!isNaN(da) && t > da + 90) break;
  }
  return { m, nass, dauer: isNaN(fertig) ? NaN : Math.max(0, fertig - da), meldungen: [...new Set(meldungen)] };
}

type Art = 'land' | 'dalbe' | 'boot' | 'buegel';
const artVon = (p: ShorePoint): Art => (p.kind === 'dalbe' ? 'dalbe' : p.kind === 'buegel' ? 'buegel' : p.boot ? 'boot' : 'land');
function pruefe(wo: string, lage: string, h: Harbor, task: Task, ziel: { x: number; y: number }, psi: number, land: 1 | -1 | 0, rueck: boolean, bootId: string, soll: (id: LineId) => Art, nur?: LineId[]) {
  const seite = land > 0 ? 'bb' : 'stb', L = findBoat(bootId, HARBOR_BOATS)!.hull.loa;
  const leinen = nur ?? (land ? [`vor-${seite}`, `achter-${seite}`] : rueck ? ['vor-bb', 'vor-stb', 'achter-bb', 'achter-stb'] : ['achter-bb', 'achter-stb', 'vor-bb', 'vor-stb']) as LineId[];
  /** gäbe es einen besseren? Ist der Nachbar kürzer als das eigene Boot, ist seine äußerste Klampe richtig */
  const besser = (id: LineId, art: Art, s: number, ist: number) => (p: ShorePoint) => {
    const [u, q] = rel(ziel, psi, p), n = id.startsWith('vor') ? u - L / 2 : -u - L / 2;
    return p.kind !== 'muring' && p.kind !== 'boje' && artVon(p) === art && q * s > 0 && q * s < 4.5 && n < 6 && (ist < 0 ? n > ist + 0.5 : n > -2.5);
  };
  const r = lauf(h, task, ziel, psi, land, rueck, bootId, leinen), was: string[] = [];
  for (const id of leinen) {
    const a = r.m.lines[id].anchor, vor = id.startsWith('vor'), s = id.endsWith('bb') ? 1 : -1;
    if (!r.m.lines[id].att || !a) { was.push(`${id} lose`); continue; }
    const [u, q] = rel(ziel, psi, a), ist = artVon(a), nachAussen = vor ? u - L / 2 : -u - L / 2;
    if (ist !== soll(id)) was.push(`${id} an ${ist} statt ${soll(id)}`);
    // Vorleine nach vorn, Achterleine nach achtern: höchstens 2,5 m hinter dem Bootsende, nicht weiter als 9 m davor
    else if (!id.startsWith('mittel') && (nachAussen < -2.5 || nachAussen > 9) && h.points.some(besser(id, soll(id), s, nachAussen))) was.push(`${id} ${nachAussen < 0 ? `zu weit innen (${(-nachAussen).toFixed(1)} m)` : `zu weit weg (${nachAussen.toFixed(1)} m)`}`);
    else if (q * s < -0.8) was.push(`${id} auf der falschen Seite`);
  }
  if (r.nass > 0.5) was.push(`${r.nass.toFixed(1)} s über dem Wasser`);
  if (!was.length && !(r.dauer <= 45)) was.push(`erst ${r.dauer.toFixed(0)} s nach dem Anlegen fest`);
  const z = zahl.get(lage) ?? [0, 0]; z[1]++; if (!was.length) z[0]++; else fehler.push(`${lage} · ${wo}: ${was.join(', ')}${alles ? ` [${r.meldungen.join(' | ')}] ${r.m.crew.map((c) => c.status).join(' / ')}` : ''}`);
  zahl.set(lage, z);
}

function hafen(wo: string, g: Harbor, bootId: string) {
  const eigen = findBoat(bootId, HARBOR_BOATS)!, L = eigen.hull.loa;
  for (const id of g.available) {
    const t = g.tasks[id], z = t.zone; if (!z || !['laengsseits', 'box', 'quer', 'paeckchen', 'traube'].includes(id)) continue;
    const h = umgebung(g, z);
    for (const [modus, task] of [['Aufgabe', t], ['frei', h.tasks.frei]] as [string, Task][]) {
      if (id === 'box') {
        if (t.needLines?.some((g) => g.includes('muring'))) continue;
        // Box mit Ausleger (ADR 0045): vorwärts, beide Vorleinen am Steg und die Mittelleine am Bügel der Seite, an der er liegt
        const bs = h.ausleger && h.points.filter((p) => p.kind === 'buegel').map((p) => rel(z, z.psi, p)).filter(([u, q]) => Math.abs(q) < z.w / 2 + 1.5 && Math.abs(u) < L).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0];
        for (const rueck of h.ausleger ? [false] : [false, true]) {
          // fertig liegt das Boot mit Bug oder Heck gut einen halben Meter vor dem Steg
          const c = Math.cos(z.psi), s = Math.sin(z.psi), psi = rueck ? z.psi + Math.PI : z.psi;
          let ziel = { x: z.x, y: z.y };
          for (let d = -3; d < 4; d += 0.05) { const q = { x: z.x + c * d, y: z.y + s * d }; if (t.done({ ...initialState(q.x, q.y, psi) } as never)) ziel = q; }
          if (bs) pruefe(wo, `Box mit Ausleger (${modus})`, h, task, ziel, psi, 0, false, bootId, (l) => (l.startsWith('mittel') ? 'buegel' : 'land'), [bs[1] > 0 ? 'mittel-bb' : 'mittel-stb', 'vor-bb', 'vor-stb']);
          else pruefe(wo, `Box ${rueck ? 'rückwärts' : 'vorwärts'} (${modus})`, h, task, ziel, psi, 0, rueck, bootId, (l) => (l.startsWith('vor') === rueck ? 'dalbe' : 'land'));
        }
        continue;
      }
      // Bug in beide Richtungen; das Land bzw. der Nachbar liegt dann an der anderen Seite
      if (id === 'quer' && modus === 'frei') continue; // ohne Aufgabe kann niemand wissen, dass quer vor den Pfählen festgemacht wird
      for (const dreh of [0, Math.PI]) {
        const psi = z.psi + dreh, n: P = [-Math.sin(psi), Math.cos(psi)], halb = eigen.hull.beam / 2 + 1.2;
        const zu = (s: 1 | -1) => { const p: P = [z.x + n[0] * halb * s, z.y + n[1] * halb * s]; return id === 'quer' ? h.points.filter((q) => q.kind === 'dalbe' && Math.hypot(q.x - p[0], q.y - p[1]) < L * 0.8 && rel(z, psi, q)[1] * s > 0).length : h.land.some((o) => (o.kind === 'boot') === (id !== 'laengsseits') && punktIn(o.pts as P[], ...p)) ? 1 : 0; };
        const land: 1 | -1 = zu(1) >= zu(-1) ? 1 : -1;
        pruefe(wo, `${{ laengsseits: 'Längsseits', quer: 'Quer vor Dalben', paeckchen: 'Päckchen', traube: 'Traube' }[id as 'quer']} (${modus})`, h, task, z, psi, land, false, bootId, () => (id === 'quer' ? 'dalbe' : id === 'laengsseits' ? 'land' : 'boot'));
      }
    }
  }
}
/** Bucht: an beiden Seiten, achtern und vorn – ausbringen, fieren, dichtholen, loswerfen */
function buchten() {
  const eigen = findBoat('hr352', HARBOR_BOATS)!, h = buildHarbor(eigen), mp = buildManeuverParams(eigen), z = h.tasks.laengsseits.zone!, D = 1 / 60, was: string[] = [];
  const env = { windSpeed: 0, windFrom: 0, current: [0, 0] as P };
  for (const psi of [0, Math.PI]) for (const id of ['bucht', 'buchtvorn'] as LineId[]) {
    const s = initialState(z.x, z.y, psi), m = new Mooring(mp, h, 2), seite = psi ? -1 : 1, wo = `${id} ${seite > 0 ? 'Bb' : 'Stb'}`;
    m.reset(h.tasks.laengsseits, s, 2);
    const lauf = (sek: number, zieh = 0, bis = () => false) => { for (let t = 0; t < sek && !bis(); t += D) { if (zieh) m.haul(id, zieh, D); step(mp, s, { throttle: 0, rudder: 0 }, env, h.obstacles, D, [], m.attachments()); m.update(D); } };
    m.command(id, 'fest', { side: seite });
    lauf(60, 0, () => !!m.lines[id].att);
    const l = m.lines[id], a = l.att;
    if (!a?.b2 || !l.anchor) { was.push(`${wo} nicht fest`); continue; }
    const [u, q] = rel(s, psi, l.anchor);
    if (l.side !== seite || q * seite < 0 || (id === 'bucht' ? u > 1.5 || a.bx > 0 : u < -1.5 || a.bx < 0) || Math.abs(a.b2[0]) > 0.1) was.push(`${wo} liegt falsch (Poller ${u.toFixed(1)} m voraus der Mitte)`);
    if (!l.slip || m.isFast(id === 'bucht' ? 'buchtvorn' : 'bucht')) was.push(`${wo}: Art verwechselt`);
    const vor = a.length; lauf(2, 1); const lang = a.length; lauf(3, -1); const kurz = a.length;
    if (lang < vor + 0.9 || kurz > lang - 0.9 || a.tension <= 0) was.push(`${wo} fiert oder holt nicht (${vor.toFixed(1)}, ${lang.toFixed(1)}, ${kurz.toFixed(1)} m, ${a.tension.toFixed(0)} N)`);
    // die zweite derselben Art geht an die andere Seite
    if (m.partner(l)?.def.id !== `${id}2`) was.push(`${wo} ohne Partner`);
    m.command(id, 'los'); lauf(30, 0, () => !l.att && !l.wet && !l.busy);
    if (l.att || l.wet || l.busy) was.push(`${wo} nicht wieder an Bord`);
  }
  console.log(`Bucht: beide Seiten, achtern und vorn, fieren, dichtholen, los ${was.length ? was.join('; ') + ' FEHLER' : 'OK'}`);
  if (was.length) process.exitCode = 1;
}
/** Geht etwas nicht, sagt die Crew es – einmal, nicht in jedem Schritt, und nicht im normalen Anlauf */
function klagen() {
  const eigen = findBoat('hr352', HARBOR_BOATS)!, h = buildHarbor(eigen), mp = buildManeuverParams(eigen), z = h.tasks.laengsseits.zone!, D = 1 / 60, was: string[] = [];
  const neu = (quer = 0) => { const s = initialState(z.x - Math.sin(z.psi) * quer, z.y + Math.cos(z.psi) * quer, z.psi), m = new Mooring(mp, h, 2); m.reset(h.tasks.laengsseits, s, 2); return { s, m }; };
  const soll = (wo: string, texte: string[], muster: RegExp | null, zahl = 1) => { const n = muster ? texte.filter((t) => muster.test(t)).length : texte.length; if (n !== (muster ? zahl : 0)) was.push(`${wo}: ${n}-mal gesagt (${texte.join(' | ')})`); };
  const land = (() => { const { m } = neu(); return m.landSide().side; })(), seite = land > 0 ? 'bb' : 'stb';
  { // zu viel Zug: gedrückt gehalten nur einmal, gelöst nicht dichter
    const { m } = neu(), id = `vor-${seite}` as LineId; m.fastNow(id, land); const a = m.lines[id].att!; a.tension = 2000; const l0 = a.length;
    for (let i = 0; i < 120; i++) m.haul(id, -1, D);
    soll('Zug', m.drainKlagen().map((k) => k.text), /nicht dichter.*zu viel Zug/); if (a.length !== l0) was.push('Zug: trotzdem dichter');
    a.tension = 500; m.haul(id, -1, D); soll('wenig Zug', m.drainKlagen().map((k) => k.text), null);
    a.tension = 0; for (let i = 0; i < 6000; i++) m.haul(id, 1, D); soll('zu Ende', m.drainKlagen().map((k) => k.text), /zu Ende/);
  }
  for (const [wo, quer, fahrt, muster] of [['zu schnell', 0, 0.8, /kn steige ich nicht über/], ['zu weit', -land * 2, 0, /fehlen noch/], ['im Anlauf', -land * 2, 0.4, null]] as const) {
    const { s, m } = neu(quer); m.command(`vor-${seite}` as LineId, 'fest');
    const texte: string[] = [];
    // Boot an Ort und Stelle gehalten, nur die Fahrt vorgegeben
    for (let t = 0; t < 18; t += D) { s.u = fahrt; m.update(D); texte.push(...m.drainKlagen().map((k) => k.text)); }
    soll(wo, texte, muster);
  }
  console.log(`Crew sagt, was nicht geht ${was.length ? was.join('; ') + ' FEHLER' : 'OK'}`);
  if (was.length) process.exitCode = 1;
}
const teil = (arg.find((a) => a.startsWith('--teil='))?.slice(7) ?? '0/1').split('/').map(Number);
if (teil[0] === 0 && (!nur || nur.includes('uebung'))) { buchten(); klagen(); }
for (const bootId of boote) {
  const eigen = findBoat(bootId, HARBOR_BOATS)!;
  if (teil[0] === 0 && (!nur || nur.includes('uebung'))) hafen(`Übungshafen ${bootId}`, buildHarbor(eigen), bootId);
  for (const [nr, p] of PLANS.entries()) if (nr % teil[1] === teil[0]) if (!nur || nur.includes(p.id)) for (const b of ['normal', 'knallvoll'] as const) hafen(`${p.id} ${b}${boote.length > 1 ? ` ${bootId}` : ''}`, buildPlanHarbor(eigen, p, b), bootId);
}
for (const [k, [g, a]] of [...zahl].sort()) console.log(`${k}: ${g} von ${a}`);
if (alles || nur) fehler.forEach((f) => console.log(' ', f)); else fehler.slice(0, 25).forEach((f) => console.log(' ', f));
// Beim freien Fahren muss die Crew raten, manche Lage ist mehrdeutig (Kai neben der Box). Mit Aufgabe muss alles stimmen, frei gilt: Diese Lagen sind bekannt
// (Stand 2026-12-29, 9 von 687), neue dürfen höchstens 1 % ausmachen. Je Testteil gezählt, darum namentlich: Sonst hinge das Ergebnis davon ab, welche Häfen
// zufällig im selben Teil liegen
const BEKANNT = new Set(['Längsseits (frei) · egernsund normal', 'Päckchen (frei) · hindeloopen knallvoll', 'Päckchen (frei) · soenderborg knallvoll', 'Päckchen (frei) · svendborg knallvoll',
  'Traube (frei) · langballigau knallvoll', 'Traube (frei) · lyoe knallvoll', 'Traube (frei) · vlissingen-sluis knallvoll',
  // seit der feineren Gassensuche gibt es dort eine Traube; ohne Aufgabe nimmt die Crew den Dalben daneben (H21)
  'Traube (frei) · hindeloopen knallvoll', 'Traube (frei) · medemblik-marina knallvoll', 'Traube (frei) · veere knallvoll']);
const summe = (ohne: boolean) => [...zahl].filter(([k]) => k.includes('(frei)') === ohne).reduce((s, [, z]) => [s[0] + z[0], s[1] + z[1]], [0, 0]);
const [ga, aa] = summe(false), [go, ao] = summe(true), neue = fehler.filter((f) => f.includes('(frei)') && !BEKANNT.has(f.split(':')[0])).length, ok = ga === aa && ((go >= 0.95 * ao && neue <= 0.01 * ao) || !!nur);
console.log(`Leinen im Anlauf: mit Aufgabe ${ga} von ${aa}, beim freien Fahren ${go} von ${ao} richtig (${neue} neue Fehlfälle) ${ok ? 'OK' : 'FEHLER'}`);
if (!ok) process.exit(1);
