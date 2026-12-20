/** Darstellungsstufen des Hafenkinos (ADR 0025). „einfach“ zeigt genau das Bild des Segelplans. */
export type Qualitaet = 'einfach' | 'normal' | 'hoch';

export const QUALITAETEN: [Qualitaet, string][] = [['einfach', 'Einfach'], ['normal', 'Normal'], ['hoch', 'Hoch']];

const SCHLUESSEL = 'hafen.qualitaet';

/** Gespeicherte Wahl, sonst aus dem Gerät abgeleitet: Touch → normal, Desktop mit großer Textur-Grenze → hoch */
export function startQualitaet(maxTextur: number): Qualitaet {
  const q = localStorage.getItem(SCHLUESSEL);
  if (q === 'einfach' || q === 'normal' || q === 'hoch') return q;
  if (matchMedia('(pointer: coarse)').matches) return 'normal';
  return maxTextur >= 16384 ? 'hoch' : 'normal';
}

export const merkeQualitaet = (q: Qualitaet) => localStorage.setItem(SCHLUESSEL, q);

/**
 * Bildrate als gleitender Mittelwert. Liegt sie 4 s am Stück unter 24 fps, meldet `zuLangsam` einmal; danach wartet sie auf `neu()`. Die ersten 3 s zählen nicht.
 */
export class Bildrate {
  private mittel = 60;
  private unter = 0;
  private aus = false;
  /** Anlaufzeit ohne Messung: Shader übersetzen und Texturen rechnen ruckelt kurz */
  private anlauf = 3;
  /** 30 fps reichen für Hafenmanöver. Höher darf die Grenze nicht liegen: Im Stromsparmodus gibt Safari auch einer leeren
   *  Seite nur 30 fps, eine einfachere Stufe ändert daran nichts. */
  readonly richtwert = 24;
  constructor(private zuLangsam: () => void) {}
  /** dt in Sekunden; im Hintergrund (Tab verdeckt, dt groß) nicht zählen */
  tick(dt: number) {
    if (this.aus || dt <= 0 || dt > 0.25 || document.hidden) return;
    if (this.anlauf > 0) { this.anlauf -= dt; return; }
    this.mittel += (1 / dt - this.mittel) * 0.05;
    this.unter = this.mittel < this.richtwert ? this.unter + dt : 0;
    if (this.unter > 4) { this.aus = true; this.zuLangsam(); }
  }
  /** nach einem Stufenwechsel neu messen */
  neu() { this.mittel = 60; this.unter = 0; this.aus = false; this.anlauf = 3; }
  get fps() { return this.mittel; }
}
