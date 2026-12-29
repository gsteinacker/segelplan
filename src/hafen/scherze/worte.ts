// Scherze, die mit ein paar Worten auskommen: Anlass und kurzes Gespräch. Sachliches am 2026-12-29 nachgelesen (docs/plaene/scherze.md), der Rest ist erfunden
import type { Buehne, Scherz } from '../scherze';

type Satz = [wer: 'skipper' | 'crew' | 'zweite', text: string | ((b: Buehne) => string)];
interface Gespraech { wann: 'fest' | 'anker' | { ort: [number, number]; r: number }; saetze: Satz[]; /** Kamera: Ort, Höhe und Abstand (m) */ blick?: [x: number, y: number, hoch: number, abstand: number] }

const HIMMEL = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
const GESPRAECH: Record<string, Gespraech> = {
  // Restaurant im alten Hummerhaus (timeout.com)
  jastozera: { wann: { ort: [-29, 273], r: 130 }, saetze: [['skipper', 'Die Jastožera! Früher fuhren die Boote mit dem Hummer einfach unten ins Haus hinein. Da passen wir rein.'], ['crew', 'Skipper. Der Mast.'], ['skipper', 'Dann essen wir eben draußen.']] },
  hummer: { wann: { ort: [-39, -155], r: 95 }, saetze: [['crew', 'Da hängen Hummer im Käfig am Steg. Der eine guckt mich an. Ich nenn ihn Horst.'], ['skipper', 'Prima. Einmal Horst mit Spaghetti, bitte.'], ['crew', 'Ich glaub, ich nehm den Salat.']] },
  grill: { wann: 'anker', saetze: [['crew', 'Riecht ihr den Grill? Das kommt aus der Konoba am Strand.'], ['skipper', 'Anker hält, Wind passt, Beiboot klar. Ich hab das natürlich wegen des Ankergrunds ausgesucht.']] },
  veere: { wann: 'fest', saetze: [['skipper', 'Campveerse Toren! Da wird seit rund fünfhundert Jahren gezapft. Und wir kommen kurz vor Küchenschluss.'], ['crew', 'Wilhelm von Oranien hat da 1575 Hochzeit gefeiert. Der hat bestimmt reserviert.']] },
  terschelling: { wann: 'fest', saetze: [['crew', 'Wir gehen nur kurz rüber ins De Zeevaart. Auf ein Bier!'], ['skipper', 'Nur kurz. So wie letztes Mal. Da war Flut, als ihr gegangen seid. Und beim nächsten Hochwasser auch.']] },
  semaphor: { blick: [188, -140, 13, 28], wann: { ort: [188, -140], r: 170 }, saetze: [['skipper', (b) => `Der Semaphor! Das kann ich noch lesen: Helgoland ${HIMMEL[(b.windAus / 45 + 4.5) % 8 | 0]}, Stärke ${b.windKn > 10 ? 'zwei' : 'acht'}. Und Borkum … hat zu.`], ['crew', (b) => `Skipper, hier weht es aus ${HIMMEL[(b.windAus / 45 + 0.5) % 8 | 0]}. Du liest das von hinten.`], ['skipper', 'Von See aus stimmt es.']] },
  krane: { blick: [100, -110, 24, 150], wann: { ort: [100, -110], r: 420 }, saetze: [['crew', (b) => b.nacht ? 'Guck mal, die Werftkrane leuchten! Alle acht, in Bunt!' : 'Das sind die Krane, die abends bunt leuchten. Komm im Dunkeln noch mal her!'], ['skipper', (b) => b.nacht ? 'Und ich krieg Ärger, wenn ich im Hafen das Deckslicht anlasse.' : 'Abends sitz ich im Cockpit. Die sollen herkommen.']] },
  almanak: { wann: 'fest', saetze: [['crew', (b) => `Ich hab den Enkhuizer Almanak gekauft! Für heute steht da: ${b.windKn > 11 ? '„Windstille, gut zum Wäschetrocknen.“' : '„Schwerer Sturm, bleiben Sie im Bett.“'}`], ['skipper', 'Den drucken sie hier seit Jahrhunderten. Irgendwann stimmt er. Man muss nur warten können.']] },
};

export function gespraech(id: keyof typeof GESPRAECH): Scherz {
  const { wann, saetze, blick } = GESPRAECH[id]; let t = 0, i = 0;
  return {
    schritt(b, dt) {
      if (i >= saetze.length) return;
      const da = i > 0 || (!b.bier && (wann === 'fest' ? b.festeLeinen >= 2 && b.fahrt < 0.15 : wann === 'anker' ? b.ankert && b.fahrt < 0.5 : Math.hypot(b.x - wann.ort[0], b.y - wann.ort[1]) < wann.r));
      t = da ? t + dt : 0;
      if (t < (i ? 6.5 : 4)) return;
      if (!i && blick) b.schau(blick[0], blick[1], 9, blick[2], blick[3]);
      t = 0; const [wer, was] = saetze[i++], text = typeof was === 'string' ? was : was(b);
      if (wer === 'skipper') b.skipperSagt(text); else b.crew(text);
    },
  };
}
