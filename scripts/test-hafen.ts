import { dran } from './teilen';
import { readFileSync } from 'node:fs';
// Selbsttest Hafenkino: Leinenmodell (Slip, Bucht mit Seilreibung, Leine in der Schraube, Anker) und alle
// Lektionen unter Motor mit ihrer Vorführung – bis zum letzten Schritt. Aufruf über `npm test`.
import { einfach as fernform } from '../src/view/bootsfeld';
import { Aufzeichnung } from '../src/hafen/aufzeichnung';
import { bewerte } from '../src/hafen/bewertung';
import { istWasser, pointIn } from '../src/hafen/kai';
import { Klappbruecke } from '../src/hafen/klappbruecke';
import { Schleuse, UEBUNGSKAMMER } from '../src/hafen/schleuse';
import { tidenstrom, ueberMittel, wasserstand } from '../src/hafen/tide';
import { drehzahl } from '../src/model/drehzahl';
import { bootsSchalter, cloneBoat, findBoat, HARBOR_BOATS } from '../src/model/boats';
import { buildManeuverParams, forces, initialState, KN, scheinbarerWind, step, type Contact, type LineAttach } from '../src/physics/maneuver';
import { felsInsel, felsKante, felsTiefe } from '../src/hafen/fels';
import { bankPlatz, Beobachter, Gerede, SPRUECHE, weicheAus } from '../src/hafen/zuschauer';
import { ortsHoehe, STRASSENLAMPEN, ZUGESTELLT } from '../src/hafen/foerdeby';
import { buildHarbor, boatPoly, depthAt, feuerFarbe, QUAY_Y, TURN_PILE, UEBUNG_MOLE } from '../src/hafen/harbor';
import { mindestKette, Mooring } from '../src/hafen/crew';
import { gehtNicht, HARBOR_LESSONS, SCHWELL_PENDEL, type LessonApi } from '../src/hafen/lessons';
import { AUFTRAG } from '../src/hafen/lehrer';
import { ZEIGEN } from '../src/hafen/zeigen';
import { reihenfolge } from '../src/hafen/uebungsthemen';
import { hatSkizze } from '../src/hafen/aufgabenskizzen';
import { PILOTS } from '../src/hafen/pilots';
import { Spruchbeutel } from '../src/hafen/bier';
import { wegAnLand } from '../src/hafen/scherze/landgang';
import { ANNIE, stegAm, wegZumKiosk } from '../src/hafen/scherze/kiosk';
import { dauer, Skipperlaune } from '../src/hafen/fluchen';
import { buildRig, DEFAULT_TRIMS, sailArea } from '../src/model/rig';
import { leuchtet, lightSequence } from '../src/model/kennung';
import { noten } from '../src/hafen/bootsnoten';
import { mischer, TOERNS } from '../src/hafen/toerns';
import { Pendler, Traffic } from '../src/hafen/traffic';
import { ablandigAus, richtungZurLage, wehtVomKai, windlage } from '../src/hafen/kai';
import { buildPlanHarbor, schwojen } from '../src/hafen/planHarbor';
import { naheAn, punktIn } from '../src/model/umriss';
import { ausruf } from '../src/hafen/bekannte';
import { bahn, imRuss, lageAuf, typ, umriss, Verkehr, type Fahrt, type Ich } from '../src/hafen/verkehr';
import { Bildrate, stufeFuer } from '../src/view/quality';
import { stegPfaehle } from '../src/view/pfahlwerk';
import { istHalle } from '../src/view/mauerwerk';
import { gekappt, walmdach } from '../src/view/walmdach';
import { ladeAllePlaene, ladePlan, PLANS } from '../src/hafen/plans';
import { Brueckenstau } from '../src/hafen/brueckenstau';
import reviere from '../src/hafen/reviere.json';
import { hafenLampen, ohneKai, schiffslichter } from '../src/hafen/lampen';
import { angestrahlt } from '../src/hafen/angestrahlt';
import { shelterFactor } from '../src/physics/shelter';
import { buildSailModel } from '../src/physics/sailForces';
import { einfahrt } from './einfahrt-versuch';
import { molenSchutz, schiffsWellen, seegang, seeNach, seeWellen, ueberlagert } from '../src/physics/seegang';
import { runLesson } from './hafen-lektionen';
import { FAELLE, versuch } from './seegang-versuch';

// auch Boote hinter Schaltern prüfen
bootsSchalter(() => true);

await ladeAllePlaene();
const report = (name: string, ok: boolean, txt: string) => { console.log(`${name}: ${txt} ${ok ? 'OK' : 'FEHLER'}`); if (!ok) process.exitCode = 1; };
const b = cloneBoat(findBoat('hr352', HARBOR_BOATS)!);
const p = buildManeuverParams(b), h = buildHarbor(b);
const calm = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] };

// Umrisse mit vielen Ecken: Der Kanten-Index (src/model/umriss.ts) muss dasselbe sagen wie die einfache Rechnung über alle Kanten
if (dran()) {
  const n = 300, stern = Array.from({ length: n }, (_, i): [number, number] => { const a = (2 * Math.PI * i) / n, r = 60 + 25 * Math.sin(a * 9) + 6 * Math.sin(a * 41); return [r * Math.cos(a), r * Math.sin(a)]; });
  let falsch = 0, drin = 0;
  for (let k = 0; k < 4000; k++) {
    const x = ((k * 7.31) % 220) - 110, y = ((k * 3.77) % 210) - 105;
    let innen = false, d = Infinity;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = stern[i], [bx, by] = stern[(i + 1) % n], dx = bx - ax, dy = by - ay;
      if (ay > y !== by > y && x < (dx * (y - ay)) / dy + ax) innen = !innen;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    if (innen) drin++;
    if (punktIn(stern, x, y) !== innen || naheAn(stern, x, y, 5) !== (innen || d < 5)) falsch++;
  }
  report('Umriss mit Kanten-Index', !falsch && drin > 500, `4000 Punkte, ${drin} innen, ${falsch} falsch`);
}

// Anfangsstufe nach Gerät (ADR 0025): alte und eingebaute Grafik fängt nicht in „hoch“ an
if (dran()) {
  const g = (grafik: string, o = {}) => stufeFuer({ touch: false, maxTextur: 16384, kerne: 8, grafik, ...o });
  const soll: [string, string, object?][] = [
    ['ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'einfach'], ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'], ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)', 'hoch'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'einfach'], ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'einfach'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'], ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11)', 'normal'], ['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)', 'hoch'],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11)', 'normal'], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'hoch'], ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)', 'hoch'],
    ['Apple GPU', 'hoch'], ['Apple GPU', 'normal', { touch: true }], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'normal', { kerne: 4 }],
  ];
  const falsch = soll.filter(([n, q, o]) => g(n, o) !== q).map(([n, q, o]) => `${n}: ${g(n, o)} statt ${q}`);
  report('Darstellungsstufe je Grafikeinheit', !falsch.length, falsch.join('; ') || `${soll.length} Geräte`);

  // Bildrate: wie lange, bis gemeldet wird? Auch 2 Bilder/s zählen, und Ruckler gehen nicht im Mittel unter
  Object.defineProperty(globalThis, 'document', { value: { hidden: false }, configurable: true });
  const dauer = (dts: number[]) => { let t = 0, m = ''; const r = new Bildrate((stark) => { m = `${stark ? 'stark' : 'langsam'} nach ${Math.round(t)} s`; }); for (let i = 0; t < 60 && !m; i++) { t += dts[i % dts.length]; r.tick(dts[i % dts.length]); } return m || 'nie'; };
  const ist = [[1 / 60], [1 / 30], [1 / 18], [0.5], [0.01, 0.09]].map(dauer);
  delete (globalThis as { document?: unknown }).document;
  report('Bildrate meldet Ruckeln', ist[0] === 'nie' && ist[1] === 'nie' && /langsam nach [78] s/.test(ist[2]) && /stark nach [56] s/.test(ist[3]) && /langsam/.test(ist[4]), `60/30/18/2 Bilder/s, Ruckler im Wechsel: ${ist.join(', ')}`);
}

// Vorrat des Startbildschirms: Jeden Törn muss es geben (Hafen, Aufgabe bei dieser Belegung, Tide, Boot), und das Mischen zeigt nie zweimal dasselbe
if (dran()) {
  const fehlt = TOERNS.flatMap((t) => {
    const plan = PLANS.find((q) => q.id === t.hafen), boot = t.boot ? findBoat(t.boot, HARBOR_BOATS) : b;
    if (!boot) return [`${t.titel}: Boot ${t.boot}`];
    if (!plan) return ['uebung', 'schleuse'].includes(t.hafen) ? [] : [`${t.titel}: Hafen ${t.hafen}`];
    if (!t.aufgabe && !t.tide) return [];
    const q = buildPlanHarbor(boot, plan, t.belegung ?? 'voll');
    return [...(t.aufgabe && !q.available.includes(t.aufgabe) ? [`${t.titel}: ${t.aufgabe} gibt es in ${t.hafen} nicht`] : []), ...(t.tide && !q.tide ? [`${t.titel}: keine Tide`] : []), ...(t.see ? [`${t.titel}: kein Seegang`] : [])];
  });
  const titel = TOERNS.map((t) => t.titel), doppelt = titel.filter((t, i) => titel.indexOf(t) !== i);
  // wie auf der Startseite: 8 Törns und 10 Aufgaben je Zug, kein Hafen doppelt
  const schief = ([['Törn', 8], ['Aufgabe', 10]] as const).flatMap(([art, n]) => { const ziehe = mischer(TOERNS.filter((t) => t.art === art)); return Array.from({ length: 15 }, () => ziehe(n)).filter((z) => z.length !== n || new Set(z.map((t) => t.hafen)).size !== n); }).length;
  report('Törns auf dem Startbildschirm', !fehlt.length && !doppelt.length && !schief && TOERNS.length >= 90, `${TOERNS.length} Einträge${[...fehlt, ...doppelt.map((t) => `doppelt: ${t}`)].map((t) => `; ${t}`).join('')}; ${schief} schiefe Züge`);
  const n = HARBOR_BOATS.map((x) => noten(x).map((k) => k.wert)), breite = [0, 1, 2].map((i) => new Set(n.map((k) => k[i])).size);
  report('Bootsnoten', breite.every((v) => v >= 4) && n.flat().every((v) => v >= 1 && v <= 5), `je Balken ${breite.join(', ')} verschiedene Stufen`);
}

// Übungsauswahl (ADR 0048): Jede Übung steht genau einmal unter einem Thema, mit Auftrag und Skizze
if (dran()) {
  // Übungen hinter einem Schalter stehen nur bei eingeschaltetem in der Auswahl; Auftrag und Skizze brauchen sie trotzdem
  const REIHENFOLGE = reihenfolge(), ids = HARBOR_LESSONS.filter((l) => !l.schalter).map((l) => l.id), fehlt = [...ids.filter((i) => REIHENFOLGE.filter((x) => x === i).length !== 1), ...HARBOR_LESSONS.map((l) => l.id).filter((i) => !AUFTRAG[i] || !hatSkizze(i))], fremd = REIHENFOLGE.filter((i) => !ids.includes(i));
  // Enno zeigt, wo man tippt: nie mehr Regeln als Schritte, keine Übung mit altem Namen
  const schief = Object.entries(ZEIGEN).filter(([i, r]) => r.length > (HARBOR_LESSONS.find((l) => l.id === i)?.steps.length ?? 0)).map(([i]) => i);
  report('Ennos Fingerzeige', !schief.length, `${Object.keys(ZEIGEN).length} Übungen${schief.length ? `; passt nicht zu den Schritten: ${schief.join()}` : ''}`);
  // Platz der Zuschauerblasen: ohne Hindernis unverändert, sonst daneben oder darunter, nie über den Rand
  const feld = { l: 0, r: 400, o: 50, u: 600 }, mitte = { l: 20, r: 380, o: 60, u: 160 }, frei = weicheAus(100, 300, 200, 80, feld, [mitte]), tiefer = weicheAus(100, 100, 200, 80, feld, [mitte]), daneben = weicheAus(100, 60, 120, 80, { ...feld, u: 170 }, [{ ...mitte, l: 140 }]);
  report('Zuschauerblasen weichen aus', frei.join() === '100,300' && tiefer.join() === '100,168' && daneben.join() === '12,60', [frei, tiefer, daneben].join(' | '));
  report('Übungsauswahl', !fehlt.length && !fremd.length, `${ids.length} Übungen${fehlt.length ? `; unvollständig: ${fehlt.join()}` : ''}${fremd.length ? `; unbekannt: ${fremd.join()}` : ''}`);
}
// Fördeby (src/hafen/foerdeby.ts): Nichts steht am Streifen der Leinen, die Bank nicht in Terrasse, Mast oder Jollen, keine Laterne im Wasser oder im Haus am Kai
if (dran()) {
  const fehler: string[] = [];
  for (const [x0, y0, x1, y1] of ZUGESTELLT) if (h.points.some((q) => q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1)) fehler.push(`Poller zugestellt bei ${x0},${y0}`);
  for (const [k, t] of Object.entries(h.tasks)) { const q = bankPlatz(h, t.zone ?? t.start); if (q && ZUGESTELLT.some(([a, c, d, e]) => q.x > a && q.x < d && q.y > c && q.y < e)) fehler.push(`Bank bei ${k}`); }
  for (const [x, y] of STRASSENLAMPEN) if (ortsHoehe(x, y) < 1 || h.buildings.some((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1)) fehler.push(`Laterne ${x.toFixed()},${y.toFixed()}`);
  report('Fördeby', !fehler.length && STRASSENLAMPEN.length > 15, `${STRASSENLAMPEN.length} Straßenlaternen${fehler.length ? `; ${fehler.join('; ')}` : ''}`);
}
// In jedem Hafen mindestens drei Übungen (Wunsch des Eigners, 2026-12-30); an der Stromkaje legen nur Containerschiffe an. „Anker auf“ beginnt frei von Booten und Land
if (dran()) {
  const wenig: string[] = [], eng: string[] = [], ohneMob: string[] = [], L = b.hull.loa; let buchten = 0;
  for (const p of PLANS) {
    const q = buildPlanHarbor(b, p, 'normal'), n = q.available.filter((t) => t !== 'frei').length, a = q.tasks.ankerauf.vorAnker;
    // wo draußen kein Platz für „Mensch über Bord“ ist, genügen zwei
    if (n < (p.id === 'stromkaje' ? 1 : q.available.includes('mob') ? 3 : 2)) wenig.push(`${p.id} ${n}`);
    const f = q.tasks.mob.freiwasser;
    if (!f) ohneMob.push(p.id); else if (q.obstacles.some((h) => h.pts.some(([x, y], i) => { const [u, v] = h.pts[(i + 1) % h.pts.length], l = (u - x) ** 2 + (v - y) ** 2 || 1, k = Math.max(0, Math.min(1, ((f.x - x) * (u - x) + (f.y - y) * (v - y)) / l)); return (h.closed || i < h.pts.length - 1) && Math.hypot(x + (u - x) * k - f.x, y + (v - y) * k - f.y) < f.r - 6; }))
      || (q.depth && Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).some((w) => [0.5, 0.95].some((k) => depthAt(q.depth!, f.x + Math.cos(w) * f.r * k, f.y + Math.sin(w) * f.r * k) < b.hull.draft + 0.3)))) eng.push(`${p.id}: Mensch über Bord zu eng`);
    if (!a) continue;
    buchten++;
    // mindestens 3 : 1 muss der Vorrat an Bord hergeben, sonst lässt sich dort nicht ankern
    const t = q.depth ? depthAt(q.depth, a.x, a.y) : 5; if (mindestKette(q, t) < 3 * t) eng.push(`${p.id}: Kette reicht nicht für ${t.toFixed(1)} m`);
    for (let w = 0; w < 360; w += 45) {
      schwojen(q, w);
      const psi = ((90 - w) * Math.PI) / 180, d = 30 + L / 2, o = boatPoly(b, a.x - Math.cos(psi) * d, a.y - Math.sin(psi) * d, psi);
      if (o.some(([x, y]) => (q.depth && depthAt(q.depth, x, y) < b.hull.draft + 0.2) || q.obstacles.some((h) => h.pts.some(([u, v]) => Math.hypot(u - x, v - y) < 2)))) eng.push(`${p.id} bei Wind aus ${w}°`);
    }
  }
  report('Mindestens drei Übungen je Hafen', !wenig.length && !eng.length && buchten > 15 && ohneMob.includes('stade') && ohneMob.length < 12, `${PLANS.length} Häfen, ${buchten} Buchten, ohne Mensch über Bord: ${ohneMob.join(' ')}${[...wenig, ...eng].map((t) => `; ${t}`).join('')}`);
}
// Radeffekt, letzter Schritt: Auch wer mit einem Hauch rückwärts zum Stehen kommt und dann auskuppelt, ist fertig (Meldung des Eigners, 2026-12-30)
if (dran()) {
  const l = HARBOR_LESSONS.find((x) => x.id === 'radeffekt')!, dauer = HARBOR_BOATS.filter((x) => !gehtNicht(l, x)).map((x) => {
    const q = buildManeuverParams(x), s = initialState(0, -20, 0), u = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] }; s.u = 0.5 * KN; s.throttle = -0.3;
    let steht = 0, t = 0;
    for (; t < 60 && steht < l.steps[2].hold!; t += 1 / 120) { step(q, s, { throttle: s.u > 0.05 && t < 5 ? -0.3 : 0, rudder: 0, bow: 0 }, u, [], 1 / 120); steht = l.steps[2].check({ sim: s, sog: Math.hypot(s.u, s.v) } as never) ? steht + 1 / 120 : 0; }
    return { id: x.id, t };
  });
  const lang = dauer.filter((d) => d.t > 15);
  report('Radeffekt endet nach dem Auskuppeln', !lang.length, `höchstens ${Math.max(...dauer.map((d) => d.t)).toFixed(0)} s${lang.map((d) => `; ${d.id} ${d.t.toFixed(0)} s`).join('')}`);
}
// Drehzahl zur Hebelstellung (nur Anzeige): Leerlauf in Neutral, Höchstdrehzahl bei Vollgas; keine Prozentangaben mehr in den Lektionen
if (dran()) {
  const w = [0, 0.3, -0.3, 1].map((v) => drehzahl(b, v)), prozent = HARBOR_LESSONS.filter((l) => l.steps.some((s) => /(voraus|zurück) \([^)]*%/.test(String(s.text)))).map((l) => l.id);
  report('Drehzahl', w.join() === '850,1500,1500,3000' && !prozent.length, `${w.join(', ')} U/min bei 0, 30, −30, 100 %${prozent.length ? `; Prozent in ${prozent.join()}` : ''}`);
}

// Bewertung (ADR 0031): Anlauf mit wenig Fahrt gibt drei Sterne; mit 3 kn in den Nachbarn höchstens einen, und die Zeit zählt nicht
if (dran()) {
  const fahrt = (kn: number, wechsel: number) => {
    const a = new Aufzeichnung();
    for (let t = 0, x = -30; x < 0; t += 0.5, x += kn * KN * 0.5) a.nimm(t, { ...initialState(x, 0, 0), u: kn * KN, throttle: Math.floor(t) % 2 && t / 2 < wechsel ? -0.5 : 0.5 });
    a.nimm(1e3, initialState(0, 0.2, 0.02));
    return a;
  };
  const l = { aufgabe: 'laengsseits', beruehrungen: 1, haerteste: 0.2, nachbar: false, aufgelaufen: 0, schraube: 0, gerissen: 0, nasseLeine: 0, zone: { x: 0, y: 0, psi: Math.PI } } as const;
  const gut = bewerte(fahrt(1.2, 1), l), hart = bewerte(fahrt(3, 12), { ...l, haerteste: 1.4, nachbar: true }), mittel = bewerte(fahrt(2.2, 1), { ...l, haerteste: 0.5 });
  report('Bewertung', gut.sterne === 3 && mittel.sterne === 2 && hart.sterne === 1, `sanft ${gut.sterne}, zügig ${mittel.sterne}, in den Nachbarn ${hart.sterne} Sterne`);
  const ab = bewerte(fahrt(2, 0), { ...l, aufgabe: 'ablegen', zone: null, beruehrungen: 0, haerteste: 0 });
  report('Bewertung beim Ablegen', ab.sterne === 3 && !ab.urteile.some((u) => /Platz/.test(u.name)), ab.urteile.map((u) => u.name).join(', '));
  const q = fahrt(1.2, 1).bei(10.25)!;
  report('Aufzeichnung zwischen zwei Proben', Math.abs(q.x - (-30 + 1.2 * KN * 10.25)) < 0.01, `x ${q.x.toFixed(2)} m nach 10,25 s`);
}

// Tide (ADR 0032): vor der Einfahrt setzt der Strom, im Hafen steht das Wasser; Querstrom versetzt und dreht
if (dran()) {
  const schlecht: string[] = [], mit = PLANS.filter((q) => q.tide), boot = findBoat('hr352')!, mp = buildManeuverParams(boot);
  for (const q of mit) {
    const t = q.tide!, h = buildPlanHarbor(boot, q), flut = tidenstrom(t, 'flut')!, ebbe = tidenstrom(t, 'ebbe')!, kn = (v: number[]) => Math.hypot(v[0], v[1]) / KN;
    const start = flut(q.start.x, q.start.y), gegen = ebbe(q.start.x, q.start.y), platz = (['laengsseits', 'box'] as const).flatMap((a) => h.tasks[a]?.zone ?? []).map((z) => kn(flut(z.x, z.y)));
    if (kn(start) < 0.9 * t.strom || Math.hypot(start[0] + gegen[0], start[1] + gegen[1]) > 1e-9) schlecht.push(`${q.id}: Strom am Start ${kn(start).toFixed(2)} kn`);
    if (Math.max(...platz) > 0) schlecht.push(`${q.id}: Strom am Liegeplatz`);
    if (h.neighbors.some((n) => kn(flut(n.x, n.y)) > 0)) schlecht.push(`${q.id}: Nachbarboot im Strom`);
    if (wasserstand(t, 'hoch') !== t.hub || wasserstand(t, 'niedrig') !== 0 || ueberMittel(t, 'hoch') > 0.7 || tidenstrom(t, 'hoch')) schlecht.push(`${q.id}: Wasserstand`);
  }
  report('Tide', mit.length >= 3 && !schlecht.length, schlecht.join('; ') || mit.map((q) => `${q.id} ${q.tide!.hub} m`).join(', '));
  // gleichmäßiger Strom über `strom` rechnet wie `current`
  const lauf = (env: object) => { const s = { ...initialState(0, 0, 0.3), u: 1.5 }; for (let i = 0; i < 1200; i++) step(mp, s, { throttle: 0.3, rudder: 0.05, bow: 0 }, { windSpeed: 4, windFrom: 1, current: [0, 0], ...env }, [], 1 / 120); return s; };
  const a = lauf({ current: [0.4, 0.5] }), g = lauf({ strom: () => [0.4, 0.5] });
  report('Strom als Feld wie als Zahl', Math.hypot(a.x - g.x, a.y - g.y) < 1e-6 && Math.abs(a.psi - g.psi) < 1e-9, `Abstand ${Math.hypot(a.x - g.x, a.y - g.y).toExponential(1)} m`);
  // Bug läuft aus dem Querstrom ins stille Wasser: Das Heck wird weitergeschoben, das Boot dreht gegen den Strom auf
  const s = { ...initialState(0, 0, Math.PI / 2), u: 1.5 }, feld = (_x: number, y: number): [number, number] => [y < 6 ? 0.75 : 0, 0];
  let dreh = 0;
  for (let i = 0; i < 1200; i++) { step(mp, s, { throttle: 0.3, rudder: 0, bow: 0 }, { windSpeed: 0, windFrom: 0, current: [0, 0], strom: feld }, [], 1 / 120); dreh = Math.max(dreh, s.psi - Math.PI / 2); }
  report('Querstrom in der Einfahrt', dreh > 0.05 && s.x > 0.3, `dreht ${(dreh * 57.3).toFixed(0)}° nach Backbord, versetzt ${s.x.toFixed(1)} m`);
}

