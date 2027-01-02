import type { BoatPreset } from './types';

// Bootsdaten. Wo eine Quelle angegeben ist, stammen die Hauptmaße von dort.
// "Richtwerte" sind aus dem Gedächtnis/typischen Werten der Epoche abgeleitet und nicht gegengeprüft.
const ft = 0.3048;

export const BOATS: BoatPreset[] = [
  {
    id: 'vindo50ketch',
    name: 'Vindö 50 Ketsch',
    year: '1979',
    designer: 'Carl Andersson',
    source: 'Daten der Auguste von Orust (Vindö 50 SL Ketsch) nach auguste-von-orust.de (Technische Daten): LOA 10,65 m, LWL 8,45 m, Breite 3,15 m, Tiefgang 1,60 m, Verdrängung 6,8 t, Ballast 2,4 t, Masthöhe ≈ 14 m über WL, Segelfläche ≈ 50 m²',
    note: 'Vorbild ist die Auguste von Orust (Baunummer 1450, gebaut 1979 bei Nötesunds Varv auf Orust). Großrigg nach Vindö 50 (Keel Index), Vorstaghöhe an die Masthöhe angepasst, Besan so bemessen, dass die Nennsegelfläche (Groß + Vorsegeldreieck + Besan) ≈ 50 m² ergibt. Lateralplan an Törnberichte kalibriert: unter Vollzeug und unter Genua 2 + Besan ausgewogen, in 6-Bft-Böen 25–30° Krängung bei > 6 kn. Besanposition, Baumhöhen und Freibord geschätzt. Propeller: 15″-Drehflügelpropeller mit 4 Flügeln (SPW), wie für die Auguste geplant. Motor 30 PS, Propeller rechtsdrehend (Radeffekt achteraus: Heck nach Backbord).',
    hull: {
      loa: 10.65, lwl: 8.45, beam: 3.15, bwl: 2.66, draft: 1.6,
      displacement: 6800, ballast: 2400, freeboard: 1.0, keel: 'langkiel', stern: 'spiegel',
      bowThruster: true, // im Hafen oft nachgerüstet; kleinere Boote ohne
      clrFromBow: 0.58, hullColor: '#f1f1ec',
      // Nach Fotos der Auguste (Dezember 2026); Längen aus einer Seitenansicht abgegriffen, auf etwa 10 cm genau
      optik: {
        rumpf: 'lack', deck: 'teak', aufbau: 'mahagoni', dach: 'teak', leisten: 'teak', fenster: 'einzeln', reling: true, streifen: '#8f8a7c', streifenLage: [0.17, 0.182],
        kajuete: { von: 0.2, schraege: 0.42, rund: true, fenster: [[0.268, 0.36], [0.347, 0.36], [0.43, 0.36], [0.522, 0.5], [0.612, 0.5]], luken: [[0.247, 0.6], [0.492, 0.46]] },
        plicht: [0.655, 0.797], rad: 0.768, achterkajuete: [0.8, 0.936], sprayhood: '#cbb78f', heckleiter: true, hecktasche: true,
      }, sectionFullness: 2.0,
      prop: 'drehfluegel4', propDiameter: 15 * 0.0254,
      enginePower: 30 * 0.7355, propHand: 'rechts', // 30 PS, rechtsdrehend
    },
    rig: {
      rigType: 'ketsch', I: 12.0, J: 13.6 * ft, P: 9.8, E: 3.8,
      mastFromBow: 13.6 * ft + 0.45, boomHeight: 1.0, mastHeightFactor: 1, fractional: 1,
      headsailOverlap: 1.35, handling: 'rollfock', furl: 0, secondJib: 'keine', cloth: 'dacron_alt',
      mainReef: 0, mainRoach: 0.04, bowsprit: 0,
      mizzen: { P: 5.6, E: 2.5, mastFromBow: 8.9 },
    },
    // optimierter Trimm für 12 kn wahren Wind, TWA 50° (5,3 kn, 14° Krängung)
    startTrims: {
      main: { sheet: 15.5, twist: 6.5, camber: 0.113, draft: 0.45 },
      jib: { sheet: 23.7, twist: 13.4, camber: 0.12, draft: 0.39 },
      mizzen: { sheet: 10.5, twist: 14, camber: 0.1, draft: 0.44 },
    },
  },
  {
    id: 'vindo50',
    name: 'Vindö 50',
    year: '1974',
    designer: 'Carl Andersson',
    source: 'Rumpf wie die Vindö 50 Ketsch (auguste-von-orust.de); Rigg I/J/P/E nach Keel Index (keelindex.com/boat/vindo-50)',
    note: 'Toppgetakelte Slup mit Langkiel, derselbe Rumpf wie die Ketsch. Verdrängung ≈ 6,6 t nach Angaben aus der Vindö-50-Flotte (Keel Index nennt nur 5,2 t, vermutlich leer). Baumhöhe und Freibord geschätzt.',
    hull: {
      loa: 10.65, lwl: 8.45, beam: 3.15, bwl: 2.66, draft: 1.6,
      displacement: 6600, ballast: 2400, freeboard: 1.0, keel: 'langkiel', stern: 'spiegel',
      bowThruster: true, // im Hafen oft nachgerüstet; kleinere Boote ohne
      clrFromBow: 0.58, hullColor: '#f4f1e8',
      optik: { rumpf: 'lack', deck: 'teak', aufbau: 'mahagoni', dach: 'teak', leisten: 'mahagoni', fenster: 'einzeln', reling: true, spiegel: 'mahagoni', streifen: '#7a2f1a', wasserpass: '#7a2f1a' }, sectionFullness: 2.0,
    },
    rig: {
      rigType: 'slup_topp', I: 38.6 * ft, J: 13.6 * ft, P: 35.3 * ft, E: 13.3 * ft,
      mastFromBow: 13.6 * ft + 0.45, boomHeight: 1.0, mastHeightFactor: 1, fractional: 1,
      headsailOverlap: 1.35, handling: 'rollfock', furl: 0, secondJib: 'keine', cloth: 'dacron_alt',
      mainReef: 0, mainRoach: 0.04, bowsprit: 0,
    },
  },
  {
    id: 'vindo40',
    name: 'Vindö 40',
    year: '1976',
    designer: 'Carl Andersson',
    source: 'Länge, Wasserlinie, Breite, Tiefgang, Verdrängung und Ballast nach Keel Index (keelindex.com/boat/vindo-40), andere Quellen nennen 4,6 t; Mast, Segel, Kajüte, Fenster und Plicht aus zwei Segelrissen abgegriffen (YACHT, listingsport.com), auf etwa 5 % genau; Motor, Freibord und Wasserlinienbreite geschätzt',
    note: 'Die kleinere Schwester der Vindö 50, 1970 bis 1982 auf Orust gebaut: Langkieler mit Kunststoffrumpf, Teakdeck, Mahagoniaufbau und hohem Süll um die Plicht. Toppgetakelte Slup mit rund 40 m² am Wind. Ohne Bugstrahlruder.',
    hull: {
      loa: 9.43, lwl: 7.5, beam: 2.95, bwl: 2.5, draft: 1.4,
      displacement: 5200, ballast: 1900, freeboard: 0.93, keel: 'langkiel', stern: 'spiegel',
      clrFromBow: 0.55, hullColor: '#f3f1e9', enginePower: 25 * 0.7355, // 25 PS: Richtwert für Boote dieser Größe und Zeit; Lateralschwerpunkt ohne Ruder aus dem Riss
      // Nach Fotos zweier Boote und dem Riss in der YACHT (Januar 2027)
      optik: { form: { steven: 1.25, stevenform: 1.2, schaerfe: 0.85, heck: 1.15, heckbreite: 0.42, heckhoehe: 0.38, spiegel: -0.14 },
        rumpf: 'lack', deck: 'teak', aufbau: 'mahagoni', dach: 'teak', leisten: 'teak', fenster: 'einzeln', reling: true, wasserpass: '#1d1f2a', unterwasser: '#7a1c24',
        kajuete: { von: 0.225, schraege: 0.42, hoehe: 1.05, rund: true, fenster: [[0.321, 0.4], [0.388, 0.37], [0.454, 0.37], [0.539, 0.6], [0.635, 0.53]], luken: [[0.3, 0.52]] },
        plicht: [0.712, 0.895], rad: 0.837, suell: 0.3, holzrad: true, mast: '#c9b273', sprayhood: '#d8cdb4', hecktasche: true,
      },
      sectionFullness: 2.0, steering: 'rad',
    },
    rig: {
      rigType: 'slup_topp', I: 11.8, J: 3.6, P: 10.3, E: 3.6, mastFromBow: 3.85, boomHeight: 1.25,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.35, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_alt', mainReef: 0, mainRoach: 0.04, bowsprit: 0,
    },
  },
  {
    id: 'folkeboot',
    name: 'Nordisches Folkeboot',
    year: '1942',
    designer: 'Tord Sundén / Jac Iversen',
    source: 'Richtwerte; Aussehen nach Fotos (Wikimedia Commons)',
    note: 'Klinkergebaut, 3/4-Rigg, Langkiel, geneigter Spiegel mit angehängtem Ruder.',
    hull: {
      loa: 7.64, lwl: 5.9, beam: 2.2, bwl: 1.85, draft: 1.2, displacement: 1930, ballast: 1000,
      freeboard: 0.75, keel: 'langkiel', stern: 'spiegel', clrFromBow: 0.55, hullColor: '#e8dcc4',
      // Rumpfton, Kajüte, Fenster und Plicht nach Fotos von Holzbooten bei Wikimedia Commons abgegriffen (Januar 2027)
      optik: { form: { steven: 1.15, stevenform: 1.4, schaerfe: 0.85 },
        rumpf: 'klinker', holzton: '#b4621c', deck: 'teak', aufbau: 'mahagoni', leisten: 'mahagoni', fenster: 'bullaugen', reling: false, spiegel: 'mahagoni', heckruder: true, scheuerleiste: 0, wasserpass: '#f2efe4', unterwasser: '#7a2418', persenning: '#e6dfcc',
        kajuete: { von: 0.315, hoehe: 0.74, rund: true, fenster: [[0.392, 0.2], [0.475, 0.2], [0.557, 0.2]] }, plicht: [0.63, 0.865],
      },
      sectionFullness: 1.8,
    },
    rig: {
      rigType: 'slup_frak', I: 6.4, J: 2.35, P: 7.7, E: 3.4, mastFromBow: 2.75, boomHeight: 0.7,
      mastHeightFactor: 1, fractional: 0.78, headsailOverlap: 1.0, handling: 'stagreiter', furl: 0,
      secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.06, bowsprit: 0,
    },
  },
  {
    id: 'contessa32',
    name: 'Contessa 32',
    year: '1971',
    designer: 'David Sadler',
    source: 'Richtwerte; Kiellänge geschätzt; Aussehen nach Riss und Fotos bei Yachtsnet',
    note: 'Seegängige Toppslup, Kurzkiel mit Skeg-Ruder. Rund 750 Boote, die meisten von Jeremy Rogers in Lymington.',
    hull: {
      loa: 9.75, lwl: 7.32, beam: 2.9, bwl: 2.4, draft: 1.68, displacement: 4300, ballast: 1950,
      freeboard: 0.95, keel: 'kurzkiel', kielSehne: 2.6, stern: 'spiegel', clrFromBow: 0.54, hullColor: '#1d2f5e',
      // Kajüte, Fenster und Plicht aus dem Seitenriss bei Yachtsnet abgegriffen, Aussehen nach Fotos von fünf Booten (Januar 2027)
      optik: { form: { steven: 1.53, stevenform: 1.15, schaerfe: 0.85, heck: 0.78, heckbreite: 0.46, heckhoehe: 0.42, spiegel: 0.34 },
        rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'teak', fenster: 'einzeln', reling: true, plichtTeak: true, streifen: '#e9e6dc', streifenLage: [0.14, 0.165], unterwasser: '#7a1c1c',
        kajuete: { von: 0.222, schraege: 0.75, hoehe: 0.82, fenster: [[0.292, 0.32], [0.366, 0.34], [0.503, 0.56], [0.612, 0.56]], luken: [[0.33, 0.5]] }, plicht: [0.704, 0.89], suell: 0.24, scheuerleiste: 0, sprayhood: '#1f4a94',
      },
      sectionFullness: 2.1,
    },
    rig: {
      rigType: 'slup_topp', I: 12.0, J: 3.84, P: 10.4, E: 3.35, mastFromBow: 4.2, boomHeight: 0.9,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.5, handling: 'stagreiter', furl: 0,
      secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.04, bowsprit: 0,
    },
  },
  {
    id: 'avenir',
    name: 'Avenir',
    year: '1964',
    designer: 'E. G. van de Stadt',
    source: 'Register Klassischer Yachten, Schwesterschiff Hella, Baunummer 228 von 1967 (Länge, Wasserlinie, Breite, Tiefgang, Verdrängung, Motor); Ballast nach einer Verkaufsanzeige; Rigg aus einem Foto unter Segeln abgegriffen (etwa 5 % genau); Wasserlinienbreite, Freibord, Kiellänge und Propeller geschätzt',
    note: 'Erste Aluminiumserie der niederländischen Werft Huisman, gebaut ab 1964: Rumpf aus Aluminium, Deck und Fußreling aus Holz. Kurzer Kiel und freies Ruder, Pinne, Toppslup. Rückwärts läuft sie gut und gehorcht dem Ruder; so ist auch der Radeffekt eingestellt (Erfahrung eines Seglers, nicht gemessen).',
    hull: {
      loa: 9.16, lwl: 7.32, beam: 2.73, bwl: 2.35, draft: 1.42, displacement: 4500, ballast: 1800,
      freeboard: 0.95, keel: 'flossenkiel', stern: 'spiegel', clrFromBow: 0.52, hullColor: '#f5f5f2',
      optik: {
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', dach: 'teak', leisten: 'mahagoni', fenster: 'einzeln', reling: true, wasserpass: '#a3201f', unterwasser: '#5a1614', fussreling: 0.13,
        kajuete: { von: 0.2, schraege: 0.35, hoehe: 0.8, stufe: 0.4, fenster: [[0.25, 0.34], [0.302, 0.34], [0.354, 0.34], [0.488, 1.15]], luken: [[0.262, 0.42]] },
        plicht: [0.578, 0.9], sprayhood: '#20399a', hecktasche: true,
      },
      sectionFullness: 2.0, steering: 'pinne', prop: 'fest2', enginePower: 27 * 0.7355, propHand: 'rechts',
      manoeuvre: { walk: 0.4 },
    },
    rig: {
      rigType: 'slup_topp', I: 9.75, J: 2.6, P: 8.5, E: 3.5, mastFromBow: 2.85, boomHeight: 1.2,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.35, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.04, bowsprit: 0,
    },
  },
  {
    id: 'fellowship28',
    name: 'Fellowship 28',
    year: '1976',
    designer: 'Gebr. de Kloet',
    source: 'listingsport.com (Fellowship 28): LOA 28,22 ft, LWL 23,62 ft, Breite 8,69 ft, Verdrängung 7937 lb, Ballast 3527 lb Eisen, Segelfläche 283 ft²; Tiefgang 1,10 m nach Verkaufsanzeigen (boatauction.com). I/J/P/E geschätzt. Aussehen nach Verkaufsfotos (boatauction.com).',
    note: 'Niederländische Toppslup der Werft Gebr. de Kloet (1976–1994): schmal, schwer und mit 44 % Ballastanteil steif, gemäßigter Langkiel mit freistehendem Ruder und Wellenantrieb: Mit dem Radeffekt dreht sie auf engem Raum sehr gut – ein Küstenkreuzer fürs Wattenmeer und IJsselmeer. Riggmaße sind nicht veröffentlicht und so geschätzt, dass sie die Nennsegelfläche von 26,3 m² ergeben. Freibord, Mastposition, Kiellänge und Lateralschwerpunkt geschätzt, Radeffekt nach Erfahrung eines Seglers eingestellt.',
    hull: {
      loa: 8.6, lwl: 7.2, beam: 2.65, bwl: 2.2, draft: 1.1, displacement: 3600, ballast: 1600,
      kielSehne: 2.9, enginePower: 10, prop: 'fest3', manoeuvre: { walk: 2 }, // Volvo MD7 bzw. Yanmar 2GM20, Welle
      freeboard: 0.85, keel: 'flossenkiel', stern: 'spiegel', clrFromBow: 0.5, hullColor: '#f3f1ea',
      // Kajüte, Fenster, Plicht und Farben nach Verkaufsfotos dreier Boote abgegriffen (Januar 2027), Lage auf wenige Prozent genau
      optik: { form: { steven: 1.05, stevenform: 1.15, schaerfe: 0.8, heck: 0.35, heckbreite: 0.68, heckhoehe: 0.22, spiegel: 0.04 },
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', leisten: 'teak', fenster: 'einzeln', reling: true, plichtTeak: true, streifen: '#1b1c1f', streifenLage: [0.15, 0.25], wasserpass: '#1b1c1f', unterwasser: '#23272d', mast: '#c8ab6c',
        kajuete: { von: 0.255, schraege: 0.45, hoehe: 0.84, stufe: 0.455, fenster: [[0.318, 0.13], [0.365, 0.34], [0.428, 0.3], [0.522, 0.66, 0.3], [0.614, 0.6, 0.3]], luken: [[0.325, 0.52]] }, plicht: [0.68, 0.9], suell: 0.24, sprayhood: '#5d6266',
      },
      sectionFullness: 2.2,
    },
    rig: {
      rigType: 'slup_topp', I: 9.7, J: 3.05, P: 8.8, E: 2.65, mastFromBow: 3.4, boomHeight: 0.9,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.35, handling: 'stagreiter', furl: 0,
      secondJib: 'keine', cloth: 'dacron_alt', mainReef: 0, mainRoach: 0.04, bowsprit: 0,
    },
  },
  {
    id: 'hr352',
    name: 'Hallberg-Rassy 352',
    year: '1978',
    designer: 'Olle Enderlein',
    source: 'Hallberg-Rassy (Datenblatt, Segelriss und Fotos), Yachtsnet, Yachting Monthly; Kiellänge, Mast, Baum und Vorsegeldreieck aus dem Riss abgelesen, Freibord und Wasserlinienbreite geschätzt',
    note: 'Fahrtenyacht mit Mittelcockpit und Achterkajüte. Langer Flossenkiel mit Skeg: kursstabil, aber mit kräftigem Radeffekt und träge auf engem Raum.',
    hull: {
      loa: 10.54, lwl: 8.7, beam: 3.38, bwl: 2.85, draft: 1.67, displacement: 6700, ballast: 3000,
      freeboard: 1.15, keel: 'kurzkiel', kielSehne: 3.7, stern: 'spiegel', clrFromBow: 0.56, hullColor: '#f6f6f2',
      // Nach dem Segelriss der Werft und Fotos von vier Booten (Januar 2027), Lagen auf etwa 1 % der Länge genau
      optik: { form: { steven: 1.27, stevenform: 1.15, schaerfe: 0.8, heck: 0.45, heckbreite: 0.68, heckhoehe: 0.08, spiegel: -0.15 },
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', dach: 'teak', leisten: 'mahagoni', fenster: 'rumpf', reling: true, mittelcockpit: true,
        kajuete: { von: 0.283, hoehe: 0.8, luken: [[0.335, 0.42], [0.49, 0.5]] }, plicht: [0.628, 0.815], suell: 0.22, rad: 0.761, radsaeule: true,
        rumpffenster: [0.34, 0.474, 0.618, 0.821], streifen: '#1b2850', streifenLage: [0.07, 0.49], scheuerleiste: 0.53, wasserpass: '#1b2850', unterwasser: '#7a1c24', sprayhood: '#d6ccb6',
      },
      bowThruster: true, // im Hafen oft nachgerüstet; kleinere Boote ohne
      enginePower: 32, manoeuvre: { walk: 1.8 }, // Volvo 2003T, 43 PS; „copious prop walk“ (Yachting Monthly), Propeller im Ausschnitt vor dem Skeg
      sectionFullness: 2.2,
    },
    rig: {
      rigType: 'slup_topp', I: 13.1, J: 4.0, P: 11.7, E: 4.2, mastFromBow: 4.25, boomHeight: 1.35,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.4, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_alt', mainReef: 0, mainRoach: 0, bowsprit: 0,
    },
  },
  {
    id: 'so349',
    name: 'Sun Odyssey 349',
    year: '2014',
    designer: 'Marc Lombard',
    source: 'Jeanneau, Boat-Specs, Wikipedia und Tests (Yachting Monthly, YACHT, Sail); Wasserlinienbreite, Freibord, Rudergröße und Propellerdurchmesser geschätzt',
    note: 'Fahrtenyacht mit breitem Heck, Kimmkante und tiefem Kiel (1,98 m). Zwei Ruder: Der Schraubenstrahl trifft sie nicht, das Boot dreht erst mit Fahrt. Ohne Fahrt dreht der Wind sie schnell mit dem Heck in den Wind; das und der kräftige Radeffekt sind nach Erfahrung eines Seglers eingestellt.',
    hull: {
      loa: 10.34, lwl: 9.4, beam: 3.44, bwl: 3.0, draft: 1.98, displacement: 5340, ballast: 1580,
      freeboard: 1.25, keel: 'bulbkiel', stern: 'modern', clrFromBow: 0.47, hullColor: '#ffffff',
      // Kajüte, Fenster, Plicht und Farben nach Fotos eines Boots bei Wikimedia Commons abgegriffen (Januar 2027)
      optik: { form: { steven: 0.1, schaerfe: 0.82, heck: 0.3, heckhoehe: 0.05, spiegel: 0.12 },
        rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'alu', teakreling: true, fenster: 'band', reling: true, plichtTeak: true, scheuerleiste: 0, streifen: '#a9abab', streifenLage: [0.3, 0.315], wasserpass: '#4b3d36', unterwasser: '#23272c',
        kajuete: { von: 0.2, schraege: 2.7, luken: [[0.3, 0.5]] }, plicht: [0.6, 0.965], rad: 0.865, schwarzrad: true, tisch: 0.765, rumpffenster: [[0.445, 0.74, 0.17]], sprayhood: '#a39682',
      },
      sectionFullness: 3.2, prop: 'falt', enginePower: 21 * 0.7355, drehzahl: [850, 3600], steering: 'rad', doppelruder: true, // Yanmar 3YM20, 21 PS, Welle
      bowThruster: true, // Zusatzausstattung, Schub geschätzt
      // walk und windHebel nach Rückmeldung eines Seglers mit SO 349 (Dezember 2026), geschätzt und nicht gemessen
      manoeuvre: { astern: 1.35, walk: 1.6, windHebel: 0.1 },
    },
    rig: {
      rigType: 'slup_frak', I: 13.28, J: 3.77, P: 12.4, E: 4.15, mastFromBow: 4.1, boomHeight: 1.2,
      mastHeightFactor: 1, fractional: 0.9, headsailOverlap: 1, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.13, bowsprit: 0,
    },
  },
  {
    id: 'sunbeam40',
    name: 'Sunbeam 40',
    year: '≈1988',
    designer: 'Miglitsch',
    source: 'Yacht-Zertifikat der Werft Schöchl von 1989 (Maße, Verdrängung, Ballast, Segelflächen, Masthöhe, Motor, Propeller) und Fotos eines Eigners; Kiel und Ruder nach einem Foto an Land; Lage der Plicht, Überhänge und Rigg aus Fotos und Segelflächen abgeleitet',
    note: 'Österreichische Fahrtenyacht der Werft Schöchl: S-Spant, gemäßigter Langkiel mit 3 t Ballast und freistehendes Ruder, Mittelcockpit mit Achterkajüte, toppgetakelt mit kleinem Groß und großer Genua. Das lange Heck mit Badeplattform ragt weit hinter das Ruder hinaus und schwenkt beim Drehen kräftig aus. Bugstrahlruder nachgerüstet, wie bei vielen Eignern.',
    hull: {
      // Freibord im Zertifikat 1,50 m, hier als Höhe am Bug gelesen; mittschiffs nach den Fotos rund 1,25 m
      loa: 12.1, lwl: 9.7, beam: 3.45, bwl: 3.2, draft: 1.8, displacement: 7000, ballast: 3000,
      freeboard: 1.25, keel: 'flossenkiel', kielSehne: 2.8, stern: 'spiegel', clrFromBow: 0.47, hullColor: '#f7f7f3',
      // Heck nach Fotos: Die Bordwand fällt auf den letzten 1,7 m bis zur Plattform ab, das Wasser verlässt der Rumpf rund 1,5 m vor deren Ende.
      // Ruder und Propeller rücken dadurch nach vorn; der Propeller sitzt nach Angabe des Eigners rund 1 m hinter der Steuersäule.
      badeheck: { von: 0.86, hoehe: 0.36 }, heckUeberhang: 1.5,
      optik: {
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', leisten: 'alu', fenster: 'einzeln', rumpffenster: [0.29, 0.41], reling: true, mittelcockpit: true, plicht: [0.525, 0.73], rad: 0.685,
        kajuete: { von: 0.3, hoehe: 0.95 }, band: '#1b2d6b', streifen: '#1b2d6b', streifenLage: [0.46, 0.82], streifenLuecken: [[0.825, 0.833], [0.856, 0.864]], wasserpass: '#1b2d6b', unterwasser: '#1b2d6b',
        sprayhood: '#1d2f5e', bimini: '#1d2f5e', solar: true,
      },
      sectionFullness: 2.2, prop: 'fest2', propDiameter: 0.457, enginePower: 32.4, steering: 'rad', // Yanmar, starrer Propeller 18 × 16 Zoll auf Welle; Zahl der Blätter nicht genannt
      bowThruster: 75, // ab Werk keins; Eigner berichten von nachgerüsteten 4 kW, das sind nach Herstellerangaben üblicher Anlagen rund 75 kp (Richtwert)
    },
    rig: {
      // Groß 28,3 m², Genua 48,3 m², Masttopp 16 m über Wasser (Zertifikat)
      rigType: 'slup_topp', I: 14.4, J: 4.3, P: 12.3, E: 4.18, mastFromBow: 4.3, boomHeight: 1.3,
      mastHeightFactor: 1, fractional: 1, headsailOverlap: 1.52, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_alt', mainReef: 0, mainRoach: 0.06, bowsprit: 0,
    },
  },
  {
    id: 'cruiser2005', // Kennung des allgemeinen Vorgängers, damit alte Links gehen
    name: 'Hanse 342',
    year: '2005',
    designer: 'Judel/Vrolijk',
    source: 'Werftblatt Hanse 342 von 2006 (Maße, Verdrängung, Ballast, Motor, Propeller, Segelflächen, I/J/P/E); Lage von Mast, Kiel, Kajüte und Fenstern aus dem Riss darin abgegriffen; Aussehen nach Fotos zweier Boote; Wasserlinienbreite und Freibord geschätzt',
    note: 'Fahrtenyacht aus Greifswald mit breitem Heck, Flossenkiel, 9/10-Rigg und Selbstwendefock. Ab Werft mit Pinne, hier wie bei den meisten Booten mit Rad.',
    hull: {
      loa: 10.35, lwl: 9.2, beam: 3.4, bwl: 2.98, draft: 1.85, displacement: 5100, ballast: 1660,
      freeboard: 1.2, keel: 'flossenkiel', kielSehne: 1.3, stern: 'modern', clrFromBow: 0.5, hullColor: '#ffffff',
      optik: { form: { steven: 0.31, stevenform: 1.1, schaerfe: 0.84, heck: 0.55, heckbreite: 0.82, heckhoehe: 0.2, spiegel: 0.38 },
        rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'alu', fenster: 'einzeln', reling: true, plichtTeak: true, scheuerleiste: 0, streifen: '#3a5688', streifenLage: [0.22, 0.24], wasserpass: '#2c4c86', unterwasser: '#1c2b4a',
        kajuete: { von: 0.235, schraege: 1.5, hoehe: 0.95, fenster: [[0.34, 0.36], [0.484, 0.95], [0.592, 0.95], [0.668, 0.34]], luken: [[0.3, 0.5]] }, plicht: [0.7, 0.955], rad: 0.865, sprayhood: '#cdc4b0',
      },
      saildrive: true, steering: 'rad', prop: 'fest2', enginePower: 15.3, // Yanmar 3YM20, 21 PS
      sectionFullness: 2.8,
    },
    rig: {
      rigType: 'slup_frak', I: 13.92, J: 3.91, P: 13.23, E: 4.42, mastFromBow: 4.03, boomHeight: 1.27,
      mastHeightFactor: 1, fractional: 0.94, headsailOverlap: 0.85, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.13, bowsprit: 0,
    },
  },
  {
    id: 'cruiser2022',
    name: 'Moderner Fahrtenkreuzer 38 ft (generisch)',
    year: '≈2022',
    designer: '—',
    source: 'Typische Werte der Epoche, kein konkretes Modell; Aussehen nach der Hanse 388 (Riss und Fotos von Hanse Yachts UK)',
    note: 'Knickspant, sehr breites Heck, Bulbkiel, Selbstwendefock, Square-Top-Groß.',
    hull: {
      loa: 11.4, lwl: 10.6, beam: 3.9, bwl: 3.4, draft: 1.95, displacement: 7400, ballast: 2200,
      freeboard: 1.35, keel: 'bulbkiel', stern: 'modern', clrFromBow: 0.47, hullColor: '#4a3d2c',
      // Aussehen nach der Hanse 388: Kajüte, Fenster und Plicht aus dem Segelriss des britischen Händlers abgegriffen, Farben nach dessen Fotos (Januar 2027)
      optik: { form: { steven: 0.05, schaerfe: 0.84, heck: 0.3, heckbreite: 0.88, heckhoehe: 0.06, spiegel: 0.1 },
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', leisten: 'alu', fenster: 'band', reling: true, scheuerleiste: 0, streifen: '#eceae4', streifenLage: [0.2, 0.225], wasserpass: '#eceae4', unterwasser: '#23272c',
        kajuete: { von: 0.256, schraege: 1.7, hoehe: 0.95, luken: [[0.345, 0.6]] }, plicht: [0.676, 0.97], suellhoch: 0.89, rad: 0.872, zweiRaeder: true, schwarzrad: true, tisch: 0.79, rumpffenster: [[0.22, 0.52, 0.17], [0.385, 0.52, 0.33], [0.81, 0.52, 0.17]], sprayhood: '#8d8a85',
      },
      saildrive: true,
      sectionFullness: 3.4,
    },
    rig: {
      rigType: 'slup_frak', I: 14.0, J: 3.9, P: 13.6, E: 5.0, mastFromBow: 4.3, boomHeight: 1.2,
      mastHeightFactor: 1, fractional: 0.92, headsailOverlap: 0.88, handling: 'rollfock', furl: 0,
      secondJib: 'keine', cloth: 'laminat', mainReef: 0, mainRoach: 0.2, bowsprit: 0,
    },
  },
  {
    id: 'performance36', // Kennung des allgemeinen Vorgängers, damit alte Links gehen
    name: 'X-35',
    year: '2005',
    designer: 'Niels Jeppesen',
    source: 'Prospekt der Werft X-Yachts von 2006 (Maße, Verdrängung, Ballast, Motor, Segelflächen); I/J/P/E, Lage von Mast, Kiel, Kajüte und Fenstern aus dem Riss darin abgegriffen; Aussehen nach Fotos mehrerer Boote; Wasserlinienbreite geschätzt',
    note: 'Dänische Einheitsklasse: schnell auf der Regattabahn und mit Kojen für den Urlaub. Tiefer Bulbkiel, hohes Rigg, kaum überlappende Fock, offenes Heck und ein großes Rad.',
    hull: {
      loa: 10.61, lwl: 9.12, beam: 3.27, bwl: 2.7, draft: 2.15, displacement: 4300, ballast: 1700,
      freeboard: 1.08, keel: 'bulbkiel', kielSehne: 0.8, stern: 'modern', clrFromBow: 0.49, hullColor: '#eceef0',
      optik: { form: { steven: 0.22, stevenform: 1.05, schaerfe: 0.85, heck: 0.9, heckbreite: 0.78, heckhoehe: 0.22, spiegel: 0.29 },
        rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'alu', fenster: 'einzeln', reling: true, plichtTeak: true, scheuerleiste: 0, streifen: '#1d2a4d', streifenLage: [0.17, 0.19], wasserpass: '#1d2a4d', wasserlinien: 2, unterwasser: '#1a1c20',
        kajuete: { von: 0.255, schraege: 1.6, hoehe: 0.86, fenster: [[0.507, 0.7], [0.597, 0.66]], luken: [[0.315, 0.55]] }, plicht: [0.69, 0.955], rad: 0.885, schwarzrad: true, radgross: 0.7, persenning: '#1f2f52',
      },
      saildrive: true, steering: 'rad', prop: 'falt', enginePower: 14.5, // 20 PS
      sectionFullness: 2.6,
    },
    rig: {
      rigType: 'slup_frak', I: 13.6, J: 4.28, P: 13.66, E: 4.82, mastFromBow: 4.42, boomHeight: 1.4,
      mastHeightFactor: 1, fractional: 0.885, headsailOverlap: 1.06, handling: 'stagreiter', furl: 0,
      secondJib: 'keine', cloth: 'laminat', mainReef: 0, mainRoach: 0.2, bowsprit: 0,
    },
  },
  {
    id: 'schoner',
    name: 'Klassischer Schoner 40 ft (generisch)',
    year: '≈1930 Stil',
    designer: '—',
    source: 'Typische Werte, kein konkretes Modell; Gaffeln, Masthöhen und Aussehen nach Fotos der „Coaster II“ (Murray Peterson, 1933)',
    note: 'Zwei Masten mit Gaffelsegeln, Klüverbaum. Ungerefft steht über der Gaffel am Großmast ein Toppsegel, ab dem ersten Reff ist es geborgen.',
    hull: {
      loa: 12.2, lwl: 9.6, beam: 3.5, bwl: 3.1, draft: 1.8, displacement: 11000, ballast: 4200,
      freeboard: 1.1, keel: 'langkiel', stern: 'spiegel', clrFromBow: 0.55, hullColor: '#efece2',
      optik: { form: { steven: 1.45, stevenform: 0.75, schaerfe: 0.72, heck: 1.15, heckbreite: 0.6, heckhoehe: 0.5, spiegel: -0.4 },
        rumpf: 'lack', deck: 'teak', aufbau: 'weiss', leisten: 'mahagoni', fenster: 'bullaugen', klassisch: true, reling: true, spiegel: 'mahagoni', streifen: '#8a4a22', streifenLage: [0.02, 0.25], wasserpass: '#8a2a20', unterwasser: '#7a2418',
        fussreling: 0.15, kajuete: { von: 0.345, hoehe: 0.9, schraege: 0.12 }, mast: '#c08a4c', masttop: '#f1eee6', persenning: '#17523f',
      },
      sectionFullness: 1.9,
    },
    rig: {
      rigType: 'schoner', I: 13.2, J: 3.6, P: 5.8, E: 5.0, gaffel: { laenge: 4, winkel: 45, topp: true }, mastFromBow: 6.6, boomHeight: 1.0,
      mastHeightFactor: 1, fractional: 0.8, headsailOverlap: 1.0, handling: 'stagreiter', furl: 0,
      secondJib: 'keine', cloth: 'baumwolle', mainReef: 0, mainRoach: 0.0, bowsprit: 1.6,
      mizzen: { P: 6.0, E: 3.0, mastFromBow: 3.4, gaffel: { laenge: 3, winkel: 39 } },
    },
    // optimierter Trimm für 12 kn wahren Wind, TWA 50° (4,6 kn, 8° Krängung)
    startTrims: {
      main: { sheet: 15.5, twist: 9, camber: 0.135, draft: 0.535 },
      foresail: { sheet: 28, twist: 10.9, camber: 0.06, draft: 0.55 },
      jib: { sheet: 27.4, twist: 14, camber: 0.108, draft: 0.3 },
    },
  },
];

