// Trainer: kurze Abfragen ohne Karte – Kennungen der Feuer dieses Reviers bei Nacht erkennen und Tonnen nach Karte 1
// benennen. Für zwischendurch und für kleine Bildschirme, auf denen die Kartenarbeit keinen Platz hat.
import { colAbbr, lightLabel, type ChartData, type Mark } from './chart';
import { lightSequence } from '../model/kennung';
import { describe } from './kennung';
import { zeichenBild, zeichenProben } from './int1';
import { el } from '../ui/controls';
import { zaehle } from '../ui/zaehler';

type Light = NonNullable<Mark['light']>;
type Modus = 'kennung' | 'zeichen';
interface Frage { bild: () => HTMLElement | SVGSVGElement; richtig: string; optionen: string[]; erklaerung: string; stopp?: () => void }

const GLOW: Record<string, string> = { W: '#fffbe8', R: '#ff3b2f', G: '#3dff7a', Y: '#ffd21f' };
/** Ablenker, falls das Revier zu wenige verschiedene Kennungen hat */
const ERSATZ = ['Fl.5s', 'Fl(2).10s', 'Oc.6s', 'Iso.4s', 'Q', 'VQ', 'LFl.10s', 'Fl(3).12s', 'Oc(2).8s', 'Mo(A).8s'];

