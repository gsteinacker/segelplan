// Hilfeseiten (Übersicht und je App eine): statisches HTML, hier nur Zählung und Feedback
import { feedbackImHtml } from '../ui/feedback';
import { starteZaehler, zaehleKlick } from '../ui/zaehler';

const app = document.body.dataset.hilfe!;
starteZaehler('hilfe');
feedbackImHtml(app === 'Hilfe' ? app : `Hilfe ${app}`);
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-spende]')) zaehleKlick(a, `hilfe-${app.toLowerCase()}`, 'spende');
