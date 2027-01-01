// Segellehrer: führt in Sprechblasen durch die Übungen, statt über eine Karte im Bild. Wunsch des Eigners vom 2026-12-30:
// Erst nennt er nur die Aufgabe; das bleibt stehen, bis man loslegt. Dann kommt je Schritt eine Blase über die Instrumente. Sie bleibt offen, bis man
// aktiv wird: Der erste Griff an Ruder, Gas, Segel oder Leinen schließt sie, frühestens nach einer Sekunde. Darunter bleibt nur „Schritt 1 von 4“; Antippen holt sie zurück.
import { el } from '../ui/controls';

export const LEHRER = 'Enno';
/** So lange zählt ein Griff noch nicht: Er galt dem Schritt davor */
const SCHONFRIST = 1000;
/** Lesezeit (s): Faustregel rund 3 Wörter je Sekunde, dazu Zeit, um hinzusehen */
export const lesezeit = (text: string) => Math.max(5, 3 + text.trim().split(/\s+/).length / 3);

/** Was zu tun ist, noch nicht wie. Je Übung ein bis zwei Sätze */
export const AUFTRAG: Record<string, string> = {
  radeffekt: 'Fahr ein Stück rückwärts und schau, was das Heck macht. Es ist windstill.',
  aufstoppen: 'Du läufst mit gut 3 Knoten auf eine Linie zu. Bring das Boot davor zum Stehen.',
  teller: 'Dreh das Boot hier um, ohne viel Platz zu brauchen.',
  vorspring: 'Der Wind drückt uns an den Kai, vorn und achtern liegt jemand. Bring das Boot rückwärts heraus.',
  achterspring: 'Wieder drückt der Wind uns an den Kai. Diesmal soll es vorwärts aus der Lücke gehen.',
  'eindampfen-fehler': 'Jetzt machen wir absichtlich etwas falsch: Leg das Ruder verkehrt herum und schau, was passiert.',
  'box-raus': 'Der Wind weht quer zur Box. Fahr rückwärts heraus, ohne den Nachbarn zu berühren.',
  ablandig: 'Der Wind weht vom Kai weg. Leg längsseits an und mach das Boot fest.',
  'box-seitenwind': 'Fahr vorwärts in die Box. Der Wind kommt von der Seite.',
  'box-rueckwaerts': 'Heute mit dem Heck zum Steg: Fahr rückwärts in die Box und mach fest.',
  'box-ausleger': 'Leg in der Box mit dem schmalen Ausleger an. Der Wind schiebt uns zum Nachbarn.',
  boje: 'Mach das Boot vorn an der Mooringboje fest.',
  paeckchen: 'Am Kai ist kein Platz mehr. Leg dich ins Päckchen, also längsseits an ein anderes Boot.',
  mittelklampe: 'Der Wind weht vom Kai weg, und du hast nur eine Person an Deck. Leg trotzdem an.',
  kraeftedreieck: 'Halte das Boot parallel am Kai, mit nur einer Leine und der Maschine.',
  'slip-ablegen': 'Leg ab, ohne dass eine Leine in die Schraube gerät.',
  verholen: 'Der Hafenmeister will uns ein Stück weiter vorn haben. Bring das Boot dorthin, ohne Motor.',
  'wenden-dalben': 'Für einen Drehkreis ist es zu eng. Wende das Boot mit Hilfe einer Leine am Dalben.',
  liegeplatz: 'Wind 14 Knoten aus Süd. Wir wollen über Nacht bleiben und morgen früh bei gleichem Wind wieder los. Such uns einen guten Platz aus.',
  klarmachen: 'Gleich laufen wir ein. Mach das Boot klar zum Anlegen und bring es an den Kai.',
  manoeverplan: 'Der Wind weht mit 12 Knoten vom Kai weg. Sprich mit der Crew ab, wie wir in die Lücke kommen, und fahr es dann.',
  'leinen-reihenfolge': 'Am Kai setzt Strom, 0,8 Knoten nach Westen. Leg an und bring die Leinen in der richtigen Reihenfolge aus.',
  schleuse: 'Wir wollen durch die Schleuse. Lauf ein, mach fest und bring das Boot heil nach oben.',
  'schleuse-auf-strom': 'Drei Meter hinauf, und das Wasser kommt kräftig von vorn. Halt Abstand zum Obertor und hol die Vorleine laufend dicht.',
  'schleuse-ab-strom': 'Abwärts läuft das Wasser nach achtern hinaus. Fier laufend, aber lass das Boot nicht treiben.',
  'schleuse-ab-wenig': 'Nur ein Meter hinunter, der Strom ist mäßig. Gut zum Üben des Fierens.',
  ankern: 'Fünf Meter Wasser, Sandgrund, 12 Knoten aus Nord. Such einen Platz und anker so, dass es über Nacht hält.',
  gegenverkehr: 'In der engen Gasse kommt uns eine Yacht entgegen. Bring uns sicher an ihr vorbei.',
  'einfahrt-seegang': 'Draußen steht knapp ein Meter See, schräg von achtern. Bring das Boot durch die Einfahrt in den Hafen.',
  'einlaufen-nacht': 'Es ist dunkel. Finde die Einfahrt und leg das Boot längsseits an den Kai.',
  muring: 'Wir liegen heute wie im Mittelmeer: mit dem Heck zur Pier, den Bug an der Muring. Fahr das Boot an seinen Platz.',
  'muring-ab': 'Wir liegen mit dem Heck an der Pier und wollen weg. Leg ab, ohne die Muring in die Schraube zu bekommen.',
  kurse: 'Die Segel stehen, die Crew trimmt. Steuere alle Kurse einmal durch, vom Amwindkurs bis vor den Wind.',
  wende: 'Fahr eine Wende.',
  halse: 'Fahr eine Halse, ohne dass der Baum unkontrolliert herumschlägt.',
  aufschiesser: 'Halte das Boot unter Segeln an, ganz ohne Motor.',
  'boje-segel': 'Geh unter Segeln an die Mooringboje. Der Motor bleibt aus.',
  'mob-motor': 'Mensch über Bord! Hol Carla unter Motor zurück.',
  'mob-williamson': 'Mensch über Bord, und du siehst Carla nicht mehr. Bring das Boot auf der eigenen Spur zurück.',
  'mob-q-wende': 'Mensch über Bord unter Segeln. Komm ohne Halse und ohne Motor zu Carla zurück.',
  'mob-rya': 'Mensch über Bord unter Segeln. Hol Carla so zurück, wie es die britische RYA lehrt.',
  'mob-quickstop': 'Mensch über Bord unter Segeln. Hol Carla zurück und bleib dabei so nah wie möglich bei ihr.',
  'mob-halbwind': 'Mensch über Bord bei halbem Wind. Hol Carla über eine Halse zurück.',
  'mob-hamburger': 'Mensch über Bord unter Segeln. Hol Carla zurück, ohne Halse.',
  'mob-muenchner': 'Mensch über Bord, und du bist allein am Steuer. Bring das Boot unter Segeln zu Carla.',
};