// Schleuse (ADR 0033): Strömung folgt aus der Menge, Leine wird mit dem Wasserstand knapp oder lose, Wärter schleust erst mit festem Boot
if (dran()) {
  const k = UEBUNGSKAMMER, s = new Schleuse(k), kasten = (y: number): [number, number][] => [[-1.5, y - 5], [1.5, y - 5], [1.5, y + 5], [-1.5, y + 5]];
  for (let t = 0; t < 25; t += 0.1) s.update(0.1, kasten(0), 0, false);
  // ohne Leine: erst wartet er, dann mahnt er, dann schließt er trotzdem
  const worte: string[] = [], u2 = new Schleuse(k); for (let t = 0; t < 50; t += 0.1) { const w = u2.update(0.1, kasten(0), 0, false); if (w) worte.push(w); }
  const lose = s.phase === 'offen' && u2.phase !== 'offen' && /Leinen fest/.test(worte[0]) && /Tor schließt/.test(worte[1]);
  let t = 0, rotgruen = NaN, gruen = NaN;
  for (; t < 200 && !(s.phase === 'offen' && s.seite === 'oben'); t += 0.1) { s.update(0.1, kasten(0), 0, true); const l = s.signal('oben', false); if (l === 'rotgruen' && isNaN(rotgruen)) rotgruen = t; if (l === 'gruen' && isNaN(gruen)) gruen = t; }
  const zurueck = (() => { for (let q = 0; q < 60; q += 0.1) s.update(0.1, kasten(0), 0, true); return s.phase; })();
  // Einfahrt von unten mit fester Fahrt (m/s) bis in die Kammer und wieder hinaus: höchstens ein Kommentar
  const ein = (v: number) => {
    const e = new Schleuse(k), out: string[] = [];
    for (let y = -70; y < 0; y += v * 0.1) { const w = e.einfahrt(0.1, kasten(y), v); if (w) out.push(w); }
    for (let y = 0; y > -70; y -= 0.2) { const w = e.einfahrt(0.1, kasten(y), 2); if (w) out.push(`hinaus ${w}`); }
    return out.join();
  };
  const tempo = [ein(1.8), ein(0.8), ein(0.2)];
  report('Schleuse: Tempo der Einfahrt', tempo.join('|') === 'schnell||zoegerlich', `3,5 kn „${tempo[0]}“, 1,6 kn „${tempo[1]}“, 0,4 kn „${tempo[2]}“`);
  report('Schleuse: Ablauf', lose && s.stand === k.hub && zurueck === 'offen' && t > 90 && t < 160, `ohne Leinen mahnt er und schließt trotzdem, mit Leine oben nach ${t.toFixed(0)} s, dann wartet sie auf die Ausfahrt`);
  // § 6.28a: Rot über Grün erst kurz vor dem Öffnen (Ausgleich fast erreicht und Tor geht auf), Grün erst bei offenem Tor
  const vorher = gruen - rotgruen;
  report('Schleuse: Rot über Grün erst kurz vor dem Öffnen', vorher > 12 && vorher < 30 && gruen >= t - 0.2, `Rot über Grün ${vorher.toFixed(0)} s vor Grün, Grün nach ${gruen.toFixed(0)} s`);
  // Strom (Modell): Strahl am Obertor über 1 m/s, mit wenig Hub schwächer; beim Leeren Ausstrom vor dem Unterhaupt
  const spitze = (hub: number, ab: boolean, a: number) => { const q = new Schleuse({ ...k, hub }, ab ? { x: 0, y: 60 } : undefined); let m = 0; for (let z = 0; z < 300 && !(z > 20 && q.phase === 'offen'); z += 0.1) { q.update(0.1, kasten(ab ? 5 : -5), 0, true); m = Math.max(m, Math.hypot(...q.strom(0, a))); } return m; };
  const st = { auf3: spitze(3, false, 17), auf1: spitze(1, false, 17), mitte: spitze(3, false, 0), ab: spitze(2.5, true, -35), ab1: spitze(1, true, -35) };
  report('Schleuse: Strom', st.auf3 > 1.2 && st.auf3 < 2.5 && st.auf1 < st.auf3 && st.mitte < 0.8 && st.ab > 0.8 && st.ab1 < st.ab, Object.entries(st).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(', ') + ' m/s');
  const im = new Schleuse(k); im.update(0.1, kasten(k.l / 2 * -1), 0, true);
  report('Schleuse: Boot im Tor', im.phase === 'offen' && !im.drin(kasten(-k.l / 2)), 'Tor bleibt offen');
  // Zug in einer 3 m langen Leine, wenn der Poller 1,5 m höher rückt
  const p0 = buildManeuverParams(findBoat('hr352')!), zug = (hoehe?: number) => { const l: LineAttach = { bx: 4, by: 1, ax: 4, ay: 3.9, length: 3, tension: 0, ...(hoehe === undefined ? {} : { hoehe, hoehe0: 0.5 }) }; forces(p0, initialState(0, 0, 0), { windSpeed: 0, windFrom: 0, current: [0, 0] }, [], undefined, [l]); return l.tension; };
  report('Leine beim Absinken', zug() === 0 && zug(0.5) === 0 && zug(2) > 2000, `${Math.round(zug(2))} N`);
}

// Klappbrücke (ADR 0033): öffnet für ein langsames Boot davor, nicht für ein schnelles; nie über dem Boot schließen
if (dran()) {
  const plan = { name: 'Probe', x: 0, y: 0, psi: Math.PI / 2, weite: 8, bahn: 5, hoch: 1.8, gesamt: 20 }, boot = (y: number): [number, number][] => [[-1.5, y - 5], [1.5, y - 5], [1.5, y + 5], [-1.5, y + 5]];
  const lauf = (k: Klappbruecke, y: number, v: number, s: number) => { for (let t = 0; t < s; t += 0.1) k.update(0.1, boot(y), v); return k.auf; };
  const k = new Klappbruecke(plan), schnell = lauf(k, -40, 3, 10), zu = k.hindernisse().length, auf = lauf(k, -40, 0.5, 20), offen = k.hindernisse().length, drunter = lauf(k, 0, 0, 60), danach = lauf(k, 90, 2.5, 30);
  report('Klappbrücke', schnell === 0 && zu === 3 && auf === 1 && offen === 2 && drunter === 1 && danach === 0, `schnell ${schnell}, wartend ${auf}, darunter ${drunter}, danach ${danach}`);
}

// Wartende Boote vor den Brücken von Lemmer: Die Bahnen sind frei von Land und Nachbarn, alle kommen durch und machen fest, erst dann schließt die Brücke
if (dran()) {
  const orte = ['lemmer', 'lemmer-ort'].map((id) => buildPlanHarbor(findBoat('hr352')!, PLANS.find((q) => q.id === id)!)), h = orte[0], schlecht: string[] = [], zeiten: string[] = [];
  const weg = { x: 1e4, y: 1e4, loa: 10 }, weitWeg: [number, number][] = [[1e4, 1e4], [1e4 + 1, 1e4], [1e4, 1e4 + 1]];
  for (const ort of orte) for (const plan of ort.stau!) for (const typen of [['contessa32', 'motorkreuzer34'], ['motorkreuzer34', 'hr352']]) {
    const kern = ort.obstacles.filter((o) => o.closed), bp = ort.klapp!.find((k) => k.name === plan.bruecke)!, k = new Klappbruecke(bp, 20), s = new Brueckenstau(plan, bp, typen.map((id) => findBoat(id, HARBOR_BOATS)!)), wo = `${plan.bruecke} (${ort.id})`;
    const l = s.boote[1], hinten: [number, number] = [l.x - 20 * Math.cos(l.psi), l.y - 20 * Math.sin(l.psi)], ich: [number, number][] = [hinten, [hinten[0] + 1, hinten[1]], [hinten[0], hinten[1] + 1]];
    let t = 0, auf = -1, vorher = 0;
    for (; t < 500 && s.wartet; t += 0.1) {
      k.update(0.1, ich, 0, s.wartet, s.angestellt(...hinten, 0)); s.update(0.1, k.auf === 1, weg);
      if (k.auf < 1 && auf < 0) vorher = Math.max(vorher, ...s.boote.map((b) => b.weg)); else if (auf < 0) auf = t;
      if (Math.round(t * 10) % 5 === 0) for (const b of s.boote) { const um = b.obstacle.pts as [number, number][], o = [...kern, ...k.hindernisse()].find((q) => um.some(([x, y]) => pointIn(q.pts as [number, number][], x, y))); if (o) schlecht.push(`${wo}: ${b.boot.id} stößt bei ${Math.round(b.x)}, ${Math.round(b.y)} an (${o.kind})`); }
      const [a, b] = s.boote; if ((a.obstacle.pts as [number, number][]).some(([x, y]) => pointIn(b.obstacle.pts as [number, number][], x, y))) schlecht.push(`${wo}: Boote berühren sich`);
    }
    for (let i = 0; i < 3000; i++) { k.update(0.1, weitWeg, 0, s.wartet); s.update(0.1, k.auf === 1, weg); }
    if (auf < 30 || vorher > 0 || s.wartet || !s.boote.every((b) => b.da) || k.auf > 0) schlecht.push(`${wo}: offen nach ${auf.toFixed(0)} s, vorher ${vorher} m, fest ${s.boote.map((b) => b.da)}, danach ${k.auf}`);
    zeiten.push(`${wo} ${t.toFixed(0)} s`);
  }
  // eigenes Boot liegt im Weg: Sie halten an
  const p0 = h.stau![1], s = new Brueckenstau(p0, h.klapp![1], [findBoat('contessa32')!]), b = s.boote[0], vor = { x: b.x + 22 * Math.cos(b.psi), y: b.y + 22 * Math.sin(b.psi), loa: 10 };
  for (let i = 0; i < 600; i++) s.update(0.1, true, vor);
  if (b.v || b.weg > 6) schlecht.push(`hält nicht an: ${b.weg.toFixed(1)} m`);
  report('Boote vor der Klappbrücke', !schlecht.length, [...new Set(schlecht)].slice(0, 6).join('; ') || zeiten.join(', '));
}

// Revierkarten (Prototyp): Jeder Hafen liegt in genau einem Revier; sonst fehlt er in der Auswahl
if (dran()) {
  const ohne = PLANS.filter((p) => reviere.filter((r) => p.id in r.haefen).length !== 1).map((p) => p.id);
  report('Revierkarten', !ohne.length, ohne.length ? `fehlen: ${ohne.join(', ')} (npx tsx scripts/import-reviere.ts)` : `${PLANS.length} Häfen in ${reviere.length} Revieren`);
}

// Slip: beide Schenkel ziehen an derselben Klampe – doppelte Kraft gegenüber einer einfachen Leine gleicher Dehnung
if (dran()) {
  const s = initialState(0, 0, 0);
  const single: LineAttach = { bx: 0, by: 1, ax: 0, ay: 6, length: 4.9, tension: 0 };
  const slip: LineAttach = { bx: 0, by: 1, ax: 0, ay: 6, b2: [0, 1], length: 9.8, tension: 0 };
  const f1 = forces(p, s, calm, [], undefined, [single]), f2 = forces(p, s, calm, [], undefined, [slip]);
  report('Leine auf Slip', Math.abs(f2.Y / f1.Y - 2) < 0.05, `Querkraft ${f1.Y.toFixed(0)} N einfach, ${f2.Y.toFixed(0)} N auf Slip`);
  {
    // Leinenarbeit: Lose kommt schnell herein, unter Zug nur langsam; eine auslaufende Leine folgt dem Boot auch zurück
    const s = initialState(0, 0, 0, 0), m = new Mooring(p, h, 1); m.reset(h.tasks.frei, s, 1);
    const l = m.lines['achter-stb'], hol = (lose: number, zug: number) => { l.att = { bx: 0, by: 0, ax: s.x + 5, ay: s.y, length: 5 + lose, tension: zug }; for (let i = 0; i < 50; i++) m.haul('achter-stb', -1, 0.02); return 5 + lose - l.att.length; };
    const frei = hol(4, 0), leicht = hol(-0.05, 100), schwer = hol(-0.05, 1400);
    report('Dichtholen', frei > 1.1 && leicht < 0.32 && schwer < leicht / 2 && schwer > 0.05, `in 1 s: Lose ${frei.toFixed(2)} m, wenig Zug ${leicht.toFixed(2)} m, viel Zug ${schwer.toFixed(2)} m`);
    l.att = { bx: 0, by: 0, ax: s.x + 5, ay: s.y, length: 9, tension: 0 }; l.running = true;
    for (let i = 0; i < 250; i++) m.update(0.02);
    const nah = l.att?.length ?? NaN; s.x -= 3; m.update(0.02);
    report('Auslaufende Leine', Math.abs(nah - 5.3) < 0.05 && Math.abs((l.att?.length ?? NaN) - 8.3) < 0.05, `Lose durchgeholt auf ${nah.toFixed(2)} m, läuft wieder aus auf ${l.att?.length.toFixed(2)} m`);
  }
  {
    // Vindö 40: Nennsegelfläche 39,7 m² (Datenblätter), Masttopp rund 13 m über Wasser (Riss); alte Links auf die Vindö 50 Slup führen im Hafen zu ihr
    { const r = findBoat('vindo50', HARBOR_BOATS)!.rig, v40 = findBoat('vindo40', HARBOR_BOATS)!, nenn = (r.I * r.J + r.P * r.E) / 2, topp = buildRig(v40, DEFAULT_TRIMS).masts[0].top;
      report('Vindö 40', findBoat('vindo50', HARBOR_BOATS) === v40 && findBoat('vindo50')!.id === 'vindo50' && Math.abs(nenn - 39.7) < 1 && Math.abs(topp - 13) < 0.4, `${nenn.toFixed(1)} m², Masttopp ${topp.toFixed(1)} m`); }
    // Sunbeam 40 nach dem Werftzertifikat: Segelflächen, Masthöhe, Propeller 1 m hinter der Steuersäule, Klampen vor den Stufen des Badehecks
    const b = findBoat('sunbeam40', HARBOR_BOATS)!, p = buildManeuverParams(b), rig = buildRig(b, DEFAULT_TRIMS), flaeche = (r: string) => sailArea(rig.sails.find((q) => q.role === r)!);
    report('Sunbeam 40: Segel', Math.abs(flaeche('main') - 28.3) < 0.7 && Math.abs(flaeche('jib') - 48.3) < 1, `Groß ${flaeche('main').toFixed(1)} m², Genua ${flaeche('jib').toFixed(1)} m²`);
    report('Sunbeam 40: Masthöhe', Math.abs(rig.masts[0].top - 16) < 0.2, `${rig.masts[0].top.toFixed(2)} m über Wasser`);
    const rad = b.hull.loa * (0.5 - b.hull.optik!.rad!), klampe = new Mooring(p, buildHarbor(b), 1).cleatAt('heck', 1);
    report('Sunbeam 40: Heck', Math.abs(rad - p.propX - 1) < 0.25 && p.rudderX - (-b.hull.loa / 2) > 1.5 && klampe[0] > b.hull.loa * (0.5 - b.hull.badeheck!.von), `Propeller ${(rad - p.propX).toFixed(2)} m hinter dem Rad, Heck ragt ${(p.rudderX + b.hull.loa / 2).toFixed(2)} m hinter das Ruder`);
  }
  {
    // alle 20 s eine Panne: nie zweimal derselbe Spruch hintereinander, nach drei Pannen auch Wutanfälle
    let wuerfel = 0; const laune = new Skipperlaune(() => (wuerfel = (wuerfel + 0.37) % 1)), a = Array.from({ length: 24 }, (_, i) => laune.sagt('kai', i * 20));
    report('Skipper flucht', a.every((t, i) => !!t && (!i || t !== a[i - 1])) && new Set(a).size > 10, `${new Set(a).size} verschiedene Sprüche in ${a.length} Stößen`);
    const prost = Array.from({ length: 12 }, (_, i) => { laune.neu(); return laune.sagt('prost', 1000 + i * 60); });
    report('Trinksprüche beim Anlegebier', prost.every((p) => !!p) && new Set(prost).size === prost.length && prost.some((p) => /Rasmus|Neptun/.test(p!)), `${new Set(prost).size} verschiedene bei ${prost.length} Anlegern`);
    const beutel = new Spruchbeutel(['a', 'b', 'c'], () => 0.99), zug = Array.from({ length: 9 }, () => beutel.zieh());
    report('Sprüche der Crew', zug.every((w, i) => !i || w !== zug[i - 1]) && new Set(zug.slice(3, 6)).size === 3, zug.join(' '));
    // Annies Kiosk: An jedem der drei Stege holt jemand Hot Dogs, zu Fuß und in höchstens 40 s wieder an Bord
    await ladePlan('ochseninseln');
    const b = findBoat('hr352', HARBOR_BOATS)!, kp = buildManeuverParams(b), kh = buildPlanHarbor(b, PLANS.find((q) => q.id === 'ochseninseln')!), k = ANNIE;
    const lauf = k.stege.map(([a, e], i) => {
      // auf der freieren Seite längsseits
      const L = Math.hypot(e[0] - a[0], e[1] - a[1]), ux = (e[0] - a[0]) / L, uy = (e[1] - a[1]) / L, mitte = Math.min(L / 2, 12), quer = kp.beam / 2 + 1.35;
      const [x, y] = ([1, -1] as const).map((s) => [a[0] + ux * mitte - uy * quer * s, a[1] + uy * mitte + ux * quer * s]).sort((p, q) => Math.min(...kh.neighbors.map((n) => Math.hypot(n.x - q[0], n.y - q[1]))) - Math.min(...kh.neighbors.map((n) => Math.hypot(n.x - p[0], n.y - p[1]))))[0];
      const s = initialState(x, y, Math.atan2(uy, ux), 0), m = new Mooring(kp, kh, 2); m.reset(kh.tasks.frei, s, 2);
      const steg = stegAm(k, x, y, b.hull.loa), wer = m.zumKiosk(wegZumKiosk(k, steg, x, y));
      let t = 0, fort = false; while (!m.hotdogs && t < 90) { m.update(0.05); t += 0.05; fort ||= m.crew.some((c) => !!c.fort); }
      return { ok: steg === i && !!wer && m.hotdogs === wer && fort && t < 40 && m.allAboard() && !m.amKiosk, t };
    });
    report('Hot Dogs an allen drei Stegen', lauf.every((l) => l.ok) && stegAm(k, -520, -620, b.hull.loa) < 0, lauf.map((l) => `${l.t.toFixed(0)} s${l.ok ? '' : ' (!)'}`).join(', '));
    // Pølser in jedem dänischen Hafen mit Ablegen vom Kai: Jemand kommt über Steg und Land weg und wieder an Bord, ohne nasse Füße (Fugen bis 1,5 m zählen nicht)
    const poelser: string[] = []; let daenisch = 0;
    for (const c of PLANS.filter((q) => (q.land ?? 'DK') === 'DK' && q.id !== 'ochseninseln')) {
      await ladePlan(c.id); const h = buildPlanHarbor(b, c); if (!h.available.includes('ablegen')) continue;
      daenisch++; const s = { ...h.tasks.ablegen.start }, m = new Mooring(kp, h, 2); m.reset(h.tasks.ablegen, s, 2);
      const weg = wegAnLand(h, s.x, s.y, b.hull.loa / 2 + 5), wer = weg && m.zumKiosk(weg, (x, y) => wegAnLand(h, x, y, 3));
      const fest = (x: number, y: number) => h.areas.some((a) => punktIn(a.pts, x, y)) || h.areas.some((a) => naheAn(a.pts, x, y, 1.2));
      let t = 0, nass = 0; while (wer && !m.hotdogs && t < 90) { m.update(0.05); t += 0.05; const k = m.amKiosk; if (k?.job?.kind === 'kiosk' && !fest(k.wx, k.wy)) nass++; }
      if (!wer || !m.hotdogs || t > 45 || nass) poelser.push(`${c.id}: ${!weg ? 'kein Weg' : !m.hotdogs ? 'kommt nicht zurück' : nass ? `nass ${(nass * 0.05).toFixed(1)} s` : `${t.toFixed(0)} s`}`);
    }
    report('Pølser in dänischen Häfen', !poelser.length && daenisch > 15, `${daenisch} Häfen ${poelser.join(', ')}`);
    // Rauchfahne: Dampfer fährt mit 3,6 m/s nach Norden, der Wind weht mit 5 m/s nach Westen. Boot in Lee der Fahne ja, in Luv, weit weg oder bei Flaute nein
    const d = { x: 0, y: 0, psi: Math.PI / 2, v: 3.6 }, da = (x: number, y: number, w = 5) => imRuss(d, { x, y, psi: 0, loa: 10, beam: 3 }, -w, 0);
    report('Ruß des Dampfers', da(-40, -29) && !da(40, 29) && !da(40, 0) && !da(-40, 40) && !da(-200, -144) && !da(-40, -29, 0.5), 'nur in Lee und in der Fahne');
    const svea = [{ boat: findBoat('fellowship28', HARBOR_BOATS)!, x: 30, y: 0, psi: 0, name: ['Lille Svea', 'Flensburg'] as [string, string], bekannt: true as const }], ruf = (x: number, psi: number, u = 1, q = 0.999) => ausruf(svea, { x, y: 0, psi, u }, () => q);
    report('Skipper erkennt ein Boot', /Lille Svea/.test(ruf(0, 0) ?? '') && /Fellowship 28/.test(ruf(0, 0, 1, 0.7) ?? '') && !/vorne/.test(ruf(0, Math.PI) ?? 'vorne') && !ruf(-60, 0) && !ruf(0, 0, 0), ruf(0, 0) ?? '');
    laune.neu(); const heck = laune.sagt('heck', 0) ?? '';
    report('Skipper flucht über das Heck', /Heck|Hinten|hinten|HINTEN|Vorn/.test(heck) && dauer(heck) >= 5.5 && dauer(heck) <= 10, `${heck} (${dauer(heck).toFixed(1)} s)`);
    laune.neu(); const ruhig = laune.sagt('geschafft', 0), leine = laune.sagt('leine', 1), nochmal = laune.sagt('leine', 14), unterbricht = laune.sagt('schraube', 15, true), drein = laune.sagt('kai', 16), fest = laune.sagt('geschafft', 40);
    report('Skipper: Reihenfolge', ruhig === null && !!leine && nochmal === null && !!unterbricht && drein === null && !!fest, 'ohne Panne kein Wort, Leine höchstens alle 25 s, Schraube geht vor, am Ende erleichtert');
  }
}

// Scheinbarer Wind: Fahrtwind macht den halben Wind vorlicher; treibt das Boot bei Flaute mit dem Strom, weht genau der
// Strom als Fahrtwind (einmal, nicht doppelt)
if (dran()) {
  const halb = scheinbarerWind({ psi: 0, u: 5 * KN, v: 0 }, { windSpeed: 10 * KN, windFrom: -Math.PI / 2 });
  const grad = (halb.winkel * 180) / Math.PI;
  report('Scheinbarer Wind, halber Wind von Steuerbord', Math.abs(grad - 63.4) < 0.1 && Math.abs(halb.speed / KN - 11.18) < 0.01, `10 kn bei 5 kn Fahrt → ${(halb.speed / KN).toFixed(1)} kn aus ${grad.toFixed(0)}°`);
  const strom = { ...calm, current: [2 * KN, 0] as [number, number] };
  const s = initialState(0, 0, 0);
  for (let i = 0; i < 60000; i++) step(p, s, { throttle: 0, rudder: 0, bow: 0 }, strom, [], 0.02);
  const drift = scheinbarerWind(s, strom);
  report('Scheinbarer Wind im Strom', Math.abs(drift.speed / KN - 2) < 0.1 && Math.abs(drift.winkel) < 0.05, `Flaute, 2 kn Strom → ${(drift.speed / KN).toFixed(2)} kn von vorn`);
}

// Gleichmäßiger Strom trägt Boot und Wasser gemeinsam: Bei gleichem Wind über dem Wasser muss jedes Manöver genauso ablaufen
// wie ohne Strom. Vorher rechneten die Bewegungsgleichungen mit Fahrt über Grund, die Vindö kam bei 1,2 kn nicht mehr herum.
for (const id of ['vindo50ketch', 'hr352']) for (const segel of [false, true]) {
  const boot = cloneBoat(findBoat(id, HARBOR_BOATS)!), q = buildManeuverParams(boot);
  if (segel) q.sails = buildSailModel(boot);
  // unter Segeln: am Wind anlaufen, dann Ruder hart zur Wende; unter Maschine: aus der Ruhe im Wasser hart drehen
  const fahre = (c: [number, number]) => {
    const wx = (segel ? 12 * KN : 0) - c[0], wy = -c[1];
    const env = { windSpeed: segel ? Math.hypot(wx, wy) : 0, windFrom: Math.atan2(wy, wx), current: c };
    const s = initialState(0, 0, segel ? (-50 * Math.PI) / 180 : 0), u0 = segel ? 2.5 : 0;
    s.u = u0 + c[0] * Math.cos(s.psi) + c[1] * Math.sin(s.psi); s.v = -c[0] * Math.sin(s.psi) + c[1] * Math.cos(s.psi);
    for (let i = 0; i < 1500; i++) step(q, s, { throttle: segel ? 0 : 0.5, rudder: segel && i < 250 ? 0 : 0.6 }, env, [], 0.02);
    return { psi: (s.psi * 180) / Math.PI, x: s.x - c[0] * 30, y: s.y - c[1] * 30 };
  };
  const ohne = fahre([0, 0]);
  let dPsi = 0, dOrt = 0;
  for (let k = 0; k < 8; k++) {
    const m = fahre([1.2 * KN * Math.cos((k * Math.PI) / 4), 1.2 * KN * Math.sin((k * Math.PI) / 4)]);
    dPsi = Math.max(dPsi, Math.abs(m.psi - ohne.psi)); dOrt = Math.max(dOrt, Math.hypot(m.x - ohne.x, m.y - ohne.y));
  }
  report(`Manöver im Strom, ${boot.name}, ${segel ? 'Segel' : 'Maschine'}`, dPsi < 3 && dOrt < 1 && Math.abs(ohne.psi) > 30, `Kurs nach 30 s ${ohne.psi.toFixed(0)}°, mit 1,2 kn Strom aus acht Richtungen höchstens ${dPsi.toFixed(1)}° und ${dOrt.toFixed(2)} m anders`);
}

