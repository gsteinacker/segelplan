// Einen langen Selbsttest auf mehrere Prozesse verteilen (ADR 0043): Mit `--teil=i/n` rechnet jeder Prozess nur jeden n-ten Abschnitt.
// Vor jeden unabhängigen Abschnitt gehört `if (dran())`, in Schleifen `if (!dran()) continue`. Ohne Angabe ist jeder Abschnitt dran.
// Alle Teile zählen dieselbe Folge, darum fällt kein Abschnitt heraus. `dran()` also nie nur in manchen Teilen aufrufen (nicht verschachteln).

const [i, n] = (process.argv.find((a) => a.startsWith('--teil='))?.slice(7) ?? '0/1').split('/').map(Number);
if (!(n >= 1 && i >= 0 && i < n)) throw new Error('--teil=i/n mit 0 ≤ i < n');
let zahl = 0;
export const dran = () => zahl++ % n === i;
