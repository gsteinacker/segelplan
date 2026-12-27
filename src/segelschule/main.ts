// Startseite der Segelschule: statisches HTML; hier nur die Verweise auf die Auguste-Webseite
// an den Build anpassen (dort relativ zur eigenen Domain, lokal die öffentliche Adresse) und die Zählung.
import { feedbackImHtml } from '../ui/feedback';
import { LINKS } from '../ui/links';
import { starteZaehler, zaehleKlick } from '../ui/zaehler';

starteZaehler('segelschule');
feedbackImHtml('Startseite');
// PayPal schickt nach dem Bezahlen hierher zurück (Rückkehradresse /segelschule/?danke, im PayPal-Konto hinterlegt).
// Danach den Zusatz aus der Adresse nehmen, damit der Dank beim Neuladen oder Weitergeben nicht wieder erscheint.
if (new URLSearchParams(location.search).has('danke')) {
  document.querySelector<HTMLElement>('.danke')!.hidden = false;
  history.replaceState(null, '', location.pathname);
}
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-spende]')) zaehleKlick(a, 'spende', a.dataset.spende || 'paypal');
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-auguste]')) a.href = LINKS.auguste;
for (const a of document.querySelectorAll<HTMLAnchorElement>('a.tile')) {
  zaehleKlick(a, 'kachel', a.hasAttribute('data-auguste') ? 'auguste' : new URL(a.href).pathname.replace(/\//g, ''));
}
// „Was ist neu?“: Link mit #neues öffnet die Liste gleich
const neues = document.querySelector<HTMLDetailsElement>('#neues-alle')!;
if (location.hash === '#neues') neues.open = true;
for (const a of neues.querySelectorAll<HTMLAnchorElement>('li a')) zaehleKlick(a, 'neues', new URL(a.href).searchParams.get('hafen') ?? 'haefen');
zaehleKlick(document.querySelector<HTMLAnchorElement>('a.zweit')!, 'kachel', 'haefen');