// Schwell am Kai: Eine Schiffswelle belastet kurze, dichte Leinen deutlich stärker als lange mit Springs; danach wird es ruhig
if (dran()) {
  const lage = { kn: 10, hoehe: 0.4, wand: true }, mittel = (name: string) => {
    const f = FAELLE.find((q) => q.name === name)!, r = [16, 20, 24, 28].map((abstand) => versuch('hr352', f, { ...lage, abstand }));
    return { last: r.reduce((n, q) => n + q.last, 0) / r.length, ende: Math.max(...r.map((q) => q.ende)) };
  };
  const kurz = mittel('kurz (0,5 m voraus), dicht'), lang = mittel('lang + Springs, dicht');
  report('Schwell am Kai', kurz.last > 2 * lang.last && Math.max(kurz.ende, lang.ende) < 0.02, `${(kurz.last / 1000).toFixed(1)} kN kurz, ${(lang.last / 1000).toFixed(1)} kN lang mit Springs`);
}

// Kräftedreieck: Bucht Heck → Poller zwischen Heck und Mitte → Mittelklampe, ablandig 12 kn, 30 % voraus (die Lektion
// empfiehlt 20–35 %; mit halber Kraft schwenkt jedes Boot nach etwa einer Minute weg). Das Boot muss 90 s lang parallel bleiben.
if (dran()) {
  const z = h.tasks.laengsseits.zone!;
  const s = initialState(z.x, z.y - 0.4, 0);
  const m = new Mooring(p, h, 1); m.reset(h.tasks.laengsseits, s, 1);
  const l = m.lines.bucht; l.side = 1;
  const want = s.x - 0.2 * b.hull.loa;
  const a = h.points.filter((q) => q.kind === 'poller').reduce((x, y) => (Math.abs(y.x - want) < Math.abs(x.x - want) ? y : x));
  (m as unknown as { makeFast: (...x: unknown[]) => void }).makeFast(l, a, false, 0.1);
  const env = { windSpeed: 12 * KN, windFrom: Math.PI / 2, current: [0, 0] as [number, number] };
  let schraeg = 0, gap = 0;
  for (let t = 0; t < 90; t += 1 / 120) {
    step(p, s, { throttle: 0.3, rudder: Math.max(-0.61, Math.min(0.61, -3 * s.psi - 14 * s.r)) }, env, h.obstacles, 1 / 120, [], m.attachments());
    m.update(1 / 120);
    schraeg = Math.max(schraeg, Math.abs(s.psi));
    gap = Math.max(gap, Math.min(...p.outline.map(([bx, by]) => QUAY_Y - (s.y + bx * Math.sin(s.psi) + by * Math.cos(s.psi)))));
  }
  report('Kräftedreieck', schraeg < (8 * Math.PI) / 180 && gap < 1, `90 s lang höchstens ${((schraeg * 180) / Math.PI).toFixed(1)}° zum Kai und ${gap.toFixed(2)} m Abstand`);
}

// Vorleine über einen Dalben, der nicht am Bug steht: Die Crew geht mit der Leine dorthin; zu weit ab bleibt sie an der Klampe
for (const [wo, x, quer, soll] of [['mittschiffs', 0, 1.5, true], ['am Heck', -4.2, 1.5, true], ['mittschiffs, 5 m ab', 0, 5, false]] as const) {
  const s = initialState(TURN_PILE.x - x, TURN_PILE.y - p.beam / 2 - quer, 0);
  const m = new Mooring(p, h, 1); m.reset(h.tasks.frei, s, 1);
  const dalben = h.points.find((q) => q.kind === 'dalbe' && Math.hypot(q.x - TURN_PILE.x, q.y - TURN_PILE.y) < 0.1)!;
  m.command('vor-bb', 'fest', { anchor: dalben });
  for (let t = 0; t < 25; t += 0.05) m.update(0.05);
  const l = m.lines['vor-bb'];
  report(`Vorleine, Dalben ${wo}`, !!l.att === soll && (!soll || (l.anchor === dalben && l.att!.bx > 4)), l.att ? `liegt über, ${l.att.length.toFixed(1)} m` : m.crew[0].status);
}

// Rückwärts in die Box, kein Dalben gewählt: Die Vorleine geht über den Dalben, sobald er am Heck bzw. mittschiffs vorbeikommt
if (dran()) {
  const z = h.tasks.box.zone!, s = initialState(z.x, z.y, z.psi + Math.PI);
  const ex = Math.cos(s.psi), ey = Math.sin(s.psi), m = new Mooring(p, h, 1);
  const dalben = h.points.filter((q) => q.kind === 'dalbe').sort((c, d) => Math.hypot(c.x - z.x, c.y - z.y) - Math.hypot(d.x - z.x, d.y - z.y))[0];
  const lx = (dalben.x - z.x) * ex + (dalben.y - z.y) * ey, side = -(dalben.x - z.x) * ey + (dalben.y - z.y) * ex > 0 ? 'bb' : 'stb';
  s.x = z.x + ex * lx; s.y = z.y + ey * lx; // der Dalben steht mittschiffs querab
  m.reset(h.tasks.frei, s, 1);
  m.command(`vor-${side}`, 'fest');
  for (let t = 0; t < 25; t += 0.05) m.update(0.05);
  report('Vorleine rückwärts in die Box', m.lines[`vor-${side}`].anchor?.kind === 'dalbe', m.lines[`vor-${side}`].att ? 'liegt über dem Dalben' : m.crew[0].status);
}

// Leine in der Schraube: Treibt sie unter der drehenden Schraube, wickelt sie sich; weit weg nicht
if (dran()) {
  const s = initialState(0, 0, 0);
  const m = new Mooring(p, h, 1); m.reset(h.tasks.frei, s, 1);
  const l = m.lines['achter-bb'];
  l.wet = { pts: Array.from({ length: 15 }, (_, i) => [p.propX + 0.05 * i, 0.02 * i] as [number, number]), len: 3 };
  const fouled = m.checkFoul(true, 1, () => 0);
  const m2 = new Mooring(p, h, 1); m2.reset(h.tasks.frei, s, 1);
  m2.lines['achter-bb'].wet = { pts: Array.from({ length: 15 }, (_, i) => [-20 - i, 5] as [number, number]), len: 3 };
  const far = m2.checkFoul(true, 1, () => 0);
  const idle = new Mooring(p, h, 1); idle.reset(h.tasks.frei, s, 1);
  idle.lines['achter-bb'].wet = { ...l.wet!, pts: l.wet!.pts.map((q) => [...q] as [number, number]) };
  const stopped = idle.checkFoul(false, 1, () => 0);
  report('Leine in der Schraube', !!fouled && !far && !stopped, `unter der Schraube ${fouled ? 'gewickelt' : 'frei'}, weit weg ${far ? 'gewickelt' : 'frei'}, Schraube steht: ${stopped ? 'gewickelt' : 'frei'}`);
}

// Anker: mit 5 : 1 hält er beim Eindampfen, mit 2 : 1 slippt er
if (dran()) {
  const hold = (scope: number) => {
    const s = initialState(0, -140, Math.PI / 2);
    const m = new Mooring(p, h, 2); m.reset(h.tasks.frei, s, 2);
    m.depth = 5;
    m.dropAnchor(); m.drain();
    const l = m.lines.anker;
    let dragged = 0;
    for (let t = 0; t < 60; t += 1 / 120) {
      if (l.running && l.att!.length >= scope * 5) m.belay('anker');
      step(p, s, { throttle: l.running ? -0.4 : -0.8, rudder: 0 }, calm, [], 1 / 120, [], m.attachments());
      m.update(1 / 120);
      if (!l.running && m.dragging) dragged += 1 / 120;
    }
    return dragged;
  };
  const good = hold(5), bad = hold(2);
  report('Anker', good < 1 && bad > 5, `5 : 1 slippt ${good.toFixed(0)} s, 2 : 1 slippt ${bad.toFixed(0)} s`);
}

// Heckanker (ADR 0051): bei langsamer Fahrt voraus werfen, Leine läuft aus, belegen; danach hält er das Boot gegen leichten Schub voraus
if (dran()) {
  const s = initialState(0, -140, Math.PI / 2);
  s.u = 0.8;
  const m = new Mooring(p, h, 2); m.reset(h.tasks.frei, s, 2);
  m.depth = 5; m.tiefeAn = () => 4;
  const fehler = m.dropAnchor('heckanker'); m.drain();
  const l = m.lines.heckanker, y0 = s.y;
  let gelaufen = 0, slippt = 0;
  for (let t = 0; t < 60; t += 1 / 120) {
    if (l.running && l.att!.length >= 20) { gelaufen = l.att!.length; m.belay('heckanker'); }
    step(p, s, { throttle: l.running ? 0.15 : 0.3, rudder: 0 }, calm, [], 1 / 120, [], m.attachments());
    m.update(1 / 120);
    if (!l.running && m.dragging) slippt += 1 / 120;
  }
  const weg = s.y - y0, tiefe = -(l.anchor?.z ?? 0);
  report('Heckanker', !fehler && gelaufen >= 20 && tiefe === 4 && weg < 24 && slippt < 1 && !m.lines.anker.att,
    `${fehler ?? 'fällt'} in ${tiefe} m, ${gelaufen.toFixed(0)} m gesteckt, Boot nach ${weg.toFixed(1)} m gehalten, slippt ${slippt.toFixed(0)} s`);
}

// Tiefe am Fels (ADR 0051): steil genug, dass der Kiel mit dem Bug am Fels frei bleibt; längsseits sitzt er auf; ein Stoß am Fels ist als solcher erkennbar
if (dran()) {
  const f = felsInsel(0, 0, 20, 12, 0, 3), kante = felsKante(f, 0), tief = (d: number) => felsTiefe(f, 0, kante + d);
  const bug = initialState(0, kante + p.loa / 2 + 0.8, -Math.PI / 2), laengs = initialState(0, kante + b.hull.draft * 0.7, 0);
  const sitzt = (s: ReturnType<typeof initialState>) => forces(p, { ...s, throttle: 0 } as typeof s, { ...calm, depthAt: (x: number, y: number) => felsTiefe(f, x, y) }, []).ground > 0;
  const fels = { pts: f.pts, closed: true, kind: 'kai' as const, fels: true as const }, s = initialState(0, kante + p.loa / 2 + 1, -Math.PI / 2), cs: Contact[] = [];
  s.u = 0.5;
  for (let t = 0; t < 5 && !cs.length; t += 1 / 120) step(p, s, { throttle: 0, rudder: 0 }, calm, [fels], 1 / 120, cs);
  report('Tiefe am Fels', tief(0) === 0 && tief(3) > 3 && !sitzt(bug) && sitzt(laengs) && !!cs[0]?.fels,
    `an der Kante ${tief(0)} m, 3 m davor ${tief(3).toFixed(1)} m; Bug am Fels ${sitzt(bug) ? 'sitzt auf' : 'frei'}, Kiel ${(b.hull.draft * 0.7).toFixed(1)} m vor der Kante ${sitzt(laengs) ? 'sitzt auf' : 'frei'}; Stoß ${cs[0] ? (cs[0].fels ? 'am Fels' : 'ohne Fels') : 'keiner'}`);
}

// Bug am Fels (ADR 0051): Die Crew steigt über den Bug auf den Fels, setzt je Seite einen Schärenhaken schräg voraus und kommt wieder an Bord
if (dran()) {
  const bug = -140 + p.loa / 2, fels = { pts: [[-20, bug + 0.6], [20, bug + 0.6], [20, bug + 30], [-20, bug + 30]] as [number, number][], closed: true, kind: 'kai' as const, fels: true as const };
  const hf = { ...h, land: [fels], obstacles: [fels], points: [] }, s = initialState(0, -140, Math.PI / 2);
  const m = new Mooring(p, hf, 2); m.reset(hf.tasks.frei, s, 2);
  m.command('vor-bb', 'fest'); m.command('vor-stb', 'fest');
  for (let t = 0; t < 60 && !(m.lines['vor-bb'].att && m.lines['vor-stb'].att); t += 1 / 20) m.update(1 / 20);
  const hk = (['vor-bb', 'vor-stb'] as const).map((id) => m.lines[id].anchor), an = m.crew.filter((c) => !c.aboard).length;
  const schraeg = hk.every((a, i) => a && a.kind === 'haken' && a.y > bug + 1 && (i === 0 ? a.x < -1 : a.x > 1));
  m.crew.forEach((c, i) => { if (!c.aboard) m.crewCommand(i); });
  for (let t = 0; t < 30 && !m.allAboard(); t += 1 / 20) m.update(1 / 20);
  report('Bug am Fels', schraeg && an >= 1 && m.allAboard() && m.hakenImFels().length === 2,
    `Haken ${hk.map((a) => (a ? `${a.kind} ${a.x.toFixed(1)}/${(a.y - bug).toFixed(1)}` : '–')).join(', ')}, ${an} an Land, danach ${m.allAboard() ? 'alle an Bord' : 'nicht alle an Bord'}`);
}

// Lektionen unter Motor: Die Vorführung kommt bis zum Ende, ohne Leine in der Schraube
{
  const alle = HARBOR_LESSONS.filter((l) => !l.setup.sails && !l.setup.mob);
  // linksdrehend: Radeffekt zur anderen Seite, die Vorführungen müssen trotzdem aufgehen
  for (const [boat, hand] of [['hr352', 'rechts'], ['contessa32', 'rechts'], ['hr352', 'links'], ['so349', 'rechts'], ['so349', 'links'], ['fellowship28', 'rechts'], ['cruiser2022', 'rechts'], ['avenir', 'rechts']] as const) {
    if (!dran()) continue;
    const bad: string[] = [], b = findBoat(boat, HARBOR_BOATS)!, ids = alle.filter((l) => !gehtNicht(l, b)).map((l) => l.id);
    for (const id of ids) {
      const r = runLesson(id, boat, 320, false, 0, hand);
      if (!r.done || r.fouls) bad.push(`${id} (Schritt ${r.step}/${r.steps}${r.fail ? ': ' + r.fail : ''})`);
      // Die Vorführung darf nicht zeigen, wovor die App warnt: einkuppeln, solange eine Leine im Wasser liegt
      if (r.nass > 0.05) bad.push(`${id} (${r.nass.toFixed(1)} s eingekuppelt mit Leine im Wasser)`);
    }
    report(`Vorführungen ${boat}${hand === 'links' ? ' linksdrehend' : ''}`, !bad.length, bad.length ? `nicht geschafft: ${bad.join(', ')}` : `${ids.length} Lektionen bis zum Ende`);
  }
}

// Vorführungen mit großem Drehkreis: Langkieler und Schoner brauchen mehr Anlauf und weitere Bögen. Sanft am Fender anlegen ist
// erlaubt (auch die HR 352 kommt auf 0,8 kn), die Boje muss ohne Berührung klappen
for (const [lektion, titel, stoss] of [['boje', 'Mooringboje', 0], ['ablandig', 'Ablandiger Wind', 0.9], ['manoeverplan', 'Manöverplan', 0.9], ['paeckchen', 'Päckchen', 0.9],
  ['box-rueckwaerts', 'Rückwärts in die Box', 1], ['radeffekt', 'Radeffekt', 0], ['kraeftedreieck', 'Kräftedreieck', 0.9], ['muring', 'Muring', 0.9],
  ['box-seitenwind', 'Box mit Seitenwind', 0.9], ['liegeplatz', 'Liegeplatz wählen', 0.9]] as const) {
  const werte = ['vindo40', 'vindo50ketch', 'schoner'].map((id) => ({ id, r: runLesson(lektion, id, 240) }));
  report(`${titel} mit Langkielern`, werte.every((w) => w.r.done && w.r.maxBump <= stoss && !w.r.fouls),
    werte.map((w) => `${w.id} ${w.r.done ? `${w.r.t.toFixed(0)} s` : `Schritt ${w.r.step}`}, ${w.r.bumps} Berührungen${w.r.bumps ? ` bis ${w.r.maxBump.toFixed(2)} kn` : ''}`).join(' · '));
}

// Avenir: läuft nach Auskunft eines Seglers rückwärts gut und gehorcht dem Ruder – nach beiden Seiten, trotz Radeffekt
if (dran()) {
  const kurs = (rudder: number) => {
    const p = buildManeuverParams(cloneBoat(findBoat('avenir', HARBOR_BOATS)!)), s = initialState();
    for (let t = 0; t < 30; t += 1 / 60) step(p, s, { throttle: -0.4, rudder }, { windSpeed: 0, windFrom: 0, current: [0, 0] }, [], 1 / 60);
    return (s.psi * 180) / Math.PI;
  };
  const a = kurs(0.4), b = kurs(-0.4), mitte = kurs(0);
  report('Avenir rückwärts', a < -5 && b > 5 && Math.abs(mitte) < 12, `nach 30 s langsam achteraus: Ruder ${a.toFixed(0)}° und ${b.toFixed(0)}°, mittschiffs ${mitte.toFixed(0)}°`);
}

// Doppelruder: Der Schraubenstrahl trifft die Ruder nicht – ein Gasstoß dreht das Boot kaum, mit Fahrt dreht es normal
if (dran()) {
  const grad = (id: string, u: number, thr: number) => {
    const p = buildManeuverParams(cloneBoat(findBoat(id, HARBOR_BOATS)!)), s = initialState(); s.u = u;
    for (let t = 0; t < 4; t += 1 / 120) step(p, s, { throttle: thr, rudder: 0.6, bow: 0 }, { windSpeed: 0, windFrom: 0, current: [0, 0] }, [], 1 / 120);
    return (Math.abs(s.psi) * 180) / Math.PI;
  };
  const zwei = grad('so349', 0, 1), eins = grad('cruiser2005', 0, 1), fahrt = grad('so349', 2, 0.6);
  report('Doppelruder', zwei < 0.4 * eins && fahrt > 3 * zwei, `Gasstoß 4 s mit Hartruder: ${zwei.toFixed(0)}° statt ${eins.toFixed(0)}° mit einem Ruder; mit 4 kn Fahrt ${fahrt.toFixed(0)}°`);
}

// Treiben ohne Fahrt: Die Sun Odyssey 349 dreht nach Erfahrung eines Seglers zügig mit dem Heck in den Wind
if (dran()) {
  const p = buildManeuverParams(cloneBoat(findBoat('so349', HARBOR_BOATS)!)), s = initialState();
  const env = { windSpeed: 15 * KN, windFrom: Math.PI / 2, current: [0, 0] as [number, number] };
  const winkel = () => ((env.windFrom - s.psi) * 180) / Math.PI; // Wind zum Bug, 180° = Heck im Wind
  let t = 0;
  for (; t < 60 && winkel() < 140; t += 1 / 60) step(p, s, { throttle: 0, rudder: 0 }, env, [], 1 / 60);
  const bis = t;
  for (; t < 90; t += 1 / 60) step(p, s, { throttle: 0, rudder: 0 }, env, [], 1 / 60);
  report('Heck in den Wind so349', bis > 8 && bis < 22 && winkel() > 160 && winkel() < 200, `15 kn querab: 140° nach ${bis.toFixed(0)} s, nach 90 s ${winkel().toFixed(0)}°`);
}

// Ruder und Fahrt: Bei wenig Fahrt greift das Ruder schlechter, und rückwärts dreht kein Boot auf einer Bootslänge
if (dran()) {
  const ruhe = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] }, dt = 1 / 60;
  const grundlage = (id: string) => ({ ...buildManeuverParams(cloneBoat(findBoat(id, HARBOR_BOATS)!)), walkAstern: 0, walkAhead: 0 });
  // Kursänderung auf der ersten Bootslänge, ausgekuppelt, Ruder hart
  const jeLaenge = (id: string, kn: number) => {
    const p = grundlage(id), s = initialState(); s.u = kn * KN;
    for (let t = 0, weg = 0; t < 60 && weg < p.loa; t += dt) { step(p, s, { throttle: 0, rudder: 0.61 }, ruhe, [], dt); weg += Math.hypot(s.u, s.v) * dt; }
    return (Math.abs(s.psi) * 180) / Math.PI;
  };
  // Drehkreis rückwärts mit rund 2 kn Anlauf, in Bootslängen
  const kreis = (id: string) => {
    const p = grundlage(id); let x0 = Infinity, x1 = -Infinity, lo = -1, hi = 0;
    // Gas, mit dem das Boot geradeaus 2 kn hält (eingabeln: ein schweres Boot braucht lange, bis die Fahrt steht)
    for (let i = 0; i < 8; i++) {
      const g = (lo + hi) / 2, v = initialState(); v.u = -2 * KN;
      for (let t = 0; t < 20; t += dt) step(p, v, { throttle: g, rudder: 0 }, ruhe, [], dt);
      if (v.u > -2 * KN) hi = g; else lo = g;
    }
    const gas = (lo + hi) / 2, s = initialState(); s.u = -2 * KN;
    for (let t = 0; t < 140; t += dt) { step(p, s, { throttle: gas, rudder: 0.61 }, ruhe, [], dt); if (t > 50) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); } }
    return (x1 - x0) / p.loa;
  };
  for (const id of ['so349', 'hr352']) {
    const l = jeLaenge(id, 1), s = jeLaenge(id, 4);
    report(`Ruder bei wenig Fahrt ${id}`, l < 0.6 * s, `erste Bootslänge mit 1 kn ${l.toFixed(0)}°, mit 4 kn ${s.toFixed(0)}°`);
  }
  for (const [id, von, bis] of [['so349', 1.5, 2.5], ['hr352', 1.5, 2.5], ['vindo50ketch', 3, 6]] as const) {
    const k = kreis(id);
    report(`Drehkreis rückwärts ${id}`, k > von && k < bis, `${k.toFixed(1)} Bootslängen (Modell: ${von}–${bis})`);
  }
}

// Saildrive: höchstens halb so viel Radeffekt wie mit Welle
if (dran()) {
  const heck = (saildrive: boolean) => {
    const b = cloneBoat(findBoat('cruiser2022', HARBOR_BOATS)!), s = initialState(); b.hull.saildrive = saildrive; const p = buildManeuverParams(b);
    for (let t = 0; t < 10; t += 1 / 120) step(p, s, { throttle: -1, rudder: 0, bow: 0 }, { windSpeed: 0, windFrom: 0, current: [0, 0] }, [], 1 / 120);
    return (Math.abs(s.psi) * 180) / Math.PI;
  };
  const sd = heck(true), welle = heck(false);
  report('Saildrive', sd > 0.2 && sd < 0.5 * welle, `voll zurück aus dem Stand, 10 s: ${sd.toFixed(1)}° statt ${welle.toFixed(1)}° mit Welle`);
}

// Seegang vor der Einfahrt: draußen giert das Boot, hinter der Mole nicht mehr; höhere See giert mehr, und nichts schwingt auf.
// Gemittelt über mehrere Zeitpunkte, weil der Zufall entscheidet, auf welcher Welle man einläuft
if (dran()) {
  for (const boot of ['hr352', 'contessa32', 'motorkreuzer34']) {
    const m = (hoehe: number) => { const r = [0, 7, 14, 21].map((phase) => einfahrt(boot, hoehe, 20, 5, { phase })); return { vor: r.reduce((a, q) => a + q.vor.gier, 0) / 4, innen: r.reduce((a, q) => a + q.innen.gier, 0) / 4, quer: Math.max(...r.map((q) => q.quer)) }; };
    const ohne = m(0), mittel = m(0.6), hoch = m(1.2);
    report(`Seegang ${boot}`, ohne.vor < 0.01 && mittel.vor > 1 && hoch.vor > 1.5 * mittel.vor && hoch.innen < 0.35 * hoch.vor && hoch.quer < 4,
      `Gieren bei 1,2 m: draußen ${hoch.vor.toFixed(1)}, innen ${hoch.innen.toFixed(1)} °/s; bei 0,6 m ${mittel.vor.toFixed(1)}; in der Einfahrt höchstens ${hoch.quer.toFixed(1)} m neben der Mitte`);
  }
  const see = { hoehe: 1, nach: Math.PI / 2 - 0.35, mole: UEBUNG_MOLE }, w = seeWellen(see)[1];
  const hs = (x: number, y: number) => { let q = 0; for (let t = 0; t < 600; t += 0.25) q += seegang(see, t)(x, y, 0).h ** 2; return 4 * Math.sqrt(q / 2400); };
  const aussen = hs(0, -110), becken = hs(0, -5), west = hs(-48, -20);
  report('Schutz der Mole', Math.abs(aussen - 1) < 0.05 && becken < 0.5 && west < 0.1 && molenSchutz(UEBUNG_MOLE, w, 120, -40) > 0.6, `Wellenhöhe draußen ${aussen.toFixed(2)} m, Beckenmitte ${becken.toFixed(2)} m, Westbecken ${west.toFixed(2)} m`);
}

