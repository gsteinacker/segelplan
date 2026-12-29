// Fahrzeuge nach den Kollisionsverhütungsregeln (KVR/COLREGs): Lichter (Regeln 20–31), Signalkörper am Tag und
// Schallsignale bei verminderter Sicht (Regel 35). Für Erkennungsaufgaben im Rundumblick und das KVR-Buch.
// Vereinfacht: typische Höhen und Lagen, keine Mindesttragweiten; Ankerlieger/Festgekommene ohne Fahrt. Ohne DOM.

export type Farbe = 'W' | 'R' | 'G' | 'Y';
/** Sektor eines Lichts: Topplicht 225° voraus, Seitenlichter je 112,5°, Hecklicht 135° achteraus, Rundumlicht 360° */
export type Sektor = 'top' | 'bb' | 'stb' | 'heck' | 'rund' | 'schlepp';
export interface Licht { f: Farbe; s: Sektor; /** Höhe über Wasser (m) */ h: number; /** Lage längs: −0,5 Heck … 0,5 Bug */ x: number; /** quer: −1 Bb … 1 Stb (Seitenlichter) */ y?: number }
export type Koerper = 'ball' | 'kegel-oben' | 'kegel-unten' | 'zylinder' | 'rhombus';
export interface Fahrzeug {
  id: string; name: string; regel: string;
  /** Länge (m), Rumpfhöhe, Aufbau/Mast für die Silhouette */
  laenge: number; art: 'motor' | 'segel' | 'fischer' | 'schlepper' | 'gross';
  lichter: Licht[];
  /** Signalkörper von oben nach unten (am Tag) */
  koerper: Koerper[];
  /** Schallsignal bei verminderter Sicht: lang (–), kurz (·), Glocke (G), Gong (O), als Folge; Abstand in s */
  schall: { folge: string; alle: number; text: string };
  /** in Fahrt (macht Fahrt durchs Wasser)? */
  fahrt: boolean;
}

/** Standardlichter eines Maschinenfahrzeugs in Fahrt */
const motorLichter = (l: number): Licht[] => [
  { f: 'W', s: 'top', h: l >= 50 ? 14 : 6, x: l >= 50 ? 0.3 : 0.25 },
  ...(l >= 50 ? [{ f: 'W' as Farbe, s: 'top' as Sektor, h: 20, x: -0.15 }] : []),
  { f: 'G', s: 'stb', h: l >= 50 ? 8 : 3, x: 0.1, y: 1 }, { f: 'R', s: 'bb', h: l >= 50 ? 8 : 3, x: 0.1, y: -1 },
  { f: 'W', s: 'heck', h: l >= 50 ? 6 : 2.5, x: -0.5 },
];
const seiteHeck = (l: number): Licht[] => motorLichter(l).filter((x) => x.s !== 'top');
const rund = (f: Farbe, h: number, x = 0): Licht => ({ f, s: 'rund', h, x });

const LANG = '–', KURZ = '·';
const SCHALL = {
  motor: { folge: LANG, alle: 120, text: 'ein langer Ton mindestens alle 2 min (Maschinenfahrzeug mit Fahrt durchs Wasser)' },
  motorStopp: { folge: LANG + LANG, alle: 120, text: 'zwei lange Töne mindestens alle 2 min (Maschinenfahrzeug in Fahrt, ohne Fahrt durchs Wasser)' },
  behindert: { folge: LANG + KURZ + KURZ, alle: 120, text: 'lang – kurz – kurz mindestens alle 2 min (Segler, Fischer, manövrierunfähig, -behindert, tiefgangbehindert, schleppend)' },
  anker: { folge: 'G'.repeat(25), alle: 60, text: 'rasches Läuten der Glocke etwa 5 s, mindestens jede Minute (vor Anker)' },
  fest: { folge: 'G__G__G__' + 'G'.repeat(25) + '__G__G__G', alle: 60, text: 'drei Glockenschläge, rasches Läuten, drei Glockenschläge, jede Minute (auf Grund)' },
  lotse: { folge: KURZ + KURZ + KURZ + KURZ, alle: 120, text: 'vier kurze Töne als Erkennung, zusätzlich zum Signal des Fahrzeugs (Lotsenfahrzeug im Dienst)' },
};

