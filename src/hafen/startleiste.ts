import { BELEGUNGEN, type Belegung } from './belegung';
import { ZEITEN, type Zeit } from '../view/tageszeit';
import { TIDEN, type TideLage } from './tide';
import { AUFGABE_KURZ, AUFGABEN, uebungsKasten } from './uebungen';
import { el, segmented, select, slider } from '../ui/controls';
import { HARBOR_BOATS, findBoat } from '../model/boats';
import { ladePlan, planDa, PLANS } from './plans';
import { gehtNicht, HARBOR_LESSONS, lektionsWind } from './lessons';
import { PILOTS } from './pilots';
import type { Harbor, TaskId } from './harbor';
import { hafenName, hafenOrt, revierkarte } from './revierkarte';
import { gezeichnet, type Wechselbild } from './wechselbild';
import { ablandigAus, richtungZurLage, wehtVomKai, windlage, type LageWahl } from './kai';

// Startleiste: Was vor dem Ablegen feststeht (Aufgabe, Boot, Hafen, Antrieb, Wind, Strom), als flacher Streifen unter
// dem Bild. Im Spiel ist sie weg; „↺ Neu“ holt sie zurück. Sie hält nur einen Entwurf – erst „Leinen los“ gilt.

export type Modus = 'frei' | 'aufgabe' | 'lektion';
export interface Wahl {
  modus: Modus;
  /** gewählte Aufgabe (gilt nur im Modus „aufgabe“) */
  aufgabe: TaskId;
  lektion: string | null;
  /** Lektion erst vorführen lassen */
  vorfuehren: boolean;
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
    if (teil.hafen) {
      const id = teil.hafen;
      laedt = null; ladefehler = '';
      // Echter Hafen: erst das Zwischenbild zeichnen lassen, dann laden und aufbauen (der Aufbau hält das Bild an)
      if (!bereit && (!planDa(id) || (id !== w.hafen && PLANS.some((p) => p.id === id)))) {
        laedt = id;
        o.wechsel.zeige(id);
        ladePlan(id).then(async () => {
          await gezeichnet(); if (laedt !== id) return;
          o.wechsel.plan(o.hafen(id, w.boot, w.belegung), boot().hull.draft);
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
    if (platz !== `${w.hafen}/${w.belegung}/${aufgabe()}` || teil.lage) auslosen();
    melde();
    if (teil.hafen) o.wechsel.weg();
  }

  // Aufgabe
  // „Üben“ fasst Aufgaben und Lektionen zusammen; welche von beiden es ist, entscheidet der gewählte Eintrag
  const modusSeg = segmented<'frei' | 'ueben'>([['frei', 'Frei fahren'], ['ueben', 'Üben']], w.modus === 'frei' ? 'frei' : 'ueben', (m) => {
    if (m === 'frei') { zeigeUebungen(false); setze({ modus: 'frei' }); return; }
    if (w.modus === 'frei') setze({ modus: w.lektion && w.hafen === 'uebung' ? 'lektion' : 'aufgabe' });
    zeigeUebungen(true);
  }, 'sl-modus');
  const uebTitel = el('span', { class: 'ue-titel' }), uebKurz = el('span', { class: 'ue-kurz' });
  const uebBtn = el('button', { type: 'button', class: 'ghost sl-uebung', 'aria-controls': 'uebungen', 'aria-haspopup': 'dialog' }, el('span', {}, uebTitel, uebKurz));
  uebBtn.addEventListener('click', () => zeigeUebungen(!!kasten.root.hidden));
  const kasten = uebungsKasten({
    waehle: (x) => { setze('lektion' in x ? { modus: 'lektion', lektion: x.lektion } : { modus: 'aufgabe', aufgabe: x.aufgabe }); zeigeUebungen(false); },
    zumUebungshafen: () => { setze({ hafen: 'uebung' }); zeigeUebungen(true); },
    zu: () => zeigeUebungen(false),
  });
  function zeigeUebungen(an: boolean) {
    const war = !kasten.root.hidden;
    if (an) {
      zeigeMehr(false); if (!karte.root.hidden) zeigeKarte(false);
      const l = lektion();
      kasten.zeichne({ verfuegbar: hafen().available, hafen: hafen().name, uebungshafen: w.hafen === 'uebung', hafenId: w.hafen, echt: istEcht(), knallvoll: w.belegung === 'knallvoll', boot: boot(), geschafft: lektionenGeschafft(),
        aufgabe: w.modus === 'aufgabe' ? w.aufgabe : null, lektion: l?.id ?? null }, document.body.classList.contains('compact'));
      root.style.setProperty('--leiste', `${root.offsetHeight}px`);
    }
    kasten.root.hidden = !an;
    uebBtn.setAttribute('aria-expanded', String(an));
    if (an) kasten.fokus(); else if (war) uebBtn.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (e) => { if (!kasten.root.hidden && !root.contains(e.target as Node)) zeigeUebungen(false); });
  const vorSeg = segmented<string>([['nein', 'Selbst fahren'], ['ja', 'Vorführen']], 'nein', (v) => setze({ vorfuehren: v === 'ja' }));
  const freiText = el('p', { class: 'sl-hin' }, 'Ohne Aufgabe: Ruder, Gas und Segel ausprobieren.');
  // Boot und Hafen
  const bootSel = select('Boot', HARBOR_BOATS.map((b) => [b.id, b.name] as [string, string]), w.boot, (id) => setze({ boot: id }));
  // Hafenwahl auf Revierkarten (ADR 0034)
  const karte = revierkarte({ waehle: (id) => { zeigeKarte(false); setze({ hafen: id }); }, zu: () => zeigeKarte(false) });
  const hafenBtn = el('button', { type: 'button', class: 'ghost sl-hafen', 'aria-haspopup': 'dialog', 'aria-controls': 'revierkarte', 'aria-expanded': 'false' });
  hafenBtn.addEventListener('click', () => zeigeKarte(!!karte.root.hidden));
  function zeigeKarte(an: boolean) {
    const war = !karte.root.hidden;
    if (an) { zeigeMehr(false); if (!kasten.root.hidden) zeigeUebungen(false); root.style.setProperty('--leiste', `${root.offsetHeight}px`); void karte.oeffne(laedt ?? w.hafen); }
    karte.root.hidden = !an;
    hafenBtn.setAttribute('aria-expanded', String(an));
    if (war && !an) hafenBtn.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (e) => { if (!karte.root.hidden && !root.contains(e.target as Node)) zeigeKarte(false); });
  const hafenFeld = el('div', { class: 'sl-feld' }, el('span', {}, 'Hafen'), hafenBtn);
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
  const tideSel = select('Tide', TIDEN, w.tide, (v) => setze({ tide: v as TideLage }));
  const zeitSel = select<Zeit>('Tageszeit', ZEITEN.map(([k, name]) => [k, name] as [Zeit, string]), w.zeit, (v) => setze({ zeit: v }));
  // „Verkehr im Hafen“ (Motorboot, das durch den Übungshafen pendelt) ist vorerst nicht wählbar (2026-12-22); das Modell
  // dahinter (Pendler in main.ts, w.schwell) bleibt für ein späteres Wiedereinschalten.
  const mehr = el('div', { class: 'panel sl-mehr', id: 'sl-mehr' }, lageFeld, losen, gust.root, strom.root, stromNach.root);
  const mehrBtn = el('button', { type: 'button', class: 'ghost sl-mehrbtn', 'aria-controls': 'sl-mehr', title: 'Böen, Strom und Windlage zum Kai' });
  const zeigeMehr = (an: boolean) => { mehr.hidden = !an; mehrBtn.setAttribute('aria-expanded', String(an)); };
  mehrBtn.addEventListener('click', () => { if (mehr.hidden) { zeigeUebungen(false); zeigeKarte(false); } zeigeMehr(!!mehr.hidden); });
  const windCtl = el('div', {}, windText, kn.root, mehrBtn);

  const losBtn = el('button', { type: 'button', class: 'primary los' });
  losBtn.addEventListener('click', () => { if (!losBtn.disabled) { zeigeMehr(false); kasten.root.hidden = karte.root.hidden = true; o.los({ ...w }); } });
  const tiefe = el('p', { class: 'sl-hin warn' });
  const ladeHin = el('p', { class: 'sl-hin warn', role: 'status' });
  const fuss = el('div', { class: 'sl-fuss' }, ladeHin, antriebHin, tiefe, o.quelle);

  const root = el('section', { id: 'startleiste', class: 'panel', role: 'dialog', 'aria-label': 'Einstellungen vor dem Start' },
    el('div', { class: 'sl-paar sl-was' }, el('div', { class: 'sl-feld' }, el('span', {}, 'Was möchtest du tun?'), modusSeg.root), freiText, uebBtn, vorSeg.root),
    el('div', { class: 'sl-paar sl-boot' }, bootSel.root, hafenFeld),
    el('div', { class: 'sl-paar sl-antrieb' }, el('div', { class: 'sl-feld' }, el('span', {}, 'Start unter'), antriebSeg.root),
      el('div', { class: 'sl-feld' }, el('span', {}, 'Propeller dreht'), propSeg.root)),
    el('div', { class: 'sl-paar sl-lage' }, zeitSel.root, seeSel.root, tideSel.root, belSel.root),
    el('div', { class: 'sl-wetter' }, rose, windCtl, windFest),
    losBtn, fuss, mehr, kasten.root, karte.root);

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
    modusSeg.set(w.modus === 'frei' ? 'frei' : 'ueben');
    freiText.hidden = w.modus !== 'frei';
    uebBtn.hidden = w.modus === 'frei';
    uebTitel.textContent = l?.title ?? AUFGABEN.find((a) => a.id === w.aufgabe)!.name;
    uebKurz.textContent = l?.kurz ?? AUFGABE_KURZ;
    vorSeg.root.hidden = !l || !PILOTS[l.id];
    vorSeg.set(w.vorfuehren ? 'ja' : 'nein');
    bootSel.set(w.boot);
    // die Lektion „Durch die Schleuse“ hat ihre eigene Kammer, in der Liste steht nur die eine Übungsschleuse
    const hafenId = !inLektion ? laedt ?? w.hafen : l?.setup.hafen === 'schleuse-auf' ? 'schleuse' : 'uebung';
    hafenBtn.dataset.wahl = hafenId;
    hafenBtn.replaceChildren(el('span', {}, hafenName(hafenId)));
    hafenBtn.title = inLektion ? 'Den Hafen legt die Lektion fest' : hafenOrt(hafenId);
    hafenBtn.disabled = inLektion;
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
    zeitSel.set(l?.setup.nacht ? 'nacht' : inLektion ? 'tag' : w.zeit);
    seeSel.set(String(see));
    for (const x of [zeitSel, seeSel]) {
      const s = x.root.querySelector('select')!;
      s.disabled = x === zeitSel ? inLektion : fest;
      s.title = inLektion ? 'Das legt die Lektion fest' : x === zeitSel ? '' : fest ? 'Nur im Übungshafen' : 'Wellenhöhe vor der Mole (Modell). Durch die Einfahrt läuft Schwell in den Hafen, je nach Windrichtung an einen anderen Platz.';
    }
    // Häfen mit Tide: Der Strom folgt aus der Tide statt aus dem Regler; Seegang gibt es dort nicht
    const mitTide = !inLektion && !!h.tide, tide: TideLage = mitTide ? w.tide : 'keine';
    tideSel.root.hidden = !mitTide; seeSel.root.hidden = mitTide || (!inLektion && istEcht());
    belSel.root.hidden = inLektion || !istEcht();
    belSel.set(w.belegung);
    root.classList.toggle('sl-breit', mitTide && !belSel.root.hidden);
    tideSel.set(tide);
    tideSel.root.querySelector('select')!.title = h.tide ? `Modell, geschätzt: Hub ${fmt(h.tide.hub)} m, Strom vor der Einfahrt bis ${fmt(h.tide.strom)} kn` : '';
    if (tide !== 'keine') { strom.root.hidden = stromNach.root.hidden = true; } else strom.root.hidden = false;
    const dazu = tide !== 'keine' ? [tide === 'flut' || tide === 'ebbe' ? `Strom ${fmt(h.tide!.strom)} kn` : 'Stauwasser'] : [w.currentKn ? `Strom ${fmt(w.currentKn)} kn` : ''].filter(Boolean);
    mehrBtn.replaceChildren(el('span', {}, [`Böen ±${Math.round(w.gust * 100)} %`, ...(dazu.length ? dazu : ['kein Strom'])].join(', ')));
    lageFeld.hidden = k === null; losen.hidden = k !== null;
    lageSeg.set(w.lage);
    if (inLektion) zeigeMehr(false);
    // Tiefe und Quelle
    const d = h.depth?.harbourDepth, tg = b.hull.draft;
    tiefe.hidden = d === undefined || tg <= d - 0.3;
    if (d !== undefined) tiefe.textContent = `${h.name}: etwa ${fmt(d)} m Wassertiefe, mit ${fmt(tg)} m Tiefgang wird es ${tg >= d ? 'nichts' : 'knapp'}.`;
    o.quelle.hidden = !h.attribution && !o.quelleNoetig();
    fuss.hidden = ladeHin.hidden && antriebHin.hidden && tiefe.hidden && o.quelle.hidden;
    losBtn.textContent = laedt ? 'Hafen lädt …' : laeuft ? 'Neu starten' : 'Leinen los';
    losBtn.disabled = !!laedt || (inLektion && !l);
    nachZeichnen();
  }
  zeigeMehr(false);
  zeichne();
  return {
    root,
    get wahl(): Wahl { return { ...w }; },
    /** Entwurf neu setzen (beim Öffnen im Spiel) */
    setze: (neu: Wahl, imSpiel: boolean) => { laedt = null; o.wechsel.weg(); ladefehler = ''; w = { ...neu }; laeuft = imSpiel; zeigeMehr(false); kasten.root.hidden = karte.root.hidden = true; zeichne(); },
    /** offenes Feld (Übungen; Böen, Strom und Wellen) schließen; true, wenn etwas zu schließen war */
    schliesseMehr: () => { if (!karte.root.hidden) { zeigeKarte(false); return true; } if (!kasten.root.hidden) { zeigeUebungen(false); return true; } const offen = !mehr.hidden; zeigeMehr(false); return offen; },
    /** Hafen wählen wie auf der Karte (Browser-Test) */
    waehleHafen: (id: string) => setze({ hafen: id }),
    fokus: () => losBtn.focus({ preventScroll: true }),
    /** Für den neuen Startbildschirm (startbild.ts, Schalter „startbild“): Er zeigt dieselben Regler an anderer Stelle, Entwurf und Regeln bleiben hier */
    aendere: (teil: Partial<Wahl>) => setze(teil),
    lausche: (f: () => void) => { nachZeichnen = f; },
    stand: () => ({ laedt, fehler: ladefehler, hafen: lektion() ? hafen().id : laedt ?? w.hafen, verfuegbar: hafen().available, lektion: lektion(), wind: lektion() ? { kn: lektionsWind(lektion()!, boot()), von: lektion()!.setup.wind.fromDeg } : { kn: w.windKn, von: w.windFromDeg }, zeit: (lektion() ? lektion()!.setup.nacht ? 'nacht' : 'tag' : w.zeit) as Zeit, laeuft }),
    teile: { wetter: [rose, windCtl, windFest], mehr: [lageFeld, losen, gust.root, strom.root, stromNach.root], tide: tideSel.root, see: seeSel.root, ort: belSel.root, vorfuehren: vorSeg.root,
      antrieb: antriebSeg.root, propeller: propSeg.root, hinweise: [ladeHin, antriebHin, tiefe, o.quelle], los: losBtn },
  };
}

const DONE_KEY = 'hafen.lektionen.geschafft';
export function lektionenGeschafft(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
export function merkeGeschafft(id: string) {
  const d = lektionenGeschafft().add(id);
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...d])); } catch { /* privater Modus */ }
}