/** Platzhalter-Rigg für Motorboote: wird nirgends ausgewertet (Windangriff und Darstellung kommen aus motor) */
const NO_RIG: BoatPreset['rig'] = {
  rigType: 'slup_topp', I: 0, J: 0, P: 0, E: 0, mastFromBow: 0, boomHeight: 0, mastHeightFactor: 1, fractional: 1,
  headsailOverlap: 1, handling: 'rollfock', furl: 0, secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0, bowsprit: 0,
};

/** Motorboote – nur für den Hafen, nicht für den Segelplan */
export const MOTOR_BOATS: BoatPreset[] = [
  {
    id: 'motorkreuzer34',
    name: 'Motorkreuzer 34 ft (generisch)',
    year: '≈1985',
    designer: '—',
    source: 'Typische Werte, kein konkretes Modell; Aussehen nach Fotos einer Pedro 34 (1987) und verwandter niederländischer Stahlkreuzer',
    note: 'Verdränger mit einer Welle, flachem Kiel und Spatenruder hinter dem Propeller; Steuerhaus und offener Ruderstand auf der Achterkajüte, viel Windangriff, Bugstrahlruder.',
    hull: {
      loa: 10.5, lwl: 9.6, beam: 3.6, bwl: 3.3, draft: 1.05, displacement: 8500, ballast: 0,
      freeboard: 1.35, keel: 'flach', stern: 'modern', clrFromBow: 0.55, hullColor: '#eef1f3',
      optik: { form: { steven: 0.75, stevenform: 1.05, schaerfe: 0.68, heck: 0.12, heckbreite: 0.88, heckhoehe: 0.04, spiegel: -0.08 }, rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'alu', fenster: 'einzeln', reling: true, achterkajuete: [0.61, 0.91], holzrad: true, scheuerleiste: 0, streifen: '#27457c', streifenLage: [0.24, 0.4], wasserpass: '#27457c', unterwasser: '#16181c', persenning: '#1d2c4d' },
      sectionFullness: 3.2, prop: 'fest3', propDiameter: 0.56, enginePower: 90, propHand: 'rechts', steering: 'rad',
      bowThruster: true,
    },
    rig: NO_RIG,
    motor: { cabinFromBow: 3.0, cabinLength: 4.6, cabinHeight: 1.25, cabinWidth: 0.86, flybridge: true, color: '#f4f5f2' },
  },
];

