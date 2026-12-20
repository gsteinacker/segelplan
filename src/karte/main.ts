import { ladeKarte, revier } from './reviere';
import { starteZaehler, zaehle } from '../ui/zaehler';
import { geladen, ladenFehlgeschlagen } from '../ui/laden';

starteZaehler('kartentisch');
// Kartentisch: erst die Karte des gewählten Reviers laden (eigener Chunk), dann die Seite aufbauen
void ladeKarte().then(() => { zaehle('revier', revier.id); return import('./app'); }).then(geladen, (e) => { ladenFehlgeschlagen(); throw e; });