/** Dasselbe für die Aufgaben in den Häfen; Einzelheiten zum Platz kommen danach aus dem Hafen */
export function aufgabenAuftrag(id: string, titel: string): string {
  if (/Muring/.test(titel)) return 'Leg dich rückwärts an die Pier und mach das Boot an der Muring fest.';
  return ({
    ablegen: 'Leg ab, ohne die Nachbarn zu berühren, und nimm die ganze Crew mit.',
    laengsseits: 'Leg am Kai an und mach das Boot fest.',
    box: 'Fahr in die freie Box und mach das Boot fest.',
    paeckchen: 'Leg dich ins Päckchen, also längsseits an ein anderes Boot, und mach dort fest.',
    traube: 'Am Kai ist alles belegt. Leg dich außen an die anderen Boote und mach dort fest.',
    quer: 'Alle Boxen sind belegt. Leg dich außen quer vor die Dalben und mach fest.',
    boje: 'Nimm die Boje auf und mach das Boot vorn daran fest.',
    ankern: 'Such dir einen Platz und anker so, dass es hält.',
    ankerauf: 'Hol den Anker auf und bring uns aus der Bucht, ohne den anderen zu nahe zu kommen.',
    mob: 'Wir sind draußen und haben Platz. Fahr los. Gleich fällt eine Boje über Bord, sie ist unser Mensch im Wasser. Hol sie zurück.',
  } as Record<string, string>)[id] ?? '';
}

