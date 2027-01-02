// Schalter (Feature Toggles, ADR 0042, Anleitung: docs/schalter.md). Neues geht ausgeschaltet live und wird ohne neue Auslieferung
// umgelegt: je Gerät über den Link (?probe=rad, ?probe=-rad, ?probe=aus), für alle über schalter.json auf der Webseite.
// Es gilt: Gerät vor Webseite vor Voreinstellung. Ohne DOM beim Laden, damit scripts/schalter.ts die Liste lesen kann.

export interface Schalter {
  /** was er einschaltet, in einem kurzen Satz für Nutzer */
  name: string;
  /** Voreinstellung, solange die Datei fehlt oder ihn nicht nennt */
  an: boolean;
  /** eingeführt am; nach der Entscheidung samt altem Weg ausbauen */
  seit: string;
  /** wo man ihn ansieht, für die interne Schalterseite (/segelschule/schalter/); Pfad ab der Wurzel */
  ziel?: string;
}
export const SCHALTER = {
  enno: { name: 'Segellehrer Enno: Die Stelle zum Antippen leuchtet, und man kann ab dem letzten Schritt neu beginnen', an: false, seit: '2027-01-01', ziel: '/hafenkino/' },
  fels: { name: 'Schären: Heckanker, später mit dem Bug am Fels festmachen (ADR 0051)', an: false, seit: '2027-01-01', ziel: '/hafenkino/' },
  bootreihe: { name: 'Startseite im Hafenkino: Reihe „Dein Boot“ mit den Booten zur Auswahl', an: false, seit: '2027-01-01', ziel: '/hafenkino/' },
  hafenzurueck: { name: 'Hafenkino: Zurück-Taste des Browsers führt aus dem Hafen wieder zur Auswahl, aus der man losgefahren ist', an: false, seit: '2027-01-02', ziel: '/hafenkino/' },
} as const satisfies Record<string, Schalter>;
export type SchalterId = keyof typeof SCHALTER;
const LISTE: Record<string, Schalter> = SCHALTER;
type Stand = Partial<Record<string, boolean>>;

export const ORT = 'schalter.probe', DATEI = '/segelschule/schalter.json';
const gibtEs = (id: string): id is SchalterId => Object.hasOwn(SCHALTER, id);

/** Nur bekannte Schalter mit true oder false; alles andere fällt weg */
export function lies(roh: unknown): Stand {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return {};
  return Object.fromEntries(Object.entries(roh).filter(([k, v]) => gibtEs(k) && typeof v === 'boolean'));
}
/** ?probe=… auf den Stand des Geräts anwenden: „rad“ an, „-rad“ aus, „aus“ vergisst alles */
export function probe(wert: string, bisher: Stand): Stand {
  const neu = { ...bisher };
  for (const w of wert.split(',').map((s) => s.trim())) {
    if (w === 'aus') for (const k of Object.keys(neu)) delete neu[k as SchalterId];
    const id = w.replace(/^-/, '');
    if (gibtEs(id)) neu[id] = !w.startsWith('-');
  }
  return neu;
}

/** Stand dieses Geräts lesen und schreiben (interne Schalterseite) */
export function geraetStand(): Stand { try { return lies(JSON.parse(localStorage.getItem(ORT) ?? '{}')); } catch { return {}; } }
export function setzeGeraet(neu: Stand) { localStorage.setItem(ORT, JSON.stringify(lies(neu))); }
/** Stand für alle aus der Datei auf der Webseite */
export const ladeWebseite = (): Promise<Stand> => fetch(DATEI, { cache: 'no-cache', credentials: 'omit' }).then((r) => (r.ok ? r.json() : {})).then(lies).catch(() => ({}));

let geraet: Stand = {}, webseite: Stand = {};
/** Erst fragen, wenn es gebraucht wird, nicht beim Laden merken: Die Datei kommt etwas später an */
export function an(id: SchalterId): boolean { return geraet[id] ?? webseite[id] ?? LISTE[id].an; }
/** alle gerade eingeschalteten, für die Zählung von Abstürzen */
export const schalterAn = (): SchalterId[] => (Object.keys(SCHALTER) as SchalterId[]).filter(an);
/** Schalter dieses Geräts als Text, für Hinweis und Feedback; null, wenn keiner gesetzt ist */
export function probeText(): string | null {
  const l = (Object.keys(geraet) as SchalterId[]).map((id) => `${LISTE[id].name}: ${geraet[id] ? 'an' : 'aus'}`);
  return l.length ? l.join(', ') : null;
}

/** Einmal beim Start der Seite. Wartet nicht: Fehlt die Datei, gelten die Voreinstellungen. true, wenn der Link etwas umgestellt hat */
export function ladeSchalter(): boolean {
  try { geraet = lies(JSON.parse(localStorage.getItem(ORT) ?? '{}')); } catch { /* gesperrt oder unlesbar */ }
  const u = new URL(location.href), wert = u.searchParams.get('probe');
  if (wert !== null) {
    geraet = probe(wert, geraet);
    try { localStorage.setItem(ORT, JSON.stringify(geraet)); } catch { /* gilt dann nur für diesen Besuch */ }
    // Aus der Adresse nehmen, sonst wandert die Probe beim Weitergeben mit
    u.searchParams.delete('probe');
    history.replaceState(history.state, '', u);
  }
  void fetch(DATEI, { cache: 'no-cache', credentials: 'omit' }).then((r) => (r.ok ? r.json() : {})).then((d) => { webseite = lies(d); }).catch(() => {});
  return wert !== null;
}
