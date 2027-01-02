import type { BoatPreset, ClothType, SailRole, SailTrim, Trims, V3, Gaffel } from './types';

// Koordinaten (aufrechtes Boot): X nach vorn (Ursprung mittschiffs in der Wasserlinie),
// Y nach oben (0 = Wasseroberfläche), Z nach Steuerbord. Wind kommt von Steuerbord, Lee = -Z.

export function xFromBow(loa: number, a: number): number {
  return loa / 2 - a;
}

/** Deckshöhe über Wasser an der Stelle a (Abstand vom Bug) – Decksprung. */
export function deckHeight(b: BoatPreset, a: number): number {
  const { loa, freeboard } = b.hull, sprung = b.hull.optik?.form?.sprung;
  const t = (a / loa - 0.62) / 0.62;
  if (!sprung) return freeboard * (1 + 0.2 * t * t);
  // gemessen: Parabel vom tiefsten Punkt (62 % der Länge) zu Bug und Heck
  return t < 0 ? freeboard + (sprung[0] - freeboard) * t * t : freeboard + (sprung[1] - freeboard) * (t / 0.613) ** 2;
}

/** Breite eines Badehecks an der Plattform (Anteil der größten Breite), geschätzt nach dem Luftbild einer Sunbeam 40 */
export const HECK_SCHMAL = 0.48;

/** Oberkante der Bordwand: wie das Deck, an einem Badeheck bis zur Plattform abfallend */
export function bordHoehe(b: BoatPreset, a: number): number {
  const q = b.hull.badeheck, von = q ? q.von * b.hull.loa : Infinity;
  if (!q || a <= von) return deckHeight(b, a);
  const t = Math.min(1, (a - von) / (b.hull.loa - von));
  return deckHeight(b, von) * (1 - t) + q.hoehe * t;
}

/** Punkt auf der Strecke a→b im Abstand d (m) von a (negativ: über a hinaus). */
function along(a: V3, b: V3, d: number): V3 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const f = d / l;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export interface SailGeom {
  role: SailRole;
  label: string;
  luffBottom: V3;
  luffTop: V3;
  footChord: number;
  headChord: number;
  roach: number;        // zusätzliche Sehne in halber Höhe (Anteil footChord)
  trim: SailTrim;
  /** Schot ganz los: Das Segel weht aus und killt (nur Hafenkino) */
  flog?: boolean;
  cloth: ClothType;
  furl: number;         // eingerollter Anteil (Rollfock)
  onMast: boolean;      // Vorliek am Mast (Mastverwirbelung)
  mastDiameter: number;
  color: string;
  headsail: boolean;
  /** Segel am selben Vorliek (Passat-Doppelfock) */
  sharedLuff?: boolean;
  /** Gaffelsegel: So viel höher als am Mast liegt die Oberkante am Ende der Gaffel (m) */
  piek?: number;
  /** Dasselbe am Unterliek: das Toppsegel steht auf der Gaffel (m) */
  piekUnten?: number;
  /** Toppsegel: Rolle `main`, denn es fährt an der Gaffel mit, hat keinen Baum und wird nicht für sich getrimmt */
  topp?: true;
  /** Vorliek folgt dem gebogenen Mast: Auslenkung nach vorn in halber Höhe (m) */
  luffBend?: number;
}

export interface MastGeom {
  x: number; base: number; top: number; diameter: number;
  boomHeight: number | null; boomLength: number; role: SailRole | null;
  /** Mastbiegung: Auslenkung nach vorn in halber Höhe (m) */
  bend?: number;
}

export interface RigGeom {
  masts: MastGeom[];
  stays: [V3, V3][];
  sails: SailGeom[];
  furledStays: { from: V3; to: V3; diameter: number }[];
  /** Klüverbaum: vom Vorsteven bis zum Hals des vordersten Vorsegels (nur wenn der Hals vor dem Bug liegt) */
  bowsprit: { from: V3; to: V3 } | null;
}

