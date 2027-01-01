// Selbsttest des Fahrkerns (karte/fahrt.ts) in Node, je Revier ein Lauf: `tsx scripts/test-fahrt.ts <revier>`.
// Prüft Wegsuche, Anlage einer Fahrt, Zeitschritt, Steuern nach Kompass und auf Sicht, Ausguck, Beschickungs-Diagnose.
// Mit festem Zufall (mulberry32), damit jeder Lauf gleich ist. Die Landmaske ist hier die Tiefe (≤ 0 m), nicht die
// gezeichnete Küste – für Fahrwasser und Echolot reicht das.

const revierId = process.argv[2] ?? 'suedsee';
const g = globalThis as Record<string, unknown>;
// reviere.ts wählt das Revier aus der Adresse und merkt es sich – in Node beides nachbilden
g.location = { search: `?karte=${revierId}`, href: `http://test/kartentisch/?karte=${revierId}` };
const store = new Map<string, string>();
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };

// Auch die Uhr steht fest, wie in den Browser-Tests (1. Juli 2026, 10:00 UTC): Missweisung und Gezeiten hängen am Jahr, sonst wird der Test an Neujahr
// ein anderer. Anderes Jahr ausprobieren: `tsx scripts/test-fahrt.ts kanalinseln --jahr=2029`
const jahr = Number(process.argv.find((x) => x.startsWith('--jahr='))?.slice(7) ?? 2026), JETZT = Date.UTC(jahr, 6, 1, 10, 0), Uhr = Date;
globalThis.Date = class extends Uhr { constructor(...a: unknown[]) { super(...((a.length ? a : [JETZT]) as [number])); } static now() { return JETZT; } } as DateConstructor;

const R = await import('../src/karte/reviere');
const { Projection, DepthGrid, rhumb } = await import('../src/karte/chart');
const { Fahrt, BOATS } = await import('../src/karte/fahrt');
const C = await import('../src/karte/course');
type Trip = import('../src/karte/fahrt').Trip;
type Entry = import('../src/karte/fahrt').Entry;
type V = import('../src/karte/fahrt').V;

if (R.revier.id !== revierId) throw new Error(`Revier ${revierId} unbekannt`);
const data = await R.ladeKarte();
const proj = new Projection(data.bbox, R.revier.meta.scale), depth = new DepthGrid(data.depth);
const umgebung = { proj, meta: R.revier.meta, data, depth, onLand: (lon: number, lat: number) => !(depth.at(lon, lat) > 0) && !R.revier.gezeiten };

// ── kleines Prüfgerüst ──
let fails = 0, checks = 0;
function ok(cond: unknown, what: string) { checks++; if (!cond) { fails++; console.log(`  FEHLER: ${what}`); } }
function section(name: string) { console.log(`${R.revier.name}: ${name}`); }
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function withSeed<T>(seed: number, f: () => T): T { const r = Math.random; Math.random = seeded(seed); try { return f(); } finally { Math.random = r; } }
/** Bord ohne Seite: Einträge sammeln, sehen bis zur Kimm (Sicht 3 sm, im Nebel die Sichtweite) */
function bord(T: () => Trip) {
  const entries: Entry[] = [];
  return {
    entries,
    entry: (kind: Entry['kind'], text: string, extra: Partial<Entry> = {}) => { const e = { t: T().t, log: T().log, text, kind, ...extra } as Entry; T().entries.push(e); entries.push(e); },
    amend: () => {},
    sees: (pos: V, m: { lon: number; lat: number }) => rhumb(proj, pos[0], pos[1], proj.x(m.lon), proj.y(m.lat)).nm <= (T().fog ? T().fog! / 1852 : 3),
  };
}
const nm = (a: V, b: V) => rhumb(proj, a[0], a[1], b[0], b[1]).nm;
const fp = (T: Trip) => JSON.stringify([T.from.harbour, T.to.harbour, T.route, T.wind, T.fdw, T.current, T.start, T.track.map((x) => x.p), T.entries.map((e) => e.text)]);

