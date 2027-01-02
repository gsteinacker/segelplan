// Startbildschirm (ADR 0046): Fotokacheln statt Formular. Drei Ebenen:
//   Überblick (root): Apps, Neuigkeiten, Lernen mit Enno, Aufgaben und Törns in Reihen, alle Reviere; darunter Revier, Boote, ein Boot, Lektionen, Suche
//   Leiste im Hafen (dock): Ort, Boot, Wind, Tag, Aufgabe; jede Taste öffnet ein kleines Fenster
// Entwurf, Regeln und Regler gehören weiter der Startleiste (startleiste.ts); hier stehen sie nur an anderer Stelle.
import { APPBILD, BOOTSBILD, HAFENBILD, NEUBILD, VORSCHAU } from './hafenbild';
import { ZEIT_VORGABE, ZEITEN, alsZeit, zeitName, type Zeit } from '../view/tageszeit';
import './startbild.css';
import { el } from '../ui/controls';
import { LINKS } from '../ui/links';
import { findBoat, HARBOR_BOATS } from '../model/boats';
import type { BoatPreset } from '../model/types';
import { BELEGUNGEN } from './belegung';
import { noten } from './bootsnoten';
import { gehtNicht, HARBOR_LESSONS } from './lessons';
import { ERFUNDEN, ladePlan, PLANS, sichtbar } from './plans';
import { beschrifte, hafenName, istBucht, kaiAufgaben, kaiText, LAND, ladeReviere, liegeplaetze, nebenplatz, type Revier } from './revierkarte';
import { bft, compassName, lektionenGeschafft, lektionsSterne, type startleiste, type Wahl } from './startleiste';
import { uebungsskizze } from './aufgabenskizzen';
import { THEMEN, themaVon, verb, type Thema } from './uebungsthemen';
import { LEHRER } from './lehrer';
import { mischer, TOERNS, type Toern } from './toerns';
import { AUFGABEN } from './uebungen';
import { zaehleKlick } from '../ui/zaehler';
import { NEUES } from '../ui/neues';
import type { TaskId } from './harbor';

export interface Startbild {
  root: HTMLElement; dock: HTMLElement;
  /** Der Überblick verdeckt gerade das ganze Bild */
  readonly offen: boolean;
  /** eine Ebene zurück (Esc); false, wenn nichts zu schließen war */
  zurueck: () => boolean;
  /** „↺ Neu“ im Spiel: nur die Leiste, nicht der Überblick */
  imHafen: () => void;
  /** Leinen los: für „Weiter in …“ merken */
  gestartet: (w: Wahl) => void;
  /** Überblick offen: Daten und Foto für „Weiter in …“ still holen. Nur laden, nicht aufbauen: Das hielte auf langsamen Geräten den Überblick an (E19) */
  vorladen: () => void;
  /** Klick aufs Logo im Spiel: zurück in den Überblick, „Zum Hafen ›“ führt wieder hinein */
  ueberblick: () => void;
}
interface Opt { leiste: ReturnType<typeof startleiste>; stelle: HTMLElement; ueberblick: boolean; nachDemWechsel: () => void; /** Adresszeile nach dem Zurückgehen im Verlauf wieder auf den jetzigen Stand bringen */ adresse: () => void; /** Leiste öffnen, bevor der Überblick über das laufende Spiel kommt (wie beim Logo) */ zumUeberblick: () => void; blende: (z: Zeit, stelleUm: () => void) => Promise<void> }


const ZEICHEN = {
  ort: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z M12 7.7a2.3 2.3 0 1 0 0 4.6a2.3 2.3 0 1 0 0-4.6',
  boot: 'M3 17h18l-2.5 4h-13z M11 3v11H4.5z M13.5 6v8H19z',
  wind: 'M3 9h11a3 3 0 1 0-3-3 M3 13h15a3 3 0 1 1-3 3 M3 17h7',
  tag: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  abend: 'M7 15a5 5 0 0 1 10 0 M2 15h20 M6 19h12 M12 4v3 M4.5 7.5l2 2 M19.5 7.5l-2 2',
  nacht: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  ziel: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M8 12l3 3 5-6',
  mischen: 'M20 7v5h-5 M4 17v-5h5 M19 12a7.5 7.5 0 0 0-13-4 M5 12a7.5 7.5 0 0 0 13 4',
} as const;
const zeichen = (n: keyof typeof ZEICHEN) => el('span', { class: 'sb-ic', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24"><path d="${ZEICHEN[n]}"/></svg>` });
const zahl = (v: number, st = 2) => v.toFixed(st).replace('.', ',');
const ohneArt = (id: string) => hafenName(id).replace(/ \(Anker(bucht|platz)\)/, '');
/** Orte zum Wählen: weitere Liegeplätze eines Hafens zählen nicht eigens */
const PLAENE = () => PLANS.filter((p) => !nebenplatz(p.id)).length;

// ── Einordnung der Orte ──
/** Orte mit altem Stadthafen bzw. reine Yachthäfen, von Hand zugeordnet; wer in keiner Liste steht, erscheint nur unter „Alle“ */
const ALTSTADT = new Set('aeroeskoebing marstal faaborg faaborg-stadt middelfart flensburg flensburg-museum soenderborg-stadt svendborg-stadt kerteminde rovinj split trogir hvar vis komiza korcula starigrad vrboska bol dubrovnik cavtat losinj velilosinj cres rab krk vrsar pula enkhuizen medemblik lemmer-ort stavoren hoorn hindeloopen workum middelburg veere zierikzee brouwershaven goes glueckstadt stade greetsiel vegesack'.split(' '));
const MARINA = new Set('hooksiel-aussen vlissingen-sluis enkhuizen-naviduct maasholm graasten palmizana faaborg middelfart-nyhavn middelfart-marina quellental gelting marinaminde hoeruphav soenderborg svendborg gruz komolac medemblik-marina lemmer cadzand wedel hamburg cuxhaven bremerhaven langballigau egernsund milna maslinica oudeschild vlieland terschelling norderney hooksiel'.split(' '));
const ankert = (id: string) => istBucht(id) || !!PLANS.find((p) => p.id === id)?.anker;
const FILTER: [string, (id: string) => boolean][] = [['Altstadt', (id) => ALTSTADT.has(id)], ['Ankern', ankert], ['Marina', (id) => MARINA.has(id)]];
/** Kurze Zeile unter dem Namen, nur aus dem, was im Hafenplan steht */
function merkmale(id: string): string {
  const p = PLANS.find((q) => q.id === id);
  if (!p) return id === 'uebung' ? 'erfunden, mit allen Aufgaben' : 'erfunden, zum Üben';
  const m = [ankert(id) && 'Ankern', ALTSTADT.has(id) && 'Altstadt', !ALTSTADT.has(id) && MARINA.has(id) && 'Marina', p.klapp && 'Klappbrücke', p.schleuse && 'Schleuse', p.tide && 'Tide'].filter(Boolean) as string[];
  return m.slice(0, 3).join(' · ') || 'Hafen';
}
/** Suche ohne Sonderzeichen: „Korcula“ findet Korčula, „Aeroe“ und „Aro“ finden Ærø */
const einfach = (s: string, lang: boolean) => s.toLowerCase().replace(/ø|ö/g, lang ? 'oe' : 'o').replace(/æ|ä/g, lang ? 'ae' : 'a').replace(/ü/g, lang ? 'ue' : 'u').replace(/å/g, lang ? 'aa' : 'a').replace(/ß/g, 'ss').replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const passt = (text: string, suche: string) => [true, false].some((l) => einfach(text, l).includes(einfach(suche, l)) || einfach(text, l).includes(einfach(suche, !l)));

// ── Boote ──
const KLASSIKER = ['vindo50ketch', 'avenir', 'vindo40', 'folkeboot', 'contessa32', 'fellowship28', 'schoner'], ANDERS = ['performance36', 'motorkreuzer34'];
/** Auswahl für die Startseite: möglichst verschieden; das gewählte Boot steht immer davor */
const START_BOOTE = ['vindo50ketch', 'folkeboot', 'schoner', 'performance36', 'motorkreuzer34', 'hr352', 'so349', 'contessa32'];
const bootsName = (b: BoatPreset) => (b.id === 'vindo50ketch' ? 'Auguste' : b.name.replace(' (generisch)', '').replace(/ \d\d ft/, '').replace(/^(Nordisches|Klassischer|Moderner) /, ''));
/** für die Leiste und kleine Kacheln */
const bootsKurz = (b: BoatPreset) => bootsName(b).replace('Hallberg-Rassy', 'HR').replace('Sun Odyssey', 'SO');
const bootsMass = (b: BoatPreset) => `${zahl(b.hull.loa)} m · ${zahl(b.hull.draft)} m tief`;

// ── Gemerkte Fahrt und Boote, nur in diesem Browser ──
const FAHRT = 'hafen.letzte', BOOTE = 'hafen.boote';
const lies = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const merke = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privater Modus */ } };
/** nur, was noch passt: Häfen, Boote und Lektionen können seit dem letzten Besuch weggefallen sein */
function letzteFahrt(vorlage: Wahl): Wahl | null {
  const f = lies(FAHRT) as Partial<Wahl> | null;
  if (!f || typeof f !== 'object' || !findBoat(f.boot, HARBOR_BOATS) || !(ERFUNDEN.some(([id]) => id === f.hafen) || PLANS.some((p) => p.id === f.hafen))) return null;
  const w = { ...vorlage };
  for (const k of Object.keys(vorlage) as (keyof Wahl)[]) if (f[k] !== undefined && (typeof f[k] === typeof vorlage[k] || k === 'lektion')) (w as unknown as Record<string, unknown>)[k] = f[k];
  if (w.modus === 'lektion' && !HARBOR_LESSONS.some((l) => l.id === w.lektion)) { w.modus = 'frei'; w.lektion = null; }
  if (!BELEGUNGEN.some(([b]) => b === w.belegung)) w.belegung = vorlage.belegung;
  w.zeit = alsZeit(f.zeit) ?? ZEIT_VORGABE;
  return { ...w, lage: 'eigen' };
}

