import { BELEGUNGEN, type Belegung } from './belegung';
import type { Zeit } from '../view/tageszeit';
import { TIDEN, type TideLage } from './tide';
import { el, segmented, select, slider } from '../ui/controls';
import { HARBOR_BOATS, findBoat } from '../model/boats';
import { ladePlan, planDa, PLANS } from './plans';
import { gehtNicht, HARBOR_LESSONS, lektionsWind } from './lessons';
import type { Harbor, TaskId } from './harbor';
import { gezeichnet, type Wechselbild } from './wechselbild';
import { kaiAufgaben, liegeplaetze } from './revierkarte';
import { ablandigAus, richtungZurLage, wehtVomKai, windlage, type LageWahl } from './kai';

// Startleiste: der Entwurf dessen, was vor dem Ablegen feststeht (Aufgabe, Boot, Hafen, Antrieb, Wind, Strom), mit seinen Regeln und
// den Reglern dazu. Erst „Leinen los“ gilt. Zu sehen ist sie über den Startbildschirm (startbild.ts, ADR 0046), der die Regler einsetzt.

export type Modus = 'frei' | 'aufgabe' | 'lektion';
export interface Wahl {
  modus: Modus;
  /** gewählte Aufgabe (gilt nur im Modus „aufgabe“) */
  aufgabe: TaskId;
  lektion: string | null;
  /** Lektion erst vorführen lassen */
  boot: string;
  hafen: string;
  /** Wie voll der Hafen ist (nur echte Häfen, Modell) */
  belegung: Belegung;
  antrieb: 'segel' | 'motor';
  /** Drehsinn voraus, von achtern gesehen: bestimmt, wohin der Radeffekt das Heck achteraus zieht */
  propeller: 'rechts' | 'links';
  windKn: number;
  windFromDeg: number;
  lage: LageWahl;
  gust: number;
  currentKn: number;
  currentToDeg: number;
  /** Tide, nur in Häfen mit Tide */
  tide: TideLage;
  /** Seegang vor der Mole des Übungshafens: Höhe Hs (m), 0 = keiner */
  see: number;
  /** Ein Motorboot zieht Schwell durch den Übungshafen */
  schwell: boolean;
  /** Nacht statt Tag */
  zeit: Zeit;
  /** kommt aus einem Törn: kein zusätzlicher Verkehr */
  toern?: boolean;
}


const fmt = (v: number) => v.toFixed(1).replace('.', ',');
const rad = (d: number) => (d * Math.PI) / 180;
export function bft(kn: number) { const lim = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64]; let i = 0; while (i < lim.length && kn >= lim[i]) i++; return i; }
export function compassName(d: number) { return ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8]; }

export interface StartleisteOpts {
  /** Hafen zum Entwurf (Liegeplätze, Tiefe), gebaut für das gewählte Boot */
  hafen: (id: string, boot: string, belegung: Belegung) => Harbor;
  /** Quellenangabe der Hafenpläne; gebraucht, solange das Bild oder der Entwurf einen echten Hafen zeigt */
  quelle: HTMLElement;
  quelleNoetig: () => boolean;
  /** Entwurf geändert (fertig: Regler losgelassen bzw. Auswahl getroffen) */
  geaendert: (w: Wahl, fertig: boolean) => void;
  /** Zwischenbild, solange ein anderer Hafen lädt und entsteht */
  wechsel: Wechselbild;
  los: (w: Wahl) => void;
}

