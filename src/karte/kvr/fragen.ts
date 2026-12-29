// Fragen des Trainers zu Flaggen, Lichtern, Signalkörpern und Schallsignalen, aus dem Fahrzeugkatalog und der
// Flaggenliste gerechnet. Ohne DOM: Der Selbsttest (scripts/test-fahrt.ts) prüft jede Karte.
// Belege: KVR (Regeln 23–30 und 35, gesetze-im-internet.de/seestro_1972) und Internationales Signalbuch.
import { FAHRZEUGE, koerperText, KOERPER, lichterLage, lichterText, FARBE, type Fahrzeug } from './fahrzeuge';
import { FLAGGEN } from './flaggen';

export type Thema = 'flaggen' | 'lichter' | 'koerper' | 'schall';
export interface Karte {
  /** Kennung der Flagge bzw. des Fahrzeugs, dessen Bild oder Ton gezeigt wird */
  id: string;
  richtig: string;
  /** eindeutig falsche Antworten; je größer `nah`, desto ähnlicher ist das Bild */
  falsch: { text: string; nah: number }[];
  erklaerung: string;
  /** was zu sehen oder zu hören ist, ohne die Lösung zu nennen (für Vorleser) */
  sicht: string;
}

export const mische = <T>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// ── Flaggen ──
/** V heißt „Ich benötige Hilfe“, W „ärztliche Hilfe“: Bei W wäre die Antwort zu V nicht falsch genug */
const FLAGGEN_AUCH: Record<string, string[]> = { W: ['V'] };
const satz = (t: string) => t.replace(/\.$/, '');
const flaggenKarten = (): Karte[] => FLAGGEN.map((f) => ({
  id: f.id, richtig: satz(f.bedeutung), sicht: `Flagge: ${f.muster}`,
  falsch: FLAGGEN.filter((x) => x.id !== f.id && !FLAGGEN_AUCH[f.id]?.includes(x.id)).map((x) => ({ text: satz(x.bedeutung), nah: 0 })),
  erklaerung: `Flagge ${f.id} (${f.muster}), allein gesetzt, nach dem Internationalen Signalbuch.`,
}));

// ── Lichter ──
const LICHT_REGEL: Record<string, string> = { motor: '23 a', 'motor-gross': '23 a', segler: '25 a', schlepp: '24 a', fischer: '26 c', trawler: '26 b', nuc: '27 a', ram: '27 b', tiefgang: '28', lotse: '29 a', anker: '30 b', 'anker-gross': '30 a', fest: '30 d' };
/** Maschinenfahrzeug ohne besondere Aufgabe. Auch Schlepper, Lotse oder Tiefgangbehinderte sind Maschinenfahrzeuge (Regel 3 b):
 *  Bei deren Lichtern wäre diese Antwort nur ungenau, nicht falsch */
const SCHLICHT = ['motor', 'motor-gross', 'motor-stopp'];
const ohneAufgabe = [...SCHLICHT, 'segler', 'segler-motor'];
/** Das zweite Topplicht (Regel 23 a ii) und das zweite Ankerlicht (Regel 30 b) dürfen auch Fahrzeuge unter 50 m führen.
 *  Nur ein weißes Rundumlicht genügt auch kleinen, langsamen Motorbooten (Regel 23 d ii), ein weißes Licht kleinen Seglern (Regel 25 d) */
const DARF_AUCH: Record<string, string[]> = { 'motor-gross': ['motor', 'motor-stopp', 'segler-motor'], 'anker-gross': ['anker'], anker: ['motor', 'motor-stopp', 'segler-motor', 'segler'] };

/** Lichter im Bild (querab von Steuerbord) in Worten, von oben nach unten; gleiches Bild, gleicher Text */
export function lichterSicht(f: Fahrzeug): string {
  const masten = new Map<number, string[]>();
  for (const { l } of lichterLage(f)) masten.set(l.x, [...(masten.get(l.x) ?? []), FARBE[l.f]]);
  return [...masten].map(([x, farben]) => `${farben.join(' über ')} ${x > 0.2 ? 'vorn' : x < -0.05 ? 'achtern' : 'mittschiffs'}`).join(', ');
}
const passtZumLichterbild = (bild: Fahrzeug, x: Fahrzeug) => x.id === bild.id || lichterSicht(x) === lichterSicht(bild) || !!DARF_AUCH[bild.id]?.includes(x.id)
  || (SCHLICHT.includes(x.id) && bild.fahrt && !ohneAufgabe.includes(bild.id));