// ── 1) Anlage und Wiederholbarkeit ──
section('Anlage einer Fahrt');
{
  const run = () => withSeed(42, () => {
    const f = new Fahrt(umgebung), T = f.create('mittel', 'tag'), io = bord(() => T);
    T.mgk = 0; for (let i = 0; i < 6; i++) f.run(T, 10, false, io);
    return fp(T);
  });
  ok(run() === run(), 'gleicher Zufall muss dieselbe Fahrt ergeben');
  for (let s = 1; s <= 8; s++) withSeed(s, () => {
    const f = new Fahrt(umgebung), T = f.create('mittel', s % 3 === 0 ? 'nacht' : s % 3 === 1 ? 'nebel' : 'tag');
    const L = T.route.slice(1).reduce((a, q, i) => a + nm(T.route[i], q), 0);
    ok(T.route.length >= 2, `Route vorhanden (Seed ${s})`);
    ok(L >= R.revier.toernNm[0] - 0.01 && L <= R.revier.toernNm[1] + 0.01, `Törnlänge ${L.toFixed(1)} sm im Rahmen ${R.revier.toernNm} (Seed ${s})`);
    ok(nm(T.route[0], T.from.p) < 1e-6 && nm(T.route[T.route.length - 1], T.to.p) < 1e-6, 'Route beginnt am Start und endet am Ziel');
    ok(Number.isFinite(f.waterAt(T, T.from.p)) && f.waterAt(T, T.from.p) >= T.draft, `am Start genug Wasser (${f.waterAt(T, T.from.p).toFixed(1)} m, Seed ${s})`);
    ok(BOATS.some((b) => b.name === T.boat), 'Boot aus der Liste');
    ok(T.fog === null || (T.fog >= 150 && T.fog <= 400), 'Nebel 150–400 m');
  });
}

// ── 2) Zeitschritt: Logge, Track, Kompasskurs ──
section('Zeitschritt nach Kompass');
withSeed(7, () => {
  const f = new Fahrt(umgebung), T = f.create('mittel', 'tag'), io = bord(() => T);
  const log0 = T.log, t0 = T.t;
  T.mgk = Math.round(C.mgkFromMwk(C.norm(rhumb(proj, T.route[0][0], T.route[0][1], T.route[1][0], T.route[1][1]).course - C.mwFor(R.revier.meta, f.year))).mgk);
  const r = f.run(T, 10, false, io);
  const dt = T.t - t0;
  ok(Math.abs(dt - 10) < 1e-6 || r.end || r.alarm, `10 min vergangen (${dt.toFixed(2)})`);
  ok(Math.abs(T.log - log0 - (T.fdw * dt) / 60) < 0.01, 'Logge zählt die Fahrt durchs Wasser');
  const maxStep = (T.fdw + 4) / 60;   // höchstens Fahrt + kräftiger Strom je Minute
  ok(T.track.slice(1).every((x, i) => nm(T.track[i].p, x.p) <= maxStep * Math.max(1, x.t - T.track[i].t) + 1e-6), 'Track ohne Sprünge');
  ok(T.mgkMin > 9.9 || r.end || r.alarm, 'Minuten nach Kompass gezählt');
});