// Seegang bis 2 m: höher heißt länger, nicht steiler; durch die Einfahrt läuft Schwell, wohin, hängt vom Wind ab
if (dran()) {
  const see = (hoehe: number, wind: number) => ({ hoehe, nach: ((90 - seeNach(wind)) * Math.PI) / 180, mole: UEBUNG_MOLE });
  const hs = (wind: number, x: number, y: number) => { let q = 0; for (let t = 0; t < 600; t += 0.25) q += seegang(see(2, wind), t)(x, y, 0).h ** 2; return 4 * Math.sqrt(q / 2400); };
  const steil = [0.5, 0.9, 1.2, 1.5, 2].map((h) => (h * seeWellen(see(h, 180))[1].k) / (2 * Math.PI));
  const ost = [hs(225, 42, -22), hs(225, -27, 12)], west = [hs(145, 42, -22), hs(145, -27, 12)];
  report('Seegang 2 m', Math.abs(hs(180, 0, -110) - 2) < 0.1 && Math.max(...steil) < 0.056 && ost[0] > 5 * ost[1] && west[1] > 5 * west[0],
    `steilste See 1:${(1 / Math.max(...steil)).toFixed(0)}; Schwell an Bojen und Boxen: Wind SW ${ost.map((v) => v.toFixed(2)).join(' / ')} m, Wind SO ${west.map((v) => v.toFixed(2)).join(' / ')} m`);
}

// Lektion „Einfahrt bei Seegang“: gelingt jedem Boot auf verschiedenen Wellen ohne Berührung; hinter der Mole ist es ruhiger.
// Wer draußen nicht ausrichtet, trifft die Mole
if (dran()) {
  const werte = HARBOR_BOATS.flatMap((b) => [0, 11, 23].map((phase) => ({ id: b.id, r: runLesson('einfahrt-seegang', b.id, 200, false, phase) })));
  const bad = werte.filter(({ r }) => !r.done || r.bumps || r.lauf[1].kn < 4);
  // Wellenhöhe im Mittel über alle Fahrten: Die höchste Welle einer einzelnen Fahrt ist Zufall
  const hub = (i: number) => werte.reduce((q, { r }) => q + (r.lauf[i]?.hub ?? 0), 0) / werte.length;
  const gier = werte.map(({ r }) => r.lauf[1]?.gier ?? 0);
  report('Einfahrt bei Seegang', !bad.length && hub(2) < 0.75 * hub(1), bad.length ? bad.map(({ id, r }) => `${id}: Schritt ${r.step} ${r.fail ?? ''} ${JSON.stringify(r.lauf)}`).join(', ') : `${werte.length} Fahrten, größte Drehrate ${Math.min(...gier).toFixed(1)} bis ${Math.max(...gier).toFixed(1)} °/s, Wellen am Boot ${hub(1).toFixed(2)} → ${hub(2).toFixed(2)} m`);
  const id = 'einfahrt-seegang', gut = PILOTS[id], werteText = HARBOR_LESSONS.find((l) => l.id === id)!.werte!({ lauf: werte[0].r.lauf } as LessonApi);
  report('Einfahrt: Nachbesprechung', /Mittel \d,\d kn.*Drehrate \d,\d/.test(werteText), werteText);
  PILOTS[id] = (a) => ({ throttle: 0.5, rudder: Math.max(-0.6, Math.min(0.6, 1.8 * (Math.PI / 2 - a.sim.psi) - 2.5 * a.sim.r)) });
  const r = runLesson(id, 'hr352', 200);
  PILOTS[id] = gut;
  report('Einfahrt ohne Ausrichten', !!r.fail?.startsWith('Mole berührt'), r.fail ?? 'kein Abbruch');
}

// Lektion „Einlaufen bei Nacht“: gelingt jedem Boot, höchstens ein sanfter Kontakt am Fender; ohne Lampe geht es nicht weiter
if (dran()) {
  const id = 'einlaufen-nacht', gut = PILOTS[id];
  const werte = HARBOR_BOATS.map((b) => ({ id: b.id, r: runLesson(id, b.id, 320) }));
  const bad = werte.filter(({ r }) => !r.done || r.fouls || r.bumps > 1 || r.maxBump > 0.5);
  report('Einlaufen bei Nacht', !bad.length, bad.length ? bad.map(({ id: b, r }) => `${b}: Schritt ${r.step} ${r.fail ?? ''} ${r.bumps}× ${r.maxBump.toFixed(2)} kn`).join(', ') : `${werte.length} Boote, stärkste Berührung ${Math.max(...werte.map(({ r }) => r.maxBump)).toFixed(2)} kn`);
  PILOTS[id] = (a, s, m, dt) => ({ ...gut(a, s, m, dt), lampe: undefined });
  const ohne = runLesson(id, 'hr352', 130);
  PILOTS[id] = gut;
  report('Dalben nur mit Lampe', ohne.step === 3, `ohne Lampe bleibt es bei Schritt ${ohne.step}`);
}

// Motorboot mit Schwell im freien Fahren: pendelt durch den Hafen, wartet auf freie Bahn und fährt das eigene Boot nicht an
if (dran()) {
  const fahre = (ich: (t: number) => { x: number; y: number; vy: number }, dauer: number) => {
    const p = new Pendler(...SCHWELL_PENDEL), boot = HARBOR_BOATS.find((b) => b.id === 'motorkreuzer34')!;
    let t = new Traffic(boot, p.cfg), fahrten = 0, nah = Infinity, welle = 0, lief = false;
    for (let z = 0; z < dauer; z += 1 / 30) {
      const e = { ...ich(z), loa: 11 }, neu = p.update(1 / 30, t, e);
      if (neu) t = new Traffic(boot, neu);
      if (p.faehrt) t.update(1 / 30);
      if (p.faehrt && !lief) fahrten++;
      lief = p.faehrt;
      nah = Math.min(nah, Math.hypot(t.x - e.x, t.y - e.y));
      const w = t.wellen(); if (w.length) welle = Math.max(welle, Math.abs(ueberlagert(w.map((s) => schiffsWellen(s, 0)))(e.x, e.y, 0).h));
    }
    return { fahrten, nah, welle };
  };
  const kai = fahre(() => ({ x: 28, y: 28, vy: 0 }), 300), imWeg = fahre(() => ({ x: 0, y: -8, vy: 0 }), 200);
  // losgefahren, dann treibt das eigene Boot in die Bahn und nach 60 s wieder heraus
  const quer = fahre((t) => ({ x: -20, y: t < 12 ? 20 : t < 22 ? 20 - 2.6 * (t - 12) : t < 80 ? -6 : 25, vy: t < 12 ? 0 : t < 22 ? -2.6 : 0 }), 240);
  report('Motorboot mit Schwell', kai.fahrten >= 4 && kai.welle > 0.15 && imWeg.fahrten === 0 && quer.nah > 11 && quer.fahrten >= 3,
    `am Kai ${kai.fahrten} Fahrten, Welle ${kai.welle.toFixed(2)} m; Bahn besetzt: ${imWeg.fahrten} Fahrten; in die Bahn getrieben: kleinster Abstand ${quer.nah.toFixed(0)} m, ${quer.fahrten} Fahrten`);
  const richtung = [180, 200, 240, 140, 0, 270].map(seeNach);
  report('Laufrichtung des Seegangs', richtung.join() === '0,20,35,-35,20,20', `Wind aus 180, 200, 240, 140, 0, 270° → See nach ${richtung.join(', ')}°`);
}

