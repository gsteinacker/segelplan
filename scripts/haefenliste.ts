// Gibt die Häfen des Hafenkinos je Revier als JSON aus: Vorlage für die lesbare Hafenliste (hafenkino/haefen/, scripts/seo.ts).
// Eigener Prozess, weil die Hafenpläne sonst beim Bündeln der Vite-Konfiguration mit hineingezogen würden.
import { OSTSEE, PLANS } from '../src/hafen/plans';
import reviere from '../src/hafen/reviere.json';

const rest = new Set(PLANS.map((p) => p.id));
const out = (reviere as unknown as { id: string; name: string; haefen: Record<string, unknown> }[]).map((r) => ({
  id: r.id, name: r.name,
  haefen: Object.keys(r.haefen).flatMap((id) => {
    const p = PLANS.find((q) => q.id === id);
    if (!p) return [];
    rest.delete(id);
    return [{ id, name: p.name, box: p.boxText, kai: p.quayText, hinweis: (p.hinweis ?? '').replace(OSTSEE, '').trim(), anker: !!p.anker, schleuse: !!p.schleuse, tide: !!p.tide }];
  }).sort((a, b) => a.name.localeCompare(b.name, 'de')),
}));
if (rest.size) throw new Error(`Häfen ohne Revier: ${[...rest].join(', ')}`);
process.stdout.write(JSON.stringify(out));