// ── 3) Auf Sicht dem Tonnenstrich folgen: die Route entlang bis zum Ziel ──
section('Auf Sicht im Tonnenstrich (Szenario)');
for (let s = 1; s <= 6; s++) withSeed(100 + s, () => {
  const f = new Fahrt(umgebung), T = f.create('mittel', 'tag'), io = bord(() => T);
  // Strom deutlich anders als vorhergesagt – auf Sicht muss der Rudergänger trotzdem auf der Linie bleiben
  if (!T.tide) T.current = { set: C.norm(T.forecast.set + 30), rate: T.forecast.rate * 1.8 };
  let leg = 0, end: string | null = null, maxOff = 0;
  const start = (i: number) => { T.steer = { p: T.route[i + 1], m: null, label: `WP${i + 1}`, line: T.route[i] }; };
  start(0);
  for (let m = 0; m < 900 && !end; m++) {
    const r = f.run(T, 1, false, io);
    if (r.end) { end = r.end; break; }
    if (r.alarm) { end = 'alarm'; break; }
    const a = T.route[leg], b = T.route[leg + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    maxOff = Math.max(maxOff, Math.abs((dx * (T.pos[1] - a[1]) - dy * (T.pos[0] - a[0])) / L) / proj.mmPerNm(T.pos[1]));
    if (!T.steer && leg + 1 < T.route.length - 1) start(++leg);
  }
  ok(end === 'ziel', `${T.from.harbour} → ${T.to.harbour} auf Sicht: Ende „${end}“ (Seed ${100 + s})`);
  // in der Alderney Race (7 kn quer) reagiert auch ein guter Rudergänger nicht schneller
  const tol = R.revier.tidegebiet === 'kanalinseln' ? 0.15 : 0.1;
  ok(maxOff < tol, `höchstens ${String(tol).replace('.', ',')} sm neben der Linie (${maxOff.toFixed(3)} sm)`);
});

// ── 4) Ausguck: kurz nacheinander passierte Tonnen in einer Meldung ──
section('Ausguck fasst Meldungen zusammen');
{
  let merged = 0, tonnen = 0;
  for (let s = 1; s <= 6; s++) withSeed(200 + s, () => {
    const f = new Fahrt(umgebung), T = f.create('mittel', 'tag'), io = bord(() => T);
    let leg = 0;
    T.steer = { p: T.route[1], m: null, label: 'WP1', line: T.route[0] };
    for (let m = 0; m < 600; m++) {
      const r = f.run(T, 1, false, io);
      if (r.end || r.alarm) break;
      if (!T.steer && leg + 1 < T.route.length - 1) { leg++; T.steer = { p: T.route[leg + 1], m: null, label: 'WP', line: T.route[leg] }; }
    }
    const ts = T.entries.filter((e) => e.kind === 'tonne');
    tonnen += ts.length;
    merged += ts.filter((e) => (e.lines?.length ?? 1) > 1).length;
    ok(ts.every((e) => (e.lines?.length ?? 1) <= 6), 'höchstens sechs Tonnen je Meldung');
    ok(ts.every((e) => e.text.split(' · ').length === (e.lines?.length ?? 1)), 'je Tonne eine Standlinie');
    for (let i = 1; i < T.entries.length; i++) {
      const p = T.entries[i - 1], e = T.entries[i];
      if (p.kind === 'tonne' && e.kind === 'tonne') ok(e.t - p.t > 3 || (p.lines?.length ?? 1) >= 6, `zwei Tonnen-Meldungen hintereinander innerhalb 3 min (${C.fmtTime(p.t)}, ${C.fmtTime(e.t)})`);
    }
  });
  console.log(`  ${tonnen} Tonnen-Meldungen, davon ${merged} zusammengefasst`);
}

// ── 5) Beschickung: Diagnose und Abdrift ──
section('Beschickung');
withSeed(300, () => {
  const f = new Fahrt(umgebung), T = f.create('mittel', 'tag');
  T.current = T.forecast;
  const mw = C.mwFor(R.revier.meta, f.year);
  for (const kueg of [10, 95, 180, 265, 330]) {
    const ha = C.holdAgainst(kueg, T.fdw, f.currentAt(T, T.pos, T.t, false));
    if (!ha) continue;
    const bw = f.bwForKdw(T, ha.kdw), rwk = C.norm(ha.kdw - bw), mwk = C.norm(rwk - mw), { mgk, abl } = C.mgkFromMwk(mwk);
    ok(f.diagnose(T, Math.round(mgk), kueg, 'KueG').ok, `richtiger MgK ${Math.round(mgk)} zum KüG ${kueg}° erkannt`);
    // typische Fehler: Vorzeichen der Missweisung (nur wenn sie ins Gewicht fällt)
    if (Math.abs(mw) >= 3) ok(!f.diagnose(T, Math.round(C.norm(mgk + 2 * mw)), kueg, 'KueG').ok, `Missweisung verdreht wird bei ${kueg}° bemerkt`);
    if (Math.abs(abl) >= 3) ok(f.diagnose(T, Math.round(C.norm(mgk + 2 * abl)), kueg, 'KueG').text.includes('Ablenkung'), `Ablenkung verdreht wird bei ${kueg}° benannt`);
  }
  T.wind = { from: 0, bft: 4, txt: 'mäßig' }; T.leeway = 5;
  ok(f.bwAt(T, 90) > 0, 'Wind von Backbord (Nord bei Kurs Ost): BW positiv');
  ok(f.bwAt(T, 270) < 0, 'Wind von Steuerbord (Nord bei Kurs West): BW negativ');
  ok(f.bwAt(T, 180) === 0, 'Wind von achtern: keine Abdrift');
  ok(f.compassFor(f.trueHead({ ...T, steer: null, mgk: 123 })) === 123, 'Kompasskurs ↔ wahre Kursrichtung hin und zurück');
});

// ── 6) Wegsuche zwischen allen Häfen ──
section('Wegsuche');
{
  const f = new Fahrt(umgebung), ap = f.approachPoints();
  ok(ap.length >= R.revier.harbours.length, `Ansteuerungspunkt je Hafen (${ap.length})`);
  const missing: string[] = [];
  for (const a of ap) for (const b of ap) {
    if (a === b || (a.see && b.see)) continue;
    try { withSeed(1, () => f.create('mittel', 'tag', { from: a.harbour, to: b.harbour })); } catch { missing.push(`${a.harbour}→${b.harbour}`); }
  }
  const pairs = ap.length * (ap.length - 1) - ap.filter((x) => x.see).length * (ap.filter((x) => x.see).length - 1);
  console.log(`  ${pairs - missing.length} von ${pairs} Paaren verbunden${missing.length ? ` – ohne Route: ${missing.join(', ')}` : ''}`);
  // Wattfahrt über Hochwasser bildet die Wegsuche nicht ab (Mindesttiefe 1 m unter SKN) – im Watt fehlen darum viele Paare.
  // Jeder Hafen muss aber von irgendwo erreichbar sein, sonst gäbe es keinen Törn dorthin.
  // Bekannt (docs/testing.md, offene Punkte): Diese Häfen liegen hinter trockenfallendem Watt und sind nicht erreichbar.
  const KNOWN: Record<string, string[]> = { ostfriesland: ['Baltrum', 'Bensersiel'] };
  const dead = ap.filter((x) => missing.filter((m) => m.split('→')[1] === x.harbour).length >= ap.length - 1 - (x.see ? ap.filter((y) => y.see).length - 1 : 0)).map((x) => x.harbour);
  ok(JSON.stringify(dead.sort()) === JSON.stringify((KNOWN[revierId] ?? []).sort()), `nicht erreichbar: ${dead.join(', ') || '–'} (bekannt: ${(KNOWN[revierId] ?? []).join(', ') || '–'})`);
}

// ── 7) Stromrauten: im Wasser, Tabelle plausibel ──
if (R.revier.meta.rauten?.length) {
  section('Stromrauten');
  const { rautenTabelle } = await import('../src/karte/stromrauten');
  const ids = R.revier.meta.rauten.map((r) => r.id);
  ok(new Set(ids).size === ids.length, `Buchstaben eindeutig (${ids.join(' ')})`);
  for (const r of R.revier.meta.rauten) {
    const t = rautenTabelle(r), max = Math.max(...t.map((z) => z.spring));
    ok(depth.at(r.lon, r.lat) >= 2, `Raute ${r.id} im Wasser (${depth.at(r.lon, r.lat).toFixed(1)} m)`);
    ok(t.length === 13 && t.every((z) => z.nipp <= z.spring && z.set >= 0 && z.set < 360), `Raute ${r.id}: 13 Stunden, Nipp ≤ Spring, Richtung 0–359°`);
    ok(max >= 0.8, `Raute ${r.id}: Strom spürbar (max. ${max} kn Spring)`);
    // Flut und Ebbe setzen etwa entgegengesetzt
    const a = t[3].set, b = t[9].set, d = Math.abs(((a - b + 540) % 360) - 180);
    ok(d >= 120, `Raute ${r.id}: 3 h vor und 3 h nach HW gegenläufig (${a}° / ${b}°)`);
  }
}

// ── 8) Radarbild: Seezeichen in richtiger Peilung und Entfernung, Schatten hinter Land ──
section('Radarbild');
{
  const { radarBild, radarZeichen } = await import('../src/karte/radarbild');
  const land = (lon: number, lat: number) => !(depth.at(lon, lat) > 0);
  const buoys = data.marks.filter(radarZeichen);
  let geprueft = 0, schatten = 0;
  for (let i = 0; i < 400 && geprueft < 5; i++) {
    const m = buoys[(i * 7919) % buoys.length], mp: [number, number] = [proj.x(m.lon), proj.y(m.lat)], mm = proj.mmPerNm(mp[1]);
    // Schiff 1 sm neben der Tonne, freie Sicht dazwischen
    const a = (i * 37) % 360, ship: [number, number] = [mp[0] - Math.sin((a * Math.PI) / 180) * mm, mp[1] + Math.cos((a * Math.PI) / 180) * mm];
    let frei = depth.at(proj.lon(ship[0]), proj.lat(ship[1])) > 2;
    for (let k = 1; k < 20 && frei; k++) { const q = [ship[0] + ((mp[0] - ship[0]) * k) / 20, ship[1] + ((mp[1] - ship[1]) * k) / 20]; if (land(proj.lon(q[0]), proj.lat(q[1]))) frei = false; }
    if (!frei) continue;
    const B = radarBild(proj, ship, 1.5, land, [m]);
    const e = B.echos[0];
    ok(!!e && Math.abs(((e.brg - a + 540) % 360) - 180) < 1.5 && Math.abs(e.nm - 1) < 0.03, `Echo der Tonne in ${a}° und 1 sm (${e ? `${e.brg.toFixed(1)}°, ${e.nm.toFixed(2)} sm` : 'kein Echo'})`);
    geprueft++;
  }
  // eine Tonne hinter Land darf kein Echo geben: Schiff so legen, dass Land dazwischen liegt
  for (let i = 0; i < 2000 && !schatten; i++) {
    const m = buoys[(i * 104729) % buoys.length], mp: [number, number] = [proj.x(m.lon), proj.y(m.lat)], mm = proj.mmPerNm(mp[1]);
    const a = (i * 53) % 360, ship: [number, number] = [mp[0] - Math.sin((a * Math.PI) / 180) * 2 * mm, mp[1] + Math.cos((a * Math.PI) / 180) * 2 * mm];
    if (!(depth.at(proj.lon(ship[0]), proj.lat(ship[1])) > 2)) continue;
    let landDazwischen = false;
    for (let k = 2; k < 18; k++) { const q = [ship[0] + ((mp[0] - ship[0]) * k) / 20, ship[1] + ((mp[1] - ship[1]) * k) / 20]; if (land(proj.lon(q[0]), proj.lat(q[1]))) landDazwischen = true; }
    if (!landDazwischen) continue;
    ok(radarBild(proj, ship, 3, land, [m]).echos.length === 0, 'kein Echo hinter Land (Radarschatten)');
    schatten++;
  }
  ok(geprueft >= 3, `Echos geprüft (${geprueft})`);
}

// ── 9) KVR: Lichter je Aspekt (Regel 21) ──
if (R.revier.id === 'suedsee') {
  section('KVR-Lichter');
  const { fahrzeug, sichtbar, aspekt } = await import('../src/karte/kvr/fahrzeuge');
  const m = fahrzeug('motor'), farben = (asp: number) => m.lichter.filter((l) => sichtbar(l, asp)).map((l) => `${l.f}${l.s}`).sort().join(' ');
  ok(farben(0) === 'Gbb Gstb Rbb Wheck Wtop'.split(' ').filter((x) => ['Gstb', 'Rbb', 'Wtop'].includes(x)).sort().join(' '), `von vorn: Topplicht, grün und rot (${farben(0)})`);
  ok(farben(60) === 'Gstb Wtop', `von Steuerbord: Topplicht und grün (${farben(60)})`);
  ok(farben(-60) === 'Rbb Wtop', `von Backbord: Topplicht und rot (${farben(-60)})`);
  ok(farben(170) === 'Wheck', `von achtern: nur das Hecklicht (${farben(170)})`);
  ok(Math.abs(aspekt(0, 90) - 90) < 1e-9 && Math.abs(aspekt(90, 0) + 90) < 1e-9, 'Aspekt: Beobachter an Steuerbord positiv');
}

// ── Trainer: jede Karte hat genau eine richtige Antwort, die Ablenker sind eindeutig falsch ──
if (R.revier.id === 'suedsee') {
  section('Trainer: Karten');
  const { KARTEN, antworten } = await import('../src/karte/kvr/fragen');
  const { FAHRZEUGE, fahrzeug, lichterLage } = await import('../src/karte/kvr/fahrzeuge');
  const { FLAGGEN } = await import('../src/karte/kvr/flaggen');
  // hier noch einmal unabhängig von fragen.ts: Was ist auf dem Bild, wer darf es zeigen?
  const lichtbild = (id: string) => lichterLage(fahrzeug(id)).map(({ l }) => `${l.f}${l.x}`).join(' ');
  const zeichen = { lichter: lichtbild, koerper: (id: string) => fahrzeug(id).koerper.join(), schall: (id: string) => fahrzeug(id).schall.folge };
  const anzahl = { flaggen: 10, lichter: 13, koerper: 8, schall: 6 };
  for (const [thema, karten] of Object.entries(KARTEN) as [keyof typeof KARTEN, (typeof KARTEN)['lichter']][]) {
    ok(karten.length === anzahl[thema], `${thema}: ${karten.length} Karten`);
    ok(new Set(karten.map((k) => k.richtig)).size === karten.length && new Set(karten.map((k) => k.sicht)).size === karten.length, `${thema}: gleiches Bild oder gleiche Antwort auf zwei Karten`);
    for (const k of karten) {
      const texte = k.falsch.map((x) => x.text), wo = `${thema}/${k.id}`;
      ok(texte.length >= 3 && new Set(texte).size === texte.length && !texte.includes(k.richtig), `${wo}: drei verschiedene falsche Antworten (${texte.length})`);
      ok(/^Regel \d\d( [a-k]( und [a-k])?)? KVR: \S|Internationalen Signalbuch\.$/.test(k.erklaerung), `${wo}: Beleg fehlt (${k.erklaerung})`);
      ok(!k.sicht.toLowerCase().includes(k.richtig.toLowerCase()) && !/fahrzeug|segler|anker|fisch|trawl|lots|grund,/i.test(k.sicht), `${wo}: Beschreibung verrät die Lösung (${k.sicht})`);
      for (let n = 0; n < 50; n++) {
        const a = antworten(k);
        ok(a.length === 4 && new Set(a).size === 4 && a.filter((x) => x === k.richtig).length === 1 && a.every((x) => x === k.richtig || texte.includes(x)), `${wo}: vier Antworten, eine richtig (${a.join(' | ')})`);
      }
      if (thema === 'flaggen') continue;
      // kein Ablenker darf für ein Fahrzeug stehen, das dasselbe zeigt
      const gleich = FAHRZEUGE.filter((f) => f.id !== k.id && zeichen[thema](f.id) === zeichen[thema](k.id));
      for (const f of gleich) ok(!texte.some((x) => x === f.name || f.name.startsWith(`${x},`)), `${wo}: „${f.name}“ zeigt dasselbe`);
    }
  }
  const falsch = (thema: keyof typeof KARTEN, id: string) => KARTEN[thema].find((k) => k.id === id)!.falsch.map((x) => x.text);
  const name = (id: string) => fahrzeug(id).name;
  for (const id of ['motor', 'motor-stopp', 'segler-motor']) ok(!falsch('lichter', 'motor-gross').includes(name(id)), `zweites Topplicht auch unter 50 m erlaubt (Regel 23 a ii): ${id}`);
  ok(!falsch('lichter', 'anker-gross').includes(name('anker')), 'zwei Ankerlichter auch unter 50 m erlaubt (Regel 30 b)');
  for (const id of ['schlepp', 'fischer', 'trawler', 'nuc', 'ram', 'tiefgang', 'lotse']) ok(!['motor', 'motor-gross', 'motor-stopp'].some((m) => falsch('lichter', id).includes(name(m))), `${id} kann selbst ein Maschinenfahrzeug sein (Regel 3 b)`);
  for (const id of ['motor', 'motor-stopp', 'segler-motor', 'segler']) ok(!falsch('lichter', 'anker').includes(name(id)), `ein weißes Licht genügt kleinen Booten (Regeln 23 d, 25 d): ${id}`);
  for (const id of ['motor', 'motor-stopp', 'anker']) ok(!falsch('schall', id).includes('Lotsenfahrzeug im Dienst'), `Lotse gibt auch dieses Signal (Regel 35 k): ${id}`);
  ok(!falsch('schall', 'segler').includes('Vor Anker'), 'lang – kurz – kurz auch vor Anker (Regel 35 d)');
  ok(!falsch('schall', 'anker').concat(falsch('schall', 'fest')).some((x) => x.startsWith('Segler')), 'Glocke auch bei Seglern (Regel 35 g, h)');
  ok(!falsch('flaggen', 'W').includes('Ich benötige Hilfe') && falsch('flaggen', 'V').includes('Ich benötige ärztliche Hilfe'), 'Flagge W: „Hilfe“ ist kein Ablenker');
  ok(FLAGGEN.every((f) => !/[„“]|Flagge/.test(f.muster)), 'Flaggenmuster nennt keinen Buchstaben');
  const t = lichterLage(fahrzeug('trawler')).map(({ l }) => `${l.f}${l.s}`).join(' ');
  ok(t === 'Wtop Grund Wrund Gstb', `Trawler: Topplicht über Grün über Weiß (Regel 26 b) (${t})`);
}

// ── 10) Übungsstrecken der Aufgaben: genug Auswahl, keine quert einen Tonnenstrich ──
section('Übungsstrecken');
{
  const { streckenPaare, quertTonnenstrich } = await import('../src/karte/lessons');
  const paare = streckenPaare(proj, depth, data.marks);
  console.log(`  ${paare.length} Strecken (mit Gewichtung)`);
  ok(paare.length >= 40, `zu wenige Übungsstrecken (${paare.length})`);
  ok(paare.every((p) => !quertTonnenstrich(proj, p.a, p.b, data.marks)), 'Strecke quert einen Tonnenstrich');
  // Beispiel aus der Praxis: im Rudkøbing Løb nicht quer zur Biegung von Tonne zu Tonne
  if (revierId === 'suedsee') {
    const bei = (lat: number, lon: number) => data.marks.find((m) => Math.abs(m.lat - lat) < 0.002 && Math.abs(m.lon - lon) < 0.003 && m.cat === 'starboard');
    const a = bei(54 + 58.7 / 60, 10 + 42.8 / 60), b = bei(54 + 56.7 / 60, 10 + 42.4 / 60);
    ok(!!a && !!b && quertTonnenstrich(proj, a, b, data.marks), 'Rudkøbing Løb: Strecke quer zur Biegung wird nicht erkannt');
  }
}

console.log(`${R.revier.name}: ${checks - fails}/${checks} Prüfungen bestanden`);
if (fails) process.exitCode = 1;
