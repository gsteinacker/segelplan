// Kleine Scherze am Rande (Annies Kiosk usw.). Jeder steht in einer eigenen Datei unter scherze/ und wird erst geladen, wenn das Boot in seine Nähe kommt:
// Ladezeit und Bildrate der übrigen Häfen bleiben unberührt. Geprüft wird nur jede Sekunde ein Abstand.
import type { Mooring } from './crew';

/** Was ein Scherz von der App sieht und tun darf */
export interface Buehne {
  mooring: Mooring;
  x: number; y: number; loa: number;
  /** über Grund (m/s) */
  fahrt: number;
  festeLeinen: number;
  /** Die Crew trinkt gerade */
  bier: boolean;
  crewSagt(wer: string, text: string): void;
  skipperSagt(text: string): void;
  /** Bier und Hot Dogs für alle, die Kamera schaut kurz hin */
  hotdogs(): void;
}
export interface Scherz {
  schritt(b: Buehne, dt: number): void;
  /** Kommando „Leinen los“: true, wenn der Scherz es gerade aufhält (und jemand gesagt hat, warum) */
  haeltFest?(b: Buehne): boolean;
}
interface Ort { hafen: string; ort: [number, number]; /** ab hier laden (m) */ nah: number; laden: () => Promise<{ neu: () => Scherz }> }

const ORTE: Ort[] = [
  { hafen: 'ochseninseln', ort: [-370, 220], nah: 250, laden: () => import('./scherze/kiosk') },
];

export class Scherze {
  private da: Scherz[] = []; private offen: Ort[] = []; private uhr = 0; private lauf = 0;
  /** neuer Hafen oder Neustart: Jeder Scherz darf wieder einmal */
  neu(hafen: string | undefined) { this.lauf++; this.da = []; this.uhr = 1; this.offen = ORTE.filter((o) => o.hafen === hafen); }
  schritt(buehne: () => Buehne, x: number, y: number, dt: number) {
    if (this.offen.length && (this.uhr += dt) >= 1) {
      this.uhr = 0;
      const lauf = this.lauf;
      this.offen = this.offen.filter((o) => {
        if (Math.hypot(x - o.ort[0], y - o.ort[1]) > o.nah) return true;
        // Schlägt das Laden fehl (kein Netz), fällt der Scherz eben aus
        o.laden().then((m) => { if (lauf === this.lauf) this.da.push(m.neu()); }, () => {});
        return false;
      });
    }
    if (this.da.length) { const b = buehne(); for (const s of this.da) s.schritt(b, dt); }
  }
  haeltFest(buehne: () => Buehne): boolean { return this.da.some((s) => s.haeltFest?.(buehne())); }
}
