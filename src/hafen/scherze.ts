// Kleine Scherze am Rande (Annies Kiosk usw.). Jeder steht in einer eigenen Datei unter scherze/ und wird erst geladen, wenn das Boot in seine Nähe kommt:
// Ladezeit und Bildrate der übrigen Häfen bleiben unberührt. Geprüft wird nur jede Sekunde ein Abstand.
import type { Object3D, Scene } from 'three';
import type { Mooring } from './crew';
import { warSchon } from './scherze/satt';
import { bude, zumBier, type Speise } from './scherze/speisen';

/** Was ein Scherz von der App sieht und tun darf */
export interface Buehne {
  mooring: Mooring;
  /** Kurs mathematisch (rad), Wind aus (°), Wasserspiegel im Bild (m) */
  psi: number; windAus: number; wasser: number; breite: number;
  /** Die Crew isst gerade */
  isst: boolean;
  /** Eigenes Boot im Bild: x voraus, y hoch; Deckshöhe an der Stelle x */
  boot: Object3D; deck(x: number): number;
  /** freies Wasser an der Stelle; ringsum im Umkreis r */
  frei(x: number, y: number): boolean; ganzFrei(r: number): boolean;
  /** Stelle neben dem Boot (voraus, nach Steuerbord), auf die andere Seite gespiegelt, wenn dort kein Wasser ist */
  freieSeite(p: [number, number]): [number, number];
  /** Höhe von Land oder Steg; ein Platz an Land in dieser Entfernung vom Boot */
  land(x: number, y: number): number; uferplatz(von: number, bis: number): [number, number] | null;
  /** Jemand aus der Crew sagt etwas (allein an Bord: der Skipper) */
  crew(text: string): void;
  /** Der Imbiss ist weg; gibt zurück, wem er gehörte */
  klau(): string | null;
  /** Rauschen (Hz, s, Lautstärke): Platschen, Schnaufen, Feuer. Töne nur, wenn sie echt klingen */
  rausch(hz: number, dauer: number, laut: number): void;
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
  /** Die Kamera schaut so lange (s) zu einem Ort an Land; jede Kamerabewegung bricht ab */
  schau(x: number, y: number, dauer: number, hoch?: number, /** so nah (m) heran statt am eigenen Boot vorbei */ abstand?: number): void;
  /** Was derjenige trägt, der vom Einkauf zurückkommt, und was es danach zum Bier gibt */
  traegt(speise: Pick<Speise, 'form' | 'becher' | 'plop'>): void;
  /** Die Kamera schaut so lange (s) von der Wasserseite aus der Nähe aufs eigene Boot */
  nahe(dauer: number): void;
  /** Bier und Hot Dogs (oder Fischbrötchen) für alle, die Kamera schaut kurz hin */
  hotdogs(): void;
}
export interface Scherz {
  schritt(b: Buehne, dt: number): void;
  /** Kommando „Leinen los“: true, wenn der Scherz es gerade aufhält (und jemand gesagt hat, warum) */
  haeltFest?(b: Buehne): boolean;
  /** Neustart oder anderer Hafen: Modelle abräumen */
  ende?(): void;
}
interface Ort { /** für die Vorführung über die Adresse: ?scherz=id */ id: string; hafen: string; ort: [number, number]; /** ab hier laden (m) */ nah: number; /** und erst dann laden */ wenn?: (b: Buehne) => boolean; laden: () => Promise<{ neu: () => Scherz }> }