/** Segler nur im Hafenkino, vorerst hinter einem Schalter */
export const SCHAERENKREUZER: BoatPreset = {
  id: 'swede55',
  name: 'Swede 55',
  year: '1975',
  designer: 'Knud Reimers',
  source: 'Maße, Freibord, Segelmaße und Maschine nach swedesail.de (Erdmann Braschos, Prospekte und eigene Messungen an Bord von Gamle Swede, gelesen 2027-01-02); Wasserlinie und Tiefgang laut Entwurf; Lage von Mast, Kiel, Kajüte, Fenstern und Plicht aus dem Einrichtungsplan dort abgegriffen; Aussehen nach Fotos von Gamle Swede',
  note: 'Schärenkreuzer für die Fahrt: 16 m lang und nur 3 m breit, lange Überhänge, 7/8-Rigg mit 55 m² Nennfläche. 35 Boote bei Fisksätra Varv in Västervik. Ohne Bugstrahlruder, braucht auf engem Raum viel Platz.',
  schalter: 'fels',
  hull: {
    loa: 16.0, lwl: 11.89, beam: 2.97, bwl: 2.65, draft: 2.05, displacement: 8200, ballast: 3400,
    freeboard: 0.78, keel: 'flossenkiel', kielSehne: 2.4, stern: 'spiegel', clrFromBow: 0.52, hullColor: '#efebde', heckUeberhang: 1.9,
    // Lagen aus dem Einrichtungsplan bei swedesail.de auf etwa 1 % der Länge genau, Farben nach Fotos von Gamle Swede (Januar 2027)
    optik: { form: { steven: 1.9, stevenform: 1.35, schaerfe: 0.85, heck: 1.9, heckbreite: 0.26, heckhoehe: 0.68, spiegel: 0.12, sprung: [1.1, 0.79] },
      rumpf: 'lack', deck: 'hell', aufbau: 'weiss', leisten: 'teak', fenster: 'einzeln', reling: true, plichtTeak: true,
      streifen: '#1d2a4d', streifenLage: [0.08, 0.12], wasserpass: '#1d2a4d', unterwasser: '#1d2a4d', scheuerleiste: 0,
      kajuete: { von: 0.278, schraege: 0.5, hoehe: 0.72, fenster: [[0.345, 0.42, 0.12], [0.42, 0.42, 0.12], [0.48, 0.42, 0.12], [0.567, 0.42, 0.12]], luken: [[0.125, 0.55], [0.325, 0.5], [0.44, 0.5]] },
      plicht: [0.62, 0.843], suell: 0.2, rad: 0.735, sprayhood: '#d8cdb4', persenning: '#d8cdb4',
    },
    saildrive: true, prop: 'falt', steering: 'rad', enginePower: 27 * 0.7355, // Volvo Penta MD11C, 27 PS, Saildrive 110 S
    sectionFullness: 1.9,
  },
  rig: {
    // I, J, P, E nach swedesail.de; Vorstag bei gut 3/4 der Masthöhe (Durchfahrtshöhe 18,1 m)
    rigType: 'slup_frak', I: 13.0, J: 4.4, P: 15.2, E: 4.85, mastFromBow: 6.1, boomHeight: 1.3,
    mastHeightFactor: 1, fractional: 0.78, headsailOverlap: 1.05, handling: 'stagreiter', furl: 0,
    secondJib: 'keine', cloth: 'dacron_neu', mainReef: 0, mainRoach: 0.1, bowsprit: 0,
  },
};