export const DEFAULT_TRIMS: Trims = {
  main: { sheet: 8, twist: 10, camber: 0.11, draft: 0.45 },
  jib: { sheet: 12, twist: 10, camber: 0.12, draft: 0.4 },
  jib2: { sheet: 18, twist: 10, camber: 0.11, draft: 0.4 },
  mizzen: { sheet: 6, twist: 10, camber: 0.1, draft: 0.45 },
  foresail: { sheet: 8, twist: 10, camber: 0.11, draft: 0.45 },
};

/** Anstieg der Gaffel von der Klau bis zur Nock und ihre waagerechte Länge (m) */
export const gaffelMass = (g: Gaffel) => ({ hoch: g.laenge * Math.sin((g.winkel * Math.PI) / 180), breit: g.laenge * Math.cos((g.winkel * Math.PI) / 180) });
/** So hoch über der Nock endet der Mast (m): Platz für das Piekfall, abgegriffen am Foto der „Coaster II“ */
export const PIEKFALL = 1.3;

export function buildRig(b: BoatPreset, trims: Trims): RigGeom {
  const r = b.rig;
  const h = b.hull;
  const k = r.mastHeightFactor;
  const X = (a: number) => xFromBow(h.loa, a);
  const masts: MastGeom[] = [];
  const stays: [V3, V3][] = [];
  const sails: SailGeom[] = [];
  const furledStays: RigGeom['furledStays'] = [];

  const reefFactor = [1, 0.84, 0.68][Math.max(0, Math.min(2, Math.round(r.mainReef)))];
  const reefFoot = [1, 0.93, 0.86][Math.max(0, Math.min(2, Math.round(r.mainReef)))];

  const I = r.I * k;
  const P = r.P * k;

  // ---- Zweiter Mast: Lage passend zur Takelung -----------------------------
  // Besan/Fockmast aus den Bootsdaten nur übernehmen, wenn er zur gewählten Takelung passt –
  // sonst stünde z. B. nach dem Umstellen einer Ketsch auf Yawl der Besan weiter vor dem Ruder
  // oder beim Schoner der Fockmast achtern.
  const L = h.loa;
  let mainA = r.mastFromBow;
  let mz: { P: number; E: number; mastFromBow: number; gaffel?: Gaffel } | null = null;
  if (r.rigType === 'ketsch' || r.rigType === 'yawl' || r.rigType === 'schoner') {
    const fits = (m: { mastFromBow: number }) =>
      r.rigType === 'ketsch' ? m.mastFromBow > mainA + 0.25 * L && m.mastFromBow <= 0.88 * L // vor dem Ruderkopf
        : r.rigType === 'yawl' ? m.mastFromBow > 0.88 * L                                    // hinter dem Ruderkopf
          : m.mastFromBow < mainA - 0.15 * L;                                                 // Fockmast vor dem Großmast
    if (r.mizzen && fits(r.mizzen)) mz = r.mizzen;
    else if (r.rigType === 'ketsch') mz = { P: r.P * 0.55, E: r.E * 0.55, mastFromBow: 0.82 * L };
    else if (r.rigType === 'yawl') mz = { P: r.P * 0.42, E: r.E * 0.42, mastFromBow: 0.93 * L };
    else {
      // Schoner aus einem Einmaster: Fockmast etwas vor den bisherigen Mast, Großmast nach achtern
      const foreA = Math.max(0.22 * L, r.mastFromBow - 0.1 * L);
      const foreE = r.E * 0.75;
      mz = { P: r.P * 0.8, E: foreE, mastFromBow: foreA };
      mainA = Math.min(L - r.E * 0.9, foreA + foreE * 1.08 + 0.15);
    }
  }

  // ---- Großmast / Großsegel ------------------------------------------------
  let mainP = P;
  let mainE = r.E;
  if (r.rigType === 'kat') {
    mainA = Math.max(0.12 * h.loa, r.mastFromBow - r.J * 0.75);
    mainP = Math.max(P, I * 0.95);
    mainE = r.E + r.J * 0.6;
  }
  const mainDeck = deckHeight(b, mainA);
  const fractional = r.rigType === 'slup_topp' || r.rigType === 'kutter' || r.rigType === 'ketsch' || r.rigType === 'yawl' ? 1 : r.fractional;
  // Ein Reff nimmt einen Streifen nach der ganzen Segelhöhe weg (Modell); bei der Gaffel geht er allein vom kurzen Vorliek ab
  const gross = r.gaffel && gaffelMass(r.gaffel);
  const mainTop = mainDeck + Math.max(gross ? I : I / fractional, r.boomHeight + mainP + (gross ? gross.hoch + PIEKFALL : 0)) + 0.25;
  const mastD = 0.009 * (mainTop - mainDeck) + 0.03;
  const mainX = X(mainA);
  masts.push({ x: mainX, base: mainDeck, top: mainTop, diameter: mastD, boomHeight: mainDeck + r.boomHeight, boomLength: mainE * 1.04, role: 'main' });

  const hasMain = true;
  if (hasMain) {
    sails.push({
      role: 'main', label: r.rigType === 'schoner' ? 'Großsegel (Großmast)' : 'Großsegel',
      luffBottom: [mainX - mastD / 2, mainDeck + r.boomHeight + 0.05, 0],
      luffTop: [mainX - mastD / 2, mainDeck + r.boomHeight + mainP - (mainP + (gross?.hoch ?? 0)) * (1 - reefFactor), 0],
      footChord: mainE * reefFoot,
      headChord: gross ? gross.breit : mainE * (0.03 + 0.9 * Math.max(0, r.mainRoach - 0.1)),
      piek: gross?.hoch,
      roach: r.mainRoach,
      trim: { ...trims.main },
      cloth: r.cloth, furl: 0, onMast: true, mastDiameter: mastD,
      color: '#f7f4ec', headsail: false,
    });
  }

  // Toppsegel: Dreieck zwischen Gaffel und Masttopp. Es kommt als erstes herunter, schon vor dem ersten Reff
  if (gross && r.gaffel?.topp && reefFactor === 1) {
    sails.push({
      role: 'main', topp: true, label: 'Toppsegel',
      luffBottom: [mainX - mastD / 2, mainDeck + r.boomHeight + mainP + 0.12, 0],
      luffTop: [mainX - mastD / 2, mainTop - 0.5, 0],
      footChord: gross.breit * 0.95, headChord: 0.1, roach: 0, piekUnten: gross.hoch * 0.95,
      // steht an der Gaffel, also so weit offen wie der Kopf des Großsegels
      trim: { ...trims.main, sheet: trims.main.sheet + trims.main.twist, twist: 0 },
      cloth: r.cloth, furl: 0, onMast: true, mastDiameter: mastD,
      color: '#f7f4ec', headsail: false,
    });
  }

  // ---- Zweiter Mast --------------------------------------------------------
  let headsailMastX = mainX;
  let headsailMastA = mainA;
  let headsailMastDeck = mainDeck;
  let headsailMastTop = mainTop;
  if (mz) {
    const isSchooner = r.rigType === 'schoner';
    const a = mz.mastFromBow;
    const deck = deckHeight(b, a);
    const mP = mz.P * k;
    const gaffel = mz.gaffel && gaffelMass(mz.gaffel);
    const top = deck + r.boomHeight + mP + (gaffel ? gaffel.hoch + PIEKFALL : 0) + 0.25;
    const d = 0.009 * (top - deck) + 0.025;
    const x = X(a);
    const role: SailRole = isSchooner ? 'foresail' : 'mizzen';
    masts.push({ x, base: deck, top, diameter: d, boomHeight: deck + r.boomHeight, boomLength: mz.E * 1.04, role });
    sails.push({
      role, label: isSchooner ? 'Schonersegel (Fockmast)' : r.rigType === 'yawl' ? 'Besan (Yawl)' : 'Besan',
      luffBottom: [x - d / 2, deck + r.boomHeight + 0.05, 0],
      luffTop: [x - d / 2, deck + r.boomHeight + mP, 0],
      footChord: mz.E, headChord: gaffel ? gaffel.breit : mz.E * 0.04, roach: gaffel ? 0 : 0.03, piek: gaffel?.hoch,
      trim: { ...trims[role] }, cloth: r.cloth, furl: 0, onMast: true, mastDiameter: d,
      color: '#f3efe4', headsail: false,
    });
    // Besanstag
    stays.push([[x, top - 0.2, 0], [mainX, mainTop - 0.6, 0]]);
    if (isSchooner) {
      headsailMastX = x; headsailMastA = a; headsailMastDeck = deck; headsailMastTop = top;
      stays.push([[x, top - 0.1, 0], [mainX, mainDeck + (mainTop - mainDeck) * 0.75, 0]]);
    } else {
      stays.push([[x, top - 0.1, 0], [X(h.loa) + 0.05, deckHeight(b, h.loa), 0]]);
    }
  }

  // ---- Vorsegel ------------------------------------------------------------
  let bowsprit: RigGeom['bowsprit'] = null;
  if (r.rigType !== 'kat') {
    // Hals auf der Nock des Klüverbaums, falls einer da ist; J bleibt der Abstand Mast–Vorsteven
    const tackA = Math.min(headsailMastA - r.J, r.bowsprit > 0 ? -r.bowsprit : Infinity);
    const tackX = X(tackA);
    const tackY = tackA < 0 ? deckHeight(b, 0) + 0.15 : deckHeight(b, Math.max(0, tackA)) + 0.15;
    const isSchooner = r.rigType === 'schoner';
    const stayTopY = isSchooner
      ? headsailMastDeck + (headsailMastTop - headsailMastDeck) * r.fractional
      : headsailMastDeck + I;
    const stayTop: V3 = [headsailMastX + 0.05, stayTopY, 0];
    const tack: V3 = [tackX, tackY, 0];
    stays.push([tack, stayTop]);
    if (tackA < -0.05) {
      bowsprit = { from: [X(0.25), deckHeight(b, 0.25) + 0.05, 0], to: [tackX, tackY - 0.05, 0] };
      // Wasserstag unter dem Klüverbaum
      stays.push([[tackX, tackY - 0.05, 0], [X(0.15), deckHeight(b, 0) * 0.15, 0]]);
    }
    const cutter = r.rigType === 'kutter';
    // Fock / Genua / Yankee
    const lp = r.J * r.headsailOverlap * (cutter ? 0.9 : 1);
    const handling = r.handling;
    const furl = handling === 'rollfock' ? Math.max(0, Math.min(0.65, r.furl)) : 0;
    const clewLift = cutter ? 0.9 : r.headsailOverlap > 1.2 ? 0.15 : 0.45;
    // Vorliek liegt auf dem Vorstag: Hals um den Halsstropp angehoben, Kopf knapp unter dem Beschlag
    const bottom = along(tack, stayTop, clewLift);
    const topPt = along(stayTop, tack, 0.27);
    sails.push({
      role: 'jib',
      label: cutter ? 'Yankee (Klüver)' : r.headsailOverlap > 1.2 ? `Genua ${Math.round(r.headsailOverlap * 100)} %` : r.headsailOverlap < 0.8 ? 'Selbstwendefock' : `Fock ${Math.round(r.headsailOverlap * 100)} %`,
      luffBottom: bottom,
      luffTop: topPt,
      footChord: lp, headChord: lp * 0.035, roach: 0,
      trim: { ...trims.jib }, cloth: r.cloth, furl, onMast: false, mastDiameter: 0,
      color: '#fbfaf5', headsail: true,
    });
    if (handling === 'rollfock') {
      furledStays.push({ from: tack, to: stayTop, diameter: 0.035 + 0.25 * furl * (lp / 4) });
    }

    // zweites Vorsegel
    const second = cutter && r.secondJib === 'keine' ? 'kutterstag' : r.secondJib;
    if (second === 'kutterstag') {
      const innerTackA = headsailMastA - r.J * 0.45;
      const itX = X(innerTackA);
      const itY = deckHeight(b, innerTackA) + 0.25;
      const innerTop: V3 = [headsailMastX + 0.05, headsailMastDeck + I * 0.76, 0];
      const innerTack: V3 = [itX, itY, 0];
      stays.push([innerTack, innerTop]);
      sails.push({
        role: 'jib2', label: 'Kutterfock (Innenstag)',
        luffBottom: along(innerTack, innerTop, 0.4), luffTop: along(innerTop, innerTack, 0.22),
        footChord: r.J * 0.62, headChord: r.J * 0.03, roach: 0,
        trim: { ...trims.jib2 }, cloth: r.cloth, furl: 0, onMast: false, mastDiameter: 0,
        color: '#efe9da', headsail: true,
      });
    } else if (second === 'passat') {
      sails.push({
        role: 'jib2', label: 'Zweite Fock (ausgebaumt, Passat)',
        luffBottom: [bottom[0] - 0.05, bottom[1] + 0.3, 0.25], luffTop: [topPt[0] - 0.05, topPt[1] - 0.3, 0.12],
        footChord: r.J * Math.min(1.1, r.headsailOverlap), headChord: r.J * 0.035, roach: 0,
        trim: { ...trims.jib2 }, cloth: r.cloth, furl: 0, onMast: false, mastDiameter: 0,
        color: '#e9eef6', headsail: true, sharedLuff: true,
      });
      sails[sails.length - 2].sharedLuff = sails[sails.length - 2].role === 'jib' ? true : sails[sails.length - 2].sharedLuff;
    }
  }

  // Achterstag & Wanten (nur Darstellung)
  const sternA = h.badeheck ? h.badeheck.von * h.loa - 0.1 : h.loa - 0.15;
  stays.push([[mainX, mainTop - 0.05, 0], [X(sternA), deckHeight(b, sternA) + 0.1, 0]]);
  const chain = h.beam / 2 * 0.92;
  for (const s of [-1, 1]) {
    stays.push([[mainX, mainTop - 0.4, 0], [mainX - 0.1, mainDeck, s * chain]]);
    stays.push([[mainX, mainDeck + (mainTop - mainDeck) * 0.5, 0], [mainX + 0.35, mainDeck, s * chain]]);
  }
  const hidden = new Set(r.hidden ?? []);
  // ---- Achterstag: Mastbiegung und Vorstagspannung ----------------------------
  // Wirkung relativ zur Grundeinstellung 0.3, damit Presets und optimierte Trimms unverändert bleiben.
  const bs = Math.max(0, Math.min(1, r.backstay ?? 0.3));
  const d = bs - 0.3;
  const classicMast = r.cloth === 'baumwolle';
  // Fraktionalriggs biegen stark, Toppriggs mit Babystag weniger, Holzmasten kaum
  const bendable = classicMast ? 0.25 : r.fractional < 0.95 && r.rigType !== 'slup_topp' ? 1 : 0.55;
  if (masts[0]) masts[0].bend = 0.022 * (masts[0].top - masts[0].base) * bs * bendable;
  for (const s of sails) {
    if (s.role === 'main' && !s.topp) {
      s.luffBend = masts[0]?.bend ?? 0;
      s.trim.camber = Math.max(0.03, s.trim.camber - 0.055 * d * bendable); // Mastbiegung nimmt Tuch aus dem Vorliek
      s.trim.twist = Math.max(0, s.trim.twist + 7 * d * bendable);          // Topp fällt nach achtern → Achterliek öffnet
      s.trim.draft = Math.min(0.6, s.trim.draft + 0.03 * d * bendable);
    } else if (s.role === 'jib' || s.role === 'jib2') {
      s.trim.camber = Math.max(0.03, s.trim.camber - 0.035 * d);           // weniger Vorstagdurchhang
      s.trim.draft = Math.max(0.28, s.trim.draft - 0.02 * d);
    }
  }
  return { masts, stays, sails: sails.filter((s) => !hidden.has(s.role)), furledStays: furledStays.filter(() => !hidden.has('jib')), bowsprit };
}