// Feuer der echten Häfen (aus OpenStreetMap) gegen die Dansk Fyrliste 2022 (Søfartsstyrelsen, 39. Ausgabe), von Hand
// abgeschrieben: Nummer (ohne: nächstes Feuer am Ort), Breite und Länge in Minuten, Farbe, Art, Wiederkehr
if (dran()) {
  type Zeile = [nr: string, breite: number, laenge: number, farbe: string, art: string, s?: number];
  const LISTE: Record<string, [grad: [number, number], Zeile[]]> = {
    aeroeskoebing: [[54, 10], [['C1078', 53.50, 24.84, 'R', 'Fl', 5], ['', 53.67, 24.63, 'G', 'Fl', 3], ['', 53.65, 24.65, 'R', 'Fl', 3], ['', 53.42, 24.78, 'G', 'F']]],
    marstal: [[54, 10], [['C1087.8', 51.43, 31.30, 'G', 'Oc', 5], ['C1088', 51.38, 31.33, 'G', 'F'], ['C1088.1', 51.25, 31.34, 'G', 'F'], ['C1087', 51.46, 31.56, 'W', 'Iso', 2], ['C1087.1', 51.58, 31.39, 'W', 'Iso', 4]]],
    faaborg: [[55, 10], [['C1004', 5.57, 14.34, 'R', 'F'], ['C1004.1', 5.67, 14.27, 'R', 'F'], ['C1005', 5.56, 14.27, 'G', 'Fl', 3], ['C1006', 5.54, 14.48, 'G', 'F']]],
    soenderborg: [[54, 9], [['C1115.5', 53.87, 47.47, 'G', 'F']]],
    // Christian X's Bro nur am Ostpfeiler (4537, 4539): Beim Westpfeiler passen in der Fyrliste Ecke und Breite nicht zusammen
    'soenderborg-stadt': [[54, 9], [['C1116.4', 54.41, 46.95, 'G', 'Fl', 5], ['C1117', 54.40, 46.86, 'R', 'Fl', 5], ['', 54.67, 47.00, 'R', 'Fl', 3], ['', 54.66, 47.00, 'G', 'Fl', 3]]],
    bagenkop: [[54, 10], [['C1708', 45.19, 40.18, 'G', 'Fl', 3], ['C1708.5', 45.17, 40.30, 'R', 'Fl', 3], ['C1710', 45.18, 40.40, 'W', 'Iso', 4], ['C1710.1', 45.17, 40.46, 'W', 'Iso', 4]]],
    birkholm: [[54, 10], []],
    svendborg: [[55, 10], [['C1595.6', 3.01, 36.91, 'G', 'F'], ['C1595.8', 3.16, 36.81, 'R', 'F'], ['C1596', 3.27, 36.83, 'G', 'Oc', 5], ['C1598', 3.45, 37.13, 'W', 'Q+LFl', 15], ['C1600', 3.54, 37.29, 'R', 'Fl', 3],
      ['C1595', 2.81, 36.61, 'G', 'F'], ['C1595.1', 2.74, 36.55, 'G', 'F'], ['C1594.3', 2.77, 36.40, 'G', 'Iso', 4], ['C1594.6', 3.16, 37.36, 'W', 'Iso', 2], ['C1594.7', 3.22, 37.53, 'W', 'Iso', 4]]],
    // Pula: kein amtliches Verzeichnis frei verfügbar. Rt Kumpar und Rt Kristo stimmen mit dem Führer der ACI-Marinas überein, die
    // übrigen stehen hier wie in OpenStreetMap; der Test hält nur fest, dass der Import sie richtig übernimmt
    pula: [[44, 13], [['E2720', 53.202, 47.412, 'G', 'Fl', 3], ['E2718', 53.424, 47.670, 'R', 'Fl', 3], ['E2721', 52.440, 49.464, 'R', 'Fl', 2], ['E2724', 52.410, 49.488, 'G', 'Fl', 2], ['E2721.2', 52.460, 49.518, 'R', 'Fl', 2],
      ['E2724.2', 52.428, 49.542, 'G', 'Fl', 2], ['E2726', 52.212, 49.494, 'R', 'Fl', 5], ['E2727', 52.566, 50.346, 'G', 'Fl', 2], ['E2728', 52.494, 50.778, 'W', 'Fl', 5]]],
    // Rovinj: nicht unabhängig geprüft, Webquellen zum Molenfeuer widersprechen sich; hält nur den Import aus OpenStreetMap fest
    rovinj: [[45, 13], [['E2680', 5.037, 37.767, 'W', 'Fl', 4], ['E2682', 5.081, 38.066, 'G', 'Fl', 3], ['E2684', 4.793, 38.014, 'R', 'Fl', 3], ['E2686', 4.581, 38.013, 'G', 'Fl', 5]]],
    // Mali Lošinj: wie in OpenStreetMap, nicht unabhängig geprüft
    losinj: [[44, 14], [['E3014', 31.994, 28.730, 'R', 'F'], ['E3019', 31.552, 26.909, 'G', 'Fl', 3], ['E3022', 33.000, 25.274, 'W', 'LFl', 8], ['E3024', 33.459, 25.799, 'G', 'Fl', 3], ['E3026', 33.651, 25.567, 'W', 'Fl', 3], ['E3028', 33.215, 26.576, 'R', 'Fl', 3], ['E3029', 32.131, 27.953, 'R', 'Fl', 4]]],
    // Split und Inseln: wie in OpenStreetMap, nicht unabhängig geprüft; zwei Baken vor Trogir brennen abweichend davon grün (siehe lichtFarbe im Import)
    split: [[43, 16], [['', 30.130, 25.300, 'R', 'F'], ['E3351', 30.229, 25.839, 'R', 'Fl', 2], ['E3350', 30.161, 25.955, 'R', 'Fl', 6], ['E3349', 30.068, 26.173, 'G', 'LFl', 6], ['E3356', 30.390, 26.300, 'W', 'Fl', 3], ['E3354', 30.274, 26.304, 'W', 'Fl', 8], ['', 30.175, 26.386, 'W', 'F'], ['563/E3348,2', 30.053, 26.591, 'W', 'Fl', 20], ['', 30.092, 26.725, 'R', 'F'], ['', 30.023, 26.770, 'R', 'F']]],
    trogir: [[43, 16], [['', 29.827, 12.071, 'G', 'F', 3], ['', 30.995, 13.665, 'R', 'Fl', 6], ['', 30.910, 13.863, 'G', 'Fl'], ['E3308', 30.722, 14.197, 'G', 'Fl', 2], ['', 30.918, 14.211, 'G', 'Fl'], ['', 30.875, 14.345, 'R', 'F'], ['', 30.872, 14.491, 'R', 'Fl', 2], ['', 30.815, 14.518, 'G', 'Fl', 2], ['', 30.825, 14.671, 'G', 'Fl', 2], ['', 30.869, 14.686, 'R', 'Fl', 2], ['', 30.885, 14.782, 'R', 'Fl', 2], ['', 31.018, 15.257, 'G', 'Fl']]],
    hvar: [[43, 16], [['E3406', 9.938, 26.256, 'G', 'Fl', 3], ['E3409', 9.603, 26.261, 'R', 'Fl', 3], ['E3408', 10.179, 26.465, 'G', 'Fl', 5], ['E3410', 9.391, 27.160, 'W', 'Fl', 4]]],
    vis: [[43, 16], [['', 3.697, 11.110, 'W', 'Fl', 5], ['E3438', 3.704, 11.347, 'G', 'Fl', 3], ['', 4.050, 11.581, 'G', 'Fl', 5], ['E3436', 4.574, 12.277, 'W', 'Fl', 4]]],
    komiza: [[43, 16], [['E3442', 2.671, 5.163, 'G', 'Fl', 3]]],
    milna: [[43, 16], [['E3344', 19.819, 26.065, 'R', 'Fl', 3], ['E3346', 19.622, 26.889, 'R', 'Fl', 5]]],
    korcula: [[42, 17], [['E3476', 57.794, 8.135, 'R', 'Fl', 2], ['E3477', 57.628, 8.217, 'G', 'Fl', 3], ['', 57.463, 8.269, 'G', 'Fl', 4.5], ['E3479', 57.164, 9.041, 'R', 'Fl', 5], ['E3478', 57.327, 9.045, 'G', 'Fl', 5]]],
    starigrad: [[43, 16], [['E3413.1', 10.929, 34.502, 'W', 'Fl', 3], ['E3413', 10.908, 34.614, 'G', 'Fl', 5], ['E3414', 11.027, 35.149, 'G', 'Fl', 2], ['E3415', 11.055, 35.489, 'W', 'Fl', 5], ['E3416', 11.047, 35.614, 'G', 'F']]],
    vrboska: [[43, 16], [['E3422', 10.833, 40.408, 'R', 'Fl', 3], ['E3420', 10.638, 41.151, 'W', 'Fl', 2], ['E3426', 11.434, 41.834, 'W', 'Fl', 5]]],
    bol: [[43, 16], [['', 15.667, 39.406, 'R', 'Fl', 5], ['E3400', 15.651, 39.452, 'G', 'Fl', 3]]],
    maslinica: [[43, 16], [['E3332', 23.714, 12.175, 'R', 'Fl', 3], ['', 23.874, 12.266, 'G', 'Fl', 2]]],
    sesula: [[43, 16], [['E3332', 23.714, 12.175, 'R', 'Fl', 3], ['', 23.874, 12.266, 'G', 'Fl', 2]]],
    vinogradisce: [[43, 16], []],
    stoncica: [[43, 16], [['E3432', 4.340, 15.278, 'W', 'Fl', 15]]],
    stiniva: [[43, 16], []],
    krknjasi: [[43, 16], [['', 25.907, 11.464, 'W', 'Fl', 5]]],
    lucice: [[43, 16], []],
    // Dubrovnik, Mljet und Lastovo: wie in OpenStreetMap, nicht unabhängig geprüft
    dubrovnik: [[42, 18], [['E3610', 38.389, 6.796, 'R', 'Fl', 3]]],
    gruz: [[42, 18], [['E3600', 40.232, 3.353, 'W', 'Fl', 6], ['E3601', 40.153, 4.717, 'R', 'Fl', 5], ['E3602', 39.976, 4.730, 'W', 'Fl', 2], ['E3601.7', 40.093, 4.768, 'W', 'Iso', 2], ['E3601.5', 40.027, 4.838, 'G', 'Fl', 5], ['E3602.1', 39.473, 5.144, 'R', 'Fl', 4], ['E3602.1', 39.467, 5.182, 'R', 'Fl', 4], ['E3604', 40.343, 5.625, 'R', 'Fl', 3]]],
    komolac: [[42, 18], [['', 40.223, 7.337, 'R', 'F']]],
    cavtat: [[42, 18], [['E3614', 35.159, 12.273, 'W', 'Fl', 2]]],
    sipan: [[42, 17], [['E3578', 43.745, 51.633, 'R', 'Fl', 5]]],
    lopud: [[42, 17], []],
    polace: [[42, 17], []],
    pomena: [[42, 17], [['E3535.5', 47.691, 19.886, 'W', 'Fl', 10]]],
    okuklje: [[42, 17], [['E3537.5', 43.570, 40.218, 'R', 'Fl', 2], ['E3537.6', 43.637, 40.267, 'G', 'Fl', 2], ['', 43.593, 40.375, 'G', 'F'], ['E3537.4', 43.759, 40.855, 'W', 'Fl', 5]]],
    skrivenaluka: [[42, 16], [['E3544', 43.459, 53.070, 'W', 'Fl', 10], ['E3545', 43.816, 53.166, 'R', 'Fl', 3]]],
    zaklopatica: [[42, 16], [['E3553', 46.523, 52.681, 'R', 'Fl', 3], ['', 46.341, 53.688, 'R', 'F']]],
    // Kvarner: wie in OpenStreetMap, nicht unabhängig geprüft
    cres: [[44, 14], [['E2784', 57.581, 23.445, 'R', 'Fl', 6], ['E2792', 57.329, 23.511, 'G', 'Fl', 3], ['E2788', 57.386, 24.247, 'R', 'Fl', 3], ['', 57.431, 24.531, 'W', 'Fl', 3], ['', 56.952, 24.710, 'G', 'Fl', 5], ['', 56.973, 24.762, 'R', 'Fl', 5]]],
    rab: [[44, 14], [['E2986', 45.083, 45.293, 'R', 'Fl', 2], ['E2984', 44.947, 45.522, 'G', 'Fl', 2], ['E2988', 45.342, 45.780, 'G', 'Fl', 2], ['', 45.307, 45.785, 'R', 'Fl', 2], ['E2992', 45.199, 45.798, 'R', 'Fl', 1.5], ['E2994', 45.096, 45.925, 'G', 'Fl', 2], ['E2995', 44.575, 46.143, 'W', 'Fl', 10]]],
    krk: [[45, 14], [['E2876', 1.490, 34.548, 'G', 'Fl', 3], ['E2874', 1.436, 34.565, 'R', 'Fl', 4]]],
    ilovik: [[44, 14], [['', 28.096, 32.454, 'W', 'IQ'], ['E3043', 27.698, 32.954, 'W', 'Fl', 3], ['E3042', 27.617, 33.411, 'W', 'Fl', 3]]],
    krivica: [[44, 14], []],
    balvanida: [[44, 14], []],
    // Smålandsfahrwasser und besonders schöne Häfen: wie in OpenStreetMap, nicht unabhängig geprüft
    // Elbe und Weser: wie in OpenStreetMap, nicht unabhängig geprüft
    'hamburg': [[53, 9], [['', 32.622, 58.414, 'W', 'Iso', 4], ['', 32.348, 58.681, 'G', 'F'], ['', 32.341, 58.772, 'R', 'F'], ['', 32.487, 58.964, 'W', 'Oc', 15], ['', 32.225, 59.118, 'G', 'F'], ['', 32.213, 59.232, 'R', 'F'], ['', 32.169, 59.312, 'G', 'F'], ['', 32.042, 59.409, 'R', 'F'], ['', 32.070, 59.429, 'G', 'F'], ['', 32.083, 59.579, 'R', 'F'], ['', 32.129, 59.666, 'G', 'F'], ['', 32.135, 59.834, 'R', 'F']]],
    'wedel': [[53, 9], [['', 34.052, 39.421, 'G', 'Q', 1], ['', 34.330, 39.496, 'R', 'Q', 1], ['B1544', 34.276, 40.517, 'R', 'F'], ['B1544', 34.279, 40.537, 'G', 'F'], ['', 34.180, 40.600, 'R', 'Oc', 9], ['B1545', 34.245, 40.759, 'R', 'F'], ['B1545', 34.250, 40.777, 'G', 'F'], ['', 34.101, 41.957, 'R', 'F'], ['', 34.107, 41.978, 'G', 'F'], ['', 33.812, 42.184, 'G', 'Fl', 4]]],
    'glueckstadt': [[53, 9], [['', 46.642, 23.760, 'R', 'Oc', 9], ['B1478', 47.099, 24.504, 'R', 'F'], ['B1478.1', 47.066, 24.521, 'G', 'F'], ['B1476', 47.117, 24.542, 'R', 'Oc', 6]]],
    'stade': [[53, 9], []],
    'bremerhaven': [[53, 8], [['', 33.142, 33.596, 'G', 'F'], ['B1264', 33.219, 33.597, 'G', 'F'], ['', 32.574, 33.630, 'W', 'Fl', 4], ['', 32.584, 33.654, 'W', 'Q', 10], ['', 33.024, 33.726, 'W', 'Q'], ['', 32.258, 33.943, 'G', 'Q', 1], ['B1268', 32.667, 34.188, 'W', 'Iso', 4], ['B1268.1', 32.779, 34.206, 'W', 'Iso', 4], ['', 32.290, 34.330, 'R', 'Q', 1], ['', 32.269, 34.382, 'W', 'Q', 15], ['', 32.174, 34.418, 'W', 'Q', 15], ['B1274', 32.153, 34.480, 'R', 'F'], ['B1275', 32.099, 34.504, 'G', 'F'], ['B1257', 31.882, 34.524, 'W', 'Oc', 6], ['B1257.1', 31.990, 34.774, 'W', 'Oc', 6]]],
    'hooksiel-aussen': [[53, 8], [['', 38.589, 5.191, 'R', 'LFl', 6], ['', 38.597, 5.573, 'G', 'Fl', 4]]],
    'stromkaje': [[53, 8], [['', 35.362, 30.822, 'W', 'Q', 10], ['', 34.989, 31.185, 'W', 'Q', 10], ['', 34.910, 31.316, 'G', 'Oc', 4], ['', 34.572, 31.594, 'W', 'Q', 10], ['', 34.416, 31.859, 'G', 'Oc', 4]]],
    'vegesack': [[53, 8], [['', 9.920, 37.240, 'W', 'Q+LFl', 15], ['', 10.016, 37.415, 'W', 'Q', 15]]],
    'fedderwardersiel': [[53, 8], [['', 35.949, 21.500, 'G', 'F']]],
    // Flensburger Förde: wie in OpenStreetMap, nicht unabhängig geprüft
    'flensburg': [[54, 9], [['C1180.1', 48.201, 26.009, 'G', 'Iso', 4], ['C1180', 48.229, 26.066, 'G', 'Iso', 4]]],
    'flensburg-museum': [[54, 9], [['C1180.1', 48.201, 26.009, 'G', 'Iso', 4], ['C1180', 48.229, 26.066, 'G', 'Iso', 4]]],
    'quellental': [[54, 9], [['', 50.376, 31.491, 'W', 'F'], ['', 50.369, 31.526, 'W', 'F']]],
    'bockholmwik': [[54, 9], [['', 49.890, 36.827, 'R', 'F'], ['', 49.892, 36.847, 'G', 'F']]],
    'langballigau': [[54, 9], [['C1126.', 49.281, 39.239, 'W', 'Oc', 9], ['C1126.1', 49.252, 39.243, 'W', 'Oc', 9]]],
    'schleimuende': [[54, 10], [['', 40.360, 1.972, 'W', 'Oc', 4], ['', 40.346, 2.050, 'W', 'Oc', 4], ['', 40.286, 2.176, 'W', 'LFl', 20]]],
    'maasholm': [[54, 9], [['', 40.819, 59.478, 'R', 'Fl', 5], ['', 40.811, 59.512, 'G', 'Fl', 4]]],
    'gelting': [[54, 9], [['C1115.1', 45.114, 51.756, 'W', 'Iso', 4], ['C1115', 45.130, 51.771, 'W', 'Iso', 4]]],
    // nur ferne Feuer der Förde (Auswahl), wie in OpenStreetMap, nicht unabhängig geprüft
    'ochseninseln': [[54, 9], [['C1140', 54.110, 36.862, 'R', 'Iso', 2], ['C1176', 48.306, 26.805, 'G', 'Oc', 4], ['C1140.1', 54.357, 37.340, 'R', 'Iso', 4], ['C1136', 53.610, 38.435, 'W', 'Iso', 2], ['C1180', 48.229, 26.066, 'G', 'Iso', 4]]],
    'graasten': [[54, 9], [['C1160.1', 55.130, 35.863, 'G', 'F'], ['C1160', 55.116, 35.869, 'G', 'F'], ['C1155', 54.603, 36.185, 'R', 'Fl', 3]]],
    'egernsund': [[54, 9], [['C1146.1', 54.392, 35.647, 'R', 'F'], ['C1146', 54.381, 35.657, 'R', 'F'], ['C1160.1', 55.130, 35.863, 'G', 'F'], ['C1160', 55.116, 35.869, 'G', 'F'], ['C1154.6', 54.424, 35.932, 'R', 'Fl', 3], ['C1154.6', 54.438, 35.941, 'R', 'Fl', 3], ['C1154', 54.417, 35.959, 'G', 'Fl', 3], ['C1154', 54.431, 35.969, 'G', 'Fl', 3], ['C1155', 54.603, 36.185, 'R', 'Fl', 3], ['C1140', 54.110, 36.862, 'R', 'Iso', 2], ['C1137', 53.873, 36.955, 'G', 'F']]],
    'marinaminde': [[54, 9], [['C1154', 54.417, 35.959, 'G', 'Fl', 3], ['C1140', 54.110, 36.862, 'R', 'Iso', 2], ['C1137', 53.873, 36.955, 'G', 'F'], ['C1140.1', 54.357, 37.340, 'R', 'Iso', 4]]],
    'hoeruphav': [[54, 9], [['C1115.4', 54.345, 53.398, 'G', 'Fl', 3]]],
    // Middelfart ebenso
    // Kongebro (Durchfahrtsfeuer der alten Brücke) und Palmižana: wie in OpenStreetMap, nicht unabhängig geprüft
    kongebro: [[55, 9], [['C0930.12', 30.929, 42.431, 'R', 'Fl', 3], ['C0930.41', 31.046, 42.589, 'W', 'Iso', 4]]],
    harriersand: [[53, 8], [['', 19.768, 29.210, 'R', 'Iso', 4], ['', 19.440, 29.845, 'W', 'Oc', 6]]],
    palmizana: [[43, 16], [['E3405', 10.093, 23.701, 'W', 'Fl', 10]]],
    'middelfart': [[55, 9], [['C0928', 30.483, 43.481, 'G', 'F']]],
    'middelfart-nyhavn': [[55, 9], [['C0928', 30.483, 43.481, 'G', 'F']]],
    'middelfart-marina': [[55, 9], [['C0964', 29.516, 43.407, 'G', 'F']]],
    omoe: [[55, 11], [['C1638', 10.332, 9.644, 'W', 'Oc', 5], ['C1641.1', 10.337, 10.302, 'W', 'F'], ['C1641', 10.411, 10.367, 'R', 'F']]],
    agersoe: [[55, 11], [['C1642', 12.659, 11.940, 'G', 'F']]],
    vejroe: [[55, 11], [['C1732', 2.312, 22.153, 'W', 'Oc', 5]]],
    femoe: [[54, 11], [['C1740', 58.338, 30.765, 'R', 'F'], ['C1742', 58.318, 30.916, 'W', 'F'], ['C1744', 58.313, 30.981, 'W', 'F']]],
    dybvig: [[54, 11], [['C1736.1', 56.743, 26.077, 'R', 'F'], ['C1736', 56.677, 26.100, 'R', 'F']]],
    karrebaeksminde: [[55, 11], [['C1789', 10.522, 38.221, 'R', 'Fl', 3], ['C1792', 10.486, 38.263, 'G', 'Fl', 3], ['C1788', 10.583, 38.556, 'W', 'Oc', 10]]],
    vordingborg: [[55, 11], [['C1814.1', 0.275, 54.842, 'R', 'F'], ['C1814', 0.241, 54.918, 'R', 'F'], ['C1815', 0.676, 55.297, 'R', 'F']]],
    stubbekoebing: [[54, 12], [['C1857', 53.552, 2.713, 'G', 'F'], ['C1857.1', 53.499, 2.723, 'G', 'F']]],
    nyord: [[55, 12], [['C1838', 2.330, 11.612, 'R', 'F']]],
    troense: [[55, 10], [['C1614', 2.046, 38.841, 'W', 'Iso', 2], ['C1612', 2.407, 39.019, 'W', 'F'], ['C1634.1', 1.693, 39.201, 'R', 'Iso', 4], ['C1634', 1.667, 39.404, 'R', 'Iso', 2], ['', 2.051, 39.874, 'R', 'Fl', 5]]],
    kerteminde: [[55, 10], [['C1531.1', 26.976, 39.599, 'R', 'Iso', 4], ['C1531', 26.990, 39.680, 'R', 'Iso', 2], ['C1530.4', 27.218, 40.092, 'G', 'F'], ['C1530.6', 27.245, 40.155, 'R', 'Fl', 3]]],
    hoorn: [[52, 5], [['', 37.965, 3.844, 'R', 'F'], ['', 37.991, 3.900, 'G', 'F']]],
    hindeloopen: [[52, 5], [['', 57.012, 23.931, 'G', 'Iso', 4], ['', 56.717, 24.134, 'G', 'F'], ['', 56.722, 24.151, 'R', 'F']]],
    workum: [[52, 5], [['', 57.580, 24.112, 'G', 'Iso', 4], ['', 57.578, 24.185, 'G', 'F']]],
    middelburg: [[51, 3], []],
    greetsiel: [[53, 7], []],
    vrsar: [[45, 13], [['E2674', 9.224, 35.630, 'W', 'Fl', 2], ['', 9.014, 35.822, 'R', 'Fl', 2], ['E2676', 8.926, 35.976, 'W', 'Fl', 5]]],
    velilosinj: [[44, 14], [['E3016', 31.428, 30.086, 'R', 'Fl', 3]]],
    // Zeeland und Deutsche Bucht: wie in OpenStreetMap, nicht unabhängig geprüft
    veere: [[51, 3], [['', 33.342, 39.753, 'G', 'Iso', 4], ['', 33.006, 40.172, 'R', 'Fl', 6], ['', 32.877, 40.281, 'G', 'F'], ['', 32.824, 40.350, 'R', 'F'], ['', 32.840, 40.445, 'R', 'LFl', 5], ['', 33.091, 40.559, 'R', 'Iso', 4], ['', 33.349, 40.559, 'R', 'LFl', 8], ['', 33.015, 40.604, 'G', 'Q'], ['', 32.749, 40.606, 'R', 'LFl', 8], ['', 33.320, 40.687, 'G', 'LFl', 8], ['', 33.024, 40.750, 'G', 'Iso', 4], ['', 32.420, 40.789, 'R', 'LFl', 5], ['', 33.425, 40.849, 'W', 'Q'], ['', 32.764, 40.902, 'G', 'Iso', 6]]],
    zierikzee: [[51, 3], [['', 37.707, 53.835, 'R', 'Iso', 4], ['', 37.692, 55.520, 'W', 'Iso', 3], ['', 37.842, 55.603, 'W', 'Iso', 3]]],
    goes: [[51, 3], []],
    // wie in OpenStreetMap, nicht unabhängig geprüft
    'enkhuizen-naviduct': [[52, 5], [['', 41.693, 17.138, 'R', 'F'], ['', 41.736, 17.186, 'G', 'F'], ['', 41.272, 17.483, 'G', 'Iso', 2], ['', 41.963, 17.583, 'R', 'F'], ['', 41.798, 17.599, 'G', 'Q'], ['', 41.977, 17.626, 'G', 'F']]],
    'vlissingen-sluis': [[51, 3], [['B0202', 26.385, 36.055, 'R', 'F'], ['', 26.390, 36.335, 'W', 'Q', 15], ['B0202.2', 26.415, 36.375, 'G', 'F']]],
    vlissingen: [[51, 3], [['', 26.688, 33.738, 'R', 'Q'], ['', 26.362, 33.783, 'W', 'VQ', 5], ['B0192', 26.431, 34.145, 'R', 'Oc', 5], ['B0200', 26.370, 34.521, 'R', 'Iso', 3], ['B0192.1', 26.301, 34.557, 'W', 'Oc', 5], ['', 26.322, 34.576, 'R', 'F'], ['', 26.323, 34.664, 'G', 'F']]],
    brouwershaven: [[51, 3], []],
    haringvreter: [[51, 3], [['', 32.840, 40.445, 'R', 'LFl', 5], ['', 33.091, 40.559, 'R', 'Iso', 4], ['', 33.349, 40.559, 'R', 'LFl', 8], ['', 33.015, 40.604, 'G', 'Q'], ['', 32.749, 40.606, 'R', 'LFl', 8], ['', 33.320, 40.687, 'G', 'LFl', 8], ['', 33.024, 40.750, 'G', 'Iso', 4], ['', 32.420, 40.789, 'R', 'LFl', 5], ['', 33.425, 40.849, 'W', 'Q'], ['', 32.764, 40.902, 'G', 'Iso', 6], ['', 33.281, 41.126, 'R', 'LFl', 5], ['', 33.136, 41.481, 'G', 'LFl', 5], ['', 32.912, 41.614, 'R', 'LFl', 8], ['', 32.719, 41.764, 'R', 'LFl', 5], ['', 32.801, 41.862, 'G', 'LFl', 8], ['', 32.390, 41.954, 'G', 'LFl', 5]]],
    norderney: [[53, 7], [['', 41.707, 9.003, 'R', 'Fl', 9], ['B1074', 41.872, 9.872, 'R', 'Oc', 9], ['', 41.898, 10.500, 'W', 'VQ', 0.6]]],
    hoernum: [[54, 8], [['B1735', 45.245, 17.532, 'W', 'Fl', 9], ['B1738', 45.520, 17.795, 'G', 'F'], ['B1738.6', 45.542, 17.900, 'R', 'F']]],
    hooksiel: [[53, 8], []],
    // Oudeschild: wie in OpenStreetMap, nicht unabhängig geprüft; die weißen Notlichter an der Einfahrt fehlen mit Absicht
    oudeschild: [[53, 4], [['B0881', 2.332, 51.174, 'R', 'F'], ['', 2.362, 51.194, 'G', 'F'], ['', 2.401, 50.953, 'W', 'Oc', 6], ['', 2.230, 51.527, 'R', 'Iso', 8]]],
    // Vlieland: wie in OpenStreetMap, nicht unabhängig geprüft
    vlieland: [[53, 5], [['B0898', 17.678, 5.483, 'R', 'F'], ['B0896', 17.682, 5.512, 'G', 'F'], ['', 17.629, 5.205, 'R', 'Fl', 10], ['', 17.582, 5.617, 'R', 'Iso', 4], ['', 17.842, 5.905, 'G', 'Q']]],
    // Terschelling: Hafenfeuer wie in OpenStreetMap; der Brandaris stimmt in Kennung und Höhe mit veröffentlichten Angaben überein (Fl 5 s, rund 56 m)
    terschelling: [[53, 5], [['B0904', 21.619, 12.854, 'W', 'Fl', 5], ['B0908', 21.259, 13.088, 'R', 'F'], ['B0912', 21.269, 13.193, 'G', 'F'], ['', 21.858, 13.326, 'R', 'F'], ['', 21.832, 13.349, 'G', 'F']]],
    // Enkhuizen: wie in OpenStreetMap, nicht unabhängig geprüft
    enkhuizen: [[52, 5], [['', 42.287, 18.231, 'R', 'F'], ['', 42.321, 18.303, 'G', 'F'], ['', 42.300, 18.357, 'G', 'Iso', 8], ['', 41.930, 17.762, 'R', 'Iso', 2]]],
    // Medemblik: wie in OpenStreetMap, nicht unabhängig geprüft; Stadthafen und Marina teilen sich einen Plan
    medemblik: [[52, 5], [['', 46.477, 6.791, 'G', 'F'], ['', 46.462, 6.826, 'R', 'F'], ['', 46.430, 6.752, 'W', 'Oc', 5], ['', 46.286, 7.108, 'R', 'F'], ['', 46.310, 7.109, 'G', 'F']]],
    'medemblik-marina': [[52, 5], [['', 46.477, 6.791, 'G', 'F'], ['', 46.462, 6.826, 'R', 'F'], ['', 46.430, 6.752, 'W', 'Oc', 5], ['', 46.286, 7.108, 'R', 'F'], ['', 46.310, 7.109, 'G', 'F']]],
    // Lemmer: wie in OpenStreetMap, nicht unabhängig geprüft; Hafen und Ort teilen sich einen Plan
    lemmer: [[52, 5], [['', 50.147, 42.016, 'G', 'Iso', 8], ['', 50.155, 42.204, 'G', 'Iso', 4], ['', 50.133, 42.210, 'W', 'Iso', 8], ['', 50.173, 42.764, 'W', 'Iso', 8]]],
    'lemmer-ort': [[52, 5], [['', 50.147, 42.016, 'G', 'Iso', 8], ['', 50.155, 42.204, 'G', 'Iso', 4], ['', 50.133, 42.210, 'W', 'Iso', 8], ['', 50.173, 42.764, 'W', 'Iso', 8]]],
    // Stavoren: wie in OpenStreetMap, nicht unabhängig geprüft
    stavoren: [[52, 5], [['', 53.183, 21.148, 'R', 'F'], ['', 53.159, 21.230, 'G', 'F'], ['', 53.282, 21.456, 'W', 'Iso', 4], ['', 52.577, 21.503, 'R', 'F'], ['', 52.584, 21.633, 'G', 'F']]],
    // Ankerbuchten: Feuer wie in OpenStreetMap, nicht unabhängig geprüft
    dyvig: [[55, 9], [['C1066.5', 2.532, 42.153, 'G', 'F', 4]]],
    korshavn: [[55, 10], [['C0888', 36.235, 36.456, 'R', 'Oc', 5]]],
    thuroebund: [[55, 10], [['', 2.051, 39.874, 'R', 'Fl', 5], ['C1624', 2.075, 40.151, 'R', 'F'], ['C1624.1', 2.050, 40.311, 'R', 'F']]],
    lindelse: [[54, 10], []],
    // Cadzand-Bad: wie in OpenStreetMap, nicht unabhängig geprüft
    cadzand: [[51, 3], [['B0158', 22.860, 22.900, 'G', 'F'], ['B0157.5', 22.823, 22.920, 'R', 'F'], ['', 23.085, 23.071, 'W', 'Mo', 8]]],
    // Cuxhaven: wie in OpenStreetMap, nicht unabhängig geprüft
    cuxhaven: [[53, 8], [['', 52.836, 42.126, 'G', 'Q', 1], ['B1363', 52.701, 42.175, 'W', 'F'], ['B1363.2', 52.633, 42.258, 'W', 'F'], ['', 52.441, 42.485, 'W', 'F'], ['B1360', 52.321, 42.499, 'W', 'F'], ['', 52.423, 42.509, 'W', 'F'], ['B1368', 52.274, 42.753, 'W', 'F'], ['B1370', 52.237, 42.805, 'W', 'F'], ['B1374', 52.025, 43.112, 'W', 'F']]],
    // Borkum: wie in OpenStreetMap, nicht unabhängig geprüft
    borkum: [[53, 6], [['', 33.265, 44.473, 'G', 'Oc', 12], ['', 33.769, 44.867, 'W', 'Fl'], ['', 33.738, 44.888, 'W', 'Fl'], ['', 33.472, 44.941, 'R', 'F'], ['', 33.486, 45.051, 'G', 'F'], ['', 33.556, 45.423, 'G', 'Fl', 4]]],
    // Helgoland: wie in OpenStreetMap, nicht unabhängig geprüft
    helgoland: [[54, 7], [['B1312', 10.912, 52.938, 'W', 'Fl', 5], ['', 10.824, 52.997, 'R', 'F'], ['B1324.1', 10.790, 53.330, 'R', 'Oc', 6], ['B1324', 10.777, 53.365, 'R', 'Oc', 6], ['B1325.2', 10.731, 53.391, 'W', 'F'], ['B1325', 10.712, 53.434, 'W', 'F'], ['', 10.367, 53.562, 'W', 'Q', 10], ['', 10.345, 53.627, 'W', 'Q', 10], ['B1318.2', 10.332, 53.890, 'G', 'F'], ['B1320', 10.239, 53.929, 'R', 'Oc', 12], ['B1318', 10.317, 53.953, 'W', 'Oc', 6], ['B1328', 10.961, 54.166, 'R', 'F'], ['', 10.940, 54.180, 'G', 'F'], ['', 10.038, 54.244, 'R', 'Fl', 9]]],
    lyoe: [[55, 10], [['C0990', 3.13, 9.52, 'R', 'F'], ['C0990.51', 3.11, 9.53, 'R', 'F']]],
    // Käringön: wie in OpenStreetMap, nicht unabhängig geprüft
    karingon: [[58, 11], [['C0446', 6.637, 22.354, 'W', 'Iso', 3], ['C0448', 7.071, 22.578, 'G', 'Fl', 9]]],
    // Gullholmen und Roparen: wie in OpenStreetMap, nicht unabhängig geprüft
    gullholmen: [[58, 11], [['C0426', 10.137, 24.174, 'G', 'Fl', 3], ['C0422', 10.477, 24.31, 'W', 'Fl', 6], ['C0404', 11.189, 25.307, 'G', 'Fl', 3]]],
    roparen: [[58, 11], [['', 8.368, 23.749, 'G', 'Fl', 6], ['', 9.106, 23.821, 'R', 'Fl', 3], ['', 8.982, 23.822, 'R', 'Fl', 3], ['', 8.526, 23.86, 'W', 'Fl', 2], ['C0428', 9.05, 23.898, 'G', 'Q']]],
  };
  const fehler: string[] = []; let n = 0, weitest = 0;
  for (const p of PLANS) {
    const [[gb, gl], zeilen] = (LISTE[p.id] ?? LISTE[p.id.replace('-stadt', '')]), o = p.data.origin;
    // Ferne Feuer der Umgebung (ADR 0047) gehören nicht zum Hafen und stehen nicht in der Liste
    if (!zeilen.length && p.data.feuer.some((f) => !f.fern)) fehler.push(`${p.id}: Feuer, das die Liste nicht kennt`);
    for (const [nr, b, l, farbe, art, s] of zeilen) {
      const x = (gl + l / 60 - o.lon) * Math.cos((o.lat * Math.PI) / 180) * 111320, y = (gb + b / 60 - o.lat) * 110540;
      const weg = (f: { x: number; y: number }) => Math.hypot(f.x - x, f.y - y);
      const f = p.data.feuer.filter((q) => !nr || q.nr === nr).sort((a, c) => weg(a) - weg(c))[0];
      if (!f) { fehler.push(`${p.id} ${nr} fehlt`); continue; }
      n++; weitest = Math.max(weitest, weg(f));
      if (weg(f) > 40 || f.farbe !== farbe || f.kennung.char !== art || f.kennung.period !== s) fehler.push(`${p.id} ${nr}: ${f.farbe} ${f.kennung.char} ${f.kennung.period}, ${weg(f).toFixed(0)} m daneben`);
    }
  }
  // Landumrisse schneiden sich nicht selbst: sonst füllt das Zerlegen in Dreiecke Wasser mit Land (so geschehen beim Kanal in Lemmer)
  const schnitte: string[] = [], quer = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const p of PLANS) for (const l of p.data.land) {
    const q = l as unknown as number[][], m = q.length;
    for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) {
      const a = q[i], b = q[i + 1], c = q[j], e = q[(j + 1) % m];
      if (i + m - 1 !== j && Math.max(a[0], b[0]) >= Math.min(c[0], e[0]) && Math.max(c[0], e[0]) >= Math.min(a[0], b[0]) && quer(a, b, c) * quer(a, b, e) < 0 && quer(c, e, a) * quer(c, e, b) < 0) schnitte.push(`${p.id} bei ${a.map(Math.round)}`);
    }
  }
  // Stadtkais (Modell): Poller rund um den alten Hafen von Oudeschild, alle an Land und an der Kante; Anlegeplatz auf der Hafenseite des Deichs
  {
    const h = buildPlanHarbor(HARBOR_BOATS[0], PLANS.find((p) => p.id === 'oudeschild')!), po = h.points.filter((q) => q.kind === 'poller'), luecken: string[] = [];
    for (const [x, y] of [[-120, 157], [-250, 40], [-290, -100], [-400, -190], [-400, -350], [-120, -90], [-30, 100]]) if (!po.some((q) => Math.hypot(q.x - x, q.y - y) < 20)) luecken.push(`${x}/${y}`);
    const imWasser = po.filter((q) => istWasser(h, q.x, q.y)).length, z = h.tasks.laengsseits.zone!;
    report('Poller an Stadtkais', !luecken.length && !imWasser && z.x < 75 && z.y > -5, `${po.length} in Oudeschild${luecken.length ? `, leer bei ${luecken.join(', ')}` : ''}, ${imWasser} im Wasser, Anlegeplatz ${z.x.toFixed(0)}/${z.y.toFixed(0)}`);
  }
  // Felsstellen der Schären (scripts/felsstellen.ts): an der Felskante, davor Wasser für den Heckanker, und die Aufgabe beginnt im Wasser
  for (const p of PLANS.filter((q) => q.data.felsstellen?.length)) {
    const h = buildPlanHarbor(HARBOR_BOATS[0], p), bad: string[] = [];
    for (const f of h.felsstellen!.filter((q) => q.psiDeg !== undefined).map((q) => ({ ...q, psiDeg: q.psiDeg! }))) {
      const w = (f.psiDeg * Math.PI) / 180, vor = (d: number) => istWasser(h, f.x - Math.cos(w) * d, f.y - Math.sin(w) * d);
      if (!vor(3) || !vor(25) || istWasser(h, f.x + Math.cos(w) * 3, f.y + Math.sin(w) * 3)) bad.push(`${f.x}/${f.y}`);
    }
    const st = h.tasks.fels?.start;
    report(`Felsstellen ${p.name}`, !bad.length && !!st && istWasser(h, st.x, st.y), `${h.felsstellen!.length} Stellen${bad.length ? `, falsch: ${bad.join(' ')}` : ''}, Aufgabe ${st ? `ab ${st.x.toFixed(0)}/${st.y.toFixed(0)}` : 'fehlt'}`);
  }
  // Ankerbuchten: Lieger schwojen mit dem Wind, bleiben klar von Ufer, Untiefe, einander und dem freien Platz; ohne Steg keine Anlegeaufgabe
  for (const p of PLANS.filter((q) => q.anker)) {
    const h = buildPlanHarbor(HARBOR_BOATS[0], p), lieger = h.neighbors.filter((n) => n.anker), [ax, ay] = p.anker!.platz;
    let eng = Infinity, flach = Infinity, trocken = 0, bug = 0;
    for (let w = 0; w < 360; w += 30) {
      schwojen(h, w);
      lieger.forEach((n, i) => {
        flach = Math.min(flach, depthAt(h.depth!, n.x, n.y) - n.boat.hull.draft);
        if (h.areas.some((a) => pointIn(a.pts, n.x, n.y))) trocken++;
        // Hindernis geht mit, Bug höchstens 10° neben dem Wind
        const o = h.obstacles.filter((q) => q.kind === 'boot').slice(-lieger.length)[i];
        const mx = o.pts.reduce((s, q) => s + q[0], 0) / o.pts.length, my = o.pts.reduce((s, q) => s + q[1], 0) / o.pts.length;
        bug = Math.max(bug, Math.hypot(mx - n.x, my - n.y) > 2 ? 99 : 0, Math.abs(Math.atan2(Math.sin(n.psi - ((90 - w) * Math.PI) / 180), Math.cos(n.psi - ((90 - w) * Math.PI) / 180))) * 57.3);
        for (const m of [{ x: ax, y: ay }, ...lieger.slice(i + 1)]) eng = Math.min(eng, Math.hypot(m.x - n.x, m.y - n.y));
      });
    }
    report(`Ankerlieger ${p.name}`, eng > 40 && flach > 0.2 && !trocken && bug < 10 && h.available.includes('laengsseits') === !!p.quayText && h.available.includes('ankern'), `${lieger.length} Boote, mindestens ${eng.toFixed(0)} m auseinander und ${flach.toFixed(1)} m unterm Kiel, bis ${bug.toFixed(0)}° neben dem Wind`);
  }
  report('Landumrisse ohne Überschneidung', !schnitte.length, schnitte.slice(0, 3).join('; ') || `${PLANS.length} Häfen`);
  report('Feuer echter Häfen', !fehler.length, fehler.length ? fehler.join('; ') : `${n} wie in der Feuerliste, höchstens ${weitest.toFixed(0)} m daneben`);
  // Sektorenfeuer Marstal: von See (Ost-Südost) auf 288° weiß, zu weit südlich rot, zu weit nördlich grün, dahinter dunkel
  const m = PLANS.find((p) => p.id === 'marstal')!.data.feuer.find((f) => f.nr === 'C1087.8')!;
  const aus = (peil: number) => feuerFarbe(m, m.x - 900 * Math.sin((peil * Math.PI) / 180), m.y - 900 * Math.cos((peil * Math.PI) / 180));
  report('Sektoren Marstal', aus(288) === 'W' && aus(292) === 'R' && aus(284) === 'G' && aus(90) === null, `${[284, 288, 292, 90].map((q) => `${q}° ${aus(q) ?? 'dunkel'}`).join(', ')}`);
  // Ærøskøbing: Wer rote Tonnen an Backbord und die grüne an Steuerbord lässt, hat genug Wasser (die Rinne lag früher südlich der Tonnen)
  const ae = PLANS.find((p) => p.id === 'aeroeskoebing')!, tiefe = buildPlanHarbor(HARBOR_BOATS[0], ae).depth!;
  const neben = ([[109, 303, 1], [59, 294, 1], [-38, 267, 1], [5, 309, -1]] as const).map(([x, y, s]) => depthAt(tiefe, x - 0.3 * 12 * s, y + 12 * s));
  report('Rinne Ærøskøbing', Math.min(...neben) >= 3, `12 m neben den Tonnen ${neben.map((v) => v.toFixed(1)).join(', ')} m`);
  // Richtfeuer Oudeschild: auf der Einfahrtslinie (291°) zu sehen, daneben dunkel; Notlichter brennen nicht
  const ou = PLANS.find((p) => p.id === 'oudeschild')!, st = ou.data.feuer.find((f) => f.name === 'STUURLICHT')!;
  const ab = (peil: number) => feuerFarbe(st, st.x - 500 * Math.sin((peil * Math.PI) / 180), st.y - 500 * Math.cos((peil * Math.PI) / 180));
  report('Richtfeuer Oudeschild', ab(291) === 'W' && ab(280) === null && ab(302) === null && feuerFarbe(st, ou.start.x, ou.start.y) === 'W' && ou.data.feuer.filter((f) => !f.fern).length === 4, `291° ${ab(291)}, 280° ${ab(280) ?? 'dunkel'}, 302° ${ab(302) ?? 'dunkel'}, ${ou.data.feuer.filter((f) => !f.fern).length} eigene Feuer`);
  // Gemessene Häuser (3DBAG) stehen auf den Umrissen aus OpenStreetMap: prüft die Umrechnung aus dem niederländischen Gitter
  const lage: string[] = []; let daneben = false;
  for (const p of PLANS.filter((q) => q.gemessen)) {
    const d = await p.gemessen!(), kasten = (u: number[], v: number[]) => ({ x0: Math.min(...u), x1: Math.max(...u), y0: Math.min(...v), y1: Math.max(...v) });
    const mitte = (b: ReturnType<typeof kasten>) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], median = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
    const mitten = d.haeuser.map(([, x, y, e]) => mitte(kasten(e.filter((_, i) => i % 3 === 0).map((v) => (x + v) / 10), e.filter((_, i) => i % 3 === 1).map((v) => (y + v) / 10))));
    // größere Häuser der Karte (kleine Schuppen kennt 3DBAG oft nicht): am selben Ort steht ein gemessenes, und im Mittel ist nichts verschoben
    const karte = p.data.buildings.map((b) => kasten(b.pts.map((q) => q[0]), b.pts.map((q) => q[1]))).filter((b) => (b.x1 - b.x0) * (b.y1 - b.y0) > 80);
    const paare = karte.flatMap((b) => { const m = mitte(b), n = mitten.filter(([x, y]) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1).map(([x, y]) => [x - m[0], y - m[1]]).sort((q, r) => Math.hypot(q[0], q[1]) - Math.hypot(r[0], r[1])); return n.length ? [n[0]] : []; });
    const auf = paare.length / karte.length, versatz = Math.hypot(median(paare.map((q) => q[0])), median(paare.map((q) => q[1])));
    const jahr = d.haeuser.filter(([j]) => j > 1300 && j < 2030).length / d.haeuser.length;
    lage.push(`${p.name} ${mitten.length}, ${(auf * 100).toFixed(0)} % der ${karte.length} Häuser aus der Karte getroffen, im Mittel ${versatz.toFixed(1)} m verschoben, ${(jahr * 100).toFixed(0)} % mit Baujahr`);
    // Vlissingen (Schleuse): Tanks und einige neue Hallen fehlen in 3DBAG, sie kommen aus der Karte
    // Enkhuizen (Naviduct): die Reihenhäuser am Rand stehen über 300 m vom Wasser, dort lässt der Import kleine Häuser weg
    if (auf < (p.id === 'vlissingen-sluis' ? 0.65 : p.id === 'enkhuizen-naviduct' ? 0.55 : 0.8) || versatz > 0.6 || jahr < 0.9 || !/3DBAG.*CC BY 4\.0/.test(d.quelle)) daneben = true;
  }
  report('Gemessene Häuser', !daneben, lage.join('; '));
}