export interface Lehrstand {
  /** aufgabe: im Hafen, ohne Schritte */
  id: string; art: 'uebung' | 'pruefung' | 'vorfuehrung' | 'aufgabe';
  /** nur Aufgaben: was er vorab sagt, und die Überschrift für die Leiste */
  auftrag?: string; titel?: string;
  /** Knopf für die Vorführung neben „Selbst fahren“, solange er die Aufgabe nennt; ohne: keine */
  zeigen?: string | null;
  schritt: number; von: number;
  /** Anleitung zum aktuellen Schritt; null in der Prüfung */
  text: string | null;
  frage: { text: string; optionen: { text: string; ok: boolean; why: string }[]; gewaehlt: number | null } | null;
  fehler: string | null;
  fertig: { text: string; sterne: number | null; notizen: string[]; naechste: { id: string; titel: string } | null; hier?: string | null } | null;
  /** Vorführung wartet auf „weiter“ */
  haelt: boolean;
  /** Schritt (ab 1), ab dem man nach einem Fehler neu beginnen kann; ohne: nur von vorn */
  abSchritt?: number | null;
}
export interface Lehrerwahl {
  /** Startauswahl offen: nichts tun */
  ruht: () => boolean;
  antworte: (i: number) => void; weiter: () => void; nochmal: () => void; ab: () => void; jetztDu: () => void;
  /** vor dem Loslegen: das Boot soll die Übung erst vorfahren */
  zeigen: () => void; starte: (id: string) => void; beende: () => void;
  /** nach einer Übung dasselbe Manöver im gewählten Hafen */
  hier: () => void;
  rueckblick: () => HTMLElement;
  /** Blase auf oder zu: Meldungen rücken darunter */
  verschoben: () => void;
}

const BEKANNT = 'hafen.lehrer.bekannt';
const kennt = () => { try { return localStorage.getItem(BEKANNT) === '1'; } catch { return false; } };
/** Griffe, mit denen man das Boot bedient (nicht Kamera, Karte, Wind, Ton) */
const TASTEN = /^(arrow(up|down|left|right)|[wasdqegbfvuichjonmxz89 ])$/;
const FELDER = '#helm, #right, #mobbtn, #lampbtn, .foulbtn';

