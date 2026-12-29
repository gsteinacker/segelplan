// Scherze, die mit ein paar Worten auskommen: Anlass und kurzes Gespräch. Sachliches am 2026-12-29 nachgelesen (docs/plaene/scherze.md), der Rest ist erfunden
import type { Buehne, Scherz } from '../scherze';
import { merke } from './satt';

type Satz = [wer: 'skipper' | 'crew' | 'zweite', text: string | ((b: Buehne) => string)];
interface Gespraech { wann: 'fest' | 'anker' | { ort: [number, number]; r: number }; saetze: Satz[]; /** Kamera: Ort, Höhe und Abstand (m) */ blick?: [x: number, y: number, hoch: number, abstand: number] }

const HIMMEL = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
const GESPRAECH: Record<string, Gespraech> = {
  grill: { blick: [-539, -556, 5, 36], wann: 'anker', saetze: [['crew', 'Riecht ihr den Grill? Das kommt aus der Konoba am Strand.'], ['skipper', 'Anker hält, Wind passt, Beiboot klar. Ich hab das natürlich wegen des Ankergrunds ausgesucht.']] },
  veere: { wann: 'fest', saetze: [['skipper', 'Campveerse Toren! Da wird seit rund fünfhundert Jahren gezapft. Und wir kommen kurz vor Küchenschluss.'], ['crew', 'Wilhelm von Oranien hat da 1575 Hochzeit gefeiert. Der hat bestimmt reserviert.']] },
  terschelling: { wann: 'fest', saetze: [['crew', 'Wir gehen nur kurz rüber ins De Zeevaart. Auf ein Bier!'], ['skipper', 'Nur kurz. Letztes Mal war Hochwasser, als ihr los seid. Und als ihr wiederkamt, war auch Hochwasser. Nur halt das nächste.']] },
  semaphor: { blick: [188, -140, 13, 28], wann: { ort: [188, -140], r: 170 }, saetze: [['skipper', (b) => `Der Semaphor! Das kann ich noch lesen: Helgoland ${HIMMEL[(b.windAus / 45 + 4.5) % 8 | 0]}, Stärke ${b.windKn > 10 ? 'zwei' : 'acht'}. Und Borkum … hat zu.`], ['crew', (b) => `Skipper, hier weht es aus ${HIMMEL[(b.windAus / 45 + 0.5) % 8 | 0]}. Du liest das von hinten.`], ['skipper', 'Von See aus stimmt es.']] },
  krane: { blick: [100, -110, 24, 150], wann: { ort: [100, -110], r: 420 }, saetze: [['crew', (b) => b.nacht ? 'Guck mal, die Werftkrane leuchten! Alle acht, in Bunt!' : 'Das sind die Krane, die abends bunt leuchten. Komm im Dunkeln noch mal her!'], ['skipper', (b) => b.nacht ? 'Und ich krieg Ärger, wenn ich im Hafen das Deckslicht anlasse.' : 'Abends sitz ich im Cockpit. Die sollen herkommen.']] },
  almanak: { wann: 'fest', saetze: [['crew', (b) => `Ich hab den Enkhuizer Almanak gekauft! Für heute steht da: ${b.windKn > 11 ? '„Windstille, gut zum Wäschetrocknen.“' : '„Schwerer Sturm, bleiben Sie im Bett.“'}`], ['skipper', 'Den drucken sie hier seit Jahrhunderten. Irgendwann stimmt er. Man muss nur warten können.']] },
  // Regatten und Klassikertreffen
  vindoe: { wann: 'fest', saetze: [['skipper', 'Ærøskøbing! Hier ist das Vindö-Treffen. Mahagoni, so weit das Auge reicht, und jeder erzählt, wie viele Schichten Lack er drauf hat.'],
    ['crew', (b) => /Vindö/.test(b.schiff.typ) ? 'Und wir gehören dazu! Ich poliere schon mal die Winschen.' : 'Wir legen uns ganz nach hinten und tun so, als hätten wir auch lackiert.']] },
  silverrudder: { wann: 'fest', saetze: [['skipper', 'Hier startet im September das Silverrudder. Einmal rund um Fünen, und in jedem Boot sitzt genau einer.'], ['crew', 'Ganz allein? Und mit wem schimpft der dann?']] },
  oehavet: { wann: 'fest', saetze: [['skipper', '„Øhavet på tværs“, quer durch die Inselsee: Da segeln die Klassiker von hier über Ærøskøbing nach Svendborg.'], ['crew', 'Quer durch? Bei den Untiefen? Die haben Mut. Oder wenig Tiefgang.']] },
  rumregatta: { wann: 'fest', saetze: [['skipper', 'An Himmelfahrt ist hier Rumregatta, alles voller Gaffelsegler. Das Motto: „Lieber heil und Zweiter als kaputt und breiter.“'], ['crew', 'Den guten Rum kriegt der Zweite? Skipper, da haben wir ja endlich mal eine Chance!']] },
  nordseewoche: { wann: 'fest', saetze: [['skipper', 'Zu Pfingsten ist hier Nordseewoche. Rund Helgoland, seit 1925. Da kommst du trockenen Fußes über den ganzen Hafen, von Boot zu Boot.'], ['crew', 'Und wer morgens als Erster loswill, liegt garantiert ganz innen.']] },
  klipperrace: { wann: 'fest', saetze: [['skipper', 'Beim Klipperrace segeln hier die alten Frachtsegler um die Wette. Seitenschwerter so groß wie unser Deck.'], ['crew', 'Und wer hat da Vorfahrt?'], ['skipper', 'Die.']] },
  skutsjes: { wann: 'fest', saetze: [['skipper', 'Skûtsjesilen! Im Sommer kämpfen hier vierzehn alte Frachtkähne um die Meisterschaft. Die Friesen nehmen das sehr ernst.'], ['crew', 'Frachtkähne? Die sind schneller als wir, oder?'], ['skipper', 'Kein Kommentar.']] },
  // Wunsch des Eigners; seit 2025 ohne den alten Betreiber (yacht.de, gelesen 2026-12-29)
  // Der Gravensteiner kommt von hier, das Schloss ist seit 1935 Sommersitz der Königsfamilie (en.wikipedia.org, lex.dk, gelesen 2026-12-29)
  gravensteiner: { blick: [100, 40, 4, 40], wann: 'fest', saetze: [['crew', 'Gråsten heißt auf Deutsch Gravenstein. Wie der Apfel!'], ['skipper', 'Der kommt ja auch von hier. Und im Sommer wohnt die Königsfamilie im Schloss.'], ['crew', 'Dann bitte ordentlich aufschießen. Falls jemand guckt.']] },
  giftbude: { blick: [128, 133, 3, 30], wann: 'fest', saetze: [['crew', 'Wer kommt mit in die Giftbude? Vor der Tür sitzen und Boote gucken!'], ['skipper', 'Die gute alte Giftbude … leider geschlossen. War immer so nett hier.'], ['crew', 'Dann setzen wir uns eben selbst vor die Tür. Boote gucken kostet nichts.']] },
  viska: { wann: 'fest', saetze: [['skipper', 'Im Herbst kommt die Viška regata aus Split herüber. Letztens waren das über tausend Segler auf einen Schlag.'], ['crew', 'Tausend Segler. Und wie viele Duschen?']] },
  batana: { wann: 'fest', saetze: [['skipper', 'Im Juni segeln hier die alten Holzboote um die Wette, die Batanas. Flacher Boden, bunte Segel.'], ['crew', 'Schön bunt. Und wir mit unserem weißen Bettlaken.']] },
  classicweek: { wann: 'anker', saetze: [['skipper', 'Zur Classic Week lagen hier in der Dyvig die Klassiker. Rund zweihundert waren in jenem Jahr dabei, alles Lack und Messing.'], ['crew', 'Dann lass uns bloß weit weg ankern. So viel Politur haben wir nicht an Bord.']] },
};

export function gespraech(id: keyof typeof GESPRAECH): Scherz {
  const { wann, saetze, blick } = GESPRAECH[id]; let t = 0, i = 0;
  return {
    schritt(b, dt) {
      if (i >= saetze.length) return;
      const da = i > 0 || (!b.bier && (wann === 'fest' ? b.festeLeinen >= 2 && b.fahrt < 0.15 : wann === 'anker' ? b.ankert && b.fahrt < 0.5 : Math.hypot(b.x - wann.ort[0], b.y - wann.ort[1]) < wann.r));
      t = da ? t + dt : 0;
      if (t < (i ? 6.5 : 4)) return;
      if (!i) merke(`wort-${id}`);
      if (!i && blick) b.schau(blick[0], blick[1], 9, blick[2], blick[3]);
      t = 0; const [wer, was] = saetze[i++], text = typeof was === 'string' ? was : was(b);
      if (wer === 'skipper') b.skipperSagt(text); else b.crew(text);
    },
  };
}