const kneipe = (wo: 'foxandhounds' | 'marina' | 'lyoe' | 'femoe') => () => import('./scherze/kneipen').then((m) => ({ neu: () => m.neu(wo) }));
const sprich = (wo: string) => () => import('./scherze/worte').then((m) => ({ neu: () => m.gespraech(wo) }));
const szene = (wo: 'euphemia' | 'schiffsjungen' | 'noten' | 'vrouwtje' | 'walkiefer' | 'boerteboot' | 'huhn') => () => import('./scherze/szenen').then((m) => ({ neu: () => m[wo]() }));
const tier = (wo: 'gans' | 'drachen' | 'robbe' | 'delfine' | 'schweinswale' | 'moewe') => () => import('./scherze/tiere').then((m) => ({ neu: () => m[wo]() }));
const fest = (b: Buehne) => b.festeLeinen >= 2;
const ORTE: Ort[] = [
  { id: 'kiosk', hafen: 'ochseninseln', ort: [-370, 220], nah: 250, laden: () => import('./scherze/kiosk').then((m) => ({ neu: () => m.neu(new URLSearchParams(location.search).has('scherz')) })) },
  { id: 'okseoe', hafen: 'ochseninseln', ort: [284, 70], nah: 400, laden: () => import('./scherze/okseoe') },
  { id: 'foxandhounds', hafen: 'soenderborg-stadt', ort: [0, 0], nah: 2000, laden: kneipe('foxandhounds') },
  { id: 'marina', hafen: 'soenderborg', ort: [0, 0], nah: 2000, laden: kneipe('marina') },
  { id: 'lyoe', hafen: 'lyoe', ort: [0, 0], nah: 2000, laden: kneipe('lyoe') },
  { id: 'femoe', hafen: 'femoe', ort: [0, 0], nah: 2000, laden: kneipe('femoe') },
  { id: 'willkommhoeft', hafen: 'wedel', ort: [1488, -439], nah: 1000, laden: () => import('./scherze/willkommhoeft') },
  { id: 'gans', hafen: 'vordingborg', ort: [31, 299], nah: 700, laden: tier('gans') },
  { id: 'drachen', hafen: 'dubrovnik', ort: [0, 0], nah: 2000, wenn: (b) => b.ankert, laden: tier('drachen') },
  { id: 'robbe', hafen: 'hoernum', ort: [90, 30], nah: 220, laden: tier('robbe') },
  { id: 'delfine', hafen: 'losinj', ort: [-600, 550], nah: 500, laden: tier('delfine') },
  { id: 'schweinswale', hafen: 'middelfart', ort: [-90, 200], nah: 450, laden: tier('schweinswale') },
  { id: 'euphemia', hafen: 'rovinj', ort: [-113, 425], nah: 700, laden: szene('euphemia') },
  { id: 'schiffsjungen', hafen: 'hoorn', ort: [82, 67], nah: 250, laden: szene('schiffsjungen') },
  { id: 'noten', hafen: 'enkhuizen', ort: [0, 0], nah: 2000, wenn: fest, laden: szene('noten') },
  { id: 'vrouwtje', hafen: 'stavoren', ort: [-8, 699], nah: 250, laden: szene('vrouwtje') },
  { id: 'walkiefer', hafen: 'vegesack', ort: [271, -143], nah: 400, laden: szene('walkiefer') },
  { id: 'boerteboot', hafen: 'helgoland', ort: [250, 0], nah: 420, laden: szene('boerteboot') },
  { id: 'huhn', hafen: 'lyoe', ort: [0, 0], nah: 2000, wenn: fest, laden: szene('huhn') },
  { id: 'huhn', hafen: 'birkholm', ort: [0, 0], nah: 2000, wenn: fest, laden: szene('huhn') },
  { id: 'jastozera', hafen: 'komiza', ort: [-29, 273], nah: 250, laden: sprich('jastozera') },
  { id: 'hummer', hafen: 'zaklopatica', ort: [-39, -155], nah: 200, laden: sprich('hummer') },
  { id: 'grill', hafen: 'stoncica', ort: [-300, -300], nah: 900, wenn: (b) => b.ankert, laden: sprich('grill') },
  { id: 'veere', hafen: 'veere', ort: [0, 0], nah: 2000, wenn: fest, laden: sprich('veere') },
  { id: 'terschelling', hafen: 'terschelling', ort: [0, 0], nah: 2000, wenn: fest, laden: sprich('terschelling') },
  { id: 'semaphor', hafen: 'cuxhaven', ort: [188, -140], nah: 300, laden: sprich('semaphor') },
  { id: 'krane', hafen: 'pula', ort: [100, -110], nah: 500, laden: sprich('krane') },
  { id: 'almanak', hafen: 'medemblik', ort: [0, 0], nah: 2000, wenn: fest, laden: sprich('almanak') },
];

export class Scherze {
  private da: Scherz[] = []; private offen: Ort[] = []; private uhr = 0; private lauf = 0;
  /** neuer Hafen oder Neustart: Jeder Scherz darf wieder einmal */
  /** Nur diesen Scherz, sofort (Vorführung) */
  constructor(private nur: string | null = null) {}
  neu(hafen: string | undefined, nation = '') { this.lauf++; for (const s of this.da) s.ende?.(); this.da = []; this.uhr = 1; this.offen = ORTE.filter((o) => o.hafen === hafen);
    // Von selbst nur zu einer besonderen Bude, sonst auf Klick (holt)
    const s = hafen ? (this.nur ? zumBier(hafen, nation) : warSchon(hafen) ? undefined : bude(hafen)) : undefined;
    if (hafen && s) this.offen.push({ id: 'imbiss', hafen, ort: [0, 0], nah: 2000, wenn: fest, laden: () => import('./scherze/imbiss').then((m) => ({ neu: () => m.imbiss(hafen, nation, s, this.nur ? 3 : 12) })) });
    if (hafen) {
      // Zum Essen kommt in jedem vierten Hafen eine Möwe
      if (this.nur || Math.random() < 0.25) this.offen.push({ id: 'moewe', hafen, ort: [0, 0], nah: 1e5, wenn: (b) => b.isst, laden: tier('moewe') });
    }
    if (this.nur) this.offen = this.offen.filter((o) => o.id === this.nur || (this.nur === 'moewe' && (o.id === 'imbiss' || o.id === 'kiosk')));
  }
  schritt(buehne: () => Buehne, x: number, y: number, dt: number) {
    if (this.offen.length && (this.uhr += dt) >= 1) {
      this.uhr = 0;
      const lauf = this.lauf, b = buehne();
      this.offen = this.offen.filter((o) => {
        if (Math.hypot(x - o.ort[0], y - o.ort[1]) > o.nah || (o.wenn && !o.wenn(b))) return true;
        // Schlägt das Laden fehl (kein Netz), fällt der Scherz eben aus
        o.laden().then((m) => { if (lauf === this.lauf) this.da.push(m.neu()); }, () => {});
        return false;
      });
    }
    if (this.da.length) { const b = buehne(); for (const s of this.da) s.schritt(b, dt); }
  }
  /** Klick aufs Bier im Hafen: In Dänemark holt jemand Hot Dogs dazu, in Deutschland Fischbrötchen, einmal je Hafen. false: Es bleibt beim Bier */
  holt(hafen: string, nation: string, sonst: () => void): boolean {
    const s = warSchon(hafen) ? undefined : zumBier(hafen, nation);
    if (!s) return false;
    const lauf = this.lauf;
    this.offen = this.offen.filter((o) => o.id !== 'imbiss');
    import('./scherze/imbiss').then((m) => { if (lauf === this.lauf) this.da.push(m.imbiss(hafen, nation, s, 0, sonst)); }, sonst);
    return true;
  }
  haeltFest(buehne: () => Buehne): boolean { return this.da.some((s) => s.haeltFest?.(buehne())); }
}
