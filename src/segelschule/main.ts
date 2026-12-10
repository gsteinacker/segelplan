// Startseite der Segelschule: statisches HTML; hier nur die Verweise auf die Auguste-Webseite
// an den Build anpassen (dort relativ zur eigenen Domain, lokal die öffentliche Adresse).
import { LINKS } from '../ui/links';

for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-auguste]')) a.href = LINKS.auguste;
