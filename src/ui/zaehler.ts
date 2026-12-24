// Nutzungszählung mit GoatCounter (wie die Auguste-Webseite, ADR 0013): Seitenaufrufe und einige Ereignisse,
// ohne Cookies und ohne personenbezogene Daten. Nur im Build für die Auguste-Webseite – lokal, im Dev-Server und
// in den Tests wird nichts gesendet.
//
// Ereignisse sind Pfade der Form <app>/<art>/<detail>, z. B. „hafenkino/lektion-geschafft/box-seitenwind“;
// GoatCounter zeigt sie im Dashboard als eigene Zeilen.

import { onAugusteSite } from './links';

export type App = 'segelschule' | 'segelplan' | 'hafenkino' | 'kartentisch' | 'hilfe' | 'haefen';

interface GoatCounter { count?: (v: { path: string; title?: string; event?: boolean }) => void; no_onload?: boolean }
declare global { interface Window { goatcounter?: GoatCounter } }

const URL_COUNT = 'https://auguste.goatcounter.com/count';
const aktiv = onAugusteSite();
const warteschlange: { path: string; title?: string; event?: boolean }[] = [];
let app: App = 'segelschule';
const einmal = new Set<string>();

function senden(v: { path: string; title?: string; event?: boolean }) {
  if (!aktiv) return;
  const gc = window.goatcounter;
  if (gc?.count) gc.count(v); else warteschlange.push(v);
}

/** Zählung starten: Skript laden, Seitenaufruf zählen, Verweildauer beim Verlassen */
export function starteZaehler(a: App) {
  app = a;
  if (!aktiv) return;
  window.goatcounter = { no_onload: true };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = URL_COUNT;
  s.addEventListener('load', () => { for (const v of warteschlange.splice(0)) window.goatcounter?.count?.(v); });
  document.head.append(s);
  senden({ path: location.pathname, title: document.title });
  dauerMessen();
}

/** Ereignis zählen; `nurEinmal`: je Seitenaufruf höchstens einmal (z. B. „geschafft“) */
export function zaehle(art: string, detail?: string, nurEinmal = false) {
  const path = [app, art, detail].filter(Boolean).join('/');
  if (nurEinmal) { if (einmal.has(path)) return; einmal.add(path); }
  senden({ path, title: path, event: true });
}

/** Klick auf einen Verweis zählen (Menü ☰, Kacheln der Startseite) */
export function zaehleKlick(a: HTMLAnchorElement, wo: string, ziel: string) {
  a.addEventListener('click', () => senden({ path: `klick/${wo}/${ziel}`, title: `${wo} → ${ziel}`, event: true }));
}

// Verweildauer: GoatCounter kennt keine Sitzungsdauer. Gezählt wird beim ersten Verlassen (Tab im Hintergrund oder
// Seite geschlossen) die Zeit, in der die Seite sichtbar war – in Stufen, damit das Dashboard lesbar bleibt.
const STUFEN: [number, string][] = [[1, 'unter-1-min'], [5, '1-5-min'], [15, '5-15-min'], [30, '15-30-min'], [60, '30-60-min'], [Infinity, 'ueber-60-min']];
function dauerMessen() {
  let sichtbar = 0, seit = document.visibilityState === 'visible' ? performance.now() : -1, gesendet = false;
  const weiter = () => { if (seit >= 0) { sichtbar += performance.now() - seit; seit = -1; } };
  const melden = () => {
    weiter();
    if (gesendet) return;
    gesendet = true;
    const min = sichtbar / 60000;
    zaehle('dauer', STUFEN.find(([g]) => min < g)![1]);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') melden();
    else if (seit < 0) seit = performance.now();
  });
  window.addEventListener('pagehide', melden);
}
