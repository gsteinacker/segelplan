// Adressen der Seiten (ADR 0012): jede App in einem eigenen Verzeichnis, daneben die Startseite der Segelschule.
// Auf der Auguste-Webseite liegen sie direkt unter der Domain (/segelplan/, /kartentisch/, …), lokal genauso.

// In Node (Selbsttests) gibt es import.meta.env nicht
const base = import.meta.env?.BASE_URL ?? '/';

/** Build für die Auguste-Webseite (`npm run build:auguste`, Modus „auguste“) */
export function onAugusteSite(): boolean {
  return import.meta.env?.MODE === 'auguste';
}

/** Formular bei Form.taxi (ADR 0026); die Adresse ist kein Geheimnis. Die Tests setzen VITE_FEEDBACK_URL */
export const FEEDBACK_URL: string = import.meta.env?.VITE_FEEDBACK_URL ?? 'https://form.taxi/s/i60as31w';

export const LINKS = {
  segelschule: `${base}segelschule/`,
  /** „Was ist neu?“ auf der Startseite, klappt über den Anker auf */
  neues: `${base}segelschule/#neues`,
  /** „Was ist neu?“ aus dem Hafenkino: gleich zur ganzen Liste, mit Rückweg (D18 löst das später ab) */
  neuesAusHafen: `${base}segelschule/?von=hafenkino#neues-liste`,
  segelplan: `${base}segelplan/`,
  hafen: `${base}hafenkino/`,
  karte: `${base}kartentisch/`,
  hilfe: `${base}segelschule/hilfe/`,
  /** eigene Hilfe je App, die Übersicht verweist darauf */
  hilfeSegelplan: `${base}segelplan/hilfe/`,
  hilfeHafen: `${base}hafenkino/hilfe/`,
  hilfeKarte: `${base}kartentisch/hilfe/`,
  /** Webseite der Auguste von Orust: dort Teil der Seite, lokal die öffentliche Adresse */
  auguste: onAugusteSite() ? base : 'https://auguste-von-orust.de/',
  /** Pflichtangaben stehen auf der Auguste-Webseite und gelten für die Segelschule mit */
  impressum: 'https://auguste-von-orust.de/impressum/',
  datenschutz: 'https://auguste-von-orust.de/datenschutz/',
  /** freiwillige Unterstützung; dieselbe Adresse steht auf der Startseite und in der Hilfe */
  spende: 'https://www.paypal.com/donate/?hosted_button_id=ZD9Z2XABKEBJ4',
  /** Empfänger des Feedbacks (ui/feedback.ts): die Adresse aus dem Impressum */
  feedbackMail: 'volkstanz.43.spielzeug@icloud.com',
} as const;