export function startleiste(anfang: Wahl, o: StartleisteOpts) {
  let w: Wahl = { ...anfang };
  const boot = () => findBoat(w.boot, HARBOR_BOATS)!;
  const lektion = () => (w.modus === 'lektion' ? HARBOR_LESSONS.find((l) => l.id === w.lektion) ?? null : null);
  const hafen = () => o.hafen(lektion() ? lektion()!.setup.hafen ?? 'uebung' : w.hafen, w.boot, lektion() ? 'normal' : w.belegung);
  const aufgabe = (): TaskId => lektion()?.setup.task ?? (w.modus === 'aufgabe' ? w.aufgabe : 'frei');
  /** Kai im Spiel: nur dann ist „ablandig“ eine sinnvolle Wahl */
  const kai = () => (['laengsseits', 'ablegen'].includes(aufgabe()) ? ablandigAus(hafen(), boot()) : null);
  function auslosen() {
    if (w.lage === 'eigen' || w.modus === 'lektion') return;
    const k = kai();
    if (k !== null) w.windFromDeg = richtungZurLage(k, w.lage);
    else if (w.lage === 'zufall') w.windFromDeg = Math.floor(Math.random() * 72) * 5;
  }
  auslosen();

  /** Hafen, dessen Plan gerade geholt wird */
  let laedt: string | null = null, ladefehler = '';
  const melde = (fertig = true) => { zeichne(); o.geaendert({ ...w }, fertig); };
  /** Änderung an Aufgabe, Boot oder Hafen: Entwurf stimmig machen, Wind passend zum neuen Liegeplatz */
  function setze(teil: Partial<Wahl>, bereit = false) {
    // Wer selbst einen anderen Hafen oder etwas anderes zu tun wählt, fährt keinen Törn mehr
    if (!('toern' in teil) && (teil.hafen || teil.modus || teil.aufgabe)) teil = { ...teil, toern: false };
    // Vor der Schleuse geht es unter Maschine los; umschalten darf man danach
    if (teil.hafen?.startsWith('schleuse') && !teil.antrieb && teil.hafen !== w.hafen) teil = { ...teil, antrieb: 'motor' };
    if (teil.hafen) {
      const id = teil.hafen;
      laedt = null; ladefehler = '';
      // Echter Hafen: erst das Zwischenbild zeichnen lassen, dann laden und aufbauen (der Aufbau hält das Bild an)
      if (!bereit && (!planDa(id) || (id !== w.hafen && PLANS.some((p) => p.id === id)))) {
        laedt = id;
        o.wechsel.zeige(id);
        ladePlan(id).then(async () => {
          await gezeichnet(); if (laedt !== id) return;
          o.wechsel.baut(); o.hafen(id, w.boot, w.belegung);
          await gezeichnet(); if (laedt === id) setze(teil, true);
        }, () => { if (laedt === id) { laedt = null; o.wechsel.weg(); ladefehler = `${PLANS.find((p) => p.id === id)!.name} ließ sich nicht laden. Bitte prüfe die Verbindung und wähle den Hafen noch einmal.`; zeichne(); } });
        zeichne();
        return;
      }
    }
    const platz = `${w.hafen}/${w.belegung}/${aufgabe()}`;
    w = { ...w, ...teil };
    const gewaehlt = HARBOR_LESSONS.find((l) => l.id === w.lektion);
    if (gewaehlt && gehtNicht(gewaehlt, boot())) w.lektion = null;
    if (w.modus === 'lektion' && !w.lektion) w.modus = 'aufgabe';
    const da = hafen().available;
    if (!da.includes(w.aufgabe)) w.aufgabe = da.find((t) => t !== 'frei') ?? 'laengsseits';
    // Mit ausdrücklicher Windrichtung (Übungsauswahl: „drückt dich an den Kai“) gilt genau die
    if (teil.lage || (teil.windFromDeg === undefined && platz !== `${w.hafen}/${w.belegung}/${aufgabe()}`)) auslosen();
    melde();
    if (teil.hafen) o.wechsel.weg();
  }

  // Antrieb
  const antriebSeg = segmented<'segel' | 'motor'>([['segel', 'Segeln'], ['motor', 'Maschine']], w.antrieb, (a) => setze({ antrieb: a }));
  const antriebHin = el('p', { class: 'sl-hin warn', id: 'sl-antriebhin' });
  const propSeg = segmented<'rechts' | 'links'>([['rechts', 'rechts'], ['links', 'links']], w.propeller, (p) => setze({ propeller: p }), 'sl-prop');
  propSeg.root.title = 'Drehrichtung voraus, von achtern gesehen. Rückwärts zieht der Radeffekt das Heck bei rechtsdrehendem Propeller nach Backbord, bei linksdrehendem nach Steuerbord.';
  // Wind und Strom
  const rose = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  rose.setAttribute('viewBox', '0 0 200 200'); rose.setAttribute('class', 'sl-rose');
  const windText = el('div', { class: 'sl-wind' });
  const windFest = el('p', { class: 'sl-hin' });
  const regler = (label: string, min: number, max: number, step: number, value: number, f: (v: number) => string, setzeWert: (v: number) => void) => {
    const s = slider({ label, min, max, step, value, fmt: f, onInput: (v) => { setzeWert(v); melde(false); } });
    s.input.addEventListener('change', () => melde());
    return s;
  };
  const kn = regler('Windstärke', 0, 30, 1, w.windKn, (v) => `${v} kn (${bft(v)} Bft)`, (v) => { w.windKn = v; });
  const gust = regler('Böen', 0, 0.5, 0.05, w.gust, (v) => `±${Math.round(v * 100)} %`, (v) => { w.gust = v; });
  const strom = regler('Strom', 0, 2, 0.1, w.currentKn, (v) => (v ? `${fmt(v)} kn` : 'kein Strom'), (v) => { w.currentKn = v; });
  const stromNach = regler('Strom setzt nach', 0, 355, 5, w.currentToDeg, (v) => `${compassName(v)}, ${v}°`, (v) => { w.currentToDeg = v; });
  const lageSeg = segmented<LageWahl>([['zufall', 'Zufall'], ['ablandig', 'Ablandig'], ['auflandig', 'Auflandig'], ['laengs', 'Längs']], w.lage, (l) => { w.lage = l; auslosen(); melde(); });
  const lageFeld = el('div', { class: 'sl-feld' }, el('span', {}, 'Wind zum Kai'), lageSeg.root);
  const losen = el('button', { type: 'button', class: 'ghost full' }, 'Windrichtung auslosen');
  losen.addEventListener('click', () => { w.lage = 'zufall'; auslosen(); melde(); });
  // Wellen: Die Mole kennt das Modell nur im Übungshafen
  const seeSel = select('Seegang', [['0', 'keiner'], ['0.5', '0,5 m'], ['0.9', '0,9 m'], ['1.2', '1,2 m'], ['1.5', '1,5 m'], ['2', '2 m']], String(w.see), (v) => setze({ see: Number(v) }));
  // Belegung nur in echten Häfen: Übungshafen und Übungsschleuse haben feste Plätze (ADR 0035)
  const istEcht = () => PLANS.some((p) => p.id === w.hafen);
  const belSel = select<Belegung>('Belegung', BELEGUNGEN.map(([v, name]) => [v, name] as [Belegung, string]), w.belegung, (v) => setze({ belegung: v }));
  belSel.root.classList.add('sl-belegung');
  belSel.root.querySelector('select')!.title = 'Wie voll der Hafen ist. Die Boote sind erfunden (Modell), der Weg zum Liegeplatz bleibt frei.';
  // Prototyp (Schalter „liegeplaetze“): ein Hafen, mehrere Liegeplätze in derselben Szene
  const platzSel = select<string>('Liegeplatz', [], w.hafen, (v) => setze({ hafen: v }));
  platzSel.root.classList.add('sl-liegeplatz');
  const ortFeld = el('div', { class: 'sl-ort' }, platzSel.root, belSel.root);
  const tideSel = select('Tide', TIDEN, w.tide, (v) => setze({ tide: v as TideLage }));
  // „Verkehr im Hafen“ (Motorboot, das durch den Übungshafen pendelt) ist vorerst nicht wählbar (2026-12-22); das Modell
  // dahinter (Pendler in main.ts, w.schwell) bleibt für ein späteres Wiedereinschalten.
  const windCtl = el('div', {}, windText, kn.root);

  const losBtn = el('button', { type: 'button', class: 'primary los' });
  losBtn.addEventListener('click', () => { if (!losBtn.disabled) o.los({ ...w }); });
  const tiefe = el('p', { class: 'sl-hin warn' });
  const ladeHin = el('p', { class: 'sl-hin warn', role: 'status' });
  // Windrose: goldener Pfeil = woher der Wind kommt, zum Ziehen; blauer Pfeil = wohin der Strom setzt
  const winkel = (e: PointerEvent) => { const r = rose.getBoundingClientRect(); return (Math.round((Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180) / Math.PI / 5) * 5 + 360) % 360; };
  const drehe = (d: number, fertig: boolean) => { w.windFromDeg = (d + 360) % 360; w.lage = 'eigen'; melde(fertig); };
  let zieht = false;
  rose.addEventListener('pointerdown', (e) => { if (w.modus === 'lektion') return; zieht = true; rose.setPointerCapture(e.pointerId); drehe(winkel(e), false); });
  rose.addEventListener('pointermove', (e) => { if (zieht) drehe(winkel(e), false); });
  for (const ev of ['pointerup', 'pointercancel'] as const) rose.addEventListener(ev, () => { if (zieht) { zieht = false; melde(); } });
  rose.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (!d || w.modus === 'lektion') return;
    e.preventDefault(); drehe(w.windFromDeg + d, true);
  });
  function zeichneRose(v: { kn: number; from: number; cur: number; to: number }, fest: boolean) {
    const p = (a: number, r: number): [number, number] => [100 + Math.sin(rad(a)) * r, 100 - Math.cos(rad(a)) * r];
    const pfeil = ([x0, y0]: [number, number], [x1, y1]: [number, number], f: string) => {
      const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l;
      return `<line x1="${x0}" y1="${y0}" x2="${x1 - ux * 10}" y2="${y1 - uy * 10}" stroke="${f}" stroke-width="5" stroke-linecap="round"/>`
        + `<polygon points="${x1},${y1} ${x1 - ux * 15 - uy * 8},${y1 - uy * 15 + ux * 8} ${x1 - ux * 15 + uy * 8},${y1 - uy * 15 - ux * 8}" fill="${f}"/>`;
    };
    let s = '<circle cx="100" cy="100" r="74" class="r-ring"/>';
    for (let a = 0; a < 360; a += 15) { const [x0, y0] = p(a, 74), [x1, y1] = p(a, a % 45 ? 70 : 66); s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="r-strich"/>`; }
    ['N', 'O', 'S', 'W'].forEach((n, i) => { const [x, y] = p(i * 90, 89); s += `<text x="${x}" y="${y + 5}" class="r-text">${n}</text>`; });
    if (v.cur) s += pfeil(p(v.to, 20), p(v.to, 64), '#33e1ff');
    if (v.kn) s += pfeil(p(v.from, 74), p(v.from, 26), '#ffd23f');
    if (!fest) { const [x, y] = p(v.from, 74); s += `<circle cx="${x}" cy="${y}" r="10" class="r-griff"/>`; }
    rose.innerHTML = s;
    rose.setAttribute('aria-label', 'Windrichtung');
    rose.setAttribute('role', fest ? 'img' : 'slider');
    rose.classList.toggle('fest', fest);
    if (fest) rose.removeAttribute('tabindex');
    else { rose.setAttribute('tabindex', '0'); rose.setAttribute('aria-valuemin', '0'); rose.setAttribute('aria-valuemax', '355'); rose.setAttribute('aria-valuenow', String(v.from)); rose.setAttribute('aria-valuetext', `aus ${compassName(v.from)}`); }
  }

  let laeuft = false, nachZeichnen = () => {};
  function zeichne() {
    const b = boot(), l = lektion(), h = hafen(), t = aufgabe(), inLektion = w.modus === 'lektion';
    ladeHin.hidden = !ladefehler;
    ladeHin.textContent = ladefehler;
    // Antrieb: vom Kai unter Segeln nur bei ablandigem Wind
    const vomKai: boolean = t !== 'ablegen' || (w.windKn >= 4 && wehtVomKai(h, b, w.windFromDeg));
    const segel = l ? !!l.setup.sails : !b.motor && w.antrieb === 'segel' && !h.motorStart;
    antriebSeg.set(segel ? 'segel' : 'motor');
    antriebSeg.root.querySelectorAll('button').forEach((x) => { x.disabled = inLektion || !!b.motor || !!h.motorStart; });
    propSeg.set(w.propeller);
    const nein = !l && segel && !vomKai;
    // nur Warnungen; warum etwas gesperrt ist, steht am Knopf
    antriebHin.hidden = !nein;
    antriebHin.textContent = w.windKn < 4 ? 'Zu wenig Wind zum Absegeln. Du startest unter Maschine.' : `Bei Wind aus ${compassName(w.windFromDeg)} kommst du unter Segeln nicht vom Kai weg. Du startest unter Maschine.`;
    antriebSeg.root.title = b.motor ? 'Motorboot: Start unter Maschine' : inLektion ? 'Das legt die Lektion fest' : h.motorStart ? 'Hier geht es unter Maschine los' : '';
    // Wind und Strom: in der Lektion fest
    const lw = l && { ...l.setup.wind, kn: lektionsWind(l, b) };
    zeichneRose(lw ? { kn: lw.kn, from: lw.fromDeg, cur: l.setup.current?.kn ?? 0, to: l.setup.current?.toDeg ?? 90 } : { kn: inLektion ? 0 : w.windKn, from: w.windFromDeg, ...(inLektion ? { cur: 0, to: 0 } : h.tide && w.tide !== 'keine' ? { cur: w.tide === 'flut' || w.tide === 'ebbe' ? h.tide.strom : 0, to: (h.tide.flutNach + (w.tide === 'ebbe' ? 180 : 0)) % 360 } : { cur: w.currentKn, to: w.currentToDeg }) }, inLektion);
    windCtl.hidden = inLektion;
    windFest.hidden = !inLektion;
    windFest.textContent = !lw ? 'Wind und Strom legt die Lektion fest.' : lw.kn ? `Wind ${lw.kn} kn aus ${compassName(lw.fromDeg)}, legt die Lektion fest.` : 'Kein Wind, legt die Lektion fest.';
    const k = kai();
    const lage = k === null ? '' : `, ${{ ablandig: 'ablandig', auflandig: 'auflandig', laengs: 'längs zum Kai' }[windlage(k, w.windFromDeg)]}`;
    windText.textContent = w.windKn ? `aus ${compassName(w.windFromDeg)}, ${w.windFromDeg}°${lage}` : 'kein Wind';
    kn.set(w.windKn); gust.set(w.gust); strom.set(w.currentKn); stromNach.set(w.currentToDeg);
    stromNach.root.hidden = !w.currentKn;
    const wellen = w.hafen === 'uebung';
    // Seegang rechnet das Modell nur vor dem Übungshafen; in der Lektion stehen Nacht und Seegang fest
    const fest = inLektion || !wellen;
    const see = l ? l.setup.see?.hoehe ?? 0 : fest ? 0 : w.see;
    seeSel.set(String(see));
    const seeWahl = seeSel.root.querySelector('select')!;
    seeWahl.disabled = fest;
    seeWahl.title = inLektion ? 'Das legt die Lektion fest' : fest ? 'Nur im Übungshafen' : 'Wellenhöhe vor der Mole (Modell). Durch die Einfahrt läuft Schwell in den Hafen, je nach Windrichtung an einen anderen Platz.';
    // Häfen mit Tide: Der Strom folgt aus der Tide statt aus dem Regler; Seegang gibt es dort nicht
    const mitTide = !inLektion && !!h.tide, tide: TideLage = mitTide ? w.tide : 'keine';
    tideSel.root.hidden = !mitTide; seeSel.root.hidden = mitTide || (!inLektion && istEcht());
    belSel.root.hidden = inLektion || !istEcht();
    belSel.set(w.belegung);
    const plaetze = inLektion ? [] : liegeplaetze(w.hafen), wahl = platzSel.root.querySelector('select')!;
    platzSel.root.hidden = plaetze.length < 2 || kaiAufgaben(w.hafen);
    if (wahl.dataset.fuer !== plaetze.map((p) => p.id).join()) { wahl.replaceChildren(...plaetze.map((p) => el('option', { value: p.id }, p.liegeplatz!.name))); wahl.dataset.fuer = plaetze.map((p) => p.id).join(); }
    wahl.value = w.hafen;
    ortFeld.hidden = platzSel.root.hidden && belSel.root.hidden;
    tideSel.set(tide);
    tideSel.root.querySelector('select')!.title = h.tide ? `Modell, geschätzt: Hub ${fmt(h.tide.hub)} m, Strom vor der Einfahrt bis ${fmt(h.tide.strom)} kn` : '';
    if (tide !== 'keine') { strom.root.hidden = stromNach.root.hidden = true; } else strom.root.hidden = false;
    lageFeld.hidden = k === null; losen.hidden = k !== null;
    lageSeg.set(w.lage);
    // Tiefe und Quelle
    const d = h.depth?.harbourDepth, tg = b.hull.draft;
    tiefe.hidden = d === undefined || tg <= d - 0.3;
    if (d !== undefined) tiefe.textContent = `${h.name}: etwa ${fmt(d)} m Wassertiefe, mit ${fmt(tg)} m Tiefgang wird es ${tg >= d ? 'nichts' : 'knapp'}.`;
    o.quelle.hidden = !h.attribution && !o.quelleNoetig();
    losBtn.textContent = laedt ? 'Hafen lädt …' : laeuft ? 'Neu starten' : 'Leinen los';
    losBtn.disabled = !!laedt || (inLektion && !l);
    nachZeichnen();
  }
  zeichne();
  return {
    get wahl(): Wahl { return { ...w }; },
    /** Entwurf neu setzen (beim Öffnen im Spiel) */
    setze: (neu: Wahl, imSpiel: boolean) => { laedt = null; o.wechsel.weg(); ladefehler = ''; w = { ...neu }; laeuft = imSpiel; zeichne(); },
    /** der gewählte Hafen, auch während eine Übung ausgesucht ist; null, solange sein Plan fehlt. lage: Wind zum Kai bei dieser Aufgabe */
    hier: (id = w.hafen) => {
      if (!planDa(id)) return null;
      const h = o.hafen(id, w.boot, w.belegung), fest = w.lage === 'zufall' || w.lage === 'eigen' ? null : w.lage;
      return { id, aufgaben: h.available, titel: (t: TaskId) => h.tasks[t].title, fest: !!fest, lage: (t: TaskId) => { if (!['laengsseits', 'ablegen'].includes(t)) return null; const k = ablandigAus(h, boot()); return k === null ? null : fest ?? windlage(k, w.windFromDeg); } };
    },
    /** Hafen wählen wie auf der Karte (Browser-Test) */
    waehleHafen: (id: string) => setze({ hafen: id }),
    fokus: () => losBtn.focus({ preventScroll: true }),
    /** Entwurf ändern (Startbildschirm); lausche meldet jede Änderung, teile sind die Regler zum Einsetzen */
    aendere: (teil: Partial<Wahl>) => setze(teil),
    lausche: (f: () => void) => { nachZeichnen = f; },
    stand: () => ({ laedt, fehler: ladefehler, hafen: lektion() ? hafen().id : laedt ?? w.hafen, verfuegbar: hafen().available, lektion: lektion(), wind: lektion() ? { kn: lektionsWind(lektion()!, boot()), von: lektion()!.setup.wind.fromDeg } : { kn: w.windKn, von: w.windFromDeg }, zeit: (lektion() ? lektion()!.setup.nacht ? 'nacht' : 'tag' : w.zeit) as Zeit, laeuft }),
    teile: { wetter: [rose, windCtl, windFest], mehr: [lageFeld, losen, gust.root, strom.root, stromNach.root], tide: tideSel.root, see: seeSel.root, ort: ortFeld,
      antrieb: antriebSeg.root, propeller: propSeg.root, hinweise: [ladeHin, antriebHin, tiefe, o.quelle], los: losBtn },
  };
}

const DONE_KEY = 'hafen.lektionen.geschafft';
export function lektionenGeschafft(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
const STERNE_KEY = 'hafen.lektionen.sterne';
/** beste Bewertung je Übung; was vor 2026-12-30 geschafft war, hat keine */
export function lektionsSterne(): Record<string, number> {
  try { const d = JSON.parse(localStorage.getItem(STERNE_KEY) ?? '{}') as unknown; return d && typeof d === 'object' && !Array.isArray(d) ? d as Record<string, number> : {}; } catch { return {}; }
}
export function merkeGeschafft(id: string, sterne: number) {
  const d = lektionenGeschafft().add(id), s = lektionsSterne();
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...d])); localStorage.setItem(STERNE_KEY, JSON.stringify({ ...s, [id]: Math.max(s[id] ?? 0, sterne) })); } catch { /* privater Modus */ }
}
