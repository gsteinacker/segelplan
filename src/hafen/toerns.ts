// Vorrat an Törns und Aufgaben für den Startbildschirm. Gezeigt werden immer nur wenige, „Neu mischen“ zieht andere; der Vorrat darf darum beliebig wachsen.
// Unterzeile (Ort, Wind, Nacht) und Bild entstehen aus der Wahl. Dass es Hafen und Aufgabe gibt, prüft scripts/test-hafen.ts. Ohne DOM.
import type { Belegung } from './belegung';
import type { TaskId } from './harbor';
import type { Windlage } from './kai';
import type { TideLage } from './tide';
import { findBoat, HARBOR_BOATS } from '../model/boats';
import { sichtbar } from './plans';

export interface Toern {
  art: 'Törn' | 'Aufgabe';
  titel: string;
  hafen: string;
  aufgabe?: TaskId;
  windKn?: number; zeit?: 'abend' | 'nacht'; belegung?: Belegung; tide?: TideLage; boot?: string;
  /** Wind zum Kai, sonst zufällig */ lage?: Windlage;
  /** Wellenhöhe (m), nur im Übungshafen */ see?: number;
}
// Vorsicht bei der Belegung: Kennung „voll“ heißt in der App „normal“, „knallvoll“ heißt „voll“ (belegung.ts)
export const TOERNS: Toern[] = [
  { art: 'Törn', titel: 'Zur Hafenspitze', hafen: 'flensburg', windKn: 9 },
  { art: 'Törn', titel: 'Vor die Elbphilharmonie', hafen: 'hamburg', windKn: 10 },
  { art: 'Törn', titel: 'Durch die Klappbrücke', hafen: 'soenderborg-stadt', windKn: 8 },
  { art: 'Törn', titel: 'Nachts nach Terschelling', hafen: 'terschelling', windKn: 12, zeit: 'nacht' },
  { art: 'Törn', titel: 'Vor den Mauern', hafen: 'dubrovnik', windKn: 9 },
  { art: 'Törn', titel: 'Mit dem Schoner nach Svendborg', hafen: 'svendborg-stadt', windKn: 9, boot: 'schoner' },
  { art: 'Törn', titel: 'Nach Helgoland', hafen: 'helgoland', windKn: 16 },
  { art: 'Törn', titel: 'Durch die Schleuse in den Ort', hafen: 'lemmer-ort', windKn: 6 },
  { art: 'Törn', titel: 'Nach Middelburg', hafen: 'middelburg', windKn: 7 },
  { art: 'Törn', titel: 'Den Tonnen nach in die Dyvig', hafen: 'dyvig', windKn: 10 },
  { art: 'Törn', titel: 'Mit dem Schärenkreuzer nach Bohuslän', hafen: 'karingon', boot: 'swede55', windKn: 10 },
  { art: 'Törn', titel: 'Abends nach Gullholmen, schlank und rank', hafen: 'gullholmen', boot: 'swede55', windKn: 7, zeit: 'abend' },
  { art: 'Törn', titel: 'Bei Nacht nach Pula', hafen: 'pula', windKn: 7, zeit: 'nacht' },
  { art: 'Törn', titel: 'Einlaufen in Split', hafen: 'split', windKn: 10 },
  { art: 'Törn', titel: 'Nach Trogir', hafen: 'trogir', windKn: 8 },
  { art: 'Törn', titel: 'Mit der Flut nach Cuxhaven', hafen: 'cuxhaven', windKn: 14, tide: 'flut' },
  { art: 'Törn', titel: 'Zu den Holzseglern', hafen: 'faaborg-stadt', windKn: 8 },
  { art: 'Törn', titel: 'Ein Abend in Hvar', hafen: 'hvar', windKn: 5, zeit: 'abend' },
  { art: 'Törn', titel: 'Abendlicht vor Dubrovnik', hafen: 'dubrovnik', windKn: 9, zeit: 'abend' },
  { art: 'Törn', titel: 'Mit dem Folkeboot nach Lyø', hafen: 'lyoe', windKn: 11, boot: 'folkeboot' },
  { art: 'Törn', titel: 'Einlaufen in Enkhuizen', hafen: 'enkhuizen', windKn: 13 },
  { art: 'Törn', titel: 'Nach Vlieland bei Ebbe', hafen: 'vlieland', windKn: 13, tide: 'ebbe' },
  { art: 'Törn', titel: 'Zum Museumshafen', hafen: 'flensburg-museum', windKn: 6 },
  { art: 'Aufgabe', titel: 'Rückwärts an die Muring', hafen: 'korcula', aufgabe: 'box', windKn: 5 },
  { art: 'Aufgabe', titel: 'Ankern vor Pinien', hafen: 'krivica', aufgabe: 'ankern', windKn: 8 },
  { art: 'Aufgabe', titel: 'Ankern in Lindelse Nor', hafen: 'lindelse', aufgabe: 'ankern', windKn: 10 },
  { art: 'Aufgabe', titel: 'Ankern vor Korshavn', hafen: 'korshavn', aufgabe: 'ankern', windKn: 12 },
  { art: 'Aufgabe', titel: 'Ankern in der engen Bucht', hafen: 'sesula', aufgabe: 'ankern', windKn: 7 },
  { art: 'Aufgabe', titel: 'Ankern bei den Ochseninseln', hafen: 'ochseninseln', aufgabe: 'ankern', windKn: 9 },
  { art: 'Aufgabe', titel: 'In die Box in Ærøskøbing', hafen: 'aeroeskoebing', aufgabe: 'box', windKn: 10 },
  { art: 'Aufgabe', titel: 'Längsseits auf Birkholm', hafen: 'birkholm', aufgabe: 'laengsseits', windKn: 9 },
  { art: 'Aufgabe', titel: 'In die Box bei frischem Wind', hafen: 'bagenkop', aufgabe: 'box', windKn: 18 },
  { art: 'Aufgabe', titel: 'Kein Platz in Marstal', hafen: 'marstal', aufgabe: 'quer', windKn: 8, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'An die Traube am Stegkopf', hafen: 'marinaminde', aufgabe: 'traube', windKn: 7, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Längsseits in Hoorn', hafen: 'hoorn', aufgabe: 'laengsseits', windKn: 8 },
  { art: 'Aufgabe', titel: 'Festmachen auf Helgoland', hafen: 'helgoland', aufgabe: 'laengsseits', windKn: 14 },
  { art: 'Aufgabe', titel: 'Längsseits in Greetsiel', hafen: 'greetsiel', aufgabe: 'laengsseits', windKn: 10 },
  { art: 'Aufgabe', titel: 'Längsseits in Zierikzee', hafen: 'zierikzee', aufgabe: 'laengsseits', windKn: 9 },
  { art: 'Aufgabe', titel: 'Ablegen in Veere', hafen: 'veere', aufgabe: 'ablegen', windKn: 12 },
  { art: 'Aufgabe', titel: 'Ablegen in Stade', hafen: 'stade', aufgabe: 'ablegen', windKn: 8 },
  { art: 'Aufgabe', titel: 'Festmachen in Rovinj', hafen: 'rovinj', aufgabe: 'laengsseits', windKn: 9 },
  { art: 'Aufgabe', titel: 'In die Box in Medemblik', hafen: 'medemblik-marina', aufgabe: 'box', windKn: 14 },
  // Starkwind: Boot und Segel sind an der Grenze, Reffen steckt noch hinter einem Schalter
  { art: 'Törn', titel: 'Bei Starkwind nach Helgoland', hafen: 'helgoland', windKn: 25 },
  { art: 'Törn', titel: 'Bei Starkwind nach Marstal', hafen: 'marstal', windKn: 24 },
  { art: 'Törn', titel: 'Bei Starkwind nach Vlieland', hafen: 'vlieland', windKn: 26 },
  { art: 'Törn', titel: 'Bei Starkwind nach Komiža', hafen: 'komiza', windKn: 24 },
  { art: 'Törn', titel: 'Bora vor Rovinj', hafen: 'rovinj', windKn: 27 },
  { art: 'Törn', titel: 'Bei Starkwind nach Norderney', hafen: 'norderney', windKn: 25, tide: 'flut' },
  { art: 'Törn', titel: 'Sturmwarnung in Cuxhaven', hafen: 'cuxhaven', windKn: 30 },
  { art: 'Törn', titel: 'Bei Starkwind nach Hindeloopen', hafen: 'hindeloopen', windKn: 23 },
  { art: 'Aufgabe', titel: 'Bei Starkwind in die Box', hafen: 'kerteminde', aufgabe: 'box', windKn: 23 },
  { art: 'Aufgabe', titel: 'Bei Starkwind längsseits', hafen: 'oudeschild', aufgabe: 'laengsseits', windKn: 24 },
  { art: 'Aufgabe', titel: 'Bei Starkwind vor Anker', hafen: 'okuklje', aufgabe: 'ankern', windKn: 24 },
  { art: 'Aufgabe', titel: 'Bei Starkwind in die Marina', hafen: 'gruz', aufgabe: 'box', windKn: 22 },
  { art: 'Aufgabe', titel: 'Mit dem Schoner bei Starkwind', hafen: 'middelfart-nyhavn', aufgabe: 'laengsseits', windKn: 22, boot: 'schoner' },
  { art: 'Aufgabe', titel: 'Ablegen gegen auflandigen Starkwind', hafen: 'omoe', aufgabe: 'ablegen', windKn: 22, lage: 'auflandig' },
  // Wind zum Kai
  { art: 'Aufgabe', titel: 'Ablegen bei auflandigem Wind', hafen: 'kerteminde', aufgabe: 'ablegen', windKn: 15, lage: 'auflandig' },
  { art: 'Aufgabe', titel: 'Vom Wind weggedrückt', hafen: 'cavtat', aufgabe: 'laengsseits', windKn: 16, lage: 'ablandig' },
  { art: 'Aufgabe', titel: 'Der Wind drückt an den Kai', hafen: 'vordingborg', aufgabe: 'laengsseits', windKn: 17, lage: 'auflandig' },
  { art: 'Aufgabe', titel: 'Unter Segeln vom Kai', hafen: 'troense', aufgabe: 'ablegen', windKn: 9, lage: 'ablandig' },
  // Törns
  { art: 'Törn', titel: 'Durch die Brücke nach Glückstadt', hafen: 'glueckstadt', windKn: 8, tide: 'flut' },
  { art: 'Törn', titel: 'Durch die Schleuse in Stavoren', hafen: 'stavoren', windKn: 8 },
  { art: 'Törn', titel: 'Durch die Schleuse nach Bremerhaven', hafen: 'bremerhaven', windKn: 9 },
  { art: 'Törn', titel: 'Nach Egernsund, Brücke auf!', hafen: 'egernsund', windKn: 6 },
  { art: 'Törn', titel: 'Auf der Weser nach Vegesack', hafen: 'vegesack', windKn: 9, tide: 'flut' },
  { art: 'Törn', titel: 'Mit dem Ebbstrom nach Hamburg', hafen: 'hamburg', windKn: 8, tide: 'ebbe' },
  { art: 'Törn', titel: 'Nach Wedel mit der Flut', hafen: 'wedel', windKn: 11, tide: 'flut' },
  { art: 'Törn', titel: 'Nach Fedderwardersiel', hafen: 'fedderwardersiel', windKn: 10 },
  { art: 'Törn', titel: 'Nach Borkum bei Hochwasser', hafen: 'borkum', windKn: 13, tide: 'hoch' },
  { art: 'Törn', titel: 'Bei Niedrigwasser nach Hörnum', hafen: 'hoernum', windKn: 12, tide: 'niedrig' },
  { art: 'Törn', titel: 'Nach Vlissingen im Strom', hafen: 'vlissingen', windKn: 12, tide: 'flut' },
  { art: 'Törn', titel: 'Nach Cadzand bei Ebbe', hafen: 'cadzand', windKn: 11, tide: 'ebbe' },
  { art: 'Törn', titel: 'Durch die Felsen in die Stiniva', hafen: 'stiniva', windKn: 4 },
  { art: 'Törn', titel: 'Nachts nach Marstal', hafen: 'marstal', windKn: 9, zeit: 'nacht' },
  { art: 'Törn', titel: 'Nachts nach Helgoland', hafen: 'helgoland', windKn: 13, zeit: 'nacht' },
  { art: 'Törn', titel: 'Nachts nach Korčula', hafen: 'korcula', windKn: 6, zeit: 'nacht' },
  { art: 'Törn', titel: 'Nach Stubbekøbing', hafen: 'stubbekoebing', windKn: 10 },
  { art: 'Törn', titel: 'Zum kleinen Hafen Nyord', hafen: 'nyord', windKn: 9 },
  { art: 'Törn', titel: 'Nach Vis', hafen: 'vis', windKn: 11 },
  { art: 'Törn', titel: 'Nach Mali Lošinj', hafen: 'losinj', windKn: 9 },
  { art: 'Törn', titel: 'Mit dem Motorkreuzer nach Hvar', hafen: 'hvar', windKn: 6, boot: 'motorkreuzer34' },
  { art: 'Törn', titel: 'Mit der Auguste nach Ærøskøbing', hafen: 'aeroeskoebing', windKn: 10, boot: 'vindo50ketch' },
  { art: 'Törn', titel: 'Mit der Avenir nach Flensburg', hafen: 'flensburg', windKn: 9, boot: 'avenir' },
  // Aufgaben
  { art: 'Aufgabe', titel: 'Ankern in der Dyvig', hafen: 'dyvig', aufgabe: 'ankern', windKn: 9 },
  { art: 'Aufgabe', titel: 'Mit dem Schärenkreuzer an den Fels', hafen: 'roparen', aufgabe: 'fels', boot: 'swede55', windKn: 7 },
  { art: 'Aufgabe', titel: 'Ankern vor Lopud', hafen: 'lopud', aufgabe: 'ankern', windKn: 8 },
  { art: 'Aufgabe', titel: 'Ankern im Thurø Bund', hafen: 'thuroebund', aufgabe: 'ankern', windKn: 11 },
  { art: 'Aufgabe', titel: 'Ankern bei Nacht', hafen: 'polace', aufgabe: 'ankern', windKn: 6, zeit: 'nacht' },
  { art: 'Aufgabe', titel: 'Ankern vor den Mauern', hafen: 'dubrovnik', aufgabe: 'ankern', windKn: 7 },
  { art: 'Aufgabe', titel: 'Ankern in der Stončica', hafen: 'stoncica', aufgabe: 'ankern', windKn: 10 },
  { art: 'Aufgabe', titel: 'Ankern in Krknjaši', hafen: 'krknjasi', aufgabe: 'ankern', windKn: 8 },
  { art: 'Aufgabe', titel: 'In die Box auf Lyø', hafen: 'lyoe', aufgabe: 'box', windKn: 11 },
  { art: 'Aufgabe', titel: 'In die Box in Marina Minde', hafen: 'marinaminde', aufgabe: 'box', windKn: 13 },
  { art: 'Aufgabe', titel: 'Mit dem Folkeboot in die Box', hafen: 'agersoe', aufgabe: 'box', windKn: 12, boot: 'folkeboot' },
  { art: 'Aufgabe', titel: 'Rückwärts an den Kai in Rab', hafen: 'rab', aufgabe: 'box', windKn: 6 },
  { art: 'Aufgabe', titel: 'Festmachen in Pomena', hafen: 'pomena', aufgabe: 'box', windKn: 7 },
  { art: 'Aufgabe', titel: 'Nachts in die Box', hafen: 'middelfart-marina', aufgabe: 'box', windKn: 7, zeit: 'nacht' },
  { art: 'Aufgabe', titel: 'In die Box in Wedel', hafen: 'wedel', aufgabe: 'box', windKn: 12 },
  { art: 'Aufgabe', titel: 'Ins Päckchen in Svendborg', hafen: 'svendborg-stadt', aufgabe: 'paeckchen', windKn: 8, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Ins Päckchen in Enkhuizen', hafen: 'enkhuizen', aufgabe: 'paeckchen', windKn: 10, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Ins Päckchen auf Birkholm', hafen: 'birkholm', aufgabe: 'paeckchen', windKn: 9, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Ins Päckchen auf Terschelling', hafen: 'terschelling', aufgabe: 'paeckchen', windKn: 14, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Alles voll auf Vejrø', hafen: 'vejroe', aufgabe: 'quer', windKn: 10, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Alles voll in Lemmer', hafen: 'lemmer', aufgabe: 'quer', windKn: 9, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Kein Platz auf Femø', hafen: 'femoe', aufgabe: 'traube', windKn: 9, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Kein Platz in Langballigau', hafen: 'langballigau', aufgabe: 'traube', windKn: 10, belegung: 'knallvoll' },
  { art: 'Aufgabe', titel: 'Längsseits in Stavoren', hafen: 'stavoren', aufgabe: 'laengsseits', windKn: 12 },
  { art: 'Aufgabe', titel: 'Längsseits in Veli Lošinj', hafen: 'velilosinj', aufgabe: 'laengsseits', windKn: 6 },
  { art: 'Aufgabe', titel: 'Mit dem Schoner längsseits', hafen: 'flensburg-museum', aufgabe: 'laengsseits', windKn: 8, boot: 'schoner' },
  // Übungshafen und Übungsschleuse; nur im Übungshafen gibt es Seegang
  { art: 'Aufgabe', titel: 'Einlaufen bei Seegang', hafen: 'uebung', aufgabe: 'laengsseits', windKn: 18, see: 1.2 },
  { art: 'Aufgabe', titel: 'Festmachen in der Schleuse', hafen: 'schleuse', aufgabe: 'laengsseits', windKn: 5 },
  { art: 'Aufgabe', titel: 'An die Mooringboje', hafen: 'uebung', aufgabe: 'boje', windKn: 9 },
  { art: 'Aufgabe', titel: 'Ins Päckchen', hafen: 'uebung', aufgabe: 'paeckchen', windKn: 7 },
];

/** Stapel, der erst wieder von vorn anfängt, wenn alles einmal dran war. Je Zug kein Bild doppelt */
/** Hafen und Boot gibt es gerade, auch nach dem Stand der Schalter (Häfen und Boote hinter einem ausgeschalteten fehlen) */
export const toernDa = (t: Toern) => sichtbar(t.hafen) && (!t.boot || !!findBoat(t.boot, HARBOR_BOATS));

export function mischer(alle: Toern[], zufall: () => number = Math.random, da: (t: Toern) => boolean = toernDa) {
  let stapel: Toern[] = [];
  const neu = () => { const a = alle.filter(da); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return (n: number): Toern[] => {
    const zug: Toern[] = [];
    for (let runde = 0; runde < 2 && zug.length < n; runde++) {
      for (let i = 0; i < stapel.length && zug.length < n;) {
        const t = stapel[i];
        if (!da(t)) { stapel.splice(i, 1); continue; }
        if (zug.some((z) => z.hafen === t.hafen)) { i++; continue; }
        zug.push(t); stapel.splice(i, 1);
      }
      if (zug.length < n) stapel = [...stapel, ...neu().filter((t) => !zug.includes(t) && !stapel.includes(t))];
    }
    return zug;
  };
}
