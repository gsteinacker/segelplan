// Fotos der Häfen und Boote aus dem Spiel (scripts/startbilder.ts): Kacheln im Startbildschirm und Vorschau beim Hafenwechsel
const datei = (alle: Record<string, string>) => Object.fromEntries(Object.entries(alle).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]));
export const HAFENBILD = datei(import.meta.glob('../../segelschule/bilder/haefen/*.webp', { eager: true, query: '?url', import: 'default' }));
export const BOOTSBILD = datei(import.meta.glob('../../segelschule/bilder/boote/*.webp', { eager: true, query: '?url', import: 'default' }));
