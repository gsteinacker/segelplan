// Adressen der Seiten (ADR 0012): jede App in einem eigenen Verzeichnis, daneben die Startseite der Segelschule.
// Auf der Auguste-Webseite liegen sie direkt unter der Domain (/segelplan/, /kartentisch/, …), lokal genauso.

// In Node (Selbsttests) gibt es import.meta.env nicht
const base = import.meta.env?.BASE_URL ?? '/';

/** Build für die Auguste-Webseite (`npm run build:auguste`, Modus „auguste“) */
export function onAugusteSite(): boolean {
  return import.meta.env?.MODE === 'auguste';
}

export const LINKS = {
  segelschule: `${base}segelschule/`,
  segelplan: `${base}segelplan/`,
  hafen: `${base}hafenkino/`,
  karte: `${base}kartentisch/`,
  hilfe: `${base}segelschule/hilfe/`,
  /** Webseite der Auguste von Orust: dort Teil der Seite, lokal die öffentliche Adresse */
  auguste: onAugusteSite() ? base : 'https://auguste-von-orust.de/',
  /** Pflichtangaben stehen auf der Auguste-Webseite und gelten für die Segelschule mit */
  impressum: 'https://auguste-von-orust.de/impressum/',
  datenschutz: 'https://auguste-von-orust.de/datenschutz/',
} as const;
