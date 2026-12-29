// Fox & Hounds in Sønderborg: Wer im Stadthafen fest liegt, dem fällt der Pub ein (Wunsch und Foto des Eigners)
import foto from './foxandhounds.webp?url';
import type { Scherz } from '../scherze';

export function neu(): Scherz {
  let t = 0;
  return {
    schritt(b, dt) {
      if (t < 0) return;
      t = b.festeLeinen >= 2 && b.fahrt < 0.15 && !b.bier ? t + dt : 0;
      if (t > 5) { t = -1; b.skipperSagt('Wisst ihr noch, das Fox & Hounds? Der Tisch am Fenster, und vor mir ein frisches Guinness …', foto); }
    },
  };
}