// ---- Segelfläche (Profil) ------------------------------------------------------

export function chordAt(s: SailGeom, v: number): number {
  const base = s.footChord * (1 - v) + s.headChord * v;
  const roach = s.roach * s.footChord * 4 * v * (1 - v) * (1 - 0.4 * v);
  return (base + roach) * (1 - s.furl);
}

/** NACA-Skelettlinie, normiert (max = 1 bei u = p). */
export function camberShape(u: number, p: number): number {
  if (u <= p) return (2 * p * u - u * u) / (p * p);
  return ((1 - 2 * p) + 2 * p * u - u * u) / ((1 - p) * (1 - p));
}

export interface SailShape {
  /** Profiltiefe/Bauchlage nach Reck und Rollreff */
  camber: number;
  draft: number;
  bulgeSign: number;
}

/** Punkt auf dem Segel: u = 0..1 Vorliek→Achterliek, v = 0..1 Fuß→Kopf. */
export function sailPoint(s: SailGeom, shape: SailShape, u: number, v: number, out: V3 = [0, 0, 0]): V3 {
  const lx = s.luffBottom[0] + (s.luffTop[0] - s.luffBottom[0]) * v + (s.luffBend ?? 0) * 4 * v * (1 - v);
  const ly = s.luffBottom[1] + (s.luffTop[1] - s.luffBottom[1]) * v;
  const lz = s.luffBottom[2] + (s.luffTop[2] - s.luffBottom[2]) * v;
  const c = chordAt(s, v);
  const th = ((s.trim.sheet + s.trim.twist * Math.pow(v, 1.3)) * Math.PI) / 180;
  const dx = -Math.cos(th), dz = -Math.sin(th);
  // horizontale Normale (zeigt bei positivem Schotwinkel nach vorn/Lee-Seite)
  const nx = -dz, nz = dx; // (sinθ, -cosθ)... rotiert
  const camb = shape.camber * (0.88 + 0.24 * v);
  const y = camb * c * camberShape(u, shape.draft) * shape.bulgeSign;
  out[0] = lx + dx * u * c + nx * y;
  out[1] = ly + u * ((s.piek ?? 0) * v + (s.piekUnten ?? 0) * (1 - v)); // Gaffel: Oberkante steigt zur Nock, das Unterliek bleibt gerade
  out[2] = lz + dz * u * c + nz * y;
  return out;
}

