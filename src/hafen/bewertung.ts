import type { Aufzeichnung } from './aufzeichnung';
import type { TaskId } from './harbor';

// Bewertung eines Manövers aus der Aufzeichnung (ADR 0031). Ohne DOM, läuft auch in Node.
// Modell: Die Grenzen sind Faustregeln für eine Yacht von 8 bis 12 m, kein anerkannter Maßstab: „so langsam wie möglich“ heißt hier unter
// 1,5 kn auf den letzten 15 m, sanft ist eine Berührung bis 0,3 kn, und mehr als 0,6 kn schluckt kein Fender mehr (wie die Meldung „Rums!“).

export interface Urteil { name: string; /** 0 schlecht … 3 gut */ punkte: 0 | 1 | 2 | 3; text: string }
export interface Bewertung { sterne: 1 | 2 | 3; wort: string; urteile: Urteil[] }
export interface Lauf {
  aufgabe: TaskId;
  beruehrungen: number;
  /** härteste Berührung (kn), und ob sie ein Nachbarboot traf */
  haerteste: number; nachbar: boolean;
  aufgelaufen: number;
  /** Leinen in der Schraube, gerissene Leinen, Sekunden eingekuppelt mit Leine im Wasser */
  schraube: number; gerissen: number; nasseLeine: number;
  /** Zielplatz, ohne: beim Ablegen */
  zone: { x: number; y: number; psi: number } | null;
  /** Mensch über Bord: Boje überfahren, Schraube neben ihr gedreht (Zahl der Warnungen), Ring erreicht */
  boje?: { ueberfahren: number; schraube: number; ring: boolean };
  /** Bug am Fels: Abstand des Bugs (m) und wie viele Bootslängen vor dem Fels der Heckanker fiel */
  fels?: { bug: number; anker: number };
}

const de = (v: number, n = 1) => v.toFixed(n).replace('.', ',');
const stufe = (v: number, gut: number, geht: number): 1 | 2 | 3 => (v <= gut ? 3 : v <= geht ? 2 : 1);

/** Wie oft wechselt die Schraube zwischen voraus und zurück? */
export function gangwechsel(a: Aufzeichnung): number {
  let n = 0, letzter = 0;
  for (const p of a.proben) { const g = Math.abs(p.gas) < 0.08 ? 0 : Math.sign(p.gas); if (g && g !== letzter) { if (letzter) n++; letzter = g; } }
  return n;
}

/** Höchste Fahrt (kn) auf den letzten `weg` Metern vor dem Platz */
export function fahrtVorDemPlatz(a: Aufzeichnung, weg = 15): number {
  let max = 0, s = 0;
  for (let i = a.proben.length - 1; i > 0 && s < weg; i--) {
    const p = a.proben[i], q = a.proben[i - 1];
    max = Math.max(max, Math.abs(p.fahrt)); s += Math.hypot(p.x - q.x, p.y - q.y);
  }
  return max;
}

/** wie angezeigt: Das Urteil passt dann immer zur Zahl daneben */
const runde = (v: number) => Math.round(v * 10) / 10;

