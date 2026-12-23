// Manöver-Rückblick: die eigene Fahrt von oben, mit Bootsumrissen alle paar Sekunden, Marken für Berührungen und Leinen und einer Zeitleiste
// mit Fahrt, Maschine und Ruder. Den Hafen zeichnet dieselbe Skizze wie der Hafenplan. Nur Anzeige, ändert nichts am Spiel.
import { drehzahl } from '../model/drehzahl';
import type { BoatPreset } from '../model/types';
import { el } from '../ui/controls';
import type { Aufzeichnung, MarkenArt, Probe } from './aufzeichnung';
import { boatPoly, type Harbor } from './harbor';
import { hafenplan } from './hafenplan';

const FARBE: Record<MarkenArt, string> = { stoss: '#d22a1e', grund: '#d22a1e', schraube: '#d22a1e', leine: '#1d4f86', ziel: '#1f8a3a' };
const KURVEN = { fahrt: '#4cc9f0', gas: '#ffd23f', ruder: '#ff8fa3' };
const zeit = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const komma = (v: number, n = 1) => v.toFixed(n).replace('.', ',');

export interface Rueckblick { root: HTMLElement; readonly offen: boolean; oeffne(h: Harbor, b: BoatPreset, tiefgang: number): void; schliesse(): void }