/** kurze Namen für Kacheln und Taste; die vollen stehen in uebungen.ts */
const AUFGABE: Record<TaskId, string> = { frei: 'Frei fahren', ablegen: 'Ablegen', laengsseits: 'Längsseits', box: 'In die Box', boje: 'Mooringboje', paeckchen: 'Päckchen', quer: 'Vor die Dalben', traube: 'An die Traube', ankern: 'Ankern', ankerauf: 'Anker auf', fels: 'Bug am Fels', mob: 'Mensch über Bord' };

type Seite = { art: 'start' } | { art: 'revier'; id: string } | { art: 'boote' } | { art: 'boot'; id: string } | { art: 'themen' } | { art: 'thema'; id: string };

export function startbild(o: Opt): Startbild {
  const L = o.leiste, T = L.teile;
  let weg: Seite[] = [{ art: 'start' }], offen = false, warHafen = !o.ueberblick, reviere: Revier[] = [], startet = false, filter = '', suche = '';
  // Törns für sich, Aufgaben in echten Häfen in eigener Reihe
  const zieheToern = mischer(TOERNS.filter((t) => t.art === 'Törn'));
  let toernAngebot = zieheToern(8);
  const zieheAufgabe = mischer(TOERNS.filter((t) => t.art === 'Aufgabe'));
  let aufgabenAngebot = zieheAufgabe(10);

  const knopf = (cls: string, f: () => void, ...inhalt: (Node | string | null)[]) => { const b = el('button', { type: 'button', class: cls }, ...inhalt); b.addEventListener('click', f); return b; };
  /** letzte Kachel einer Reihe: wer bis ans Ende wischt, findet hier den Weg weiter */
  const mehrKachel = (titel: string, unter: string, f: () => void, mischt = false) => {
    const b = knopf('sb-k sb-mehrk', f, el('span', { class: 'sb-mehrk-zeichen', 'aria-hidden': 'true' }, mischt ? zeichen('mischen') : '›'), el('span', { class: 'sb-text' }, el('b', {}, titel), el('small', {}, unter)));
    b.dataset.mehr = ''; return b;
  };
  function kachel(p: { bild?: string; titel: string; unter: string; marke?: string; an?: boolean; zeit?: Zeit; cls?: string; daten?: Record<string, string> }, f: () => void) {
    const b = knopf(`sb-k ${p.cls ?? ''}${p.an ? ' an' : ''}${p.zeit === 'nacht' ? ' dunkel' : p.zeit === 'abend' ? ' abend' : ''}`, f,
      p.bild ? el('img', { src: p.bild, alt: '', loading: 'lazy', decoding: 'async' }) : null, el('span', { class: 'sb-schatten' }),
      p.marke ? el('span', { class: `sb-marke ${p.marke === 'Übung' ? 'lektion' : p.marke.toLowerCase()}` }, p.marke) : null, el('span', { class: 'sb-text' }, el('b', {}, p.titel), el('small', {}, p.unter)));
    if (p.an) b.setAttribute('aria-current', 'true');
    Object.assign(b.dataset, p.daten);
    return b;
  }
  /** Knöpfe für die Liegeplätze eines Hafens; der aktuelle ist markiert */
  const platzKnoepfe = (id: string, cls: string) => el('div', { class: cls, role: 'group', 'aria-label': `Liegeplatz in ${ohneArt(id)}` }, ...liegeplaetze(id).map((p) => {
    const b = knopf(`sb-platz${warHafen && L.stand().hafen === p.id ? ' an' : ''}`, () => fahre({ hafen: p.id, modus: 'frei', lektion: null }), p.liegeplatz!.name);
    b.dataset.platz = p.id; return b;
  }));
  const hafenKachel = (id: string): HTMLElement => {
    const plaetze = liegeplaetze(id);
    const k = kachel({ bild: HAFENBILD[id], titel: ohneArt(id), unter: merkmale(id), an: warHafen && plaetze.concat(PLANS.filter((p) => p.id === id)).some((p) => L.stand().hafen === p.id), daten: { hafen: id } }, () => fahre({ hafen: id, modus: 'frei', lektion: null }));
    return plaetze.length > 1 && !kaiAufgaben(id) ? el('div', { class: 'sb-kplaetze' }, k, platzKnoepfe(id, 'sb-plaetze')) : k;
  };
  const ueber = (titel: string, rechts?: Node | string) => el('div', { class: 'sb-h' }, el('h2', {}, titel), rechts ? el('div', { class: 'sb-rechts' }, rechts) : null);

  // ── Wählen ──
  /** Wahl übernehmen und in den Hafen; mit `los` gleich ablegen, sobald er geladen ist. Eine Übung beginnt immer gleich: Enno sagt sie an, und das Boot wartet */
  function fahre(teil: Partial<Wahl>, los = teil.modus === 'lektion' || teil.modus === 'aufgabe') {
    startet = los; warHafen = true;
    ausWeg = offen ? [...weg] : null;
    schliesse(); fenster(null);
    L.aendere(teil);
    if (los) pruefeStart();
  }
  function pruefeStart() {
    const s = L.stand();
    if (s.fehler) startet = false;
    if (!startet || s.laedt) return;
    // erst nach der laufenden Zeichnung: Der Hafen wird im selben Zug aufgebaut
    setTimeout(() => { if (startet && !L.stand().laedt) { startet = false; T.los.click(); } });
  }
  function toernWahl(t: Toern): Partial<Wahl> {
    return { toern: true, modus: t.aufgabe ? 'aufgabe' : 'frei', lektion: null, hafen: t.hafen, lage: t.lage ?? 'zufall', zeit: t.zeit ?? ZEIT_VORGABE, tide: t.tide ?? 'keine', currentKn: 0, see: t.see ?? 0,
      windFromDeg: Math.floor(Math.random() * 72) * 5, ...(t.aufgabe && { aufgabe: t.aufgabe }), ...(t.windKn && { windKn: t.windKn }), belegung: t.belegung ?? 'voll', ...(t.boot && { boot: t.boot }) };
  }
  const toernZeile = (t: Toern) => [ohneArt(t.hafen), t.zeit ? zeitName(t.zeit) : '', t.windKn ? `${bft(t.windKn)} Bft` : '', t.see ? `${zahl(t.see, 1)} m Welle` : ''].filter(Boolean).join(' · ');

  // ── Karten ──
  /** Ausschnitt der Revierkarte, in dem jeder Hafen mit Rand in b × h Pixel liegt */
  function ausschnitt(r: Revier, b: number, h: number, [oben, seite, unten]: [number, number, number]) {
    const [s, w, n, e] = r.bbox, p = Object.values(r.haefen).map(([lon, lat]) => [((lon - w) / (e - w)) * r.breit, ((n - lat) / (n - s)) * r.hoch]);
    const X = p.map((q) => q[0]), Y = p.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    // höchstens so nah, dass rund 8 km zu sehen sind: Sonst zeigt ein Revier mit einem einzigen Hafen die vereinfachte Küste in Zacken
    const mProEinheit = ((e - w) * 111320 * Math.cos((((s + n) / 2) * Math.PI) / 180)) / r.breit;
    const f = Math.max((x1 - x0) / (b - 2 * seite), (y1 - y0) / (h - oben - unten), 0.1, 8000 / mProEinheit / b), vw = f * b, vh = f * h, klemme = (v: number, a: number, z: number) => Math.min(Math.max(v, a), z);
    let x = (x0 + x1) / 2 - vw / 2, y = y0 - oben * f - ((h - oben - unten) * f - (y1 - y0)) / 2;
    if (vw <= r.breit) x = klemme(x, 0, r.breit - vw);
    if (vh <= r.hoch) y = klemme(y, 0, r.hoch - vh);
    return { x, y, vw, vh, f };
  }
  let kartenNr = 0;
  function landkarte(r: Revier, a: ReturnType<typeof ausschnitt>, punkte: boolean) {
    const W = r.breit, H = r.hoch, nr = ++kartenNr, [s, w, n, e] = r.bbox, rand = 0.13;
    // Wo das Kartenblatt zu Ende ist, läuft das Land weich ins Wasser
    const saum = (an: boolean, t: string, quer: boolean) => (an ? `<g transform="${t}"><rect x="-9" y="-9" width="${quer ? W * rand : W + 18}" height="${quer ? H + 18 : H * rand}" fill="url(#sb${quer ? 'q' : 's'}${nr})"/></g>` : '');
    const stufen = '<stop offset=".12" class="sb-wasser"/><stop offset="1" class="sb-wasser" stop-opacity="0"/>';
    return `<svg viewBox="${a.x} ${a.y} ${a.vw} ${a.vh}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sbq${nr}">${stufen}</linearGradient><linearGradient id="sbs${nr}" x2="0" y2="1">${stufen}</linearGradient><clipPath id="sbk${nr}"><rect width="${W}" height="${H}"/></clipPath></defs>`
      + `<g clip-path="url(#sbk${nr})"><path class="sb-flach" d="${r.kueste}"/></g><path class="sb-land" d="${r.kueste}"/><path class="sb-see" fill-rule="evenodd" d="${r.seen}"/>`
      + saum(a.x < -1, '', true) + saum(a.x + a.vw > W + 1, `translate(${W} 0) scale(-1 1)`, true) + saum(a.y < -1, '', false) + saum(a.y + a.vh > H + 1, `translate(0 ${H}) scale(1 -1)`, false)
      + (punkte ? Object.entries(r.haefen).filter(([i]) => !nebenplatz(i)).map(([, o]) => o).map(([lon, lat]) => `<circle class="sb-punkt" cx="${((lon - w) / (e - w)) * W}" cy="${((n - lat) / (n - s)) * H}" r="${3.6 * a.f}" stroke-width="${1.6 * a.f}"/>`).join('') : '') + '</svg>';
  }
  const revierKachel = (r: Revier) => {
    const n = Object.keys(r.haefen).filter((i) => !nebenplatz(i)).length;
    const b = knopf('sb-k sb-revier', () => gehe({ art: 'revier', id: r.id }), el('span', { class: 'sb-karte', html: landkarte(r, ausschnitt(r, 200, 112, [14, 16, 12]), true) }), el('span', { class: 'sb-text' }, el('b', {}, r.name), el('small', {}, `${n} Häfen und Buchten`)));
    b.dataset.revier = r.id;
    return b;
  };
  const kartenQuelle = () => el('p', { class: 'sb-quelle' }, 'Küste © OpenStreetMap-Mitwirkende (ODbL), vereinfacht. Nicht zur Navigation. Bilder aus dem Spiel.');

  // ── Seiten ──
  const zurueckBtn = knopf('sb-zurueck', () => zurueck(), '‹ Zurück'), titel = el('h1', { tabindex: '-1' }), zuBtn = knopf('sb-zu', () => { schliesse(); }, 'Zum Hafen ›');
  const logo = el('a', { class: 'sb-logo', href: LINKS.hafen, title: 'Startseite des Hafenkinos' }, el('span', { 'aria-hidden': 'true' }, '⚓'), ' Hafenkino');
  logo.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); if (weg.length > 1) oeffne([{ art: 'start' }]); else root.scrollTop = 0; });
  const kopfSuche = el('div', { class: 'sb-kopfsuche' });
  const inhalt = el('div', { class: 'sb-inhalt' });
  const root = el('section', { id: 'startbild', role: 'dialog', 'aria-label': 'Hafenkino: Wohin soll es gehen?', hidden: '' },
    el('header', { class: 'sb-kopf' }, zurueckBtn, titel, kopfSuche, el('div', { class: 'sb-ecke' }, zuBtn, el('a', { class: 'sb-hilfe', href: LINKS.hilfeHafen, target: '_blank', rel: 'noopener', 'aria-label': 'Hilfe', title: 'So geht’s' }, '?'))), inhalt);

  // ── Startseite: Apps der Segelschule, Neuigkeiten, Übungen, Törns, Reviere ──
  const NEU_BILD = (n: string) => NEUBILD[n];
  /** nur, was das Hafenkino betrifft; Segelplan, Kartentisch und „Alle Apps“ stehen in der Segelschule */
  const neuigkeiten = () => NEUES.filter((n) => n.app.startsWith('Hafenkino') && n.bild);
  const datum = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;
  const sheet = el('div', { class: 'sb-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sb-sheet-titel', hidden: '' });
  const schleier = el('div', { class: 'sb-schleier', hidden: '' });
  schleier.addEventListener('click', () => sheetZu());
  let sheetVon: HTMLElement | null = null;
  function sheetZu(fokus = true) {
    if (sheet.hidden) return;
    sheet.hidden = true; schleier.hidden = true;
    if (fokus) sheetVon?.focus({ preventScroll: true });
  }
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sheetZu(); return; }
    if (e.key !== 'Tab') return;
    // Fokus bleibt im Blatt
    const f = [...sheet.querySelectorAll<HTMLElement>('a[href], button')], a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  function sheetAuf(von: HTMLElement) {
    sheetVon = von;
    const zu = knopf('sb-sheet-zu', () => sheetZu(), '✕'); zu.setAttribute('aria-label', 'Schließen');
    sheet.replaceChildren(el('div', { class: 'sb-griff', 'aria-hidden': 'true' }), el('div', { class: 'sb-sheet-kopf' }, el('h2', { id: 'sb-sheet-titel' }, 'Neu im Hafenkino'), zu),
      el('ul', {}, ...neuigkeiten().slice(0, 5).map((n) => el('li', { 'data-app': n.app }, el('a', { href: n.link?.href ?? LINKS.neues }, el('img', { src: NEU_BILD(n.bild!.name), alt: '', loading: 'lazy', decoding: 'async' }),
        el('span', {}, el('small', { class: 'sb-datum' }, datum(n.datum)), el('b', {}, n.titel), el('span', { class: 'sb-auszug' }, n.text)))))),
      el('a', { class: 'sb-alle', href: LINKS.neuesAusHafen }, 'Alle Neuigkeiten in der Segelschule ›'));
    root.append(schleier, sheet);
    sheet.hidden = false; schleier.hidden = false; bewache();
    zu.focus({ preventScroll: true });
  }
  function schulLeiste(): HTMLElement {
    const app = (href: string, bild: string, name: string, unter: string) => {
      const a = el('a', { class: 'sb-app', href }, el('img', { src: APPBILD[bild], alt: '', loading: 'lazy', decoding: 'async' }), el('span', {}, el('b', {}, name), el('small', {}, unter)));
      zaehleKlick(a, 'hafenkino-start', new URL(href, location.href).pathname.replace(/\//g, ''));
      return a;
    };
    // im neuen Tab, nur ein Link: von PayPal lädt vor dem Klick nichts
    const spende = el('a', { class: 'sb-spende', href: LINKS.spende, target: '_blank', rel: 'noopener', title: 'Die Segelschule ist kostenlos. Freiwillig unterstützen über PayPal (neuer Tab)', 'data-spende': '' },
      el('b', {}, '☕ Unterstützen'), el('small', {}, 'Die Segelschule ist kostenlos'));
    zaehleKlick(spende, 'hafenkino-start', 'spende');
    return el('nav', { class: 'sb-schule', 'aria-label': 'Segelschule Auguste' },
      el('a', { class: 'sb-wer', href: LINKS.segelschule }, el('b', {}, 'Segelschule Auguste'), el('small', {}, 'Alle Apps')),
      el('div', { class: 'sb-apps' }, app(LINKS.segelschule, 'auguste', 'Segelschule', 'Lektionen und Neuigkeiten'), app(LINKS.segelplan, 'segelplan', 'Segelplan', 'Törn planen, Wind und Strom'),
        app(LINKS.karte, 'kartentisch', 'Kartentisch', 'Seekarte lesen, Kurse abstecken')), spende);
  }
  /** Für alle, die über einen Link kommen: was das Hafenkino ist. Links ein Bild, rechts vier Punkte zum Aufklappen; das Bild folgt dem offenen Punkt */
  let teaserOffen = '';
  function teaser(weiter: HTMLElement | null): HTMLElement {
    const orte = Math.floor(PLAENE() / 10) * 10, VORGABE = 'svendborg';
    const bild = el('img', { class: 'sb-teaser-bild', src: NEU_BILD(teaserOffen ? { boote: 'boote', haefen: 'haefen', sim: 'schleuse', ueben: 'enno' }[teaserOffen]! : VORGABE), alt: '', decoding: 'async' });
    const sprung = (text: string, tun: () => void) => knopf('sb-sprung', tun, `${text} ›`);
    const punkt = (id: string, zeigt: string, titel: string, kurz: string, ...mehr: Node[]) => {
      const d = el('details', { name: 'sb-teaser', 'data-punkt': id }, el('summary', {}, el('span', {}, el('b', {}, titel), el('small', {}, kurz))), el('div', { class: 'sb-teaser-mehr' }, ...mehr));
      d.open = teaserOffen === id;
      d.addEventListener('toggle', () => {
        if (d.open) { teaserOffen = id; d.parentElement!.querySelectorAll('details').forEach((x) => { if (x !== d) x.open = false; }); bild.src = NEU_BILD(zeigt); }
        else if (teaserOffen === id) { teaserOffen = ''; bild.src = NEU_BILD(VORGABE); }
      });
      return d;
    };
    const boote = el('div', { class: 'sb-teaser-boote' }, ...HARBOR_BOATS.filter((b) => BOOTSBILD[b.id]).map((b) => {
      const k = knopf('sb-teaser-boot', () => gehe({ art: 'boot', id: b.id }), el('img', { src: BOOTSBILD[b.id], alt: '', loading: 'lazy', decoding: 'async' }), el('small', {}, bootsKurz(b)));
      k.dataset.boot = b.id; return k;
    }));
    const revierListe = reviere.length ? el('div', { class: 'sb-teaser-reviere' }, ...reviere.map((r) => knopf('sb-platz', () => gehe({ art: 'revier', id: r.id }), r.name))) : el('p', {}, 'Karten werden geladen …');
    return el('section', { class: 'sb-teaser', 'aria-labelledby': 'sb-teaser-titel' },
      // Wer schon gefahren ist, bekommt statt des Bildes „Weiter“ an derselben Stelle
      weiter ? el('div', { class: 'sb-teaser-rahmen sb-teaser-weiter' }, weiter) : el('div', { class: 'sb-teaser-rahmen' }, bild),
      el('div', { class: 'sb-teaser-text' }, el('h2', { id: 'sb-teaser-titel' }, 'Hafenkino: Manöver üben in echten Häfen'),
        el('p', {}, `Steuere dein Boot durch über ${orte} nachgebaute Häfen von der Ostsee bis zur Adria, mit Wind, Strom und Zuschauern auf der Bank, direkt im Browser und kostenlos.`),
        el('div', { class: 'sb-teaser-liste' },
          punkt('boote', 'boote', `${HARBOR_BOATS.length} realistische Boote`, 'Vom Folkeboot bis zum Schoner, nach Fotos und Rissen gebaut',
            el('p', {}, 'Jedes Boot fährt anders: Ein Langkieler dreht träge, ein Motorkreuzer hat viel Windangriff, und die Schraube zieht das Heck zur Seite. Tipp ein Boot an, um es dir anzusehen.'), boote),
          punkt('haefen', 'haefen', 'Echte Häfen', 'Flensburg, Svendborg, Helgoland, Dubrovnik und viele mehr, nach Karten und Fotos',
            el('p', {}, 'Stege, Kais und Häuser stammen aus OpenStreetMap, die Tiefen aus amtlichen Daten, Farben und Einzelheiten aus Fotos. So übst du dort, wo du im Sommer wirklich anlegst.'), revierListe),
          punkt('sim', 'schleuse', 'Realistische Simulation', 'Wind, Strom, Radeffekt, Leinen und Fender wirken wie an Bord',
            el('p', {}, 'Böen drücken das Boot vom Steg, Strom versetzt es in der Einfahrt, die Leine hält erst, wenn sie belegt ist. Alles nach einem vereinfachten Modell aus Bootsmaßen und Faustregeln der Seemannschaft, nicht zur Navigation.'),
            sprung('Bei Starkwind in die Box', () => fahre(toernWahl(TOERNS.find((t) => t.titel === 'Bei Starkwind in die Box')!)))),
          punkt('ueben', 'enno', 'Frei fahren oder geführt üben', `Allein drauflos oder Schritt für Schritt mit Segellehrer ${LEHRER}`,
            el('p', {}, `${LEHRER} zeigt dir ${HARBOR_LESSONS.length} Manöver im Übungshafen, danach übst du sie in echten Häfen oder fährst einen Törn. Oder du legst einfach ab und fährst, wohin du willst.`),
            el('div', { class: 'sb-teaser-spruenge' }, sprung('Erste Fahrt', () => fahre({ hafen: 'uebung', modus: 'frei', lektion: null, windKn: 5 }, true)), sprung('Alle Übungen', () => gehe({ art: 'themen' })))))));
  }
  function neuBereich(): Node[] {
    const alle = neuigkeiten();
    if (!alle.length) return [];
    const reihe = el('div', { class: 'sb-reihe sb-neues' }, ...alle.slice(0, 6).map((n) => el('a', { class: 'sb-k sb-neu', href: n.link?.href ?? LINKS.neues },
      el('img', { src: NEU_BILD(n.bild!.name), alt: n.bild!.alt, loading: 'lazy', decoding: 'async' }), el('span', { class: 'sb-schatten' }), el('span', { class: 'sb-marke aufgabe' }, `Neu · ${datum(n.datum)}`),
      el('span', { class: 'sb-text' }, el('b', {}, n.titel), el('span', { class: 'sb-auszug' }, n.text), n.link ? el('small', { class: 'sb-weiter' }, `${n.link.text} ›`) : null))));
    const zahl = Math.min(5, alle.length), erste = alle[0];
    const kompakt = knopf('sb-neukachel', () => sheetAuf(kompakt), el('img', { src: NEU_BILD(erste.bild!.name), alt: '' }),
      el('span', {}, el('span', { class: 'sb-marke aufgabe' }, 'Neu im Hafenkino'), el('b', {}, erste.titel), zahl > 1 ? el('small', {}, `und ${zahl - 1} weitere`) : null), el('span', { class: 'sb-pfeil', 'aria-hidden': 'true' }, '›'));
    kompakt.setAttribute('aria-haspopup', 'dialog');
    return [el('div', { class: 'sb-neubereich' }, ueber('Neu im Hafenkino', el('a', { href: LINKS.neuesAusHafen }, 'Alle Neuigkeiten ›')), reihe), kompakt];
  }
  /** Reihenfolge bleibt beim Antippen stehen, damit die Kachel nicht unter dem Finger wegspringt */
  let bootsFolge: string[] = [];
  function bootBereich(): Node[] {
    if (!bootsFolge.includes(L.wahl.boot)) bootsFolge = [...new Set([L.wahl.boot, ...START_BOOTE])].slice(0, 8);
    const reihe = el('div', { class: 'sb-reihe sb-bootreihe' }, ...bootsFolge.map((id) => bootKachel(findBoat(id, HARBOR_BOATS)!, () => waehle(id))), mehrKachel(`Alle ${HARBOR_BOATS.length} Boote`, 'mit Maßen und Fahrverhalten', () => gehe({ art: 'boote' })));
    // neu zeichnen: Nicht jede Übung geht mit jedem Boot. Rollstand und Fokus bleiben
    const waehle = (id: string) => {
      const oben = root.scrollTop, links = reihe.scrollLeft;
      L.aendere({ boot: id }); zeichneSeite(); root.scrollTop = oben;
      const neu = root.querySelector<HTMLElement>('.sb-bootreihe'); if (neu) neu.scrollLeft = links;
      neu?.querySelector<HTMLElement>(`[data-boot="${id}"]`)?.focus({ preventScroll: true });
    };
    const alle = knopf('sb-mehr', () => gehe({ art: 'boote' }), `Alle ${HARBOR_BOATS.length} ›`); alle.setAttribute('aria-label', `Alle ${HARBOR_BOATS.length} Boote`);
    return [ueber('Dein Boot', alle), reihe];
  }
  function seiteStart(): Node[] {
    const w = L.wahl, f = letzteFahrt(w), l = f?.modus === 'lektion' ? HARBOR_LESSONS.find((x) => x.id === f.lektion) : null, fertig = lektionenGeschafft(), sterne = lektionsSterne();
    const weiter = f ? kachel({ bild: HAFENBILD[l ? 'uebung' : f.hafen], cls: 'gross', zeit: l ? 'tag' : f.zeit, marke: 'Weiter', titel: l ? l.title : `Weiter in ${ohneArt(f.hafen)}`, unter: l ? 'Übung noch einmal' : `${bootsKurz(findBoat(f.boot, HARBOR_BOATS)!)} · ${f.windKn ? `${bft(f.windKn)} Bft` : 'kein Wind'} · ${zeitName(f.zeit)}` }, () => fahre(f, true)) : null;
    weiter?.append(el('span', { class: 'sb-los', 'aria-hidden': 'true' }, '▶\uFE0E'));
    const erste = kachel({ bild: HAFENBILD.uebung, cls: 'erste', marke: 'Erste Fahrt', titel: 'Erste Fahrt im Übungshafen', unter: 'Ruder, Gas und Segel in Ruhe' }, () => fahre({ hafen: 'uebung', modus: 'frei', lektion: null, windKn: 5 }, true));
    const geschafft = (k: HTMLElement, id: string) => { if (!fertig.has(id)) return; const n = sterne[id]; k.querySelector('.sb-text')!.append(n ? el('span', { class: 'sb-sterne', role: 'img', 'aria-label': `geschafft, ${n} von 3 Sternen` }, '★'.repeat(n) + '☆'.repeat(3 - n)) : el('span', { class: 'ue-ok', role: 'img', 'aria-label': 'geschafft' }, ' ✓')); };
    // Lernen mit Enno: Übungen in der Reihenfolge der Themen, ab der ersten noch nicht geschafften
    const boot = findBoat(w.boot, HARBOR_BOATS)!;
    const folge = THEMEN.flatMap((t) => t.uebungen.map(([id, name]) => ({ id, name, thema: t.name }))).filter(({ id }) => { const l = HARBOR_LESSONS.find((x) => x.id === id); return l && !gehtNicht(l, boot); });
    const ab = Math.max(0, folge.findIndex(({ id }) => !fertig.has(id)));
    const ennoKacheln = [...folge.slice(ab), ...folge.slice(0, ab)].slice(0, 12).map(({ id, name, thema }) => {
      const k = knopf('sb-k enno', () => fahre({ modus: 'lektion', lektion: id }), el('span', { class: 'sb-skizze', 'aria-hidden': 'true', html: uebungsskizze(id) }), el('span', { class: 'sb-schatten' }),
        el('span', { class: 'sb-marke lektion' }, thema), el('span', { class: 'sb-text' }, el('b', {}, name), el('small', {}, HARBOR_LESSONS.find((x) => x.id === id)!.kurz)));
      k.dataset.lektion = id; geschafft(k, id); return k;
    });
    // Üben in echten Häfen: Aufgaben aus dem Vorrat, gemischt wie die Törns
    const haefen = el('div', { class: 'sb-reihe sb-hafenreihe' });
    const fuelleHaefen = () => { haefen.replaceChildren(...aufgabenAngebot.map((t) => kachel({ bild: HAFENBILD[t.hafen], titel: t.titel, unter: toernZeile(t), marke: 'Im Hafen', zeit: t.zeit, cls: 'toern', daten: { toern: t.titel } }, () => fahre(toernWahl(t)))), mehrKachel('Andere zeigen', 'neu gemischt', () => { aufgabenAngebot = zieheAufgabe(10); fuelleHaefen(); haefen.scrollLeft = 0; }, true)); };
    fuelleHaefen();
    const mischeHaefen = knopf('sb-mischen', () => { aufgabenAngebot = zieheAufgabe(10); fuelleHaefen(); }, zeichen('mischen'), 'Neu mischen');
    const toerns = el('div', { class: 'sb-reihe sb-toerns' });
    const fuelle = () => { toerns.replaceChildren(...toernAngebot.map((t) => kachel({ bild: HAFENBILD[t.hafen], titel: t.titel, unter: toernZeile(t), marke: 'Törn', zeit: t.zeit, cls: 'toern', daten: { toern: t.titel } }, () => fahre(toernWahl(t)))), mehrKachel('Andere zeigen', 'neu gemischt', () => { toernAngebot = zieheToern(8); fuelle(); toerns.scrollLeft = 0; }, true)); };
    fuelle();
    const mischen = knopf('sb-mischen', () => { toernAngebot = zieheToern(8); fuelle(); }, zeichen('mischen'), 'Neu mischen');
    const alleUeb = knopf('sb-mehr', () => gehe({ art: 'themen' }), 'Alle ›'); alleUeb.setAttribute('aria-label', 'Alle Übungen mit Enno');
    const ennoKopf = el('div', { class: 'sb-h sb-ennokopf' }, el('div', { class: 'sb-enno' }, el('i', { 'aria-hidden': 'true' }, LEHRER[0]), el('div', {}, el('h2', {}, `Lernen mit ${LEHRER}`),
      el('small', {}, el('span', { class: 'sb-ennosatz' }, 'Dein Segellehrer zeigt dir jedes Manöver Schritt für Schritt im Übungshafen · '), `${fertig.size} von ${HARBOR_LESSONS.length} geschafft`))), el('div', { class: 'sb-rechts' }, alleUeb));
    // Fördeby: erfunden, mit Übungshafen und Schleuse, steht hinter den echten Revieren
    const schule = el('div', { class: 'sb-kplaetze' }, kachel({ bild: HAFENBILD.uebung, cls: 'sb-revier sb-foerdeby', titel: 'Segelschule Auguste\nFördeby', unter: 'Erfunden: Übungshafen und Schleuse', daten: { hafen: 'uebung' } }, () => fahre({ hafen: 'uebung', modus: 'frei', lektion: null })),
      el('div', { class: 'sb-plaetze' }, ...ERFUNDEN.map(([id, name]) => { const b = knopf(`sb-platz${warHafen && L.stand().hafen === id ? ' an' : ''}`, () => fahre({ hafen: id, modus: 'frei', lektion: null }), id === 'uebung' ? 'Übungshafen' : name.replace(/^.*– /, '')); b.dataset.platz = id; return b; })));
    const { feld, gefunden, rest } = suchFeld(
      teaser(weiter), ...neuBereich(),
      ennoKopf, el('div', { class: 'sb-reihe sb-uebreihe' }, ...(fertig.size ? [] : [erste]), ...ennoKacheln, mehrKachel(`Alle ${HARBOR_LESSONS.length} Übungen`, 'nach Themen', () => gehe({ art: 'themen' }))),
      ...bootBereich(),
      ueber('Üben in echten Häfen', mischeHaefen), haefen,
      ueber('Törns', mischen), toerns,
      ueber('Reviere', `${PLAENE()} Orte`), el('div', { class: 'sb-reviere' }, ...(reviere.length ? [...reviere.map(revierKachel), schule] : [el('p', { class: 'sb-hin' }, 'Karten werden geladen …')])),
      kartenQuelle());
    kopfSuche.replaceChildren(feld);
    return [schulLeiste(), gefunden, rest];
  }
  /** Ortssuche: blendet den Rest aus, solange etwas drinsteht */
  function suchFeld(...teile: Node[]) {
    const feld = el('input', { type: 'search', class: 'sb-suche', placeholder: 'Ort suchen', 'aria-label': 'Ort suchen', autocomplete: 'off', value: suche });
    const treffer = el('div', { class: 'sb-raster' }), leer = el('p', { class: 'sb-hin', role: 'status' }), gefunden = el('div', {}, leer, treffer), rest = el('div', { class: 'sb-rest' }, ...teile);
    const zeige = () => {
      suche = feld.value.trim();
      const an = suche.length > 1; rest.hidden = an; gefunden.hidden = !an;
      if (!an) return;
      const ids = PLANS.map((p) => p.id).filter((id) => !nebenplatz(id) && passt(`${hafenName(id)} ${LAND[PLANS.find((p) => p.id === id)!.land ?? 'DK']} ${reviere.find((r) => r.haefen[id])?.name ?? ''}`, suche));
      leer.textContent = ids.length ? `${ids.length} ${ids.length === 1 ? 'Ort' : 'Orte'}` : `Kein Ort passt zu „${suche}“.`;
      treffer.replaceChildren(...ids.map(hafenKachel));
    };
    feld.addEventListener('input', zeige); zeige();
    return { feld, gefunden, rest };
  }

  let kartenWache: ResizeObserver | null = null;
  function seiteRevier(id: string): Node[] {
    const r = reviere.find((x) => x.id === id);
    if (!r) return [el('p', { class: 'sb-hin' }, 'Die Karten ließen sich nicht laden. Bitte prüfe die Verbindung und lade die Seite neu.')];
    const ids = Object.keys(r.haefen).filter((i) => !nebenplatz(i)).sort((a, b) => Number(ankert(a)) - Number(ankert(b)) || hafenName(a).localeCompare(hafenName(b), 'de'));
    const karte = el('div', { class: 'sb-grosskarte' }), raster = el('div', { class: 'sb-raster' }), chips = el('div', { class: 'sb-chips', role: 'group', 'aria-label': 'Häfen filtern' });
    const zeig = (h: string, an: boolean) => root.querySelectorAll(`[data-hafen="${h}"]`).forEach((x) => x.classList.toggle('zeigt', an));
    const male = () => {
      const { width: b, height: h } = karte.getBoundingClientRect(); if (!b) return;
      const a = ausschnitt(r, b, h, [34, Math.min(70, b * 0.13), 26]), [s, w, n, e] = r.bbox, orte: [number, number][] = [];
      karte.innerHTML = landkarte(r, a, false);
      for (const i of ids) {
        const [lon, lat] = r.haefen[i]; let x = (((lon - w) / (e - w)) * r.breit - a.x) / a.f; const y = (((n - lat) / (n - s)) * r.hoch - a.y) / a.f;
        while (orte.some(([p, q]) => Math.hypot(p - x, q - y) < 11)) x += 6; // alter Hafen und Marina am selben Ort: nebeneinander
        orte.push([x, y]);
        const mehr = liegeplaetze(i).length > 1 && !kaiAufgaben(i);
        const p = knopf(`rk-punkt${ankert(i) ? ' bucht' : ''}${warHafen && L.stand().hafen === i ? ' an' : ''}`, () => {
          if (!mehr) return fahre({ hafen: i, modus: 'frei', lektion: null });
          // mehrere Liegeplätze: kleines Menü am Punkt
          const offen = karte.querySelector('.rk-plaetze'); offen?.remove();
          if (offen?.getAttribute('data-hafen') === i) return;
          const m = platzKnoepfe(i, 'rk-plaetze'); m.dataset.hafen = i; m.style.left = `${x}px`; m.style.top = `${y}px`; karte.append(m);
        }, el('i'), el('span', {}, ohneArt(i)));
        p.dataset.hafen = i; p.tabIndex = -1; p.style.left = `${x}px`; p.style.top = `${y}px`; // mit der Tastatur wählt man die Kacheln
        karte.append(p);
      }
      beschrifte(karte);
    };
    const fuelle = () => {
      const f = FILTER.find(([n]) => n === filter), da = f ? ids.filter(f[1]) : ids;
      chips.replaceChildren(...([['', () => true], ...FILTER] as typeof FILTER).map(([n, g]) => {
        const anzahl = ids.filter(g).length, b = knopf(`sb-chip${n === filter ? ' an' : ''}`, () => { filter = n; fuelle(); }, n || `Alle ${ids.length}`);
        b.setAttribute('aria-pressed', String(n === filter)); b.hidden = !anzahl; return b;
      }));
      raster.replaceChildren(...da.map((i) => {
        const k = hafenKachel(i);
        for (const e of ['pointerenter', 'focus']) k.addEventListener(e, () => zeig(i, true));
        for (const e of ['pointerleave', 'blur']) k.addEventListener(e, () => zeig(i, false));
        return k;
      }));
    };
    if (!ids.some(FILTER.find(([n]) => n === filter)?.[1] ?? (() => true))) filter = '';
    fuelle();
    kartenWache = new ResizeObserver(male); kartenWache.observe(karte);
    return [el('div', { class: 'sb-revierseite' }, karte, el('div', { class: 'sb-blatt' }, chips, raster, kartenQuelle()))];
  }

  const bootKachel = (b: BoatPreset, f: () => void) => kachel({ bild: BOOTSBILD[b.id], titel: bootsName(b), unter: bootsMass(b), an: L.wahl.boot === b.id, cls: 'boot', daten: { boot: b.id } }, f);
  const seiteBoote = (): Node[] => ([['Klassiker', (id) => KLASSIKER.includes(id)], ['Fahrtenyachten', (id) => !KLASSIKER.includes(id) && !ANDERS.includes(id)], ['Anders', (id) => ANDERS.includes(id)]] as [string, (id: string) => boolean][])
    .flatMap(([name, g]) => [ueber(name), el('div', { class: 'sb-raster' }, ...HARBOR_BOATS.filter((b) => g(b.id)).map((b) => bootKachel(b, () => gehe({ art: 'boot', id: b.id }))))]);
  function seiteBoot(id: string): Node[] {
    const b = findBoat(id, HARBOR_BOATS)!, mass = (v: string, n: string) => el('div', {}, el('b', {}, v), el('small', {}, n));
    return [el('div', { class: 'sb-bootseite' }, el('img', { class: 'sb-bootbild', src: BOOTSBILD[id] ?? '', alt: `${bootsName(b)} im Spiel` }), el('div', { class: 'sb-blatt' },
      el('p', { class: 'sb-hin' }, [bootsName(b) === b.name ? '' : b.name, b.designer, b.year].filter(Boolean).join(' · ')),
      el('div', { class: 'sb-masse' }, mass(`${zahl(b.hull.loa)} m`, 'lang'), mass(`${zahl(b.hull.draft)} m`, 'tief'), mass(`${zahl(b.hull.displacement / 1000, 1)} t`, 'schwer')),
      ...noten(b).map((n) => el('div', { class: 'sb-note', role: 'img', 'aria-label': `${n.name}: ${n.wort}` }, el('b', {}, n.name), el('small', {}, n.wort), el('span', { class: 'sb-balken' }, ...[1, 2, 3, 4, 5].map((i) => el('i', i <= n.wert ? { class: 'voll' } : {}))))),
      el('p', { class: 'sb-quelle' }, 'Modell: gerechnet mit dem Fahrverhalten im Spiel, im Vergleich der Boote untereinander.'),
      knopf('primary sb-nimm', () => { warHafen = true; schliesse(); fenster('boot'); L.aendere({ boot: id }); }, 'Mit diesem Boot fahren')))];
  }
  /** dasselbe Thema in echten Häfen: Aufgaben aus dem Vorrat, bei „Schleusen“ jeder Hafen mit Schleusenkammer */
  const inHaefen = (t: Thema): Toern[] => t.id === 'schleusen'
    ? PLANS.filter((p) => p.schleuse && !nebenplatz(p.id)).map((p): Toern => TOERNS.find((x) => x.hafen === p.id && x.art === 'Törn') ?? { art: 'Törn', titel: `Schleusen in ${ohneArt(p.id).replace(/ \(.*/, '')}`, hafen: p.id, windKn: 6 })
    : TOERNS.filter((x) => x.art === 'Aufgabe' && x.aufgabe && t.aufgaben.includes(x.aufgabe) && !ERFUNDEN.some(([i]) => i === x.hafen));
  const ennoSatz = () => el('div', { class: 'sb-enno sb-ennointro' }, el('i', { 'aria-hidden': 'true' }, LEHRER[0]), el('div', {}, el('h2', {}, `Segellehrer ${LEHRER}`),
    el('small', {}, `${LEHRER} zeigt dir jedes Manöver Schritt für Schritt im Übungshafen Fördeby und macht es auf Wunsch vor. Danach probierst du es in einem echten Hafen.`)));
  /** Was üben wir? Erst das Manöver (uebungsthemen.ts) … */
  function seiteThemen(): Node[] {
    const w = L.wahl, fertig = lektionenGeschafft(), jetzt = w.modus === 'lektion' ? themaVon(w.lektion ?? '')?.id : w.modus === 'aufgabe' ? THEMEN.find((t) => t.aufgaben.includes(w.aufgabe))?.id : 'frei';
    const zaehle = (t: Thema) => { const n = t.uebungen.filter(([id]) => fertig.has(id)).length, von = t.uebungen.length, h = new Set(inHaefen(t).map((x) => x.hafen)).size;
      return `${n ? `${n} von ${von} geschafft` : `${von} mit ${LEHRER}`}${h ? ` · ${h} ${h === 1 ? 'Hafen' : 'Häfen'}` : ''}`; };
    const thema = (id: string, name: string, bild: string, unter: string, f: () => void) => { const b = skizzenKachel(bild, name, unter, id === jetzt, f); b.dataset.thema = id; const t = THEMEN.find((x) => x.id === id);
      // auf dem Rechner ist Platz: gleich zeigen, was dahinter steckt
      if (t) b.lastElementChild!.append(el('span', { class: 'sb-drin' }, ...t.uebungen.map(([i, n]) => el('span', {}, `${n}${fertig.has(i) ? ' ✓' : ''}`))));
      return b; };
    return [ennoSatz(), el('div', { class: 'sb-uebungen' },
      ...THEMEN.map((t) => thema(t.id, t.name, t.bild, zaehle(t), () => gehe({ art: 'thema', id: t.id })))),
    // Frei fahren ist keine Übung: abgesetzt darunter, mit Foto statt Skizze
    el('div', { class: 'sb-ohne' }, ueber('Ohne Übung'), el('div', { class: 'sb-raster' },
      kachel({ bild: HAFENBILD[w.hafen], titel: 'Frei fahren', unter: `in ${ohneArt(w.hafen).replace(/ \(.*/, '')}`, an: jetzt === 'frei', zeit: w.zeit, daten: { ohne: 'frei' } }, () => fahre({ modus: 'frei', lektion: null })),
      kachel({ bild: HAFENBILD[w.hafen === 'dubrovnik' ? 'marstal' : 'dubrovnik'], titel: 'Anderer Hafen', unter: `${PLAENE()} Orte in ${reviere.length || 'allen'} Revieren`, daten: { ohne: 'hafen' } }, () => oeffne([{ art: 'start' }]))))];
  }
  function skizzenKachel(bild: string, name: string, unter: Node | string, an: boolean, f: () => void) {
    const b = knopf(`sb-ue${an ? ' an' : ''}`, f, el('span', { class: 'sb-skizze', 'aria-hidden': 'true', html: bild }), el('span', { class: 'sb-ue-text' }, el('b', {}, name), el('small', {}, unter)));
    if (an) b.setAttribute('aria-current', 'true');
    return b;
  }
  /** … dann hier im Hafen selbst oder Schritt für Schritt mit Enno */
  function seiteThema(id: string): Node[] {
    const t = THEMEN.find((x) => x.id === id)!, w = L.wahl, h = t.aufgaben.length ? L.hier() : null, fertig = lektionenGeschafft(), sterne = lektionsSterne(), boot = findBoat(w.boot, HARBOR_BOATS)!;
    // Ein Hafen mit mehreren Kais: die Aufgaben von jedem Liegeplatz mit dem Namen des Kais; nur „Mensch über Bord“ einmal, es spielt draußen
    const plaetze = kaiAufgaben(w.hafen) ? liegeplaetze(w.hafen) : [];
    const quellen = plaetze.length ? plaetze.map((p) => p.id) : [w.hafen], mehrmals = (a: TaskId) => quellen.filter((q) => L.hier(q)?.aufgaben.includes(a)).length > 1;
    // Plan des Hafens noch nicht geholt: nachreichen, sobald er da ist
    const fehlt = t.aufgaben.length ? quellen.filter((q) => !L.hier(q)) : [];
    if (fehlt.length) void Promise.all(fehlt.map(ladePlan)).then(() => { const s = weg[weg.length - 1]; if (offen && s.art === 'thema' && s.id === id) zeichneSeite(); }, () => { /* dann nur mit Enno */ });
    const ort = ohneArt(w.hafen), echt = !ERFUNDEN.some(([i]) => i === w.hafen), hier = quellen.flatMap((q) => {
      const hq = L.hier(q), amKai = (a: TaskId) => ['laengsseits', 'ablegen', 'paeckchen'].includes(a);
      return t.aufgaben.filter((a) => hq?.aufgaben.includes(a) && (!plaetze.length || a !== 'mob' || q === quellen[0])).map((a) => {
        const lage = hq!.lage(a), wind = w.windKn < 1 ? 'kein Wind' : [`${bft(w.windKn)} Bft${hq!.fest && lage ? '' : ` aus ${compassName(w.windFromDeg)}`}`, lage ? { ablandig: 'drückt dich vom Kai weg', auflandig: 'drückt dich an den Kai', laengs: 'weht am Kai entlang' }[lage] : ''].filter(Boolean).join(', ');
        const kai = !plaetze.length ? '' : amKai(a) ? kaiText(q) : mehrmals(a) ? plaetze.find((p) => p.id === q)!.liegeplatz!.name : '';
        return kachel({ bild: HAFENBILD[w.hafen], titel: `${a === 'mob' && echt ? `Vor ${ort} ` : `Hier ${echt ? `in ${ort} ` : ''}`}${verb(a, hq!.titel(a))}`, unter: kai ? `${kai[0].toUpperCase()}${kai.slice(1)} · ${wind}` : wind, marke: 'Selber machen', an: w.modus === 'aufgabe' && w.aufgabe === a && (!plaetze.length || w.hafen === q), zeit: w.zeit, cls: 'hier', daten: { aufgabe: a, ...(plaetze.length && { platz: q }) } },
          () => fahre({ ...(plaetze.length && { hafen: q }), modus: 'aufgabe', aufgabe: a, lektion: null, ...(hq!.fest ? {} : { windFromDeg: w.windFromDeg }) }));
      });
    });
    const enno = el('div', { class: 'sb-enno' }, el('i', { 'aria-hidden': 'true' }, LEHRER[0]), el('div', {}, el('h2', {}, `Mit ${LEHRER} lernen`), el('small', {}, 'Schritt für Schritt im Übungshafen, auf Wunsch macht er es vor')));
    const uebungen = el('div', { class: 'sb-uebungen' }, ...t.uebungen.map(([i, name]) => {
      const l = HARBOR_LESSONS.find((x) => x.id === i)!, nein = gehtNicht(l, boot), n = sterne[i];
      const b = skizzenKachel(uebungsskizze(i), name, nein ?? l.kurz, w.modus === 'lektion' && w.lektion === i, () => fahre({ modus: 'lektion', lektion: i }));
      if (fertig.has(i)) b.lastElementChild!.append(n ? el('span', { class: 'sb-sterne', role: 'img', 'aria-label': `geschafft, ${n} von 3 Sternen` }, '★'.repeat(n) + '☆'.repeat(3 - n)) : el('span', { class: 'ue-ok', role: 'img', 'aria-label': 'geschafft' }, '✓'));
      b.disabled = !!nein; b.title = l.title; b.dataset.lektion = i; return b;
    }));
    const links = hier.length ? hier : h && t.aufgaben.length ? [el('p', { class: 'sb-hin' }, `In ${ort} gibt es dafür keinen Platz.`)] : [];
    const anderswo = inHaefen(t).slice(0, 12).map((x) => kachel({ bild: HAFENBILD[x.hafen], titel: x.titel, unter: toernZeile(x), marke: x.art === 'Törn' ? 'Törn' : 'Im Hafen', zeit: x.zeit, cls: 'toern', daten: { toern: x.titel } }, () => fahre(toernWahl(x))));
    return [el('div', { class: `sb-thema${hier.length ? ' mit-hier' : ''}` }, ...(links.length ? [el('div', { class: 'sb-hier' }, ...links)] : []), el('div', {}, enno, uebungen,
      ...(anderswo.length ? [ueber('In echten Häfen'), el('div', { class: 'sb-reihe sb-echt' }, ...anderswo)] : [])))];
  }

  function zeichneSeite() {
    if (!offen) return;
    kartenWache?.disconnect(); kartenWache = null;
    const s = weg[weg.length - 1], start = s.art === 'start';
    kopfSuche.replaceChildren(); sheetZu(false);
    zurueckBtn.hidden = start; zuBtn.hidden = !warHafen || !start;
    if (s.art === 'start') titel.replaceChildren(logo); else titel.textContent = s.art === 'revier' ? reviere.find((r) => r.id === s.id)?.name ?? 'Revier' : s.art === 'boote' ? 'Boote' : s.art === 'boot' ? bootsName(findBoat(s.id, HARBOR_BOATS)!) : s.art === 'thema' ? THEMEN.find((t) => t.id === s.id)!.name : 'Was üben wir?';
    root.dataset.seite = s.art;
    inhalt.replaceChildren(...(s.art === 'start' ? seiteStart() : s.art === 'revier' ? seiteRevier(s.id) : s.art === 'boote' ? seiteBoote() : s.art === 'boot' ? seiteBoot(s.id) : s.art === 'thema' ? seiteThema(s.id) : seiteThemen()));
  }
  /** Rollstand je Ebene, damit „Zurück“ dort landet, wo man war */
  const stand: number[] = [];
  /** Zurück-Taste des Browsers und Wischgeste: ein eigener Eintrag im Verlauf, solange es hier eine Ebene zurückgeht. Sonst verließe sie die Seite */
  let wache = false;
  /** Seiten des Überblicks, aus denen man in den Hafen gefahren ist; Zurück führt wieder dorthin, danach aus der App */
  let ausWeg: Seite[] | null = null, zurueckGekehrt = false;
  const blattOffen = () => sheet.isConnected && !sheet.hidden;
  const tiefer = () => (offen ? blattOffen() || weg.length > 1 || (warHafen && !zurueckGekehrt) : !!fensterArt || !!ausWeg);
  function bewache() { if (!wache && tiefer()) { wache = true; history.pushState(null, ''); } }
  addEventListener('popstate', () => {
    if (!wache) return;
    wache = false;
    // Ebene schon über den Knopf verlassen: Der Eintrag ist übrig, also gleich weiter zurück
    if (!tiefer()) { history.back(); return; }
    if (!offen && !fensterArt && ausWeg) { const w = ausWeg; o.zumUeberblick(); oeffne(w); zurueckGekehrt = true; } else zurueck();
    o.adresse(); bewache();
  });
  function gehe(s: Seite) { stand[weg.length - 1] = root.scrollTop; weg.push(s); bewache(); zeichneSeite(); root.scrollTop = 0; titel.focus({ preventScroll: true }); }
  /** aus dem Hafen nur die gewünschte Seite: „Zurück“ führt dann wieder in den Hafen, nicht in den Überblick */
  function oeffne(neu: Seite[]) { weg = neu; ausWeg = null; zurueckGekehrt = false; offen = true; bewache(); root.hidden = false; document.body.classList.add('startbild-offen'); zeichneSeite(); root.scrollTop = 0; titel.focus({ preventScroll: true }); }
  function schliesse() { offen = false; zurueckGekehrt = false; root.hidden = true; document.body.classList.remove('startbild-offen'); inhalt.replaceChildren(); kartenWache?.disconnect(); o.nachDemWechsel(); }
  function zurueck(): boolean {
    if (sheet.isConnected && !sheet.hidden) { sheetZu(); return true; }
    if (!offen) { const war = !!fensterArt; fenster(null); return war; }
    if (weg.length > 1) { weg.pop(); zeichneSeite(); root.scrollTop = stand[weg.length - 1] ?? 0; titel.focus({ preventScroll: true }); return true; }
    if (!warHafen || zurueckGekehrt) return true;
    schliesse(); return true;
  }

  // ── Leiste im Hafen ──
  type Fenster = 'ort' | 'boot' | 'wind' | 'tag' | 'aufgabe';
  /** Die Tageszeit öffnet kein Fenster, die Taste schaltet weiter: Tag, Abend, Nacht */
  let blendet: Zeit | null = null;
  const naechste = (z: Zeit): Zeit => ZEITEN[(ZEITEN.findIndex(([k]) => k === z) + 1) % ZEITEN.length][0];
  function schalteTag() {
    if (blendet !== null || L.stand().lektion || L.stand().laedt) return;
    blendet = naechste(L.wahl.zeit); fenster(null);
    void o.blende(blendet, () => { const n = blendet!; blendet = null; L.aendere({ zeit: n }); });
  }
  let fensterArt: Fenster | null = null;
  const kasten = el('div', { class: 'sd-fenster', id: 'sd-fenster', role: 'group', hidden: '' }), hinweise = el('div', { class: 'sd-hinweise' }, o.stelle, ...T.hinweise.slice(0, -1)), quellen = el('details', { class: 'sd-quellen' }, el('summary', {}, '© OpenStreetMap-Mitwirkende (ODbL) · nicht zur Navigation · Quellen'), T.hinweise[T.hinweise.length - 1]);
  /** Im Übungshafen gibt es zum Ort nichts einzustellen: gleich zur Hafenauswahl */
  const nurWahl = () => (T.ort as HTMLElement).hidden && (T.tide as HTMLElement).hidden;
  const tasten = Object.fromEntries((['ort', 'boot', 'wind', 'tag', 'aufgabe'] as Fenster[]).map((f) => {
    const b = knopf('sd-taste', () => (f === 'tag' ? schalteTag() : f === 'aufgabe' ? (fenster(null), oeffne([{ art: 'themen' }])) : f === 'ort' && nurWahl() ? (fenster(null), oeffne([{ art: 'start' }])) : fenster(fensterArt === f ? null : f)), zeichen(f === 'aufgabe' ? 'ziel' : f), el('span', {}));
    b.dataset.fenster = f; if (f !== 'tag' && f !== 'aufgabe') b.setAttribute('aria-controls', 'sd-fenster'); return [f, b];
  })) as Record<Fenster, HTMLButtonElement>;
  const dock = el('section', { id: 'startdock', role: 'dialog', 'aria-label': 'Einstellungen vor dem Start' }, quellen, hinweise, kasten, el('div', { class: 'sd-leiste' }, ...Object.values(tasten)), T.los);

  // Regler der Startleiste ziehen einmal um; welche gerade gelten, entscheidet weiter sie
  const windFenster = el('div', { class: 'sd-wind' }, el('div', { class: 'sl-wetter' }, ...T.wetter), ...T.mehr, T.see);
  const antrieb = el('div', { class: 'sd-paar' }, el('div', { class: 'sl-feld' }, el('span', {}, 'Start unter'), T.antrieb), el('div', { class: 'sl-feld' }, el('span', {}, 'Propeller dreht'), T.propeller));

  function fensterInhalt(f: Fenster): Node[] {
    const w = L.wahl, s = L.stand();
    if (f === 'wind') return [windFenster];
    if (f === 'ort') {
      const r = reviere.find((x) => x.haefen[s.hafen]);
      return [el('div', { class: 'sd-kopf' }, el('b', {}, ohneArt(s.hafen)), el('small', {}, r?.name ?? 'erfunden, zum Üben')), T.ort, T.tide,
        el('div', { class: 'sd-paar' }, r ? knopf('ghost', () => oeffne([{ art: 'revier', id: r.id }]), 'Häfen in der Nähe') : null, knopf('ghost', () => oeffne([{ art: 'start' }]), 'Alle Reviere und Törns'))];
    }
    if (f === 'boot') {
      const zuletzt = (Array.isArray(lies(BOOTE)) ? lies(BOOTE) as unknown[] : []).filter((x): x is string => typeof x === 'string' && !!findBoat(x, HARBOR_BOATS));
      const ids = [...new Set([w.boot, ...zuletzt, 'vindo50ketch', 'avenir', 'hr352'])].slice(0, 3);
      return [el('div', { class: 'sd-boote' }, ...ids.map((id) => { const b = findBoat(id, HARBOR_BOATS)!; return kachel({ bild: BOOTSBILD[id], titel: bootsKurz(b), unter: `${zahl(b.hull.loa)} m`, an: id === w.boot, cls: 'boot', daten: { boot: id } }, () => L.aendere({ boot: id })); })),
        el('div', { class: 'sd-kopf' }, el('small', {}, zuletzt.length ? 'zuletzt gefahren' : 'zum Beispiel'), knopf('sb-mischen', () => oeffne([{ art: 'boote' }]), `alle ${HARBOR_BOATS.length} Boote`)), antrieb];
    }
    return [];
  }
  function fenster(f: Fenster | null) { fensterArt = f; bewache(); zeichneDock(); }
  function zeichneDock() {
    const w = L.wahl, s = L.stand(), zeit = blendet ?? s.zeit, text: Record<Fenster, string> = {
      ort: ohneArt(s.hafen).replace(/ \(.*/, ''), boot: bootsKurz(findBoat(w.boot, HARBOR_BOATS)!), wind: s.wind.kn ? `${bft(s.wind.kn)} Bft ${compassName(s.wind.von)}` : 'kein Wind',
      tag: zeitName(zeit), aufgabe: s.lektion ? 'Übung' : w.modus === 'aufgabe' ? AUFGABE[w.aufgabe] : 'Üben' };
    for (const [f, b] of Object.entries(tasten) as [Fenster, HTMLButtonElement][]) {
      const t = b.querySelector('span:last-child')!; if (t.textContent !== text[f]) t.textContent = text[f];
      b.classList.toggle('an', f === fensterArt);
      if (f === 'tag') { b.disabled = !!s.lektion; b.title = s.lektion ? 'Das legt die Übung fest' : `Auf ${zeitName(naechste(zeit))} umschalten`; } else if (f !== 'aufgabe') b.setAttribute('aria-expanded', String(f === fensterArt));
      b.setAttribute('aria-label', `${{ ort: 'Ort', boot: 'Boot', wind: 'Wind', tag: 'Tageszeit umschalten', aufgabe: 'Übung' }[f]}: ${text[f]}`);
    }
    tasten.tag.firstElementChild!.replaceWith(zeichen(zeit));
    quellen.hidden = T.hinweise[T.hinweise.length - 1].hidden;
    hinweise.hidden = [...hinweise.children].every((x) => (x as HTMLElement).hidden);
    if (fensterArt === 'ort' && nurWahl()) { fensterArt = null; tasten.ort.classList.remove('an'); tasten.ort.setAttribute('aria-expanded', 'false'); }
    const neu = fensterArt ? fensterInhalt(fensterArt) : [];
    // Regler nicht aus dem Dokument nehmen, während man an ihnen zieht
    if (neu.length !== kasten.children.length || neu.some((n, i) => n !== kasten.children[i])) {
      const auf = document.activeElement as HTMLElement | null, drin = !!auf && kasten.contains(auf), rolle = kasten.querySelector('.sd-boote')?.scrollLeft ?? 0;
      kasten.replaceChildren(...neu);
      kasten.querySelector('.sd-boote')?.scrollTo(rolle, 0);
      if (drin) (auf!.isConnected ? auf! : tasten[fensterArt!])?.focus({ preventScroll: true });
    }
    kasten.hidden = !fensterArt;
  }
  L.lausche(() => { zeichneDock(); pruefeStart(); });
  zeichneDock();
  // ins Bild getippt: Fenster zu
  document.getElementById('viewport')!.addEventListener('pointerdown', () => { if (fensterArt) fenster(null); });

  void ladeReviere().then((r) => { reviere = r.filter((v) => Object.keys(v.haefen).some((i) => sichtbar(i))); const s = weg[weg.length - 1]; if (offen && s.art === 'start') { const y = root.scrollTop, mitSuche = document.activeElement?.classList.contains('sb-suche'); zeichneSeite(); root.scrollTop = y; if (mitSuche) root.querySelector<HTMLElement>('.sb-suche')?.focus(); } zeichneDock(); }, () => { const p = inhalt.querySelector('.sb-reviere .sb-hin'); if (p) p.textContent = 'Die Karten ließen sich nicht laden. Die Suche findet alle Orte trotzdem.'; });
  if (o.ueberblick) oeffne([{ art: 'start' }]);

  return {
    root, dock, zurueck,
    get offen() { return offen; },
    vorladen: () => {
      const f = offen ? letzteFahrt(L.wahl) : null;
      if (!f || f.modus === 'lektion' || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
      void ladePlan(f.hafen).catch(() => { /* dann beim Antippen */ });
      if (VORSCHAU[f.hafen]) new Image().src = VORSCHAU[f.hafen];
    },
    ueberblick: () => { if (!offen || weg.length > 1) oeffne([{ art: 'start' }]); },
    imHafen: () => { warHafen = true; startet = false; fensterArt = null; if (offen) schliesse(); zeichneDock(); },
    gestartet: (w) => { merke(FAHRT, w); merke(BOOTE, [w.boot, ...(Array.isArray(lies(BOOTE)) ? lies(BOOTE) as string[] : []).filter((x) => x !== w.boot)].slice(0, 5)); fenster(null); if (offen) schliesse(); },
  };
}
