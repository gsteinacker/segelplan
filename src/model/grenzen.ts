import type { BoatPreset } from './types';

export interface Grenzen {
  /** Krängung (°), bis zu der das Boot noch gut und sicher läuft */
  heel: number;
  /** Ruderlage nach Luv (°), ab der das Ruder bremst und das Boot in den Wind will */
  helm: number;
  /** kurze Begründung für die Anzeige */
  typ: string;
}

/**
 * Grenzen für Aufgaben und Bestwert – FAUSTREGEL (Fahrtensegeln, Komfort und Ruderkontrolle), keine Messung:
 * - Schmale Langkieler (Folkeboot, Vindö, Schoner) segeln mit viel Krängung noch sauber: ≈ 28°.
 * - Klassische Kurz- und Flossenkieler: ≈ 24°.
 * - Moderne breite Rümpfe sind bei 15–20° am schnellsten, darüber verlieren sie Fahrt und Ruder: ≈ 20°.
 * - Ruder: 2–4° nach Luv gelten als ideal (das Ruder trägt mit), ab ≈ 6° bremst es deutlich und das Boot
 *   schießt in Böen in den Wind – für alle Bootstypen gleich. Wie stark die Ruderlage mit der Krängung
 *   steigt, rechnet die Physik (`heelHull` in physics/hydro.ts).
 */
export function grenzen(b: BoatPreset): Grenzen {
  if (b.hull.keel === 'langkiel') return { heel: 28, helm: 6, typ: 'schmaler Langkieler' };
  if (b.hull.stern === 'modern') return { heel: 20, helm: 6, typ: 'moderner breiter Rumpf' };
  return { heel: 24, helm: 6, typ: 'klassischer Kurz-/Flossenkieler' };
}