const ALLE_HAFENBOOTE: BoatPreset[] = [...BOATS.filter((b) => b.id !== 'vindo50'), SCHAERENKREUZER, ...MOTOR_BOATS];
/** alle Boote im Hafen: Segler und Motorboote. Die Vindö 50 Slup gibt es nur im Segelplan (Lektionen, Vergleich mit der Ketsch); hier fährt statt ihrer die Vindö 40.
 *  Boote hinter einem ausgeschalteten Schalter fehlen; die Seite stellt die Liste mit bootsSchalter nach (dieselbe Liste, damit alle Importe sie sehen) */
export const HARBOR_BOATS: BoatPreset[] = ALLE_HAFENBOOTE.filter((b) => !b.schalter);
/** Liste der Hafenboote nach dem Stand der Schalter neu füllen */
export function bootsSchalter(an: (id: NonNullable<BoatPreset['schalter']>) => boolean) {
  HARBOR_BOATS.splice(0, HARBOR_BOATS.length, ...ALLE_HAFENBOOTE.filter((b) => !b.schalter || an(b.schalter)));
}

/** Alte Kennungen (Links von außen) → aktuelle Presets */
const ALIAS: Record<string, string> = { auguste: 'vindo50ketch' };
/** Steht ein Boot nicht in der Liste, tritt dieses an seine Stelle (alte Links und gemerkte Boote im Hafenkino) */
const ERSATZ: Record<string, string> = { vindo50: 'vindo40' };

/** Preset nach Kennung (inkl. alter Kennungen wie „auguste“). */
export function findBoat(id: string | null | undefined, list: BoatPreset[] = BOATS): BoatPreset | undefined {
  if (!id) return undefined;
  const key = ALIAS[id] ?? id;
  return list.find((b) => b.id === key) ?? list.find((b) => b.id === ERSATZ[key]);
}

export function cloneBoat(b: BoatPreset): BoatPreset {
  return JSON.parse(JSON.stringify(b));
}
