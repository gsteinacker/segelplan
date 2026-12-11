import '../style.css';
import './karte.css';
import { ladeKarte, revier } from './reviere';
import { starteZaehler, zaehle } from '../ui/zaehler';

starteZaehler('kartentisch');
// Kartentisch: erst die Karte des gewählten Reviers laden (eigener Chunk), dann die Seite aufbauen
void ladeKarte().then(() => { zaehle('revier', revier.id); return import('./app'); });