export function lehrer(o: Lehrerwahl) {
  const blase = el('div', { id: 'lehrer', role: 'status', hidden: '' }), fort = el('button', { type: 'button', class: 'ls-stand', title: `Noch einmal hören, was ${LEHRER} gesagt hat` });
  const mehr = el('button', { type: 'button', class: 'ls-mehr', title: 'Alle Schritte, Vorführung, Prüfung, Beenden', 'aria-label': 'Mehr zur Übung' }, '⋯');
  const leiste = el('div', { id: 'lehrstand', hidden: '' }, fort, mehr);
  let da = false, auftrag = false, zurueck = 0, stand: Lehrstand | null = null, schluessel = '', seit = 0, satz: HTMLElement | null = null;
  const knopf = (text: string, tu: () => void, art = 'ghost') => { const b = el('button', { type: 'button', class: art }, text); b.addEventListener('click', tu); return b; };
  const karte = (auf: boolean) => { document.body.classList.toggle('lehrer-karte', auf); mehr.textContent = auf ? '✕' : '⋯'; mehr.setAttribute('aria-expanded', String(auf)); };
  const zu = () => { if (blase.hidden) return; blase.hidden = true; o.verschoben(); };
  /** bleibt stehen, bis man antwortet, weiter drückt oder neu anfängt */
  const bleibt = () => auftrag || !!stand && (!!stand.frage || !!stand.fehler || !!stand.fertig || stand.haelt);
  const loslegen = () => { auftrag = false; zurueck = 0; try { localStorage.setItem(BEKANNT, '1'); } catch { /* stellt sich dann wieder vor */ } zeichne(); };

  function ende() { da = false; auftrag = false; zurueck = 0; stand = null; zu(); leiste.hidden = true; karte(false); document.body.classList.remove('mit-lehrer'); }

  function auf() {
    const s = stand; if (!s) return;
    const kopf = el('b', {}, LEHRER, el('small', {}, ', Segellehrer')), teile: Node[] = [kopf];
    satz = null;
    if (auftrag && zurueck) {
      teile.push(el('p', {}, `Ich habe uns bis Schritt ${zurueck} gebracht. Ab hier übernimmst du.`), el('p', { class: 'ls-klein' }, 'Leg los, wenn du so weit bist.'));
    } else if (auftrag) {
      teile.push(el('p', {}, ...(kennt() ? [] : [`Moin, ich bin ${LEHRER}, dein Segellehrer. `]), s.auftrag ?? AUFTRAG[s.id] ?? ''));
      teile.push(el('p', { class: 'ls-klein' }, s.art === 'vorfuehrung' ? 'Ich zeige es dir. Tippe, dann geht es los.' : s.art === 'pruefung' ? 'Prüfung: Diesmal sage ich nicht, wie. Leg los, wenn du so weit bist.' : s.zeigen ? 'Das Boot wartet, bis du loslegst.' : 'Leg los, wenn du so weit bist.'));
      if (s.zeigen) teile.push(el('div', { class: 'ls-knoepfe' }, knopf('Selbst fahren', loslegen, 'primary'), knopf(`▶ ${s.zeigen}`, o.zeigen)));
    } else if (s.fertig) {
      teile.push(el('p', {}, s.fertig.text));
      if (s.fertig.sterne !== null) teile.push(el('p', { class: 'ls-sterne', 'aria-label': `${s.fertig.sterne} von 3 Sternen` }, '★'.repeat(s.fertig.sterne) + '☆'.repeat(3 - s.fertig.sterne)));
      if (s.fertig.notizen.length) teile.push(el('ul', {}, ...s.fertig.notizen.map((n) => el('li', {}, n))));
      teile.push(s.art === 'vorfuehrung' ? el('div', { class: 'ls-knoepfe' }, knopf('▶ Jetzt du', o.jetztDu, 'primary'), knopf('Frei fahren', o.beende))
        : (() => {
          // höchstens ein Stern: lieber gleich noch einmal, sonst im eigenen Hafen anwenden oder weiter zur nächsten
          const w = s.fertig!.naechste, wieder = (s.fertig!.sterne ?? 3) < 2, ort = s.fertig!.hier, k = [knopf('↺ Noch einmal', o.nochmal, wieder ? 'primary' : 'ghost'), ...(w ? [knopf(`▶ Nächste Übung: ${w.titel}`, () => o.starte(w.id), wieder || ort ? 'ghost' : 'primary')] : []), ...(ort ? [knopf(`▶ Jetzt ${ort}`, o.hier, wieder ? 'ghost' : 'primary')] : [])];
          return el('div', { class: 'ls-knoepfe' }, ...(wieder ? k : k.reverse()), knopf('Frei fahren', o.beende), o.rueckblick());
        })());
    } else if (s.fehler) {
      teile.push(el('p', {}, s.fehler), el('div', { class: 'ls-knoepfe' }, ...(s.abSchritt ? [knopf(`↺ Ab Schritt ${s.abSchritt}`, o.ab, 'primary')] : []), knopf(s.abSchritt ? 'Von vorn' : '↺ Noch einmal', o.nochmal, s.abSchritt ? 'ghost' : 'primary'), ...(s.art === 'vorfuehrung' ? [] : [o.rueckblick()]), knopf('Beenden', o.beende)));
    } else if (s.frage) {
      const f = s.frage, g = f.gewaehlt === null ? null : f.optionen[f.gewaehlt];
      teile.push(el('p', {}, f.text), el('div', { class: 'ls-fragen' }, ...f.optionen.map((x, i) => {
        const b = knopf(x.text, () => o.antworte(i), `ghost${f.gewaehlt === i ? (x.ok ? ' richtig' : ' falsch') : ''}`) as HTMLButtonElement; b.disabled = !!g?.ok; return b;
      })), ...(g ? [el('p', { class: 'ls-klein' }, g.ok ? '✓ ' : '✗ ', g.why)] : []));
    } else {
      satz = el('p', {}, s.text ?? ''); teile.push(satz);
      if (s.haelt) teile.push(el('div', { class: 'ls-knoepfe' }, knopf('▶ weiter', o.weiter, 'primary')));
    }
    blase.replaceChildren(...teile); blase.hidden = false; blase.scrollTop = 0; seit = performance.now();
    o.verschoben();
  }
  function zeichne() {
    const s = stand; if (!s || !da) return;
    const n = Math.min(s.schritt + 1, s.von), art = { uebung: '', pruefung: 'Prüfung · ', vorfuehrung: 'Vorführung · ', aufgabe: '' }[s.art];
    fort.replaceChildren(el('span', {}, s.fertig ? `${art}Geschafft` : s.titel ?? `${art}${n} von ${s.von}`), el('span', { class: 'ls-punkte', 'aria-hidden': 'true' }, ...Array.from({ length: s.von > 1 ? s.von : 0 }, (_, i) => el('i', { class: i < s.schritt || s.fertig ? 'war' : i === s.schritt ? 'ist' : '' }))));
    const k = [auftrag, zurueck, s.id, s.art, s.schritt, s.frage?.gewaehlt, s.fehler, !!s.fertig, s.haelt].join('|');
    if (k === schluessel) return;
    schluessel = k;
    if (!auftrag && !s.text && !s.frage && !s.fehler && !s.fertig) zu(); else auf();
  }
  const griff = (ort: boolean, los: boolean) => {
    if (!da || o.ruht() || blase.hidden || performance.now() - seit < (auftrag ? 300 : SCHONFRIST)) return;
    if (auftrag) { if (los) loslegen(); return; }
    if (ort && !bleibt() && stand?.art !== 'vorfuehrung') zu();
  };
  // Die Knöpfe in der Blase wirken beim Loslassen; bis dahin muss sie stehen bleiben
  window.addEventListener('pointerdown', (e) => { const z = e.target as Element; if (z.closest?.('#lehrer button')) return; griff(!!z.closest?.(FELDER), !z.closest?.('#topbar, #lehrstand, #lesson, #aufgabe, dialog')); }, { capture: true });
  window.addEventListener('keydown', (e) => { if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { const t = TASTEN.test(e.key.toLowerCase()); griff(t, t || (e.key === 'Enter' && !(e.target as Element).closest?.('#lehrer button'))); } }, { capture: true });
  blase.addEventListener('click', (e) => { if (!(e.target as Element).closest('button') && !bleibt() && performance.now() - seit > 300) zu(); });
  fort.addEventListener('click', () => { karte(false); if (blase.hidden) { if (stand?.text || (stand && bleibt())) auf(); } else if (!bleibt()) zu(); });
  mehr.addEventListener('click', () => karte(!document.body.classList.contains('lehrer-karte')));

  return {
    blase, leiste,
    get da() { return da; },
    /** Er hat die Aufgabe genannt, und noch hat niemand losgelegt: Die Welt wartet */
    get wartet() { return da && auftrag && !o.ruht(); },
    get offen() { return da && !blase.hidden; },
    beginne() { da = true; auftrag = true; zurueck = 0; schluessel = ''; leiste.hidden = false; document.body.classList.add('mit-lehrer'); karte(false); },
    /** Er hat bis zu diesem Schritt (ab 1) vorgefahren: Die Welt wartet, bis man loslegt */
    uebergib(schritt: number) { da = true; auftrag = true; zurueck = schritt; schluessel = ''; zeichne(); },
    /** dieselbe Übung von vorn: ohne die Aufgabe noch einmal zu nennen */
    vonVorn() { schluessel = ''; karte(false); },
    setze(s: Lehrstand) { stand = s; zeichne(); },
    /** ohne Ansage gleich loslegen (Browser-Tests) */
    ohneAnsage() { if (auftrag) { auftrag = false; zurueck = 0; zeichne(); } },
    /** laufende Werte im Text nachführen, ohne die Blase neu zu öffnen */
    text(t: string) { if (stand) stand.text = t; if (satz && satz.textContent !== t) satz.textContent = t; },
    ende,
  };
}
