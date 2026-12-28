import type { Wahrzeichen } from './harbor';

// Wahrzeichen, die nachts nachweislich angestrahlt werden, je Hafen; alle anderen bleiben dunkel, bis es eine Quelle gibt. Quellen mit Datum: docs/data.md, Abschnitt „Licht bei Nacht“.
// Die Elbphilharmonie und andere Bauten mit erleuchteten Fenstern gehören nicht hierher.
const BELEGT: Record<string, Wahrzeichen['art'][]> = {
  pula: ['arena', 'kran'],
  split: ['turm', 'palastfront'],
  dubrovnik: ['stadtmauer'],
  middelburg: ['achteckturm'],
};
export const angestrahlt = (hafen: string, art: Wahrzeichen['art']) => !!BELEGT[hafen]?.includes(art);
