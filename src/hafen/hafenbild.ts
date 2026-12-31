// Fotos der Häfen und Boote aus dem Spiel (scripts/startbilder.ts): Kacheln im Startbildschirm und Vorschau beim Hafenwechsel
const datei = (alle: Record<string, string>) => Object.fromEntries(Object.entries(alle).map(([k, v]) => [k.replace(/^.*\/|\.(webp|jpg)$/g, ''), v]));
export const HAFENBILD = datei(import.meta.glob('../../segelschule/bilder/haefen/*.webp', { eager: true, query: '?url', import: 'default' }));
/** dasselbe Foto groß (1600 × 1050), nur für den Hafen geladen, den man gewählt hat */
export const VORSCHAU = datei(import.meta.glob('../../segelschule/bilder/vorschau/*.webp', { eager: true, query: '?url', import: 'default' }));
export const BOOTSBILD = datei(import.meta.glob('../../segelschule/bilder/boote/*.webp', { eager: true, query: '?url', import: 'default' }));
/** Bilder der Neuigkeiten und der Apps. Nur über den Import kommen sie in den Bau; eine feste Adresse geht nur auf dem Entwicklungsserver */
export const NEUBILD = datei(import.meta.glob('../../segelschule/bilder/neues/*.webp', { eager: true, query: '?url', import: 'default' }));
export const APPBILD = datei(import.meta.glob('../../segelschule/bilder/{auguste.jpg,segelplan.webp,kartentisch.webp}', { eager: true, query: '?url', import: 'default' }));