// Nacht: Molenfeuer auf der richtigen Seite (Einlaufen nach Norden, IALA-Region A), Takt der Kennung
if (dran()) {
  const f = buildHarbor(HARBOR_BOATS[0]).feuer!, rot = f.find((a) => a.farbe === 'R')!, gruen = f.find((a) => a.farbe === 'G')!;
  const an = (k: typeof rot) => { const s = lightSequence(k.kennung); let n = 0; for (let t = 0; t < 12; t += 0.01) if (leuchtet(s, t)) n++; return n / 1200; };
  const folgen = [{ char: 'F' }, { char: 'Oc', period: 4 }, { char: 'Oc', group: 2, period: 6 }, { char: 'Fl', group: 3, period: 10 }, { char: 'Iso', period: 4 }].map((k) => lightSequence(k).join(' '));
  report('Molenfeuer', rot.x < gruen.x && rot.x < UEBUNG_MOLE.einfahrt[0] && gruen.x > UEBUNG_MOLE.einfahrt[1] && an(rot) > 0.6 && an(gruen) > 0.6
    && folgen.join('|') === '|3 1|3 1 1 1|0.5 1 0.5 1 0.5 6.5|2 2',
    `Rot bei x = ${rot.x} m, Grün bei ${gruen.x} m; an ${(an(rot) * 100).toFixed(0)} % und ${(an(gruen) * 100).toFixed(0)} % der Zeit; Folgen ${folgen.join(' | ')}`);
}

// Fernform der Nachbarboote: Das Motorboot trägt schon von weitem Fensterband, Flybridge und Bimini, sonst springt es beim Näherkommen um
if (dran()) {
  const form = (id: string) => { const g = fernform(findBoat(id, HARBOR_BOATS)!), p = g.getAttribute('position'), c = g.getAttribute('color'); let oben = 0, dunkel = 0; for (let i = 0; i < p.count; i++) { oben = Math.max(oben, p.getY(i)); if (c.getX(i) + c.getY(i) + c.getZ(i) < 0.15) dunkel++; } return { oben, dunkel, dreiecke: p.count / 3 }; };
  const m = form('motorkreuzer34'), s = form('hr352');
  report('Fernform der Boote', m.oben > 3.8 && m.dunkel > 30 && s.dunkel > 30 && m.dreiecke < 1000 && s.dreiecke < 1000, `Motorboot ${m.oben.toFixed(1)} m hoch, ${m.dreiecke} Dreiecke; Segler ${s.dreiecke} Dreiecke`);
}

// Hinnerk und Fiete bemerken zu schnell, quälend langsam, Kreisen und den zweiten Anlauf; Schlusswort je nach Anleger; keine Zahlen, kein Geld
if (dran()) {
  const fahre = (schritte: (t: number) => { abstand: number; fahrt: number; psi?: number; rueck?: boolean; segel?: boolean }, bis: number) => {
    const b = new Beobachter(), gesehen: string[] = [];
    for (let t = 0; t <= bis; t += 0.5) { const s = schritte(t); const a = b.sieh({ t, dt: 0.5, psi: 0, rueck: false, fest: false, segel: false, ...s }); if (a) gesehen.push(a); }
    return { gesehen, b };
  };
  const schnell = fahre((t) => ({ abstand: 40 - 1.5 * t, fahrt: 3 }), 20).gesehen;
  const langsam = fahre((t) => ({ abstand: Math.max(8, 29 - 0.1 * t), fahrt: 0.2 }), 200).gesehen;
  const kreis = fahre((t) => ({ abstand: 22 + 3 * Math.sin(t / 5), fahrt: 1.5, psi: t / 5 }), 60).gesehen;
  const zweimal = fahre((t) => ({ abstand: t < 20 ? 25 : t < 40 ? 50 : 25, fahrt: 1 }), 45).gesehen;
  const segel = fahre((t) => ({ abstand: 40 - t, fahrt: 1, segel: true }), 35).b.ende(35, 0, false), rums = fahre((t) => ({ abstand: 40 - t, fahrt: 1 }), 35).b.ende(35, 1, false);
  const flott = fahre((t) => ({ abstand: 40 - t, fahrt: 1 }), 35).b.ende(35, 0, false), nacht = fahre((t) => ({ abstand: 40 - t, fahrt: 1 }), 35).b.ende(35, 0, true);
  const g = new Gerede(() => 0.5), kreise = SPRUECHE.kreisen.map(() => g.zieh('kreisen').join(' '));
  const segelrein = fahre((t) => ({ abstand: 40 - t, fahrt: 1, segel: true }), 35).gesehen, sonderborg = [...SPRUECHE.segelrein, ...SPRUECHE.segel].filter((d) => /Sønderborg/.test(d[0]) && /können das auch/.test(d[1])).length === 2;
  const alle = Object.values(SPRUECHE).flat(2);
  report('Hinnerk und Fiete sehen genau hin', schnell.includes('rasant') && langsam.includes('lahm') && kreis.includes('kreisen') && !kreis.includes('lahm') && zweimal.includes('anlauf')
    && segel === 'segel' && segelrein.includes('segelrein') && sonderborg && rums === 'teuer' && flott === 'flott' && nacht === 'nacht' && new Set(kreise).size === kreise.length && !alle.some((x) => /€|Euro|teuer|Werft|Rechnung|Versicherung|Gelcoat|Spachtel|Modell|\d/.test(x.replace('J/80', ''))),
    `${schnell} | ${langsam} | ${kreis} | ${zweimal} | ${segel} ${rums} ${flott} ${nacht}`);
}

// Nach einem Rums denkt der Skipper ans Winterlager: ohne Zahlen, beim Holzboot Holz statt GFK, nicht zweimal derselbe Spruch
if (dran()) {
  const sage = (r: 'gfk' | 'holz', g: 'kratzer' | 'macke') => { const l = new Skipperlaune(() => 0.3); return Array.from({ length: 3 }, (_, i) => l.sagt(g, i * 50, false, r) ?? ''); };
  const gfk = [...sage('gfk', 'kratzer'), ...sage('gfk', 'macke')], holz = [...sage('holz', 'kratzer'), ...sage('holz', 'macke')];
  report('Skipper denkt ans Winterlager', gfk.every(Boolean) && holz.every(Boolean) && new Set(gfk).size === gfk.length && !holz.some((x) => /GFK|Gelcoat|Epoxi|Matte/.test(x)) && ![...gfk, ...holz].some((x) => /\d|€|Modell/.test(x)), [gfk[0], holz[3]].join(' | '));
}

// Mit der Swede 55 denkt er beim ersten Rums jeder Fahrt an Erdmann Braschos, danach wieder ans Winterlager; mit anderen Booten nie
if (dran()) {
  const l = new Skipperlaune(() => 0.3), a = [l.sagt('kai', 0, true, 'gfk', true), l.sagt('kai', 50, true, 'gfk', true)];
  l.neu(); a.push(l.sagt('kratzer', 100, false, 'gfk', true));
  const anders = new Skipperlaune(() => 0.3).sagt('kai', 0, true, 'gfk', false) ?? '';
  report('Erdmann beim Schärenkreuzer', /Erdmann/.test(a[0] ?? '') && !/Erdmann/.test(a[1] ?? '') && /Erdmann/.test(a[2] ?? '') && !/Erdmann/.test(anders), a.join(' | '));
}

// Windschatten: hinter einem schmalen Gebäude kürzer als hinter einer langen Mauer gleicher Höhe, direkt dahinter gleich
if (dran()) {
  const f = (breite: number, d: number) => shelterFactor([{ x0: -breite / 2, y0: 0, x1: breite / 2, y1: 6, h: 7 }], 0, -d, Math.PI / 2, 6);
  const schmal = f(24, 30), lang = f(600, 30);
  report('Windschatten', schmal > lang + 0.2 && f(24, 45) === 1 && Math.abs(f(24, 0.1) - f(600, 0.1)) < 0.01, `30 m hinter 7 m hohem Gebäude: 24 m breit ${(100 * schmal).toFixed(0)} %, lange Mauer ${(100 * lang).toFixed(0)} % des Winds`);
}

// Windlage zum Kai (Startleiste): In jedem Hafen passt die gewählte Lage, und „Zufall“ bringt alle drei vor –
// mit festem Westwind wehte es in vier von acht echten Häfen immer ablandig
if (dran()) {
  const bad: string[] = [];
  const b = findBoat('hr352')!;
  for (const h of [buildHarbor(b), ...PLANS.filter((p) => p.quayText).map((p) => buildPlanHarbor(b, p))]) {
    const k = ablandigAus(h, b);
    if (k === null) { bad.push(`${h.name}: kein Land am Ablegeplatz`); continue; }
    for (const l of ['ablandig', 'auflandig', 'laengs'] as const) if (windlage(k, richtungZurLage(k, l)) !== l) bad.push(`${h.name}: ${l}`);
    if (!wehtVomKai(h, b, richtungZurLage(k, 'ablandig')) || wehtVomKai(h, b, richtungZurLage(k, 'auflandig'))) bad.push(`${h.name}: Absegeln`);
    const z = new Set(Array.from({ length: 200 }, () => windlage(k, richtungZurLage(k, 'zufall'))));
    if (z.size !== 3) bad.push(`${h.name}: Zufall nur ${[...z].join(', ')}`);
  }
  report('Windlage zum Kai', !bad.length, bad.join('; ') || `${PLANS.filter((p) => p.quayText).length + 1} Häfen`);
}