const mische = <T>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export class Trainer {
  readonly root: HTMLElement;
  private modus: Modus = 'kennung';
  private feuer: { l: Light; label: string; name?: string }[];
  private buehne = el('div', { class: 'tr-buehne' });
  private optionen = el('div', { class: 'tr-optionen' });
  private ergebnis = el('div', { class: 'tr-ergebnis' });
  private stand = el('span', { class: 'tr-stand' });
  private weiter = el('button', { type: 'button', class: 'chip primary', hidden: '' }, 'Weiter →');
  private tabs: Record<Modus, HTMLButtonElement>;
  private frage: Frage | null = null;
  private zahl = { richtig: 0, gestellt: 0 };

  constructor(data: ChartData) {
    const seen = new Map<string, { l: Light; label: string; name?: string }>();
    for (const m of data.marks) if (m.light) { const label = lightLabel(m.light, false); if (!seen.has(label)) seen.set(label, { l: m.light, label, name: m.name }); }
    this.feuer = [...seen.values()];
    const close = el('button', { type: 'button', class: 'm-close', title: 'Schließen (Esc)' }, '×');
    close.addEventListener('click', () => this.hide());
    const tab = (m: Modus, text: string) => { const b = el('button', { type: 'button', class: 'chip' }, text); b.addEventListener('click', () => this.start(m)); return b; };
    this.tabs = { kennung: tab('kennung', '💡 Kennungen'), zeichen: tab('zeichen', '🛟 Tonnen') };
    this.weiter.addEventListener('click', () => this.naechste());
    this.root = el('div', { class: 'panel trainer', hidden: '', role: 'dialog', 'aria-label': 'Trainer' },
      el('div', { class: 'm-title' }, el('span', {}, 'Trainer'), close),
      el('div', { class: 'tr-tabs' }, this.tabs.kennung, this.tabs.zeichen, this.stand),
      this.buehne, this.optionen, this.ergebnis,
      el('div', { class: 'tr-aktion' }, this.weiter),
      el('p', { class: 'welcome-note' }, 'Kennungen aus der Übungskarte dieses Reviers, Zeichen nach Karte 1 (IALA Region A) – nicht zur Navigation.'));
    this.root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.hide(); } });
  }

  get isOpen() { return !this.root.hidden; }
  show(m: Modus = this.modus) { this.root.hidden = false; this.start(m); }
  hide() { this.root.hidden = true; this.frage?.stopp?.(); }

  private start(m: Modus) {
    this.modus = m; this.zahl = { richtig: 0, gestellt: 0 };
    for (const [k, b] of Object.entries(this.tabs)) b.classList.toggle('on', k === m);
    zaehle('trainer', m, true);
    this.naechste();
  }

  private naechste() {
    this.frage?.stopp?.();
    this.frage = this.modus === 'kennung' && this.feuer.length ? this.kennungFrage() : this.zeichenFrage();
    this.buehne.replaceChildren(this.frage.bild());
    this.ergebnis.replaceChildren();
    this.weiter.hidden = true;
    this.optionen.replaceChildren(...this.frage.optionen.map((o) => {
      const b = el('button', { type: 'button', class: 'chip tr-option' }, o);
      b.addEventListener('click', () => this.antwort(o, b));
      return b;
    }));
    this.zeigeStand();
  }

  private antwort(o: string, b: HTMLButtonElement) {
    const f = this.frage!, ok = o === f.richtig;
    this.zahl.gestellt++; if (ok) this.zahl.richtig++;
    for (const x of this.optionen.querySelectorAll<HTMLButtonElement>('button')) {
      x.disabled = true;
      if (x.textContent === f.richtig) x.classList.add('tr-ok');
    }
    if (!ok) b.classList.add('tr-falsch');
    this.ergebnis.replaceChildren(el('b', { class: ok ? 'tr-ok-text' : 'tr-falsch-text' }, ok ? 'Richtig. ' : `Nicht ganz – richtig ist ${f.richtig}. `), f.erklaerung);
    this.weiter.hidden = false; this.weiter.focus();
    this.zeigeStand();
  }

  private zeigeStand() { this.stand.textContent = this.zahl.gestellt ? `${this.zahl.richtig} von ${this.zahl.gestellt} richtig` : ''; }

  private kennungFrage(): Frage {
    const f = this.feuer[Math.floor(Math.random() * this.feuer.length)];
    const andere = mische([...new Set([...this.feuer.map((x) => x.label), ...ERSATZ])].filter((x) => x !== f.label));
    // Ablenker mit gleicher Farbe zuerst – sonst verrät die Farbe die Antwort
    const farbe = (t: string) => t.split('.').find((p) => /^[WRGY]+$/.test(p)) ?? '';
    andere.sort((a, b) => Number(farbe(b) === farbe(f.label)) - Number(farbe(a) === farbe(f.label)));
    const canvas = el('canvas', { class: 'tr-nacht', width: '640', height: '260' });
    const seq = lightSequence(f.l), per = seq.reduce((a, b) => a + b, 0);
    const col = GLOW[(f.l.colour ?? 'white').split(';').map(colAbbr).filter(Boolean)[0] ?? 'W'] ?? GLOW.W;
    const t0 = performance.now();
    let raf = 0;
    const lit = (t: number) => { if (!seq.length) return true; let x = t % per; for (let i = 0; i < seq.length; i++) { if (x < seq[i]) return i % 2 === 0; x -= seq[i]; } return false; };
    const draw = () => {
      const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height, x = W / 2, y = H * 0.45;
      g.fillStyle = '#04070b'; g.fillRect(0, 0, W, H);
      const sea = g.createLinearGradient(0, H * 0.6, 0, H); sea.addColorStop(0, '#0b1420'); sea.addColorStop(1, '#04070b');
      g.fillStyle = sea; g.fillRect(0, H * 0.6, W, H * 0.4);
      if (lit((performance.now() - t0) / 1000)) {
        const halo = g.createRadialGradient(x, y, 0, x, y, 60);
        halo.addColorStop(0, col); halo.addColorStop(0.12, col); halo.addColorStop(0.35, col + '55'); halo.addColorStop(1, 'transparent');
        g.fillStyle = halo; g.beginPath(); g.arc(x, y, 60, 0, 7); g.fill();
        g.fillStyle = col + '33'; g.fillRect(x - 3, H * 0.62, 6, H * 0.25);
      }
      raf = requestAnimationFrame(draw);
    };
    return {
      bild: () => { draw(); return el('div', {}, canvas, el('div', { class: 'tr-frage' }, 'Welche Kennung zeigt dieses Feuer? Zähl mit – am besten eine ganze Wiederkehr.')); },
      richtig: f.label,
      optionen: mische([f.label, ...andere.slice(0, 3)]),
      erklaerung: `${describe(f.l)}${f.name ? ` In der Karte: ${f.name}.` : ''}`,
      stopp: () => cancelAnimationFrame(raf),
    };
  }

  private zeichenFrage(): Frage {
    const alle = zeichenProben(), z = alle[Math.floor(Math.random() * alle.length)];
    const andere = mische(alle.filter((x) => x.key !== z.key)).slice(0, 3).map((x) => x.title);
    return {
      bild: () => el('div', { class: 'tr-zeichen' }, zeichenBild(z.sample, 120), el('div', { class: 'tr-frage' }, 'Was ist das für ein Zeichen?')),
      richtig: z.title,
      optionen: mische([z.title, ...andere]),
      erklaerung: z.text,
    };
  }
}