export const FAHRZEUGE: Fahrzeug[] = [
  { id: 'motor', name: 'Maschinenfahrzeug unter 50 m in Fahrt', regel: 'Regel 23', laenge: 30, art: 'motor', fahrt: true, lichter: motorLichter(30), koerper: [], schall: SCHALL.motor },
  { id: 'motor-gross', name: 'Maschinenfahrzeug über 50 m in Fahrt', regel: 'Regel 23', laenge: 150, art: 'gross', fahrt: true, lichter: motorLichter(150), koerper: [], schall: SCHALL.motor },
  { id: 'motor-stopp', name: 'Maschinenfahrzeug in Fahrt, ohne Fahrt durchs Wasser', regel: 'Regel 23, 35 b', laenge: 30, art: 'motor', fahrt: false, lichter: motorLichter(30), koerper: [], schall: SCHALL.motorStopp },
  { id: 'segler', name: 'Segelfahrzeug in Fahrt', regel: 'Regel 25', laenge: 12, art: 'segel', fahrt: true, lichter: seiteHeck(12).map((x) => ({ ...x, h: x.s === 'heck' ? 1.5 : 2 })), koerper: [], schall: SCHALL.behindert },
  { id: 'segler-motor', name: 'Segler unter Motor (Maschinenfahrzeug)', regel: 'Regel 25 e', laenge: 12, art: 'segel', fahrt: true, lichter: motorLichter(12).map((x) => (x.s === 'top' ? { ...x, h: 8 } : x)), koerper: ['kegel-unten'], schall: SCHALL.motor },
  { id: 'schlepp', name: 'Schleppverband (Länge über 200 m)', regel: 'Regel 24', laenge: 30, art: 'schlepper', fahrt: true,
    lichter: [{ f: 'W', s: 'top', h: 6, x: 0.25 }, { f: 'W', s: 'top', h: 8, x: 0.25 }, { f: 'W', s: 'top', h: 10, x: 0.25 }, ...seiteHeck(30), { f: 'Y', s: 'schlepp', h: 4, x: -0.5 }], koerper: ['rhombus'], schall: SCHALL.behindert },
  { id: 'fischer', name: 'Fischendes Fahrzeug (nicht trawlend), mit Fahrt', regel: 'Regel 26', laenge: 20, art: 'fischer', fahrt: true, lichter: [rund('R', 7), rund('W', 5), ...seiteHeck(20)], koerper: ['kegel-unten', 'kegel-oben'], schall: SCHALL.behindert },
  { id: 'trawler', name: 'Trawler beim Fischen, mit Fahrt', regel: 'Regel 26', laenge: 35, art: 'fischer', fahrt: true, lichter: [rund('G', 9), rund('W', 7), { f: 'W', s: 'top', h: 11, x: -0.1 }, ...seiteHeck(35)], koerper: ['kegel-unten', 'kegel-oben'], schall: SCHALL.behindert },
  { id: 'nuc', name: 'Manövrierunfähiges Fahrzeug, mit Fahrt', regel: 'Regel 27 a', laenge: 80, art: 'gross', fahrt: true, lichter: [rund('R', 14), rund('R', 12), ...seiteHeck(80)], koerper: ['ball', 'ball'], schall: SCHALL.behindert },
  { id: 'ram', name: 'Manövrierbehindertes Fahrzeug, in Fahrt', regel: 'Regel 27 b', laenge: 60, art: 'gross', fahrt: true, lichter: [rund('R', 16), rund('W', 14), rund('R', 12), ...motorLichter(60)], koerper: ['ball', 'rhombus', 'ball'], schall: SCHALL.behindert },
  { id: 'tiefgang', name: 'Tiefgangbehindertes Fahrzeug', regel: 'Regel 28', laenge: 250, art: 'gross', fahrt: true, lichter: [rund('R', 26), rund('R', 24), rund('R', 22), ...motorLichter(250)], koerper: ['zylinder'], schall: SCHALL.behindert },
  { id: 'lotse', name: 'Lotsenfahrzeug im Dienst, in Fahrt', regel: 'Regel 29', laenge: 20, art: 'motor', fahrt: true, lichter: [rund('W', 7), rund('R', 5), ...seiteHeck(20)], koerper: [], schall: SCHALL.lotse },
  { id: 'anker', name: 'Ankerlieger unter 50 m', regel: 'Regel 30', laenge: 30, art: 'motor', fahrt: false, lichter: [rund('W', 6, 0.4)], koerper: ['ball'], schall: SCHALL.anker },
  { id: 'anker-gross', name: 'Ankerlieger über 50 m', regel: 'Regel 30', laenge: 120, art: 'gross', fahrt: false, lichter: [rund('W', 14, 0.45), rund('W', 8, -0.45)], koerper: ['ball'], schall: SCHALL.anker },
  { id: 'fest', name: 'Festgekommenes Fahrzeug', regel: 'Regel 30 d', laenge: 80, art: 'gross', fahrt: false, lichter: [rund('W', 12, 0.45), rund('W', 7, -0.45), rund('R', 16), rund('R', 14)], koerper: ['ball', 'ball', 'ball'], schall: SCHALL.fest },
];
export const fahrzeug = (id: string) => FAHRZEUGE.find((x) => x.id === id)!;

