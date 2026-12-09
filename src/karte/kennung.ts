// Kennung „abspielen“: ein Feuer bei Nacht – nur das Licht vor schwarzem Hintergrund, im Takt seiner Kennung.
// Dazu der Takt als Balken mit laufender Zeitmarke und die Erklärung aus Karte 1.
import { colAbbr, lightLabel, type Mark } from './chart';
import { el } from '../ui/controls';

type Light = NonNullable<Mark['light']>;

/** Licht/Dunkel-Folge (Sekunden, beginnt mit Licht) für eine Wiederkehr; leer = Festfeuer */
export function lightSequence(l: Light): number[] {
  const ch = (l.char ?? 'F').toUpperCase(), n = Math.max(1, parseInt(String(l.group ?? '1'), 10) || 1);
  const P = l.period ?? 0;
  const fill = (seq: number[], period: number) => {
    const used = seq.reduce((a, b) => a + b, 0);
    if (seq.length % 2 === 1) seq.push(0);
    seq[seq.length - 1] += Math.max(0.3, period - used);
    return seq;
  };
  if (ch === 'F') return [];
  if (ch.startsWith('Q+LFL') || ch.startsWith('VQ+LFL')) {
    const on = ch.startsWith('VQ') ? 0.2 : 0.4, off = ch.startsWith('VQ') ? 0.3 : 0.6, seq: number[] = [];
    for (let i = 0; i < n; i++) seq.push(on, off);
    seq.push(2);
    return fill(seq, P || 15);
  }
  if (ch === 'Q' || ch === 'VQ') {
    const on = ch === 'VQ' ? 0.2 : 0.4, off = ch === 'VQ' ? 0.3 : 0.6;
    if (!l.group) return [on, off];   // ununterbrochen
    const seq: number[] = []; for (let i = 0; i < n; i++) seq.push(on, off);
    return fill(seq, P || (ch === 'VQ' ? 5 : 10));
  }
  if (ch === 'ISO') { const h = (P || 4) / 2; return [h, h]; }
  if (ch === 'LFL') return fill([2], P || 10);
  if (ch === 'FL') {
    const per = P || (n > 1 ? 4 + 1.5 * n : 5), fl = per <= 2 ? 0.3 : 0.5, gap = Math.min(1, (per - n * fl) / (n + 2));
    const seq: number[] = []; for (let i = 0; i < n; i++) { seq.push(fl); if (i < n - 1) seq.push(gap); }
    return fill(seq, per);
  }
  if (ch === 'OC') {
    // Dunkelpausen kürzer als das Licht: erst Licht, dann n Pausen mit kurzem Licht dazwischen
    const per = P || 5, ec = Math.min(1, per / (2 * n + 2)), seq = [Math.max(ec, per - (2 * n - 1) * ec)];
    for (let i = 0; i < n; i++) { seq.push(ec); if (i < n - 1) seq.push(ec); }
    return seq;
  }
  if (ch.startsWith('MO')) {
    const letter = (String(l.group ?? 'A').match(/[A-Z]/i)?.[0] ?? 'A').toUpperCase();
    const MORSE: Record<string, string> = { A: '.-', U: '..-', D: '-..', K: '-.-', N: '-.', R: '.-.', T: '-', O: '---' };
    const seq: number[] = [];
    for (const c of MORSE[letter] ?? '.-') seq.push(c === '.' ? 0.5 : 1.5, 0.5);
    seq.pop();
    return fill(seq, P || 8);
  }
  return fill([0.5], P || 5);
}

/** Zeile in Karte 1, die diese Kennung erklärt */
export function charKey(l: Light): string {
  const ch = l.char ?? 'F', g = parseInt(String(l.group ?? ''), 10);
  if (/LFl/.test(ch) && /Q/.test(ch)) return 'Q(6)+LFl';
  if (ch === 'Fl' && g >= 3) return 'Fl(3)';
  if (ch === 'Fl' && g === 2) return 'Fl(2)';
  if (ch === 'Oc' && g >= 2) return 'Oc(2)';
  if (ch.startsWith('Mo')) return 'Mo(A)';
  return ch;
}