const rundum = (f: Fahrzeug) => f.lichter.filter((l) => l.s === 'rund').map((l) => l.f);
const gemeinsam = <T>(a: T[], b: T[]) => { const rest = [...b]; return a.filter((x) => { const i = rest.indexOf(x); if (i >= 0) rest.splice(i, 1); return i >= 0; }).length; };
const lichterKarten = (): Karte[] => FAHRZEUGE.filter((f) => f.id in LICHT_REGEL).map((f) => ({
  id: f.id, richtig: f.name, sicht: `Lichter bei Nacht, querab von Steuerbord gesehen, Bug rechts, von oben nach unten: ${lichterSicht(f)}`,
  falsch: FAHRZEUGE.filter((x) => !passtZumLichterbild(f, x)).map((x) => ({ text: x.name, nah: gemeinsam(rundum(f), rundum(x)) })),
  erklaerung: `Regel ${LICHT_REGEL[f.id]} KVR: ${lichterText(f)}.${f.lichter.some((l) => l.s === 'heck') ? ' Von Steuerbord querab sind das rote Seitenlicht und die Lichter am Heck nicht zu sehen.' : ''}`,
}));

// ── Signalkörper ──
const KOERPER_REGEL: Record<string, string> = { 'segler-motor': '25 e', schlepp: '24 a', fischer: '26 b und c', nuc: '27 a', ram: '27 b', tiefgang: '28', anker: '30 a', fest: '30 d' };
/** Fahrzeuge mit gleichem Signalkörper sind eine Antwort */
const KOERPER_NAME: Record<string, string> = { fischer: 'Fischendes Fahrzeug (auch Trawler)', anker: 'Ankerlieger' };
const koerperName = (f: Fahrzeug) => KOERPER_NAME[f.id] ?? f.name.replace(/, (mit|in) Fahrt$/, '');
const koerperKarten = (): Karte[] => {
  const alle = FAHRZEUGE.filter((f) => f.id in KOERPER_REGEL);
  return alle.map((f) => ({
    id: f.id, richtig: koerperName(f), sicht: `Signalkörper am Mast, von oben nach unten: ${f.koerper.map((k) => KOERPER[k]).join(', ')}`,
    falsch: alle.filter((x) => x !== f).map((x) => ({ text: koerperName(x), nah: gemeinsam(f.koerper, x.koerper) })),
    erklaerung: `Regel ${KOERPER_REGEL[f.id]} KVR: ${koerperText(f)}.`,
  }));
};

// ── Schallsignale bei verminderter Sicht ──
const SCHALL_REGEL: Record<string, string> = { motor: '35 a', 'motor-stopp': '35 b', segler: '35 c', anker: '35 g', fest: '35 h', lotse: '35 k' };
/** Der Lotse gibt außer der Erkennung auch die Signale a, b oder g (Regel 35 k); Fischer und Manövrierbehinderte geben vor Anker
 *  lang – kurz – kurz (35 d); Segler und andere läuten vor Anker und auf Grund die Glocke wie alle (35 g, h) */
const SCHALL_AUCH: Record<string, string[]> = { motor: ['lotse'], 'motor-stopp': ['lotse'], segler: ['anker'], anker: ['lotse', 'segler'], fest: ['segler'] };
/** Wer das Signal gibt, steht im Katalog in der Klammer. Mehrere Fahrzeuge mit gleicher Folge sind so eine Antwort */
const wer = (f: Fahrzeug) => { const t = f.schall.text.match(/\(([^)]*)\)$/)![1]; return (t[0].toUpperCase() + t.slice(1)).replace(' -', ' \u2011'); /* Bindestrich, an dem nicht umbrochen wird */ };
export function folgeText(folge: string): string {
  return (folge.match(/–|·|G+/g) ?? []).map((t) => t === '–' ? 'langer Ton' : t === '·' ? 'kurzer Ton' : t.length > 3 ? 'Glocke rasch läuten' : 'Glockenschlag').join(', ');
}
const schallKarten = (): Karte[] => {
  const alle = FAHRZEUGE.filter((f) => f.id in SCHALL_REGEL);
  return alle.map((f) => ({
    id: f.id, richtig: wer(f), sicht: `Bildfolge: ${folgeText(f.schall.folge)}`,
    falsch: alle.filter((x) => x !== f && !SCHALL_AUCH[f.id]?.includes(x.id)).map((x) => ({ text: wer(x), nah: 0 })),
    erklaerung: `Regel ${SCHALL_REGEL[f.id]} KVR: ${f.schall.text}.`,
  }));
};

export const KARTEN: Record<Thema, Karte[]> = { flaggen: flaggenKarten(), lichter: lichterKarten(), koerper: koerperKarten(), schall: schallKarten() };

/** vier Antworten in zufälliger Folge: die richtige, zwei ähnliche falsche und eine beliebige falsche */
export function antworten(k: Karte): string[] {
  const falsch = mische(k.falsch).sort((a, b) => b.nah - a.nah), rest = mische(falsch.slice(2));
  return mische([k.richtig, ...[...falsch.slice(0, 2), ...rest.slice(0, 1)].map((x) => x.text)]);
}