/** relativer Winkel des Beobachters zum Bug des anderen Fahrzeugs (−180 … 180, + an Steuerbord) */
export function aspekt(kurs: number, brgVomFahrzeugZumBeobachter: number): number {
  return ((((brgVomFahrzeugZumBeobachter - kurs) % 360) + 540) % 360) - 180;
}
/** ist das Licht aus diesem Aspekt zu sehen? */
export function sichtbar(l: Licht, asp: number): boolean {
  const a = Math.abs(asp);
  switch (l.s) {
    case 'rund': return true;
    case 'top': return a <= 112.5;
    // genau von vorn überlappen die Seitenlichter um ein paar Grad – man sieht beide
    case 'stb': return asp >= -3 && asp <= 112.5;
    case 'bb': return asp <= 3 && asp >= -112.5;
    case 'heck': case 'schlepp': return a >= 112.5;
  }
}
/** wie man das Fahrzeug sieht: von vorn, von Steuerbord, von Backbord, von achtern */
export function aspektName(asp: number): 'vorn' | 'stb' | 'bb' | 'achtern' {
  const a = Math.abs(asp);
  return a <= 5 ? 'vorn' : a >= 112.5 ? 'achtern' : asp > 0 ? 'stb' : 'bb';
}
export const ASPEKT_TEXT = { vorn: 'von vorn – es kommt auf uns zu', stb: 'seine Steuerbordseite', bb: 'seine Backbordseite', achtern: 'von achtern – es läuft von uns weg' };

/** Lichter im Bild querab von Steuerbord (Bug rechts), von oben nach unten; x längs wie im Katalog, y im Bild von 8 (oben)
 *  bis 50 (Deck). Senkrechte Rundumlichter mit festem Abstand, damit man sie unterscheidet: nicht maßstäblich, aber was
 *  höher sitzt, steht höher. Das Topplicht des Trawlers sitzt über den Rundumlichtern (Regel 26 b ii). */
export function lichterLage(f: Fahrzeug): { l: Licht; y: number }[] {
  const maxH = Math.max(8, ...f.lichter.map((l) => l.h)), Y = (h: number) => 50 - (h / maxH) * 42;
  const zuSehen = f.lichter.filter((l) => sichtbar(l, 90)).sort((a, b) => b.h - a.h);
  const senk = zuSehen.filter((l) => l.s === 'rund' && Math.abs(l.x) < 0.3), top = zuSehen.filter((l) => l.s === 'top');
  const oben = senk.length && top.length === 1 && top[0].h > senk[0].h ? top : [];
  const out = [...oben, ...senk].map((l, k) => ({ l, y: 8 + k * 9 }));
  let frei = 8 + out.length * 9;
  for (const l of zuSehen) if (!oben.includes(l) && !senk.includes(l)) { const y = Math.max(frei, Y(l.h)); out.push({ l, y }); frei = y + 6; }
  return out;
}

export const FARBE: Record<Farbe, string> = { W: 'weiß', R: 'rot', G: 'grün', Y: 'gelb' };
/** Lichterführung in Worten, z. B. „rot über weiß rundum; Topplicht, Seitenlichter, Hecklicht“ */
export function lichterText(f: Fahrzeug): string {
  const r = f.lichter.filter((l) => l.s === 'rund').sort((a, b) => b.h - a.h);
  const n = f.lichter.filter((l) => l.s === 'top').length;
  const teile: string[] = [];
  // Ankerlichter (vorn hoch, achtern niedrig) getrennt von senkrechten Rundumlichtern
  const anker = r.filter((l) => Math.abs(l.x) > 0.3 && l.f === 'W'), senk = r.filter((l) => !anker.includes(l));
  if (senk.length) teile.push(`${senk.map((l) => FARBE[l.f]).join(' über ')} rundum`);
  if (anker.length) teile.push(anker.length > 1 ? 'zwei weiße Ankerlichter (vorn höher)' : 'ein weißes Rundumlicht');
  if (n) teile.push(n === 1 ? 'Topplicht' : `${n} Topplichter`);
  if (f.lichter.some((l) => l.s === 'stb')) teile.push('Seitenlichter');
  if (f.lichter.some((l) => l.s === 'heck')) teile.push('Hecklicht');
  if (f.lichter.some((l) => l.s === 'schlepp')) teile.push('gelbes Schlepplicht über dem Hecklicht');
  return teile.join('; ');
}
export const KOERPER: Record<Koerper, string> = { ball: 'Ball', 'kegel-oben': 'Kegel Spitze oben', 'kegel-unten': 'Kegel Spitze unten', zylinder: 'Zylinder', rhombus: 'Rhombus' };
export const koerperText = (f: Fahrzeug) => f.koerper.join() === 'kegel-unten,kegel-oben' ? 'zwei Kegel Spitze an Spitze' : f.koerper.length ? f.koerper.map((k) => KOERPER[k]).join(' über ') : '–';