const GLOW: Record<string, string> = { W: '#fffbe8', R: '#ff3b2f', G: '#3dff7a', Y: '#ffd21f' };

/** Kleiner Nachtfilm für eine Kennung; immer nur einer läuft */
export class KennungPlayer {
  readonly root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private title = el('div', { class: 'kp-title' });
  private colours = el('div', { class: 'kp-cols' });
  private info = el('div', { class: 'kp-info' });
  private seq: number[] = [];
  private colour = 'W';
  private t0 = 0;
  private raf = 0;
  onExplain: ((key: string) => void) | null = null;
  private key = '';

  constructor() {
    this.canvas = el('canvas', { class: 'kp-canvas', width: '640', height: '220' });
    const close = el('button', { type: 'button', class: 'm-close', title: 'Schließen (Esc)' }, '×');
    close.addEventListener('click', () => this.close());
    const explain = el('button', { type: 'button', class: 'chip' }, 'In Karte 1 erklärt →');
    explain.addEventListener('click', () => this.onExplain?.(this.key));
    const again = el('button', { type: 'button', class: 'chip' }, '↺ von vorn');
    again.addEventListener('click', () => { this.t0 = performance.now(); });
    this.root = el('div', { class: 'panel kp', hidden: '' },
      el('div', { class: 'kp-head' }, this.title, close),
      this.canvas, this.colours, this.info,
      el('div', { class: 'kp-actions' }, again, explain));
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.close(); } });
  }

  get isOpen() { return !this.root.hidden; }

  /** Feuer abspielen; label: was an der Karte steht, text: Erklärung */
  play(l: Light, label: string, text: string) {
    this.seq = lightSequence(l);
    this.key = charKey(l);
    const cols = [...new Set((l.colour ?? 'white').split(';').map(colAbbr).filter(Boolean))];
    this.colour = cols[0] ?? 'W';
    this.title.replaceChildren(el('b', {}, label || lightLabel(l)), el('span', {}, ' – so sieht es nachts aus'));
    this.colours.replaceChildren(...(cols.length > 1 ? [el('span', {}, 'Sektor: '), ...cols.map((c) => {
      const b = el('button', { type: 'button', class: `chip${c === this.colour ? ' on' : ''}` }, c);
      b.addEventListener('click', () => { this.colour = c; this.colours.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); });
      return b;
    })] : []));
    this.info.textContent = text;
    this.root.hidden = false;
    this.t0 = performance.now();
    cancelAnimationFrame(this.raf);
    const tick = () => { this.draw(); this.raf = requestAnimationFrame(tick); };
    tick();
  }
  close() { this.root.hidden = true; cancelAnimationFrame(this.raf); }

  /** leuchtet das Feuer zur Zeit t (s)? */
  private litAt(t: number) {
    if (!this.seq.length) return true;
    const per = this.seq.reduce((a, b) => a + b, 0);
    let x = t % per;
    for (let i = 0; i < this.seq.length; i++) { if (x < this.seq[i]) return i % 2 === 0; x -= this.seq[i]; }
    return false;
  }

  private draw() {
    const c = this.canvas, g = c.getContext('2d')!, W = c.width, H = c.height;
    const t = (performance.now() - this.t0) / 1000, per = this.seq.reduce((a, b) => a + b, 0) || 10;
    // Nacht: fast schwarz, eine Ahnung von Kimm
    g.fillStyle = '#04070b'; g.fillRect(0, 0, W, H);
    const sea = g.createLinearGradient(0, H * 0.55, 0, H * 0.72); sea.addColorStop(0, '#0b1420'); sea.addColorStop(1, '#04070b');
    g.fillStyle = sea; g.fillRect(0, H * 0.55, W, H * 0.2);
    // das Feuer: weich ein- und ausblendend (Glühlampe/LED wirkt nicht ganz hart)
    const on = this.litAt(t), x = W / 2, y = H * 0.42;
    if (on) {
      const col = GLOW[this.colour] ?? GLOW.W;
      const halo = g.createRadialGradient(x, y, 0, x, y, 46);
      halo.addColorStop(0, col); halo.addColorStop(0.12, col); halo.addColorStop(0.35, col + '55'); halo.addColorStop(1, 'transparent');
      g.fillStyle = halo; g.beginPath(); g.arc(x, y, 46, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
      // Spiegelung auf dem Wasser
      g.fillStyle = col + '33'; g.fillRect(x - 2, H * 0.57, 4, H * 0.14);
    }
    // Takt als Balken mit Zeitmarke (eine Wiederkehr)
    const bx = 30, bw = W - 60, by = H - 34;
    g.fillStyle = '#2b2b2b'; g.fillRect(bx, by + 6, bw, 6);
    let s = 0;
    if (!this.seq.length) { g.fillStyle = '#f2c200'; g.fillRect(bx, by, bw, 18); }
    else this.seq.forEach((d, i) => { if (i % 2 === 0) { g.fillStyle = '#f2c200'; g.fillRect(bx + (s / per) * bw, by, Math.max(2, (d / per) * bw), 18); } s += d; });
    const mx = bx + ((t % per) / per) * bw;
    g.fillStyle = '#ff5a4a'; g.fillRect(mx - 1, by - 6, 2, 30);
    g.fillStyle = '#9fb3c8'; g.font = '13px Inter, system-ui, sans-serif'; g.textAlign = 'left';
    g.fillText(`${(t % per).toFixed(1).replace('.', ',')} s`, bx, by - 10);
    g.textAlign = 'right'; g.fillText(this.seq.length ? `Wiederkehr ${per.toFixed(1).replace('.', ',').replace(',0', '')} s` : 'Festfeuer', bx + bw, by - 10);
  }
}