// Birkholm: alle Stege sind in OSM Flächen statt Linien – auch dort braucht jeder Steg Poller zum Belegen
if (dran()) {
  const cfg = PLANS.find((q) => q.id === 'birkholm')!;
  const poller = buildPlanHarbor(b, cfg).points.filter((q) => q.kind === 'poller');
  // je Steg: liegt ein Poller höchstens 1 m hinter einer seiner Kanten?
  // nur die vier Stege im Hafen am Nullpunkt; im Ausschnitt liegen auch zwei Privatstege gut 800 m entfernt
  const amHafen = cfg.data.piers.filter((s) => Math.hypot(...('pts' in s ? s.pts : s.line)[0]) < 100);
  const anzahl = amHafen.map((s) => !('pts' in s) ? 0 : poller.filter((q) => s.pts.some(([ax, ay], i) => {
    const [bx, by] = s.pts[(i + 1) % s.pts.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((q.x - ax) * dx + (q.y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(q.x - ax - t * dx, q.y - ay - t * dy) < 1;
  })).length);
  report('Poller in Birkholm', anzahl.length === 4 && anzahl.every((n) => n >= 3), `je Steg ${anzahl.join(', ')}`);
}

// Springs an beiden Seiten: unabhängig voneinander, als fest zählt jede; auf der Seeseite geht die Crew nicht an Land
if (dran()) {
  const t = h.tasks.laengsseits, z = t.zone!;
  const lauf = (seiten: (1 | -1)[]) => {
    const s = initialState(z.x, z.y, 0), m = new Mooring(p, h, 2); m.reset(t, s, 2);
    (['vorspring', 'vorspring2'] as const).slice(0, seiten.length).forEach((id, i) => m.command(id, 'fest', { side: seiten[i] }));
    for (let i = 0; i < 60 * 60; i++) m.update(1 / 60);
    return m;
  };
  const land = lauf([1]), see = lauf([-1]), beide = lauf([1, -1]);
  report('Springs an beiden Seiten', land.isFast('vorspring') && land.isFast('vorspring2') && land.lines.vorspring.side === 1
    && !see.isFast('vorspring') && !!beide.lines.vorspring.att && beide.lines.vorspring2.side === -1 && !beide.lines.vorspring2.att,
  `Landseite ${land.isFast('vorspring') ? 'fest' : 'lose'}, Seeseite ${see.isFast('vorspring') ? 'fest' : 'lose'}`);
}

// Poller stehen auf Steg, Mole oder Land dort, wo angelegt wird – in Birkholm keiner daneben an Land
if (dran()) {
  const bh = buildPlanHarbor(b, PLANS.find((q) => q.id === 'birkholm')!);
  const innen = (pts: [number, number][], x: number, y: number) => pts.reduce((c, [ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
  const daneben = bh.points.filter((q) => q.kind === 'poller' && !bh.areas.some((a) => a.kind === 'steg' && innen(a.pts, q.x, q.y))).length;
  report('Birkholm: Poller nur auf Stegen', !daneben, `${daneben} daneben`);
}

// Kartendetails auf Birkholm: Wege, Hecken, Deiche und Teiche sind da, der Dorfteich liegt zwischen den Häusern, Kräne und Masten nicht im Wasser
if (dran()) {
  // Hafenbecken und Kanäle stehen in der Karte auch als Teich; lägen sie als solcher über dem Fahrwasser, versänke das Boot darin (bis 2026-12-27 in rund 20 Häfen)
  const nass: string[] = []; let weg = 0;
  for (const p of PLANS) {
    const h = buildPlanHarbor(b, p), t = h.umgebung?.teiche ?? []; weg += (p.data.umgebung?.teiche?.length ?? 0) - t.length;
    const orte = [[p.start.x, p.start.y], ...(p.startAufgabe ? [[p.startAufgabe.x, p.startAufgabe.y]] : []), ...(p.anker ? [p.anker.platz] : []), ...(p.fairways ?? []).flatMap((f) => f.line)];
    if (orte.some(([x, y]) => t.some((q) => pointIn(q, x, y))) || h.neighbors.some((n) => t.some((q) => pointIn(q, n.x, n.y)))) nass.push(p.id);
  }
  report('Kein Teich über dem Fahrwasser', !nass.length && weg > 40, nass.join(', ') || `${PLANS.length} Häfen, ${weg} Wasserflächen der Karte nicht als Teich gezeichnet`);
}
if (dran()) {
  const bh = buildPlanHarbor(b, PLANS.find((q) => q.id === 'birkholm')!), u = bh.umgebung!;
  const innen = (pts: [number, number][], x: number, y: number) => pts.reduce((c, [ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
  const zahl = (art: string) => u.linien?.filter((l) => l.art === art).length ?? 0, dorfteich = u.teiche?.some((p) => innen(p, 366, 424));
  const imWasser = (u.dinge ?? []).filter((d) => !bh.areas.some((a) => innen(a.pts, d.x, d.y))).length, haeuser = [...bh.buildings, ...(bh.stadt ?? [])];
  report('Birkholm: Landschaft aus der Karte', zahl('hecke') > 20 && zahl('weg') > 15 && zahl('deich') > 8 && !!dorfteich && imWasser <= 2 && haeuser.every((q) => q.fest) && haeuser.filter((q) => q.zelt).length === 2,
    `${zahl('hecke')} Hecken, ${zahl('weg')} Wege, ${zahl('deich')} Deiche, ${u.teiche?.length} Teiche, ${u.dinge?.length} Kleinteile (${imWasser} im Wasser), ${haeuser.length} Häuser`);
}

// Dyvig: Gehölze nach Satellitenkarte liegen richtig herum – Bäume am Hof der Einfahrt und am Waldhang, keine auf der Sandzunge und mitten in der Bucht
if (dran()) {
  // Felder in Dänemark: Raps, Weizen und Gerste kommen vor, die Verteilung bleibt bei jedem Laden gleich, die Kühe behalten ihre Weide
  const { bestelle } = await import('../src/view/felder'), h = buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, PLANS.find((q) => q.id === 'dyvig')!), z = 8, nx = Math.ceil((h.bounds.x1 - h.bounds.x0) / z), ny = Math.ceil((h.bounds.y1 - h.bounds.y0) / z);
  const f = bestelle(h, nx, ny, z, () => true), g = bestelle(h, nx, ny, z, () => true), d = f.textur.image.data as Uint8Array, zahl = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < nx * ny; k++) if (d[k * 4 + 3]) zahl[Math.round(d[k * 4] / 25)]++;
  const weide = h.kuehe!.every((q) => f.hoehe(Math.floor((q.y - h.bounds.y0) / z) * nx + Math.floor((q.x - h.bounds.x0) / z)) === 0);
  report('Felder an der Dyvig', zahl[1] > 500 && zahl[2] > 500 && zahl[3] > 500 && weide && Buffer.compare(Buffer.from(d), Buffer.from(g.textur.image.data as Uint8Array)) === 0, `Zellen Raps ${zahl[1]}, Weizen ${zahl[2]}, Gerste ${zahl[3]}, Rüben ${zahl[4]}; Kuhweide frei: ${weide}`);
}
if (dran()) {
  const u = buildPlanHarbor(b, PLANS.find((q) => q.id === 'dyvig')!).umgebung!, bd = u.baumdecke!, bits = Buffer.from(bd.m, 'base64');
  const baum = (x: number, y: number) => { const n = Math.floor((y - bd.y0) / bd.cell) * bd.nx + Math.floor((x - bd.x0) / bd.cell); return !!((bits[n >> 3] >> (n & 7)) & 1); };
  let zahl = 0; for (let n = 0; n < bd.nx * bd.ny; n++) zahl += (bits[n >> 3] >> (n & 7)) & 1;
  report('Dyvig: Gehölze am richtigen Ort', baum(-190, -530) && baum(580, 690) && !baum(-334, -428) && !baum(0, 100) && zahl > 6000 && zahl < 10000, `${zahl / 100} ha Bäume`);
}

// Ærøskøbing: Die Badehäuschen auf der Landzunge sind klein, bunt und niedrig
if (dran()) {
  const ah = buildPlanHarbor(b, PLANS.find((q) => q.id === 'aeroeskoebing')!), huetten = [...ah.buildings, ...(ah.stadt ?? [])].filter((q) => q.fest);
  report('Ærøskøbing: Badehäuschen am Vesterstrand', huetten.length >= 35 && huetten.length <= 50 && new Set(huetten.map((q) => q.color)).size >= 5 && huetten.every((q) => q.h < 8), `${huetten.length} Häuschen, ${new Set(huetten.map((q) => q.color)).size} Farben`);
}

// Stade: Das große Haus am Startplatz ist über der Hallengröße, hat aber einen eigenen Eintrag und bleibt ein Klinkerhaus mit Fenstern
{
  const sh = buildPlanHarbor(b, PLANS.find((q) => q.id === 'stade')!), h = [...sh.buildings, ...(sh.stadt ?? [])].filter((q) => q.halle === false);
  report('Stade: Haus am Startplatz ist keine Halle', h.length === 1 && !!h[0].pts && istHalle(h[0].pts) && h[0].color === '#a5553f', `${h.length} Haus, Wand ${h[0]?.color}`);
}

// Faaborg: Altstadt aus den Häuserblocks der Karte, Schiffe als feste Hindernisse, Start und Einfahrt bleiben frei davon
for (const id of ['faaborg', 'faaborg-stadt']) {
  const cfg = PLANS.find((q) => q.id === id)!, fh = buildPlanHarbor(b, cfg), haeuser = (fh.hauszeilen ?? []).reduce((q, z) => q + z.haeuser.length, 0), schiffe = fh.schiffe ?? [];
  report(`${fh.name}: Altstadt mit Häuserzeilen`, haeuser > 500 && haeuser < 1000 && (fh.hauszeilen ?? []).some((z) => z.haeuser.some((w) => w.fach)), `${haeuser} Häuser in ${fh.hauszeilen?.length} Zeilen`);
  report(`${fh.name}: Fähren und Segler liegen fest im Wasser`, schiffe.length === 5 && schiffe.every((s) => fh.obstacles.some((o) => o.kind === 'boot' && o.pts.length === 8 && Math.hypot(o.pts.reduce((q, p) => q + p[0], 0) / 8 - s.x, o.pts.reduce((q, p) => q + p[1], 0) / 8 - s.y) < 3) && !fh.areas.some((a) => a.pts.some(([x, y]) => { const w = (-s.psiDeg * Math.PI) / 180, dx = x - s.x, dy = y - s.y; return Math.abs(dx * Math.cos(w) - dy * Math.sin(w)) < s.l / 2 - 1 && Math.abs(dx * Math.sin(w) + dy * Math.cos(w)) < s.b / 2 - 0.5; }))), `${schiffe.length} Schiffe`);
}

// Häuserblocks mit Innenhof fehlten früher (Mindestzahlen knapp unter dem Import vom 2026-12-27); Rathäuser, Schulen usw. bleiben Einzelbauten, das Schloss steht nur einmal
for (const [id, wohn, gross] of [['soenderborg', 12, 2], ['soenderborg-stadt', 9, 4], ['svendborg-stadt', 20, 3], ['kerteminde', 10, 1], ['vordingborg', 11, 2]] as const) {
  const cfg = PLANS.find((q) => q.id === id)!, D = cfg.data, h = buildPlanHarbor(b, cfg), s = h.wahrzeichen?.find((w) => w.art === 'schloss');
  const doppelt = !!s && [...D.bloecke!, ...(D.grossbauten ?? [])].some((p) => Math.hypot(p.reduce((q, v) => q + v[0], 0) / p.length - s.x, p.reduce((q, v) => q + v[1], 0) / p.length - s.y) < 40);
  report(`${h.name}: Häuserblocks aus der Karte`, D.bloecke!.length >= wohn && (D.grossbauten?.length ?? 0) >= gross && (h.hauszeilen?.length ?? 0) > D.bloecke!.length * 4 && !doppelt, `${D.bloecke!.length} Blocks, ${D.grossbauten?.length} große Bauten`);
}

// Dieselben Kartendetails in den übrigen durchgesehenen Häfen (Mindestzahlen knapp unter dem Import vom 2026-12-26)
for (const [id, hecken, wege, teiche] of [['bagenkop', 200, 200, 10], ['korshavn', 30, 100, 25], ['lindelse', 25, 8, 18], ['lyoe', 5, 200, 8], ['dyvig', 50, 100, 9], ['troense', 50, 180, 3], ['thuroebund', 40, 450, 1], ['aeroeskoebing', 55, 250, 12], ['faaborg-stadt', 9, 500, 4]] as const) {
  const u = buildPlanHarbor(b, PLANS.find((q) => q.id === id)!).umgebung!, zahl = (art: string) => u.linien?.filter((l) => l.art === art).length ?? 0;
  report(`${id}: Landschaft aus der Karte`, zahl('hecke') >= hecken && zahl('weg') >= wege && (u.teiche?.length ?? 0) >= teiche, `${zahl('hecke')} Hecken, ${zahl('weg')} Wege, ${u.teiche?.length} Teiche`);
}

// Walmdach: First auf halber Breite mal Neigung, auch über L und Kreuz; fast alle echten Umrisse der Adria gehen auf (sonst Flachdach)
if (dran()) {
  const first = (u: [number, number][]) => Math.max(...(walmdach(u, 0.5) ?? [[[0, 0, NaN]]]).flat().map((v) => v[2]));
  const r = first([[0, 0], [20, 0], [20, 10], [0, 10]]), l = first([[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20]]);
  const kreuz = first([[8, 0], [16, 0], [16, 8], [24, 8], [24, 16], [16, 16], [16, 24], [8, 24], [8, 16], [0, 16], [0, 8], [8, 8]]);
  // Bei L und Kreuz zählt die halbe Flügelbreite (4 m)
  report('Walmdach: Firsthöhen', Math.abs(r - 2.5) < 0.05 && l >= 1.95 && l < 2.4 && kreuz >= 1.95 && kreuz < 2.9, `Rechteck ${r.toFixed(2)} m, L ${l.toFixed(2)} m, Kreuz ${kreuz.toFixed(2)} m`);
  let alle = 0, auf = 0;
  for (const p of PLANS.filter((q) => q.land === 'HR')) { const w = buildPlanHarbor(b, p); for (const u of [...w.buildings, ...(w.stadt ?? [])]) if (u.pts) { alle++; if (walmdach(u.pts, 0.45)) auf++; } }
  report('Walmdach: Häuser der Adria', auf > 0.99 * alle, `${auf} von ${alle}`);
}

// Schleusen liegen genau zwischen ihren Mauern (Rückmeldung vom 2026-12-28: Bremerhaven war um 4,5° verdreht, ein Torflügel stand an Land)
{
  const schief: string[] = [], b = findBoat('hr352', HARBOR_BOATS)!; let zahl = 0;
  for (const p of PLANS.filter((q) => q.schleuse)) {
    const k = p.schleuse!, h = buildPlanHarbor(b, p), c = Math.cos(k.psi), n = Math.sin(k.psi), land = h.areas.filter((a) => a.kind !== 'steg');
    zahl++;
    for (const u of [-k.l / 2, k.l / 2]) {
      // Abstand der Mauer von der Achse auf beiden Seiten, am Tor
      const [li, re] = [1, -1].map((s) => { for (let v = 0; v < 25; v += 0.1) { const x = k.x + u * c - s * v * n, y = k.y + u * n + s * v * c; if (land.some((a) => pointIn(a.pts, x, y))) return v; } return 99; });
      if (Math.abs(li - re) / 2 > 0.7) schief.push(`${p.id} Tor ${u < 0 ? 'unten' : 'oben'}: links ${li.toFixed(1)} m, rechts ${re.toFixed(1)} m`);
    }
  }
  report('Schleusen sitzen mittig zwischen den Mauern', !schief.length && zahl >= 3, schief.join(', ') || `${zahl} Schleusen`);
}
// Lichter der Schleuse nach Art. 6.28a: innen nie Rot und Grün zusammen, außen Grün nur bei offenem Tor
if (dran()) {
  const s = new Schleuse(UEBUNGSKAMMER), gesehen = new Set<string>(), falsch: string[] = [];
  const merke = () => { for (const h of ['unten', 'oben'] as const) { const i = s.signal(h, true), a = s.signal(h, false); gesehen.add(a); if (i === 'rotgruen') falsch.push(`${s.phase} innen`); if ((a === 'gruen' || i === 'gruen') && s.tor[h] < 1) falsch.push(`${s.phase} grün bei geschlossenem Tor`); } };
  for (const phase of ['offen', 'schliesst', 'wasser', 'oeffnet'] as const) for (const seite of ['unten', 'oben'] as const) { s.phase = phase as typeof s.phase; s.seite = seite; s.tor.unten = +(phase === 'offen' && seite === 'unten'); s.tor.oben = +(phase === 'offen' && seite === 'oben'); merke(); }
  report('Schleuse: Lichter', !falsch.length && gesehen.size === 3, falsch.join(', ') || [...gesehen].join(', '));
}

// Klappbrücke in Sønderborg: öffnet wenige Sekunden, nachdem ein Boot auf gut 100 m heran ist, bleibt für die Durchfahrt offen und schließt danach; die festen Felder bleiben Hindernis
if (dran()) {
  const h = buildPlanHarbor(b, PLANS.find((q) => q.id === 'soenderborg-stadt')!), k = new Klappbruecke(h.klapp![0], h.klapp![0].warte), { x, y, psi } = h.klapp![0], c = Math.cos(psi), s = Math.sin(psi);
  const boot = (l: number): [number, number][] => [[-5, -1.6], [5, -1.6], [5, 1.6], [-5, 1.6]].map(([a, q]) => [x + (l + a) * c - q * s, y + (l + a) * s + q * c]);
  let l = -200, offen = NaN, stoss = false, seit = 0;
  for (let t = 0; l < 230; t += 0.1) { l += 0.13 * 2; k.update(0.1, boot(l), 2.6); if (l < -125) seit = t; if (k.auf === 1 && isNaN(offen)) offen = t - seit; if (k.hindernisse().some((o) => boot(l).some(([a, q]) => pointIn(o.pts as [number, number][], a, q)))) stoss = true; }
  const zu = k.auf;
  report('Klappbrücke Sønderborg', offen < 25 && !stoss && zu < 1 && k.hindernisse().length === 3, `offen nach ${offen.toFixed(0)} s, ${stoss ? 'angestoßen' : 'frei durch'}, danach ${zu.toFixed(1)}`);
}

// Sønderborg: Breite und verwinkelte Häuser tragen ein Dach, oben abgeplattet deckt es noch denselben Grundriss; am Stadtkai liegen Gastboote, die Lücke bleibt frei
if (dran()) {
  const D = JSON.parse(readFileSync(new URL('../src/hafen/plans/soenderborg-stadt.json', import.meta.url), 'utf8')) as { buildings: { pts: [number, number][] }[]; stadt: { pts: [number, number][] }[] };
  const fl = (p: number[][]) => Math.abs(p.reduce((q, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return q + x * v - u * y; }, 0) / 2);
  let ohne = 0, falsch = 0, hoch = 0; const alle = [...D.buildings, ...D.stadt];
  for (const { pts } of alle) { const w = walmdach(pts, 0.85, 0.3, 200); if (!w) { ohne++; continue; } const g = gekappt(w, 5.5), a = w.reduce((q, p) => q + fl(p), 0); if (Math.abs(g.reduce((q, p) => q + fl(p), 0) - a) > 0.02 * a) falsch++; hoch = Math.max(hoch, ...g.flat().map((v) => v[2])); }
  report('Dächer Sønderborg', ohne < alle.length * 0.02 && !falsch && hoch < 5.51, `${alle.length} Häuser, ${ohne} ohne Dach, ${falsch} undicht, höchstens ${hoch.toFixed(1)} m`);
  const h = buildPlanHarbor(b, PLANS.find((q) => q.id === 'soenderborg-stadt')!), z = h.tasks.laengsseits!.zone!, kai = h.neighbors.filter((n) => n.x > -30 && n.x < 30 && n.y > -65 && n.y < 240);
  report('Gastboote am Stadtkai', kai.length >= 12 && !kai.some((n) => Math.hypot(n.x - z.x, n.y - z.y) < z.l / 2), `${kai.length} Boote`);
}

// Poller stehen an der Kante, nicht mitten auf dem Weg, auch wo der Kai abknickt; an der Promenade sind es die Pfähle
if (dran()) {
  // Abstand zum Umriss selbst; naheAn zählte auch das Innere
  const rand = (u: [number, number][], x: number, y: number) => Math.min(...u.map(([ax, ay], i) => { const [bx, by] = u[(i + 1) % u.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); }));
  const falsch: string[] = [];
  for (const p of PLANS) {
    const h = buildPlanHarbor(b, p), z = h.tasks.laengsseits?.zone, po = h.points.filter((q) => q.kind === 'poller');
    const weg = po.filter((q) => !h.areas.some((a) => rand(a.pts, q.x, q.y) < 1.55)).length;
    if (weg) falsch.push(`${p.id}: ${weg} neben der Kante`);
    // Riva an der Adria: keine Pfähle, sondern Poller an der Kante, im Mittel mindestens alle 20 m
    if (p.promenade && p.land === 'HR') for (const [i, line] of p.promenade.entries()) {
      const strecken = line.slice(1).map((q, k) => [line[k], q]), lang = strecken.reduce((t, [u, v]) => t + Math.hypot(v[0] - u[0], v[1] - u[1]), 0);
      const an = po.filter((q) => strecken.some(([[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((q.x - ax) * dx + (q.y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(q.x - ax - t * dx, q.y - ay - t * dy) < 2.5; })).length;
      if (an < lang / 20 || po.some((q) => q.pfahl)) falsch.push(`${p.id}: Riva ${i + 1} mit ${an} Pollern auf ${Math.round(lang)} m`);
    } else if (p.promenade && po.filter((q) => q.pfahl && Math.hypot(q.x - z!.x, q.y - z!.y) < 9).length < 4) falsch.push(`${p.id}: zu wenige Pfähle am Platz`);
  }
  report('Poller an der Kante', !falsch.length, falsch.join(', ') || `${PLANS.length} Häfen`);
}

// Am Kai, das Päckchen-Boot dicht achteraus: Die Crew steigt auf den Kai und belegt an den Pfählen, nicht auf dem fremden Boot (Anna hing dort in der Luft)
if (dran()) {
  const p = PLANS.find((q) => q.id === 'soenderborg-stadt')!, eigen = cloneBoat(findBoat('vindo50ketch', HARBOR_BOATS)!), h = buildPlanHarbor(eigen, p, 'knallvoll'), z = h.tasks.paeckchen?.zone;
  const wirt = h.neighbors.find((n) => z && Math.abs(n.psi - z.psi) < 0.01 && Math.hypot(n.x - z.x, n.y - z.y) < 5)!, fehler: string[] = [];
  const klampen = h.points.filter((q) => q.boot), deck = h.land.filter((o) => o.kind === 'boot');
  if (klampen.length < 4 || klampen.some((q) => !deck.some((o) => pointIn(o.pts as [number, number][], q.x, q.y)))) fehler.push('Klampe neben dem Rumpf');
  // eigenes Boot vor und hinter dem Nachbarn, Bug in beide Richtungen
  for (const vorn of [1, -1]) for (const dreh of [0, Math.PI]) {
    const ab = (wirt.boat.hull.loa + eigen.hull.loa) / 2 + 0.5, c = Math.cos(z!.psi), s = Math.sin(z!.psi), nx = z!.x - wirt.x, ny = z!.y - wirt.y, l = Math.hypot(nx, ny), q = (eigen.hull.beam - wirt.boat.hull.beam) / 2;
    const sim = initialState(wirt.x + c * ab * vorn + (nx / l) * q, wirt.y + s * ab * vorn + (ny / l) * q, z!.psi + dreh), m = new Mooring(buildManeuverParams(eigen), h, 2); m.reset(h.tasks.frei, sim, 2);
    const bb = -Math.sin(sim.psi) * -nx + Math.cos(sim.psi) * -ny > 0, leinen = bb ? ['vor-bb', 'achter-bb'] as const : ['vor-stb', 'achter-stb'] as const;
    let nass = 0;
    for (const id of leinen) m.command(id, 'fest');
    for (let i = 0; i < 600; i++) { m.update(0.1); if (m.crew.some((k) => !k.aboard && !h.areas.some((a) => pointIn(a.pts, k.wx, k.wy)))) nass++; }
    if (nass || leinen.some((id) => !m.isFast(id) || m.lines[id].anchor?.boot)) fehler.push(`${vorn > 0 ? 'davor' : 'dahinter'} ${dreh ? 'gedreht' : ''}: ${nass / 10} s nicht auf dem Kai, ${leinen.map((id) => `${id} ${m.lines[id].anchor?.boot ? 'am Nachbarboot' : m.isFast(id) ? 'fest' : 'lose'}`).join(', ')}`);
  }
  report('Crew am Kai neben dem Nachbarboot', !fehler.length, fehler.join('; ') || 'beide Leinen an den Pfählen');
}

// Kühe (Dyvig) stehen auf Land, mit Abstand zum Wasser und zueinander
if (dran()) {
  const falsch: string[] = [];
  for (const p of PLANS) if (p.kuehe) { const h = buildPlanHarbor(b, p), land = h.areas.filter((a) => a.kind === 'land');
    p.kuehe.forEach((k, i) => {
      if (![0, 1, 2, 3, 4, 5, 6, 7].every((q) => land.some((a) => pointIn(a.pts, k.x + 2 * Math.cos(q * 0.785), k.y + 2 * Math.sin(q * 0.785))))) falsch.push(`${p.id}: Kuh ${i + 1} zu nah am Wasser`);
      if (p.kuehe!.some((q, j) => j > i && Math.hypot(q.x - k.x, q.y - k.y) < 3)) falsch.push(`${p.id}: Kuh ${i + 1} steht in einer anderen`);
    }); }
  report('Kühe auf der Weide', !falsch.length && PLANS.some((p) => p.kuehe), falsch.join(', ') || 'alle an Land');
}

// Peilungen von Rijkswaterstaat: am Haringvreter die Flachs im Norden der Insel und die Hauptrinne daneben, vor Cadzand der Strand zwischen den Buhnen, neben dem Hafen von Terschelling das Watt
if (dran()) {
  const tiefe = (id: string, x: number, y: number) => depthAt(buildPlanHarbor(b, PLANS.find((p) => p.id === id)!).depth!, x, y);
  const flachs = [tiefe('haringvreter', -600, 400), tiefe('haringvreter', -460, 340), tiefe('cadzand', -60, -300), tiefe('terschelling', 400, 200)], rinne = [tiefe('terschelling', 55, -520), tiefe('haringvreter', -300, 400), tiefe('veere', 150, 110)];
  report('Flachs und Rinnen in den Niederlanden', flachs.every((t) => t < 1.2) && rinne.every((t) => t > 8), `Flachs ${flachs.map((t) => t.toFixed(1)).join(', ')} m, Rinnen ${rinne.map((t) => t.toFixed(1)).join(', ')} m`);
}

// Zwischen zwei Tonnen muss es tief genug sein: Das 50-m-Raster verwischt enge Rinnen, dann fehlt eine Zeile in `fairways`
if (dran()) {
  const flach: string[] = []; let tore = 0;
  for (const p of PLANS) {
    const h = buildPlanHarbor(b, p), t = h.marks.filter((m) => /^tonne-(rot|gruen)$/.test(m.kind)), nah = (m: { x: number; y: number; kind: string }) => t.filter((q) => q.kind !== m.kind).sort((a, c) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(c.x - m.x, c.y - m.y))[0];
    if (h.depth) for (const r of t) {
      const o = h.bounds, g = r.kind === 'tonne-rot' && r.x > o.x0 && r.x < o.x1 && r.y > o.y0 && r.y < o.y1 ? nah(r) : undefined; // nur im befahrbaren Bereich
      if (!g || nah(g) !== r || Math.hypot(g.x - r.x, g.y - r.y) > 120) continue;
      tore++;
      const min = Math.min(...[0.25, 0.375, 0.5, 0.625, 0.75].map((f) => depthAt(h.depth!, r.x + (g.x - r.x) * f, r.y + (g.y - r.y) * f)));
      if (min < 1.9) flach.push(`${p.id} ${r.x}/${r.y}: ${min.toFixed(1)} m`);
    }
    // Einfahrt der Dyvig: auch zwischen den Paaren, von der grünen Seite bis nahe an die roten Tonnen
    // und davor: an der ersten roten Tonne entlang (Rückmeldung vom 2026-12-28)
    if (p.id === 'dyvig') for (const [x, y] of [[-468, -498], [-440, -480], [-404, -462], [-368, -462], [-223, -337], [-215, -300], [-205, -250], [-185, -300], [-195, -200], [-130, -60]]) if (depthAt(h.depth!, x, y) < 2.2) flach.push(`dyvig Rinne ${x}/${y}: ${depthAt(h.depth!, x, y).toFixed(1)} m`);
  }
  report('Tiefe zwischen den Tonnen', !flach.length && tore > 30, flach.join(', ') || `${tore} Tonnenpaare`);
}

// Mausrad oder Trackpad (Kartentisch, Hafenplan): Windows meldet bei vergrößerter Anzeige krumme Werte je Raste
{
  const { istMausrad } = await import('../src/ui/mausrad');
  const f = (deltaY: number, wheelDeltaY?: number, deltaX = 0, deltaMode = 0) => istMausrad({ deltaY, deltaX, deltaMode, wheelDeltaY });
  const rad = [f(100, -120), f(66.67, -120), f(-80, 120), f(3, -120, 0, 1), f(125)], pad = [f(4, -12), f(40, -120), f(2.5, -7), f(66.5), f(100, -120, 3)];
  report('Mausrad vom Trackpad unterschieden', rad.every(Boolean) && !pad.some(Boolean), `Rad ${rad}, Trackpad ${pad}`);
}

// Leine zum Steg, während das Boot im Päckchen liegt (Rückmeldung vom 2026-12-27): Ein angetippter Festpunkt gilt immer, die Crew steigt dorthin
// über. Gegenprobe: Ohne Antippen bleiben die Leinen am Nachbarn
if (dran()) {
  const t = h.tasks.paeckchen, z = t.zone!, c = Math.cos(z.psi), s = Math.sin(z.psi), L = b.hull.loa, welt = (x: number, y: number): [number, number] => [z.x + x * c - y * s, z.y + x * s + y * c];
  // Steg quer vor dem Bug, 60 cm entfernt, mit einer Klampe
  const bug = Math.max(...p.outline.map((o) => o[0])) + 0.6, steg = { kind: 'steg' as const, closed: true, pts: [welt(bug, -5), welt(bug + 2, -5), welt(bug + 2, 5), welt(bug, 5)] }, [kx, ky] = welt(bug + 0.4, 0.8);
  const klampe = { x: kx, y: ky, kind: 'klampe' as const, z: 0.6 }, hier = { ...h, land: [...h.land, steg], points: [...h.points, klampe] } as unknown as typeof h;
  const lauf = (task: typeof t, ziel: boolean, id: 'vor-bb' | 'vor-stb' = 'vor-bb') => {
    const m = new Mooring(p, hier, 2), sim = initialState(z.x, z.y, z.psi); m.reset(task, sim, 2);
    m.command(id, 'fest', ziel ? { anchor: klampe as never } : undefined);
    for (let i = 0; i < 60 * 40 && !m.isFast(id); i++) m.update(1 / 60);
    const an = m.lines[id].anchor; return { fest: m.isFast(id), steg: an === (klampe as never), boot: !!an?.boot };
  };
  const gewollt = [t, h.tasks.frei].map((q) => lauf(q, true)), sonst = [lauf(t, false), lauf(t, false, 'vor-stb')];
  report('Leine zum Steg aus dem Päckchen', gewollt.every((r) => r.fest && r.steg) && sonst.some((r) => r.boot) && !sonst.some((r) => r.steg), `angetippt mit Aufgabe ${gewollt[0].fest ? 'fest' : 'NICHT fest'}, frei ${gewollt[1].fest ? 'fest' : 'NICHT fest'}; ohne Antippen am ${sonst.some((r) => r.boot) ? 'Nachbarn' : 'falschen Punkt'}`);
}

// Zählung von Abstürzen (ADR 0013): nur Art, Skript und Zeile, nie der Fehlertext; Fremdes zählt nicht
if (dran()) {
  const { absturz } = await import('../src/ui/zaehler');
  const H = 'https://auguste-von-orust.de', f = new TypeError('geheim'); f.stack = `TypeError: geheim\n    at x (${H}/segelschule/assets/hafen-Ab1.js:12:345)`;
  const faelle: [string | null, string | null][] = [
    [absturz(f, `${H}/segelschule/assets/hafen-Ab1.js`, 7, H, []), 'TypeError/hafen-Ab1.js:7'],
    [absturz(f, '', 0, H, ['rad']), 'TypeError/hafen-Ab1.js:12/mit-rad'],
    [absturz(f, 'chrome-extension://abc/inhalt.js', 1, H, []), null],
    [absturz(f, 'https://auguste-von-orust.de.fremd.example/x.js', 1, H, []), null],
    [absturz('Max Muster', '', 0, H, []), null], [absturz(null, '', 0, H, []), null],
    [absturz({ name: 'Max Muster' }, `${H}/hafenkino/?boot=1`, 3, H, []), 'anderer/seite:3'],
  ];
  const falsch = faelle.filter(([ist, soll]) => ist !== soll);
  report('Abstürze zählen', !falsch.length, falsch.length ? JSON.stringify(falsch) : `${faelle.length} Fälle`);
}

// Ausleger, die niemanden tragen (ADR 0045): Die Crew steigt nicht über, nimmt aber den Bügel vom Boot aus
if (dran()) {
  const b = findBoat('hr352', HARBOR_BOATS)!, h = buildHarbor(b, true), z = h.tasks.box.zone!, arm = h.ausleger![1];
  const auf = h.land.some((o) => { const xs = o.pts.map((p) => p[0]), ys = o.pts.map((p) => p[1]), mx = (arm.von[0] + arm.bis[0]) / 2, my = arm.von[1]; return mx > Math.min(...xs) && mx < Math.max(...xs) && my > Math.min(...ys) && my < Math.max(...ys); });
  const p = buildManeuverParams(b), sim = initialState(z.x - 1.5, z.y + 0.3, 0), m = new Mooring(p, h, 2), input = { throttle: 0, rudder: 0, bow: 0 }, env = { windSpeed: 0, windFrom: 0, current: [0, 0] as [number, number] };
  m.reset(h.tasks.box, sim, 2); m.command('mittel-bb', 'fest');
  let anLand = false;
  for (let i = 0; i < 40 * 60; i++) { step(p, sim, input, env, h.obstacles, 1 / 60, undefined, m.attachments()); m.update(1 / 60); anLand ||= !m.allAboard(); }
  const l = m.lines['mittel-bb'], ok = !auf && !anLand && l.anchor?.kind === 'buegel' && l.slip;
  console.log(`Ausleger: kein begehbares Land, Mittelleine am ${l.anchor?.kind ?? 'nichts'} auf Slip, Crew ${anLand ? 'an Land' : 'an Bord'} ${ok ? 'OK' : 'FEHLER'}`);
  if (!ok) process.exitCode = 1;
}
// Schaben (Ton): An der Kaimauer entlang meldet die Physik Fahrt längs der Kante, ein angedrückt liegendes Boot nicht
if (dran()) {
  const p = buildManeuverParams(findBoat('so349', HARBOR_BOATS)!), y = p.beam / 2 + 0.05, kai = [{ pts: [[-200, y], [200, y], [200, y + 10], [-200, y + 10]] as [number, number][], closed: true, kind: 'kai' as const }];
  const anteil = (u: number) => { const s = initialState(0, 0, 0); s.u = u; let n = 0; for (let i = 0; i < 8 * 60; i++) { const f = step(p, s, { throttle: u ? 0.15 : 0, rudder: 0, bow: 0 }, { windSpeed: 9, windFrom: -Math.PI / 2, current: [0, 0] }, kai, 1 / 60); if (f.schleif && f.schleif.fahrt > 0.12 * KN) n++; } return n / 480; };
  const faehrt = anteil(0.8), liegt = anteil(0);
  report('Schaben an der Mauer', faehrt > 0.5 && liegt < 0.05, `entlanggefahren ${(100 * faehrt).toFixed(0)} % der Zeit, angelegt ${(100 * liegt).toFixed(0)} %`);
}
// Seehafen am Horizont: Die Schiffe liegen im Wasser vor der Kaje, die Brücken stehen auf dem Terminal
if (dran()) {
  const h = buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, PLANS.find((p) => p.id === 'bremerhaven')!).seehafen!;
  const land = h.schiffe.filter((s) => pointIn(h.terminal, s.x, s.y)).length, fern = h.schiffe.filter((s) => s.art === 'container' && !h.kraene.some(([x, y]) => Math.hypot(x - s.x, y - s.y) < s.l / 2)).length;
  report('Seehafen Bremerhaven', h.kraene.length > 40 && !land && !fern, `${h.kraene.length} Brücken, ${h.schiffe.length} Schiffe, ${land} auf Land, ${fern} ohne Brücke`);
}
// Stromkaje: dieselben Daten auf eigenem Nullpunkt. Die Kaje liegt auf der Uferlinie, die Schiffe sind Hindernisse längsseits davor, Start und Fahrweg liegen frei in tiefem Wasser
if (dran()) {
  const plan = PLANS.find((p) => p.id === 'stromkaje')!, h = buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, plan), s = h.seehafen!, [a, b] = s.kaje, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const quer = (x: number, y: number) => ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l, ufer = plan.data.land.flat().filter(([x, y]) => Math.abs(x) < 1100 && Math.abs(y) < 990 || Math.abs(quer(x, y)) < 30).map(([x, y]) => Math.abs(quer(x, y)));
  const da = s.schiffe.filter((q) => q.art === 'container' && Math.hypot(q.x, q.y) < 1400), spalt = da.map((q) => quer(q.x, q.y) - q.b / 2), boote = h.obstacles.filter((o) => o.kind === 'boot').length;
  const wege = plan.verkehr!.flatMap((v) => v.weg).filter(([x, y]) => Math.abs(x) < 1100 && Math.abs(y) < 950), frei = [[plan.start.x, plan.start.y], ...wege].map(([x, y]) => [quer(x, y), depthAt(h.depth!, x, y)]);
  report('Stromkaje', Math.max(...ufer) < 6 && da.length === 4 && boote >= 4 && spalt.every((q) => q > 0.5 && q < 25) && frei.every(([q, t]) => q > 110 && t > 12) && h.neighbors.length === 0,
    `Kaje ${Math.max(...ufer).toFixed(1)} m neben dem Ufer, ${da.length} Schiffe ${Math.min(...spalt).toFixed(1)} bis ${Math.max(...spalt).toFixed(1)} m vor der Kaje, Start und Fahrweg ab ${Math.min(...frei.map((q) => q[0])).toFixed(0)} m Abstand und ${Math.min(...frei.map((q) => q[1])).toFixed(1)} m tief`);
}
// Gemischte Häfen: einzelne Stege schwimmen laut Karte, die übrigen stehen auf Pfahlpaaren
if (dran()) {
  const p = stegPfaehle(buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, PLANS.find((q) => q.id === 'vrsar')!)), auf = p.filter((q) => q.schwimmt).length;
  report('Schwimmstege je Steg (Vrsar)', auf > 10 && p.length - auf > 10, `${auf} Führungspfähle, ${p.length - auf} feste Pfähle`);
}
// Seeschleusen mit Brücke in Stavoren und Hooksiel: in beiden Richtungen hindurch. Ein gedachtes Boot folgt der Fahrlinie, hält in der Kammer, und Tor und Brücke gehen nacheinander auf
for (const [id, was] of [['stavoren', 'Stavoren: durch die Johan Frisosluis'], ['hooksiel-aussen', 'Hooksiel: durch die Seeschleuse'], ['vlissingen-sluis', 'Vlissingen: durch die kleine Kammer'], ['enkhuizen-naviduct', 'Enkhuizen: durch das Naviduct']] as const) if (dran()) {
  const h = buildPlanHarbor(b, PLANS.find((p) => p.id === id)!, 'voll'), k = h.schleuse!, fehler = new Set<string>(), zeiten: number[] = [];
  const kern = h.obstacles.filter((o) => o.closed && o.pts.some(([x, y]) => x > -250 && x < 1000 && y > -700 && y < 150));
  const boot = findBoat('hr352', HARBOR_BOATS)!; let engste = Infinity;
  for (const nach of ['unten', 'oben'] as const) {
    const von = nach === 'unten' ? 'oben' : 'unten', linie: [number, number][] = [...[...k.aus![von]!].reverse(), ...k.aus![nach]!], s = new Schleuse(k, { x: linie[0][0], y: linie[0][1] }), bruecken = (h.klapp ?? []).map((q) => new Klappbruecke(q, q.warte));
    const lang = linie.slice(1).reduce((q, p, i) => q + Math.hypot(p[0] - linie[i][0], p[1] - linie[i][1]), 0), punkt = (d: number): [number, number, number] => { let i = 0, r = d; for (; i < linie.length - 2; i++) { const L = Math.hypot(linie[i + 1][0] - linie[i][0], linie[i + 1][1] - linie[i][1]); if (r < L) break; r -= L; } const [ax, ay] = linie[i], [bx, by] = linie[i + 1], w = Math.atan2(by - ay, bx - ax); return [ax + r * Math.cos(w), ay + r * Math.sin(w), w]; };
    // vor dem Tor stehen bleiben, bis es grün ist, und in der Kammer, bis geschleust ist
    let d = 0, t = 0, fertig = false;
    for (; t < 3000 && d < lang - 1; t += 0.1) {
      const [x, y, w] = punkt(d), a = s.lage(x, y)[0] * (nach === 'oben' ? 1 : -1), drin = Math.abs(a) < 3, u = boatPoly(boot, x, y, w);
      const e = s.update(0.1, u, 0, drin), vor = s.seite === nach && a < -k.l / 2 - 14 && a > -k.l / 2 - 16;
      if (e?.startsWith('Grün') && drin) fertig = true;
      for (const q of bruecken) { q.update(0.1, u, 0, false, false, s); if (q.b.haupt) { s.gesperrt = q.auf < 1 ? q.b.haupt : null; if (q.auf > 0 && s.phase === 'wasser' && s.stand > k.hub * 0.2 && s.stand < k.hub * 0.8) fehler.add('Brücke offen bei geschlossenem Tor'); } else if (q.auf) fehler.add('Südkammer offen'); }
      const halt = (drin && !fertig) || vor || (s.signal(von, false) !== 'gruen' && a < -k.l / 2 - 14 && a > -k.l / 2 - 16);
      if (!halt) d += 0.1;
      if (Math.round(t * 10) % 5) continue;
      for (const o of [...kern, ...s.hindernisse(), ...bruecken.flatMap((q) => q.hindernisse())]) if (u.some(([px, py]) => pointIn(o.pts, px, py)) || o.pts.some(([px, py]) => pointIn(u, px, py))) fehler.add(`nach ${nach} bei ${x.toFixed(0)}, ${y.toFixed(0)}: ${o.kind}`);
      if (Math.abs(a) > k.l / 2 + 8) engste = Math.min(engste, depthAt(h.depth!, x, y));
    }
    if (!fertig || t >= 3000) fehler.add(`nach ${nach}: bleibt bei ${punkt(d).map((q) => q.toFixed(0))} stehen`);
    zeiten.push(Math.round(t / 60));
  }
  report(was, !fehler.size && engste > 2.3, [...fehler].slice(0, 6).join('; ') || `in ${zeiten.join(' und ')} Minuten ohne Berührung, mindestens ${engste.toFixed(1)} m Wasser`);
}

// Nachtlichter aller Häfen: Ankerbuchten ohne Kai und Naturhäfen dunkel, Marinas mit Stegleuchten, nirgends Rot oder Grün aus einer Lampe, und alles passt in das eine Punktnetz
if (dran()) {
  const BUCHTEN = ['sesula', 'stoncica', 'stiniva', 'krivica', 'balvanida'], NATUR = ['birkholm', 'ochseninseln', 'lindelse', 'haringvreter', 'nyord', 'lyoe'], MARINAS = ['faaborg', 'enkhuizen', 'middelfart-marina', 'gelting', 'komolac', 'wedel'];
  const falsch: string[] = [], id = new Set(PLANS.map((q) => q.id)); let meist = 0, summe = 0, ausKarte = 0;
  for (const x of [...BUCHTEN, ...NATUR, ...MARINAS]) if (!id.has(x)) falsch.push(`${x} fehlt`);
  for (const q of PLANS) {
    const h = buildPlanHarbor(findBoat('hr352', HARBOR_BOATS)!, q), karte = await h.kartenlampen!(), mit = hafenLampen(h, karte), ohne = hafenLampen(h);
    meist = Math.max(meist, mit.length, ohne.length); summe += mit.length; if (karte) ausKarte++;
    if ([...mit, ...ohne].some((l) => !['warm', 'natrium', 'W', 'led'].includes(l.farbe) || ![l.x, l.y, l.z, l.hell, l.gross].every(Number.isFinite) || l.hell > 1.7)) falsch.push(`${q.id}: Lampe`);
    if (ohneKai(h) !== BUCHTEN.includes(q.id) || (ohneKai(h) && mit.length)) falsch.push(`${q.id}: Ankerbucht`);
    if (NATUR.includes(q.id) && q.id !== 'lyoe' && h.stegleuchten!.length) falsch.push(`${q.id}: Naturhafen mit Stegleuchten`);
    if (MARINAS.includes(q.id) && h.stegleuchten!.length < 20) falsch.push(`${q.id}: Marina dunkel`);
    // Platz für die Feuer vorn im Punktnetz (BEWEGT in nachtlichter.ts), 100 bleiben für Bootslaternen
    if ((h.feuer?.length ?? 0) > 220) falsch.push(`${q.id}: ${h.feuer!.length} Feuer`);
    for (const s of h.schiffe ?? []) { const l = schiffslichter(s); if (!l.length || l.some(([x, z, b]) => Math.abs(x) > s.l * 0.55 || z < 0 || Math.abs(b) > s.b * 0.55) || (s.art === 'faehre' && !s.form && l.length < 10)) falsch.push(`${q.id}: Schiff ohne passendes Licht`); }
  }
  if (meist > 2400 - 320) falsch.push(`${meist} Lampen passen nicht ins Netz`);
  if (!angestrahlt('dubrovnik', 'stadtmauer') || angestrahlt('rovinj', 'turm')) falsch.push('Anstrahlung');
  report('Nachtlichter aller Häfen', !falsch.length, falsch.join('; ') || `${PLANS.length} Häfen, ${ausKarte} mit Laternen aus der Karte, im Mittel ${Math.round(summe / PLANS.length)}, höchstens ${meist} Lampen`);
}

// Passierende Schiffe: Die Fahrwege führen nur durch tiefes Wasser, frei von Land, Stegen, Booten, Tonnen und Startplatz
const mitVerkehr = PLANS.filter((q) => q.verkehr);
for (const cfg of mitVerkehr) {
  if (!dran()) continue;
  const boot = findBoat('hr352', HARBOR_BOATS)!, stufen = (['normal', 'voll', 'knallvoll'] as const).map((s) => buildPlanHarbor(boot, cfg, s)), h = stufen[0], g = h.bounds, f = h.fern, a = f ? atob(f.a) : '', fehler = new Set<string>();
  const kasten = (q: [number, number][]) => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
  const fest = [...h.areas.map((x) => x.pts), ...stufen.flatMap((s) => s.obstacles.map((o) => o.pts as [number, number][]))].map((pts) => ({ pts, k: kasten(pts) }));
  let flach = Infinity;
  for (const w of cfg.verkehr!) for (const id of w.schiffe) for (const zurueck of w.einbahn ? [false] : [false, true]) {
    const t = typ(id), B = bahn(w.weg, w.pendel ? 0 : w.spur ?? 0, zurueck);
    for (let s = 0; s <= B.len; s += 10) {
      const lage = lageAuf(B, s, t.bau.l), wo = `${id} bei ${lage.x.toFixed(0)},${lage.y.toFixed(0)}`;
      const am = !!w.pendel && (s < 25 || s > B.len - 25), luft = am ? 0 : 6, U = umriss(lage, t.bau.l + 2 * luft, t.bau.b + 2 * luft), [x0, y0, x1, y1] = kasten(U);
      const rand = U.flatMap(([x, y], i) => { const [p, q] = U[(i + 1) % U.length], n = Math.ceil(Math.hypot(p - x, q - y) / 6); return Array.from({ length: n }, (_, k) => [x + ((p - x) * k) / n, y + ((q - y) * k) / n]); });
      // Am Rand des Plans laufen Umrisse und Tiefenraster auf Land aus, auch mitten im Strom: 40 m zählen nicht
      const innen = (x: number, y: number) => x > g.x0 + 40 && x < g.x1 - 40 && y > g.y0 + 40 && y < g.y1 - 40, aussen = (x: number, y: number) => x < g.x0 || x > g.x1 || y < g.y0 || y > g.y1;
      for (const [x, y] of rand) {
        if (innen(x, y)) { const d = depthAt(h.depth!, x, y) - t.tiefgang; flach = Math.min(flach, d); if (d < 0.5) fehler.add(`${wo}: ${d.toFixed(1)} m unter dem Kiel`); }
        else if (f && aussen(x, y)) { const u = Math.round((x - f.x0) / f.cell), v = Math.round((y - f.y0) / f.cell), c = u >= 0 && v >= 0 && u < f.n && v < f.n ? a.charCodeAt(v * f.n + u) : 0; if (c > 1) fehler.add(`${wo}: fernes Land`); }
      }
      if (fest.some((o) => o.k[0] < x1 && o.k[2] > x0 && o.k[1] < y1 && o.k[3] > y0 && (rand.some(([x, y]) => innen(x, y) && pointIn(o.pts, x, y)) || o.pts.some(([x, y]) => innen(x, y) && pointIn(U, x, y))))) fehler.add(`${wo}: Land, Steg oder Boot`);
      for (const m of h.marks) if (pointIn(U, m.x, m.y)) fehler.add(`${wo}: Tonne ${m.x.toFixed(0)},${m.y.toFixed(0)}`);
      if (pointIn(umriss(lage, t.bau.l + 60, t.bau.b + 40), cfg.start.x, cfg.start.y)) fehler.add(`${wo}: Startplatz`);
    }
  }
  report(`Fahrweg ${cfg.id}`, !fehler.size, `mindestens ${flach.toFixed(1)} m unter dem Kiel${fehler.size ? `, ${fehler.size} Stellen: ${[...fehler].slice(0, 12).join(' | ')}` : ''}`);
}
// Verhalten: höchstens zwei Schiffe, nie ineinander und nie durch das eigene Boot; liegt es im Weg, kommt das Warnsignal, danach geht es weiter
if (dran()) {
  const boot = findBoat('hr352', HARBOR_BOATS)!, DT = 0.1, fern: Ich = { x: 9e4, y: 9e4, psi: 0, loa: boot.hull.loa, beam: boot.hull.beam };
  const rumpf = (f: Fahrt) => umriss(f, f.t.bau.l, f.t.bau.b), schnitt = (a: [number, number][], b: [number, number][]) => a.some(([x, y]) => pointIn(b, x, y)) || b.some(([x, y]) => pointIn(a, x, y));
  const dicht = (q: [number, number][]) => q.flatMap(([x, y], i) => { const [u, v] = q[(i + 1) % q.length]; return [0, 0.25, 0.5, 0.75].map((t): [number, number] => [x + (u - x) * t, y + (v - y) * t]); });
  let kollision = 0, fahrten = 0, sprung = 0, ueberfahren = 0, ohneHorn = 0, haengt = 0, welle = 0; const wo: string[] = [];
  for (const cfg of mitVerkehr) {
    const h = buildPlanHarbor(boot, cfg);
    // eine Stunde ohne eigenes Boot in der Nähe
    const v = new Verkehr(cfg.verkehr!, h, fern, 7), alt = v.fahrten.map((f) => ({ x: f.x, y: f.y, nr: f.nr }));
    for (let i = 0; i < 3600 / DT; i++) {
      v.update(DT, fern);
      v.fahrten.forEach((f, k) => { const a = alt[k]; if (f.aktiv && a.nr === f.nr && Math.hypot(f.x - a.x, f.y - a.y) > 0.7) { sprung++; if (wo.length < 6) wo.push(`${cfg.id} ${f.typ} springt ${Math.hypot(f.x - a.x, f.y - a.y).toFixed(1)} m`); } a.x = f.x; a.y = f.y; a.nr = f.nr; });
      if (i % 10 === 0) { const [p, q] = v.fahrten; if (p.aktiv && q.aktiv && schnitt(dicht(rumpf(p)), dicht(rumpf(q)))) { kollision++; if (wo.length < 6) wo.push(`${cfg.id} ${p.typ} in ${q.typ}`); } }
    }
    fahrten += v.fahrten.reduce((s, f) => s + f.nr, 0);
    // eigenes Boot quer in jeder Bahn: davor halten, hupen und nach dem Freimachen weiterfahren
    for (const saat of [1, 2]) {
      let hoerner = 0; const w = new Verkehr(cfg.verkehr!, h, fern, saat), f = w.fahrten[w.fahrten[1].aktiv && cfg.verkehr!.some((q) => q.pendel) && saat % 2 ? 1 : 0];
      const i = Math.min(f.bahn.x.length - 1, Math.floor((f.s + f.t.bau.l / 2 + 150) / 5)), ich: Ich = { ...fern, x: f.bahn.x[i], y: f.bahn.y[i], psi: f.psi + 1.2 }, nr = f.nr, meins = umriss(ich, ich.loa, ich.beam);
      if (cfg.verkehr!.some((q) => q.pendel) && f === w.fahrten[0]) { ich.x = (f.bahn.x[0] + f.bahn.x[f.bahn.x.length - 1]) / 2; ich.y = (f.bahn.y[0] + f.bahn.y[f.bahn.y.length - 1]) / 2; meins.splice(0, meins.length, ...umriss(ich, ich.loa, ich.beam)); }
      for (let k = 0; k < 240 / DT; k++) { w.update(DT, ich, () => hoerner++); if (k % 3 === 0 && f.nr === nr && schnitt(dicht(rumpf(f)), dicht(meins))) ueberfahren++; welle = Math.max(welle, w.feld(ich.x + 20, ich.y + 20, 0).h); }
      if (!hoerner && f !== w.fahrten[0]) ohneHorn++;
      const s = f.s, hin = f.bahn; for (let k = 0; k < 120 / DT; k++) w.update(DT, fern);
      if (f.nr === nr && f.bahn === hin && f.s - s < 40 && f.bahn.len - s > 60) { haengt++; if (wo.length < 6) wo.push(`${cfg.id} ${f.typ} hängt bei ${f.s.toFixed(0)}`); }
      // plötzlich dicht vor dem Bug: Notstopp, trotzdem nicht hinein
      const x = new Verkehr(cfg.verkehr!, h, fern, saat), g = x.fahrten[1].aktiv ? x.fahrten[1] : x.fahrten[0]; for (let k = 0; k < 20 / DT; k++) x.update(DT, fern);
      const vor = g.t.bau.l / 2 + boot.hull.loa / 2 + 6, quer: Ich = { ...fern, x: g.x + Math.cos(g.psi) * vor, y: g.y + Math.sin(g.psi) * vor, psi: g.psi }, q = umriss(quer, quer.loa, quer.beam), n = g.nr;
      for (let k = 0; k < 60 / DT; k++) { x.update(DT, quer); if (g.nr === n && schnitt(dicht(rumpf(g)), dicht(q))) { ueberfahren++; if (wo.length < 6) wo.push(`${cfg.id} ${g.typ} fährt hinein`); } }
    }
  }
  // Wer mit 4 kn auf den Weg vor den Bug zuhält, hört das Horn lange vorher; wer achtern durchgeht, nicht
  {
    const h = buildPlanHarbor(boot, mitVerkehr[0]), warnt = (vorn: number) => {
      const w = new Verkehr(mitVerkehr[0].verkehr!, h, fern, 1), f = w.fahrten.find((q) => q.aktiv && q.v > 0.5)!; for (let k = 0; k < 20 / DT; k++) w.update(DT, fern);
      const T = 40, v = 4 * KN, s = Math.min(f.bahn.len - 5, f.s + f.v * T + vorn), i = Math.floor(s / f.bahn.d), zx = f.bahn.x[i], zy = f.bahn.y[i], c = Math.cos(f.psi + Math.PI / 2), n = Math.sin(f.psi + Math.PI / 2);
      const ich: Ich = { ...fern, x: zx + c * v * T, y: zy + n * v * T, psi: f.psi - Math.PI / 2, vx: -c * v, vy: -n * v }; let um = -1;
      for (let k = 0; k < T / DT && um < 0; k++) { w.update(DT, ich, () => { um = T - k * DT; }); ich.x += ich.vx! * DT; ich.y += ich.vy! * DT; }
      return um;
    };
    const vor = warnt(10), achtern = warnt(-90);
    report('Horn rechtzeitig', vor > 25 && achtern < 0, `vor dem Bug: ${vor.toFixed(0)} s vorher, achtern durch: ${achtern < 0 ? 'kein Horn' : achtern.toFixed(0) + ' s vorher'}`);
  }
  report('Passierende Schiffe', !kollision && !sprung && !ueberfahren && !ohneHorn && !haengt && fahrten > 5 * mitVerkehr.length && welle > 0.02, `${fahrten} Fahrten je Stunde in ${mitVerkehr.length} Häfen, ineinander ${kollision}, Sprünge ${sprung}, ins eigene Boot ${ueberfahren}, ohne Warnsignal ${ohneHorn}, danach stehen geblieben ${haengt}, Welle bis ${welle.toFixed(2)} m${wo.length ? ` (${wo.join(', ')})` : ''}`);
}