export function rueckblick(a: Aufzeichnung, onToggle: (offen: boolean) => void): Rueckblick {
  let boot: BoatPreset | null = null, t = 0, laeuft = false, letzte = 0;
  const kurven = el('canvas', { class: 'rb-kurven', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const leiste = el('input', { type: 'range', min: '0', max: '1000', step: '1', 'aria-label': 'Zeitpunkt' }) as HTMLInputElement;
  const abspielen = el('button', { type: 'button', class: 'ghost rb-spiel' }, '▶');
  const werte = el('div', { class: 'rb-werte' }), marken = el('div', { class: 'rb-marken' });
  const unten = el('div', { class: 'rb-unten' }, werte, kurven, el('div', { class: 'rb-zeile' }, abspielen, leiste), marken);

  const plan = hafenplan((an) => { if (!an) stopp(); onToggle(an); }, {
    id: 'rueckblick', zeichen: '⏱', titel: 'Rückblick', taste: '6', unten, maxHoehe: 0.46,
    ausschnitt: () => {
      const p = a.proben, L = (boot?.hull.loa ?? 10) * 1.2;
      const b = { x0: Math.min(...p.map((q) => q.x)) - L, x1: Math.max(...p.map((q) => q.x)) + L, y0: Math.min(...p.map((q) => q.y)) - L, y1: Math.max(...p.map((q) => q.y)) + L };
      // nicht schmaler als 4:3 bis 3:4, sonst wird das Bild ein Streifen
      const w = b.x1 - b.x0, h = b.y1 - b.y0, fw = Math.max(0, h * 0.9 - w) / 2, fh = Math.max(0, w * 0.6 - h) / 2;
      return { x0: b.x0 - fw, x1: b.x1 + fw, y0: b.y0 - fh, y1: b.y1 + fh };
    },
    male: (c, px, py) => {
      if (!boot) return;
      const umriss = (q: Probe) => { c.beginPath(); boatPoly(boot!, q.x, q.y, q.psi).forEach(([x, y], i) => (i ? c.lineTo(px(x), py(y)) : c.moveTo(px(x), py(y)))); c.closePath(); };
      c.lineJoin = 'round';
      c.beginPath(); a.proben.forEach((q, i) => (i ? c.lineTo(px(q.x), py(q.y)) : c.moveTo(px(q.x), py(q.y)))); c.strokeStyle = 'rgba(255,59,92,.55)'; c.lineWidth = 1.5; c.stroke();
      // Umrisse alle 5 s, auf langen Fahrten seltener, und nur, wo sich das Boot bewegt oder gedreht hat
      const takt = Math.max(5, (a.bis - a.von) / 40); let l: Probe | null = null;
      for (let s = a.von; s <= a.bis; s += takt) {
        const q = a.bei(s)!;
        if (l && Math.hypot(q.x - l.x, q.y - l.y) < boot.hull.loa * 0.12 && Math.abs(q.psi - l.psi) < 0.08) continue;
        umriss(q); c.fillStyle = 'rgba(255,59,92,.1)'; c.fill(); c.strokeStyle = 'rgba(160,30,60,.55)'; c.lineWidth = 0.8; c.stroke(); l = q;
      }
      for (const m of a.marken) { c.beginPath(); c.arc(px(m.x), py(m.y), m.schlimm ? 5 : 3.5, 0, 7); c.fillStyle = FARBE[m.art]; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke(); }
      const jetzt = a.bei(t); if (!jetzt) return;
      umriss(jetzt); c.fillStyle = '#ff3b5c'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.stroke();
    },
  });

  function male() {
    plan.male();
    const q = a.bei(t); if (!q || !boot) return;
    const g = Math.abs(q.gas) < 0.04 ? 'Neutral' : `${q.gas > 0 ? 'voraus' : 'zurück'} ${drehzahl(boot, q.gas)} U/min`, r = Math.abs(q.ruder) < 1 ? 'mittschiffs' : `${Math.round(Math.abs(q.ruder))}° ${q.ruder > 0 ? 'Bb' : 'Stb'}`;
    const wert = (n: string, v: string, f?: string) => el('span', {}, el('i', f ? { style: `color:${f}` } : {}, n), ` ${v}`);
    werte.replaceChildren(wert('Zeit', zeit(q.t)), wert('Fahrt', `${komma(q.fahrt)} kn`, KURVEN.fahrt), wert('Maschine', g, KURVEN.gas), wert('Ruder', r, KURVEN.ruder));
    leiste.value = String(Math.round(((t - a.von) / Math.max(0.1, a.bis - a.von)) * 1000)); leiste.style.setProperty('--p', `${Number(leiste.value) / 10}%`);
    leiste.setAttribute('aria-valuetext', zeit(t));
    zeichneKurven();
  }

  function zeichneKurven() {
    const w = kurven.clientWidth || 300, h = 54, dpr = Math.min(2, devicePixelRatio || 1), c = kurven.getContext('2d')!;
    kurven.width = w * dpr; kurven.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = (s: number) => ((s - a.von) / Math.max(0.1, a.bis - a.von)) * w, mitte = h / 2, vmax = Math.max(2, ...a.proben.map((p) => Math.abs(p.fahrt)));
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(0, mitte); c.lineTo(w, mitte); c.stroke();
    const kurve = (f: (p: Probe) => number, farbe: string) => { c.beginPath(); a.proben.forEach((p, i) => { const y = mitte - Math.max(-1, Math.min(1, f(p))) * (mitte - 3); if (i) c.lineTo(X(p.t), y); else c.moveTo(X(p.t), y); }); c.strokeStyle = farbe; c.lineWidth = 1.5; c.stroke(); };
    kurve((p) => p.ruder / 35, KURVEN.ruder); kurve((p) => p.gas, KURVEN.gas); kurve((p) => p.fahrt / vmax, KURVEN.fahrt);
    for (const m of a.marken) { c.fillStyle = m.schlimm ? '#ff5a5a' : '#8fc7ff'; c.fillRect(X(m.t) - 1, 0, 2, m.schlimm ? h : 9); }
    c.fillStyle = '#fff'; c.fillRect(X(t) - 0.75, 0, 1.5, h);
  }

  function setze(neu: number) { t = Math.max(a.von, Math.min(a.bis, neu)); male(); }
  function stopp() { laeuft = false; abspielen.textContent = '▶'; abspielen.title = abspielen.ariaLabel = 'Abspielen, achtmal so schnell'; }
  const lauf = (jetzt: number) => {
    if (!laeuft) return;
    setze(t + Math.min(0.1, (jetzt - letzte) / 1000) * 8); letzte = jetzt;
    if (t >= a.bis) stopp(); else requestAnimationFrame(lauf);
  };
  abspielen.addEventListener('click', () => {
    if (laeuft) { stopp(); return; }
    if (t >= a.bis - 0.1) t = a.von;
    laeuft = true; letzte = performance.now(); abspielen.textContent = '⏸'; abspielen.title = abspielen.ariaLabel = 'Anhalten'; requestAnimationFrame(lauf);
  });
  leiste.addEventListener('input', () => { stopp(); setze(a.von + (Number(leiste.value) / 1000) * (a.bis - a.von)); });
  // Zeitleiste behält die Pfeiltasten, das Spiel steht solange
  root().addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== '6') e.stopPropagation(); });
  window.addEventListener('resize', () => { if (plan.offen) male(); });
  function root() { return plan.root; }

  return {
    root: plan.root,
    get offen() { return plan.offen; },
    oeffne(h, b, tiefgang) {
      if (a.proben.length < 2) return;
      boot = b; stopp(); t = a.bis;
      plan.setHafen(h, tiefgang); plan.umschalten(true);
      marken.replaceChildren(...a.marken.map((m) => {
        const k = el('button', { type: 'button', class: `ghost${m.schlimm ? ' schlimm' : ''}` }, `${zeit(m.t)} ${m.text}`);
        // kurz davor beginnen: Man will sehen, wie es dazu kam
        k.addEventListener('click', () => { stopp(); setze(m.t); });
        return k;
      }));
      male();
    },
    schliesse() { if (plan.offen) plan.umschalten(false); },
  };
}
