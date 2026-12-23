/** Darstellungsstufen des Hafenkinos (ADR 0025). „einfach“ zeigt genau das Bild des Segelplans. */
export type Qualitaet = 'einfach' | 'normal' | 'hoch';

export const QUALITAETEN: [Qualitaet, string][] = [['einfach', 'Einfach'], ['normal', 'Normal'], ['hoch', 'Hoch']];

const SCHLUESSEL = 'hafen.qualitaet', AUTO = 'hafen.qualitaet.auto', AUTO_TAGE = 14;
const istStufe = (q: unknown): q is Qualitaet => q === 'einfach' || q === 'normal' || q === 'hoch';

export interface Geraet { touch: boolean; maxTextur: number; /** Name der Grafikeinheit, wie der Browser ihn nennt */ grafik: string; /** logische Prozessorkerne, 0 = unbekannt */ kerne: number }

/**
 * Stufe, mit der ein Gerät anfängt. Die Texturgrenze allein sagt nichts über das Tempo: Auch zehn Jahre alte Grafik im Prozessor
 * meldet 16384. Darum zählt der Name mit (Modell: grobe Einteilung nach Bauart, nicht je Gerät gemessen).
 */
export function stufeFuer(g: Geraet): Qualitaet {
  // ohne Grafikkarte: Der Prozessor rechnet jedes Bild selbst
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(g.grafik)) return 'einfach';
  // Intel „HD Graphics“ bis etwa 2017 und GMA; die späteren heißen UHD, Iris oder Arc
  if (/intel/i.test(g.grafik) && /\bHD Graphics|GMA/i.test(g.grafik) && !/UHD/i.test(g.grafik)) return 'einfach';
  if (g.touch || g.maxTextur < 16384 || (g.kerne > 0 && g.kerne <= 4)) return 'normal';
  // Grafik im Prozessor und kleine Notebook-Karten
  if (/intel/i.test(g.grafik) && !/\barc\b/i.test(g.grafik)) return 'normal';
  if (/radeon(\(tm\))? (r\d |hd |vega \d+ )?(mobile )?graphics|adreno|mali|geforce (mx|gt )/i.test(g.grafik)) return 'normal';
  return 'hoch';
}

export function geraet(gl: WebGLRenderingContext | WebGL2RenderingContext, maxTextur: number): Geraet {
  // Firefox nennt den Namen direkt, die anderen nur über die Erweiterung
  const e = /firefox/i.test(navigator.userAgent) ? null : gl.getExtension('WEBGL_debug_renderer_info');
  return { touch: matchMedia('(pointer: coarse)').matches, maxTextur, grafik: String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''), kerne: navigator.hardwareConcurrency || 0 };
}

/** Gespeicherte Wahl; sonst die Stufe, auf die das Bild hier zuletzt von selbst gesunken ist; sonst nach dem Gerät */
export function startQualitaet(g: Geraet): Qualitaet {
  const q = localStorage.getItem(SCHLUESSEL);
  if (istStufe(q)) return q;
  const [a, bis] = (localStorage.getItem(AUTO) ?? '').split(' ');
  return istStufe(a) && Date.now() < Number(bis) ? a : stufeFuer(g);
}

export function merkeQualitaet(q: Qualitaet) { localStorage.setItem(SCHLUESSEL, q); localStorage.removeItem(AUTO); }

/** Von selbst gesunken: zwei Wochen lang gleich so beginnen, damit nicht jeder Start erst ruckelt. Eine eigene Wahl geht vor. */
export const merkeGesunken = (q: Qualitaet) => localStorage.setItem(AUTO, `${q} ${Date.now() + AUTO_TAGE * 86_400_000}`);

/**
 * Bildrate, sekundenweise als Bilder je Zeit gezählt (ein Mittel über 1/dt sähe Ruckler nicht: 10 ms und 60 ms im Wechsel gäben
 * 58 statt 29 Bilder/s). Liegt sie 4 s am Stück unter 24 fps, meldet `zuLangsam` einmal, unter 12 fps schon nach 2 s mit `stark`;
 * danach wartet sie auf `neu()`. Die ersten 3 s zählen nicht.
 */
export class Bildrate {
  private bilder = 0;
  private zeit = 0;
  private langsam = 0;
  private stockt = 0;
  private aus = false;
  /** Anlaufzeit ohne Messung: Shader übersetzen und Texturen rechnen ruckelt kurz */
  private anlauf = 3;
  /** 30 fps reichen für Hafenmanöver. Höher darf die Grenze nicht liegen: Im Stromsparmodus gibt Safari auch einer leeren
   *  Seite nur 30 fps, eine einfachere Stufe ändert daran nichts. */
  readonly richtwert = 24;
  constructor(private zuLangsam: (stark: boolean) => void) {}
  /** dt in Sekunden; im Hintergrund (Tab verdeckt, dt sehr groß) nicht zählen. Sehr langsame Rechner brauchen 0,3 bis 1 s je Bild. */
  tick(dt: number) {
    if (this.aus || dt <= 0 || dt > 1.5 || document.hidden) return;
    if (this.anlauf > 0) { this.anlauf -= dt; return; }
    this.bilder++; this.zeit += dt;
    if (this.zeit < 1) return;
    const fps = this.bilder / this.zeit;
    this.langsam = fps < this.richtwert ? this.langsam + this.zeit : 0;
    this.stockt = fps < 12 ? this.stockt + this.zeit : 0;
    this.bilder = this.zeit = 0;
    if (this.stockt >= 2 || this.langsam >= 4) { this.aus = true; this.zuLangsam(this.stockt >= 2); }
  }
  /** nach einem Stufenwechsel neu messen */
  neu() { this.bilder = this.zeit = this.langsam = this.stockt = 0; this.aus = false; this.anlauf = 3; }
}
