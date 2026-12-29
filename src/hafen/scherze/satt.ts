// In jedem Hafen wird nur einmal Essen geholt, auch nach „Neu starten“ oder Neuladen: Gemerkt für die Sitzung des Browsers
const SATT = 'hafen.satt';
const satt = (): string[] => { try { const l: unknown = JSON.parse(sessionStorage.getItem(SATT) ?? '[]'); return Array.isArray(l) ? l.map(String) : []; } catch { return []; } };
export const warSchon = (hafen: string) => satt().includes(hafen);
export function merke(hafen: string) { try { sessionStorage.setItem(SATT, JSON.stringify([...new Set([...satt(), hafen])])); } catch { /* privater Modus: dann eben noch einmal */ } }
