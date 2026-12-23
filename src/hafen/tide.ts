// Tide im Hafenkino (ADR 0032): Wasserstand und Strom vor der Einfahrt. Ohne DOM, läuft auch in Node.
//
// Modell, keine Vorhersage: Hub, Stromstärke und Richtung sind gerundete Schätzwerte für eine mittlere Tide. Ein Manöver dauert Minuten, die
// Tide sechs Stunden: Wasserstand und Strom bleiben darum fest. Bei Flut und Ebbe setzt der Strom voll und das Wasser steht auf halber Höhe,
// bei Hoch- und Niedrigwasser steht der Strom (vereinfacht; in Wirklichkeit kentert er nicht überall genau dann).

type P = [number, number];
export type TideLage = 'keine' | 'flut' | 'hoch' | 'ebbe' | 'niedrig';
export const TIDEN: [TideLage, string][] = [['keine', 'ohne'], ['flut', 'Flut (steigt)'], ['hoch', 'Hochwasser'], ['ebbe', 'Ebbe (fällt)'], ['niedrig', 'Niedrigwasser']];

export interface TidePlan {
  /** mittlerer Tidenhub (m) */
  hub: number;
  /** Strom vor der Einfahrt (kn) und wohin der Flutstrom setzt (° rechtweisend); die Ebbe läuft entgegengesetzt */
  strom: number; flutNach: number;
  /** Hafen und Land dahinter: Darin steht das Wasser */
  still: P[];
}

/** Übergang vom stehenden Wasser zum vollen Strom vor den Molenköpfen (m, geschätzt) */
const UEBERGANG = 30;

/** Wasserstand über Kartentiefe (m): Die Karte zeigt ungefähr Niedrigwasser */
export const wasserstand = (t: TidePlan, l: TideLage) => (l === 'keine' || l === 'niedrig' ? 0 : l === 'hoch' ? t.hub : t.hub / 2);
/** Kaimauern (im Bild 1,3 m hoch) schauen bei Hochwasser noch 0,6 m heraus */
const FREI = 0.7;
/** So viel (m) steht das Wasser im Bild über dem Stand ohne Tide; Kaimauern und Land liegen um diesen Betrag tiefer, bei Niedrigwasser ragen sie hoch auf */
export const ueberMittel = (t: TidePlan, l: TideLage) => (l === 'keine' ? 0 : wasserstand(t, l) - t.hub + Math.min(t.hub / 2, FREI));

/** Abstand zum Umriss (m), innen negativ */
function abstand(p: P[], x: number, y: number): number {
  let d = Infinity, innen = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [bx, by] = p[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    if (ay > y !== by > y && x < (dx * (y - ay)) / dy + ax) innen = !innen;
  }
  return innen ? -d : d;
}

/** Strom (m/s, x Ost, y Nord) an einem Ort: im Hafen keiner, vor den Molenköpfen auf 30 m anwachsend */
export function tidenstrom(t: TidePlan, l: TideLage): ((x: number, y: number) => P) | null {
  if (l !== 'flut' && l !== 'ebbe') return null;
  const a = ((90 - t.flutNach) * Math.PI) / 180, v = t.strom * 0.5144 * (l === 'flut' ? 1 : -1), vx = v * Math.cos(a), vy = v * Math.sin(a);
  return (x, y) => { const k = Math.max(0, Math.min(1, abstand(t.still, x, y) / UEBERGANG)), f = k * k * (3 - 2 * k); return [vx * f, vy * f]; };
}