/** Kennung in Worten, für genau dieses Feuer */
export function describe(l: Light): string {
  const ch = l.char ?? 'F', n = parseInt(String(l.group ?? ''), 10), P = l.period;
  const NUM = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
  const zahl = (k: number) => NUM[k] ?? String(k);
  const per = P ? `; alle ${String(P).replace('.', ',')} s wiederholt` : '';
  const cols = (l.colour ?? 'white').split(';');
  const farbe = cols.length > 1 ? ' Mehrere Farben: ein Sektorenfeuer – welche Farbe man sieht, hängt von der Richtung ab.' : '';
  let s: string;
  if (/LFl/.test(ch) && /Q/.test(ch)) s = `Funkelgruppe + langer Blitz: ${zahl(n || 6)} schnelle Blitze, dann ein langer Blitz${per}. So blinkt ein Kardinalzeichen Süd.`;
  else if (ch === 'F') s = 'Festfeuer: leuchtet ununterbrochen.';
  else if (ch === 'Oc') s = n > 1 ? `Unterbrochen, Gruppe von ${n}: langes Licht, dann ${zahl(n)} kurze Dunkelpausen${per}.` : `Unterbrochen: langes Licht mit kurzer Dunkelpause${per}.`;
  else if (ch === 'Iso') s = `Gleichtakt: Licht und Dunkel gleich lang${per}.`;
  else if (ch === 'LFl') s = `Langer Blitz: ein Blitz von mindestens 2 s${per}.`;
  else if (ch === 'Fl') s = n > 1 ? `Gruppenblitz: ${zahl(n)} Blitze, dann Pause${per}.` : `Blitz: kurzer Blitz, lange Pause${per}.`;
  else if (ch === 'Q') s = n > 1 ? `Funkel, Gruppe von ${n}${per}.` : 'Funkel: etwa 60 Blitze je Minute, ununterbrochen.';
  else if (ch === 'VQ') s = n > 1 ? `Schnelles Funkel, Gruppe von ${n}${per}.` : 'Schnelles Funkel: etwa 120 Blitze je Minute.';
  else if (ch.startsWith('Mo')) s = `Morsefeuer: ein Buchstabe im Morsealphabet${per}.`;
  else s = ch;
  return s + farbe;
}