export function bewerte(a: Aufzeichnung, l: Lauf): Bewertung {
  const u: Urteil[] = [];
  const h = runde(l.haerteste), viele = `${l.beruehrungen} Berührung${l.beruehrungen === 1 ? '' : 'en'}, härteste ${de(h)} kn`;
  u.push(!l.beruehrungen ? { name: 'Berührungen', punkte: 3, text: 'keine' }
    : l.nachbar && h > 0.3 ? { name: 'Berührungen', punkte: h > 0.6 ? 0 : 1, text: `${viele}, auch das Nachbarboot` }
      : { name: 'Berührungen', punkte: h > 1.5 ? 0 : stufe(h, 0.3, 0.6), text: `${viele}${h > 0.6 ? ' – das fängt kein Fender mehr ab' : h > 0.3 ? ' – geht sanfter' : ' – sanft am Fender'}` });
  if (l.aufgelaufen) u.push({ name: 'Wassertiefe', punkte: 0, text: `${l.aufgelaufen}× aufgelaufen` });
  if (l.boje) {
    const { ueberfahren, schraube, ring } = l.boje, v = runde(fahrtVorDemPlatz(a));
    u.push({ name: 'Bei der Boje', punkte: ueberfahren ? 0 : schraube ? 1 : 3, text: ueberfahren ? 'überfahren' : schraube ? 'Schraube drehte neben ihr' : 'ausgekuppelt und mit Abstand' });
    u.push({ name: 'Anlauf', punkte: stufe(v, 2.5, 3.5), text: `höchstens ${de(v)} kn auf den letzten 15 m` });
    u.push({ name: 'Rettungsring', punkte: ring ? 3 : 1, text: ring ? 'lag bei ihr' : 'hat sie nicht erreicht' });
  } else if (l.aufgabe !== 'ablegen' && l.aufgabe !== 'ankerauf') {
    const v = runde(fahrtVorDemPlatz(a));
    u.push({ name: 'Fahrt vor dem Platz', punkte: stufe(v, 1.5, 2.5), text: `höchstens ${de(v)} kn auf den letzten 15 m${v > 1.5 ? ' – langsamer, dann bleibt Zeit zum Verbessern' : ''}` });
    const e = a.proben.at(-1);
    if (l.zone && l.aufgabe !== 'ankern' && e) {
      const ab = Math.hypot(e.x - l.zone.x, e.y - l.zone.y), w = Math.abs(Math.atan2(Math.sin(e.psi - l.zone.psi), Math.cos(e.psi - l.zone.psi))) * 57.3, schief = l.aufgabe === 'boje' ? 0 : Math.min(w, 180 - w);
      u.push({ name: 'Lage am Platz', punkte: Math.min(stufe(runde(ab), 1.2, 2.5), stufe(Math.round(schief), 5, 10)) as 1 | 2 | 3, text: `${de(ab)} m neben der Mitte${l.aufgabe === 'boje' ? '' : `, ${de(schief, 0)}° schräg`}` });
    }
  }
  if (l.fels) {
    // Faustregel: Heckanker ein bis zwei Bootslängen vor dem Fels, dann hält er schräg genug; der Bug einen halben bis einen Meter frei (Modell)
    const { anker, bug } = l.fels, k = runde(anker), b = runde(bug);
    u.push({ name: 'Heckanker', punkte: k >= 1 && k <= 2.5 ? 3 : k >= 0.7 && k <= 3.5 ? 2 : 1, text: `${de(k)} Bootslängen vor dem Fels${k < 1 ? ' – früher werfen, sonst hält er kaum' : k > 2.5 ? ' – später werfen, die Leine reicht sonst knapp' : ''}` });
    u.push({ name: 'Bug am Fels', punkte: b >= 0.4 && b <= 1.2 ? 3 : 2, text: `${de(b)} m frei${b < 0.4 ? ' – etwas mehr dichtholen' : b > 1.2 ? ' – so springt es sich schlecht an Land' : ''}` });
  }
  const g = gangwechsel(a);
  u.push({ name: 'Maschine', punkte: stufe(g, 4, 8), text: `${g}× zwischen voraus und zurück gewechselt${g > 4 ? ' – weniger und länger wirken lassen' : ''}` });
  u.push(l.schraube ? { name: 'Leinen', punkte: 0, text: 'Leine in der Schraube' }
    : l.gerissen ? { name: 'Leinen', punkte: 0, text: `${l.gerissen}× gerissen` }
      : l.nasseLeine > 0.5 ? { name: 'Leinen', punkte: 1, text: `${de(l.nasseLeine, 0)} s eingekuppelt mit Leine im Wasser` }
        : { name: 'Leinen', punkte: 3, text: 'klar von der Schraube' });
  // Ein grober Fehler lässt sich nicht mit Punkten anderswo ausgleichen
  const mittel = u.reduce((s, x) => s + x.punkte, 0) / u.length, schlecht = Math.min(...u.map((x) => x.punkte));
  const sterne = schlecht === 0 ? 1 : mittel >= 2.7 && schlecht >= 2 ? 3 : mittel >= 1.8 ? 2 : 1;
  return { sterne, wort: sterne === 3 ? 'Sauber gefahren' : sterne === 2 ? 'Ordentlich, da geht noch etwas' : schlecht === 0 ? 'Das ging schief' : 'Noch einmal üben', urteile: u };
}