/** horizontale Normale des Profils (unabhängig von der Wölbung). */
export function chordNormal(s: SailGeom, v: number): V3 {
  const th = ((s.trim.sheet + s.trim.twist * Math.pow(v, 1.3)) * Math.PI) / 180;
  const dx = -Math.cos(th), dz = -Math.sin(th);
  return [-dz, 0, dx];
}

export function chordDir(s: SailGeom, v: number): V3 {
  const th = ((s.trim.sheet + s.trim.twist * Math.pow(v, 1.3)) * Math.PI) / 180;
  return [-Math.cos(th), 0, -Math.sin(th)];
}

export function sailArea(s: SailGeom): number {
  const n = 20;
  const h = Math.hypot(s.luffTop[0] - s.luffBottom[0], s.luffTop[1] - s.luffBottom[1]);
  let a = 0;
  for (let i = 0; i < n; i++) a += chordAt(s, (i + 0.5) / n);
  // schräge Ober- oder Unterkante (Gaffel): Fläche des Vierecks exakt
  const oben = s.piek ?? 0, unten = s.piekUnten ?? 0;
  return (a / n) * (h + (oben - unten) / 2) + ((s.footChord - s.headChord) * (1 - s.furl) * (oben + unten)) / 4;
}

/** Weiter öffnet keine Schot (Faustregel): Der Großbaum liegt bei rund 80° an Wanten und Salingen an; das Schothorn
 *  eines Vorsegels kommt nicht weiter als etwa 75° nach außen. Gilt auch für losgeworfene, auswehende Segel. */
export const SCHOT_MAX = { vorn: 75, achtern: 80 } as const;
