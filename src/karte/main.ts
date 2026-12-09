import '../style.css';
import './karte.css';
import { ladeKarte } from './reviere';

// Kartentisch: erst die Karte des gewählten Reviers laden (eigener Chunk), dann die Seite aufbauen
void ladeKarte().then(() => import('./app'));
