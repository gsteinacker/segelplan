// Kleine Scherze am Rande (Annies Kiosk usw.). Jeder steht in einer eigenen Datei unter scherze/ und wird erst geladen, wenn das Boot in seine Nähe kommt:
// Ladezeit und Bildrate der übrigen Häfen bleiben unberührt. Geprüft wird nur jede Sekunde ein Abstand.
import type { Scene } from 'three';
import type { Mooring } from './crew';

/** Was ein Scherz von der App sieht und tun darf */
export interface Buehne {
  mooring: Mooring;
  x: number; y: number; loa: number;
  /** über Grund (m/s) */
  fahrt: number;
  festeLeinen: number;
  /** Fahrt nach Osten (m/s) */
  vx: number;
  /** Der Anker ist belegt */
  ankert: boolean;
  windKn: number;
  /** Richtung, in die der Wind weht, als Drehung um die Hochachse im Bild */
  windNach: number;
  nacht: boolean;
  schiff: { name: string; hafen: string; laenge: number; tonnen: number; motor: boolean };
  /** hier eigene Modelle hineinhängen und in `ende` wieder abräumen */
  szene: Scene;
  /** Die Crew trinkt gerade */
  bier: boolean;
  crewSagt(wer: string, text: string): void;
  /** mit Bild (Adresse): eine Erinnerung */
  skipperSagt(text: string, bild?: string): void;
  /** Töne nacheinander: Höhe (Hz) und Länge (s), nach `warte` Sekunden */
  melodie(noten: [number, number][], warte: number): void;
  /** Die Kamera schaut so lange (s) zu einem Ort an Land; jede Kamerabewegung bricht ab */
  schau(x: number, y: number, dauer: number): void;
  /** Bier und Hot Dogs für alle, die Kamera schaut kurz hin */
  hotdogs(): void;
}
export interface Scherz {
  schritt(b: Buehne, dt: number): void;
  /** Kommando „Leinen los“: true, wenn der Scherz es gerade aufhält (und jemand gesagt hat, warum) */
  haeltFest?(b: Buehne): boolean;
  /** Neustart oder anderer Hafen: Modelle abräumen */
  ende?(): void;
}
interface Ort { hafen: string; ort: [number, number]; /** ab hier laden (m) */ nah: number; laden: () => Promise<{ neu: () => Scherz }> }

const kneipe = (wo: 'foxandhounds' | 'marina' | 'lyoe' | 'femoe') => () => import('./scherze/kneipen').then((m) => ({ neu: () => m.neu(wo) }));
const ORTE: Ort[] = [
  { hafen: 'ochseninseln', ort: [-370, 220], nah: 250, laden: () => import('./scherze/kiosk') },
  { hafen: 'ochseninseln', ort: [284, 70], nah: 400, laden: () => import('./scherze/okseoe') },
  { hafen: 'soenderborg-stadt', ort: [0, 0], nah: 2000, laden: kneipe('foxandhounds') },
  { hafen: 'soenderborg', ort: [0, 0], nah: 2000, laden: kneipe('marina') },
  { hafen: 'lyoe', ort: [0, 0], nah: 2000, laden: kneipe('lyoe') },
  { hafen: 'femoe', ort: [0, 0], nah: 2000, laden: kneipe('femoe') },
  { hafen: 'wedel', ort: [1488, -439], nah: 1000, laden: () => import('./scherze/willkommhoeft') },
];

export class Scherze {
  private da: Scherz[] = []; private offen: Ort[] = []; private uhr = 0; private lauf = 0;
  /** neuer Hafen oder Neustart: Jeder Scherz darf wieder einmal */
  neu(hafen: string | undefined) { this.lauf++; for (const s of this.da) s.ende?.(); this.da = []; this.uhr = 1; this.offen = ORTE.filter((o) => o.hafen === hafen); }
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
