import type { BoatPreset, ClothType, V3, WindState } from '../model/types';
import { chordDir, chordNormal, sailArea, sailPoint, type RigGeom, type SailGeom, type SailShape } from '../model/rig';
import { hydroCenterX } from './hydro';
import { horseshoeVel, mirrorSeg, solveLinear, type Panel, type Segment } from './vlm';

export const RHO_AIR = 1.225;
/** Wirbelkern für die Wechselwirkung zwischen verschiedenen Segeln (Größenordnung Spaltmaß, m²) */
const CORE_OTHER2 = 0.22 * 0.22;
const CORE_SHARED2 = 0.9 * 0.9;
export const KN = 0.514444;

export const CLOTH: Record<ClothType, { name: string; stretch: number; drift: number; porosity: number; cd0: number; info: string }> = {
  baumwolle: { name: 'Baumwolle (historisch)', stretch: 0.45, drift: 0.1, porosity: 0.07, cd0: 0.03, info: 'Reckt stark, ist luftdurchlässig und rau – das Profil wird mit zunehmendem Wind bauchig und der Bauch wandert nach achtern.' },
  dacron_alt: { name: 'Dacron, ausgesegelt', stretch: 0.35, drift: 0.08, porosity: 0.035, cd0: 0.022, info: 'Gealtertes Polyester: das Profil „wächst“ bei Druck, Bauch wandert achteraus, Achterliek schließt.' },
  dacron_neu: { name: 'Dacron, neu', stretch: 0.12, drift: 0.03, porosity: 0.01, cd0: 0.016, info: 'Formstabiles Polyestertuch, moderater Reck.' },
  laminat: { name: 'Laminat / Membran', stretch: 0.04, drift: 0.01, porosity: 0, cd0: 0.013, info: 'Nahezu reckfrei, Profil bleibt auch bei Starkwind wie getrimmt.' },
};

export interface Mesh { nc: number; ns: number }
export const MESH_FINE: Mesh = { nc: 7, ns: 12 };
export const MESH_COARSE: Mesh = { nc: 4, ns: 7 };

export interface FlowContext {
  panels: Panel[];
  gamma: Float64Array;
  wind: (y: number, out: number[]) => void;
}

export type TelltaleState = 'gut' | 'luv' | 'lee' | 'killt';

export interface StripResult {
  sail: number;
  v: number;              // Höhenanteil (Mitte des Streifens)
  y: number;              // Höhe über Wasser (aufrecht)
  chord: number;
  area: number;
  q: number;
  cl: number;             // potentialtheoretischer Auftriebsbeiwert des Streifens
  alphaEff: number;       // effektiver Anstellwinkel am Vorliek (°), 0 = stoßfrei
  sep: number;            // 0..1 Anteil abgelöster Strömung (Modell)
  luff: number;           // 0..1 Killen / Backstehen (Modell)
  telltale: TelltaleState;
  force: V3;              // Kraft in Welt-Koordinaten (N)
  pos: V3;                // Kraftangriff (Welt)
  awa: number;            // lokaler scheinbarer Windwinkel (°)
  aws: number;            // lokaler scheinbarer Wind (kn)
}

export interface SailResult {
  geom: SailGeom;
  shape: SailShape;
  area: number;
  drive: number;   // N
  side: number;    // N (nach Lee positiv)
  heelMoment: number;
  lift: number; drag: number;
  ceHeight: number;
  /** Gitter (aufrecht) für die Darstellung: (nc+1)*(ns+1) Punkte, u läuft schneller */
  grid: Float32Array;
  /** ΔCp je Platte (nc*ns), Vorzeichen: positiv = Sog/Last */
  dcp: Float32Array;
  strips: StripResult[];
  sepMean: number; luffMean: number;
}

export interface AeroResult {
  sails: SailResult[];
  drive: number;
  side: number;
  heelMoment: number;   // N·m, positiv = krängt nach Lee
  yawMoment: number;    // um den Lateralschwerpunkt, positiv = leegierig
  ceHeight: number; ceX: number;
  parasiticDrag: number;
  awa: number; aws: number; // in 10 m bzw. Masthöhe-Mitte
  lift: number; drag: number;
  flow: FlowContext;
  windDir: V3;
  /** Gleichungssystem war nahezu singulär (Segel berühren sich fast) */
  degenerate: boolean;
}

export interface AeroInput {
  boat: BoatPreset;
  rig: RigGeom;
  wind: WindState;
  heel: number;   // Grad
  speed: number;  // m/s
  mesh?: Mesh;
}

/** Windgradient über See (Potenzgesetz) */
export function windAtHeight(tws10: number, y: number): number {
  return tws10 * Math.pow(Math.max(y, 0.3) / 10, 0.11);
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function makeWindField(wind: WindState, speed: number): (y: number, out: number[]) => void {
  if (wind.mode === 'windkanal') {
    const a = (wind.awa * Math.PI) / 180;
    const v = wind.aws * KN;
    const vx = -v * Math.cos(a), vz = -v * Math.sin(a);
    return (_y, out) => { out[0] = vx; out[1] = 0; out[2] = vz; };
  }
  const t = (wind.twa * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return (y, out) => {
    const w = windAtHeight(wind.tws * KN, y);
    out[0] = -w * c - speed; out[1] = 0; out[2] = -w * s;
  };
}

export function computeAero(inp: AeroInput): AeroResult {
  const { boat, rig, wind } = inp;
  const mesh = inp.mesh ?? MESH_FINE;
  const heel = wind.mode === 'windkanal' ? 0 : inp.heel;
  const speed = wind.mode === 'windkanal' ? 0 : inp.speed;
  const ph = (heel * Math.PI) / 180;
  const cph = Math.cos(ph), sph = Math.sin(ph);
  const toWorld = (p: V3): V3 => [p[0], p[1] * cph + p[2] * sph, -p[1] * sph + p[2] * cph];
  const field = makeWindField(wind, speed);
  const wv = [0, 0, 0];

  // Referenzwind in halber Masthöhe
  const mastTop = Math.max(...rig.masts.map((m) => m.top));
  field(mastTop * 0.5, wv);
  const refAws = Math.hypot(wv[0], wv[2]);
  const windDir: V3 = [wv[0] / refAws, 0, wv[2] / refAws];
  const awsKn = refAws / KN;
  const awa = (Math.atan2(-wv[2], -wv[0]) * 180) / Math.PI;

  const { nc, ns } = mesh;
  const panels: Panel[] = [];
  const shapes: SailShape[] = [];
  const grids: Float32Array[] = [];
  const far = 400;

  rig.sails.forEach((s, si) => {
    const cl = CLOTH[s.cloth];
    const load = Math.pow(Math.min(awsKn, 40) / 20, 1.5);
    // Reck addiert Profiltiefe, die sich nicht wegtrimmen lässt; Rollreff macht das Profil bauchiger
    const camber = Math.min(0.24, (s.trim.camber + cl.stretch * 0.06 * load) * (1 + 1.1 * s.furl));
    const draft = Math.min(0.65, s.trim.draft + cl.drift * load + 0.05 * s.furl);
    // Bauchseite: dorthin, wohin der Wind das Tuch drückt
    const cn = chordNormal(s, 0.5);
    const midY = (s.luffBottom[1] + s.luffTop[1]) / 2;
    field(midY, wv);
    const dot = wv[0] * cn[0] + wv[2] * cn[2];
    // Bauchseite: normal immer nach Lee (−z, Wind kommt von Steuerbord). Ein Segel, das von der falschen
    // Seite angeströmt wird, invertiert nicht – es killt (Killen-Modell). Nach dem Wind richten sich nur
    // Segel, die nicht ausweichen können: weit gefierte (vor dem Wind, ausgebaumte Fock) und back
    // gehaltene (Schot nach Luv, negativer Schotwinkel – die Fock liegt an den Wanten). Die back gehaltene
    // Fock wird damit wie jedes Segel gerechnet: meist abgelöst, mit der Normalkraft einer gewölbten Platte.
    const meanSheet = Math.abs(s.trim.sheet + s.trim.twist * 0.5);
    const held = meanSheet > 65 || s.trim.sheet < 0;
    const bulgeSign = held ? (dot >= 0 ? 1 : -1) : (-cn[2] >= 0 ? 1 : -1);
    const shape: SailShape = { camber, draft, bulgeSign };
    shapes.push(shape);

    // Gitterpunkte (aufrecht für Darstellung, gekrängt für Rechnung)
    const grid = new Float32Array((nc + 1) * (ns + 1) * 3);
    const W: V3[][] = [];
    for (let j = 0; j <= ns; j++) {
      const row: V3[] = [];
      for (let i = 0; i <= nc; i++) {
        const u = 0.5 * (1 - Math.cos((Math.PI * i) / nc)); // Kosinus-Teilung zur Vorkante hin
        const p = sailPoint(s, shape, u, j / ns);
        const k = (j * (nc + 1) + i) * 3;
        grid[k] = p[0]; grid[k + 1] = p[1]; grid[k + 2] = p[2];
        row.push(toWorld(p));
      }
      W.push(row);
    }
    grids.push(grid);

    for (let j = 0; j < ns; j++) {
      for (let i = 0; i < nc; i++) {
        const A = W[j][i], B = W[j + 1][i], C = W[j + 1][i + 1], D = W[j][i + 1];
        const q1: V3 = [A[0] + 0.25 * (D[0] - A[0]), A[1] + 0.25 * (D[1] - A[1]), A[2] + 0.25 * (D[2] - A[2])];
        const q2: V3 = [B[0] + 0.25 * (C[0] - B[0]), B[1] + 0.25 * (C[1] - B[1]), B[2] + 0.25 * (C[2] - B[2])];
        const c1: V3 = [A[0] + 0.75 * (D[0] - A[0]), A[1] + 0.75 * (D[1] - A[1]), A[2] + 0.75 * (D[2] - A[2])];
        const c2: V3 = [B[0] + 0.75 * (C[0] - B[0]), B[1] + 0.75 * (C[1] - B[1]), B[2] + 0.75 * (C[2] - B[2])];
        const cp: [number, number, number] = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2, (c1[2] + c2[2]) / 2];
        const d1 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        const d2 = [B[0] - D[0], B[1] - D[1], B[2] - D[2]];
        let n: [number, number, number] = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
        const nl = Math.hypot(n[0], n[1], n[2]) || 1;
        const area = nl / 2;
        n = [n[0] / nl, n[1] / nl, n[2] / nl];
        const T1 = W[j][nc], T2 = W[j + 1][nc];
        const F1: V3 = [T1[0] + windDir[0] * far, T1[1], T1[2] + windDir[2] * far];
        const F2: V3 = [T2[0] + windDir[0] * far, T2[1], T2[2] + windDir[2] * far];
        const seg = (a: V3, b: V3): Segment => ({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2] });
        const legs: Segment[] = [];
        legs.push(seg(F1, T1));
        legs.push(seg(T1, q1));
        const bound = seg(q1, q2);
        legs.push(bound);
        legs.push(seg(q2, T2));
        legs.push(seg(T2, F2));
        panels.push({ sail: si, strip: j, chord: i, cp, n, area, bound, legs, mirrorLegs: legs.map(mirrorSeg) });
      }
    }
  });

  const N = panels.length;
  const coreBetween = (a: number, b: number) => (rig.sails[a].sharedLuff && rig.sails[b].sharedLuff ? CORE_SHARED2 : CORE_OTHER2);
  const v = [0, 0, 0];
  const maxChord = Math.max(0.5, ...rig.sails.map((x) => x.footChord));
  const solveWith = (core: number): Float64Array => {
    const c2 = core * core;
    const M = new Float64Array(N * N);
    const rhs = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const pi = panels[i];
      field(pi.cp[1], wv);
      rhs[i] = -(wv[0] * pi.n[0] + wv[1] * pi.n[1] + wv[2] * pi.n[2]);
      for (let j = 0; j < N; j++) {
        v[0] = 0; v[1] = 0; v[2] = 0;
        horseshoeVel(pi.cp[0], pi.cp[1], pi.cp[2], panels[j], pi.sail === panels[j].sail ? c2 : Math.max(c2, coreBetween(pi.sail, panels[j].sail)), true, v);
        M[i * N + j] = v[0] * pi.n[0] + v[1] * pi.n[1] + v[2] * pi.n[2];
      }
    }
    return N > 0 ? solveLinear(M, rhs, N) : new Float64Array(0);
  };
  // Plausibilität: |Γ| ≈ ½·U·c·CL; liegt ein Kontrollpunkt fast auf einem fremden Wirbel
  // (z. B. Genua-Achterliek am Groß), wird das System nahezu singulär → mit dickerem Wirbelkern neu lösen.
  const gLimit = 3 * refAws * maxChord;
  let core = 0.04;
  let gamma = solveWith(core);
  let degenerate = false;
  for (let k = 0; k < 3 && gamma.some((g) => !Number.isFinite(g) || Math.abs(g) > gLimit); k++) {
    degenerate = true;
    core *= 3;
    gamma = solveWith(core);
  }
  if (gamma.some((g) => !Number.isFinite(g) || Math.abs(g) > gLimit)) {
    for (let i = 0; i < gamma.length; i++) gamma[i] = Math.max(-gLimit, Math.min(gLimit, Number.isFinite(gamma[i]) ? gamma[i] : 0));
  }
  const core2 = core * core;

  // Kräfte über Kutta-Joukowski mit lokaler Geschwindigkeit am gebundenen Wirbel
  const panelF: V3[] = new Array(N);
  for (let i = 0; i < N; i++) {
    const b = panels[i].bound;
    const mx = (b.ax + b.bx) / 2, my = (b.ay + b.by) / 2, mz = (b.az + b.bz) / 2;
    field(my, wv);
    const U0 = Math.hypot(wv[0], wv[1], wv[2]) || 1e-6;
    const Vs = [0, 0, 0], Vo = [0, 0, 0];
    let shared = false;
    for (let j = 0; j < N; j++) {
      v[0] = 0; v[1] = 0; v[2] = 0;
      const same = panels[i].sail === panels[j].sail;
      horseshoeVel(mx, my, mz, panels[j], same ? core2 : Math.max(core2, coreBetween(panels[i].sail, panels[j].sail)), true, v);
      const T = same ? Vs : Vo;
      T[0] += gamma[j] * v[0]; T[1] += gamma[j] * v[1]; T[2] += gamma[j] * v[2];
      if (!same && rig.sails[panels[i].sail].sharedLuff && rig.sails[panels[j].sail].sharedLuff) shared = true;
    }
    // Fremdeinfluss begrenzen: dicht an Wirbeln eines anderen Segels (Segel fast in Berührung) unphysikalisch groß
    const Uo = Math.hypot(Vo[0], Vo[1], Vo[2]);
    if (Uo > 1.5 * U0) {
      if (!shared) degenerate = true;
      const f = (1.5 * U0) / Uo; Vo[0] *= f; Vo[1] *= f; Vo[2] *= f;
    }
    const V = [wv[0] + Vs[0] + Vo[0], wv[1] + Vs[1] + Vo[1], wv[2] + Vs[2] + Vo[2]];
    const lx = b.bx - b.ax, ly = b.by - b.ay, lz = b.bz - b.az;
    const g = RHO_AIR * gamma[i];
    panelF[i] = [g * (V[1] * lz - V[2] * ly), g * (V[2] * lx - V[0] * lz), g * (V[0] * ly - V[1] * lx)];
  }

  // ---- Streifen-Auswertung mit Ablöse-/Kill-Modell ---------------------------
  const sails: SailResult[] = [];
  let totF: V3 = [0, 0, 0];
  let Mx = 0, My = 0;
  const xClr = hydroCenterX(boat);
  const addMoment = (p: V3, f: V3) => {
    Mx += p[1] * f[2] - p[2] * f[1];
    My += p[2] * f[0] - (p[0] - xClr) * f[2];
  };

  rig.sails.forEach((s, si) => {
    const shape = shapes[si];
    const cloth = CLOTH[s.cloth];
    const strips: StripResult[] = [];
    const dcp = new Float32Array(nc * ns);
    let sF: V3 = [0, 0, 0];
    let sMx = 0;
    let sepSum = 0, luffSum = 0, aSum = 0;
    const luffLen = Math.hypot(s.luffTop[0] - s.luffBottom[0], s.luffTop[1] - s.luffBottom[1]);
    // Dumping-Effekt (Gentry): liegt die Hinterkante im beschleunigten Strom eines anderen Segels,
    // ist der Druckanstieg zur Hinterkante kleiner → höherer maximaler Auftrieb (Modell).
    const teBoost: number[] = [];
    for (let j = 0; j < ns; j++) {
      const k = panels.findIndex((p) => p.sail === si && p.strip === j && p.chord === nc - 1);
      const p = panels[k];
      const te = p.legs[p.legs.length - 1];
      const t0 = p.legs[0];
      const px = (te.ax + t0.bx) / 2, py = (te.ay + t0.by) / 2, pz = (te.az + t0.bz) / 2;
      field(py, wv);
      const U0 = Math.hypot(wv[0], wv[1], wv[2]) || 1e-6;
      const V = [wv[0], wv[1], wv[2]];
      for (let q = 0; q < N; q++) {
        if (panels[q].sail === si) continue;
        v[0] = 0; v[1] = 0; v[2] = 0;
        horseshoeVel(px, py, pz, panels[q], core2 * 4, true, v);
        V[0] += gamma[q] * v[0]; V[1] += gamma[q] * v[1]; V[2] += gamma[q] * v[2];
      }
      const r = Math.hypot(V[0], V[1], V[2]) / U0;
      teBoost.push(Math.max(0.85, Math.min(1.3, r * r)));
    }

    // Pass 1: potentialtheoretische Streifenwerte
    interface Raw { F: V3; A: number; c: V3; vMid: number; w: V3; U: number; q: number; cl: number; alphaEff: number; sep: number; luff: number; nLee: V3; camp: number; base: number; awa: number }
    const raw: Raw[] = [];
    for (let j = 0; j < ns; j++) {
      let F: V3 = [0, 0, 0];
      let A = 0;
      let cx = 0, cy = 0, cz = 0;
      const base = panels.findIndex((p) => p.sail === si && p.strip === j);
      for (let i = 0; i < nc; i++) {
        const k = base + i;
        const f = panelF[k];
        F = [F[0] + f[0], F[1] + f[1], F[2] + f[2]];
        A += panels[k].area;
        cx += panels[k].cp[0] * panels[k].area; cy += panels[k].cp[1] * panels[k].area; cz += panels[k].cp[2] * panels[k].area;
      }
      cx /= A; cy /= A; cz /= A;
      const vMid = (j + 0.5) / ns;
      field(cy, wv);
      const U = Math.hypot(wv[0], wv[1], wv[2]) || 1e-6;
      const w: V3 = [wv[0] / U, wv[1] / U, wv[2] / U];
      const q = 0.5 * RHO_AIR * U * U;
      const Fw = F[0] * w[0] + F[1] * w[1] + F[2] * w[2];
      const L: V3 = [F[0] - Fw * w[0], F[1] - Fw * w[1], F[2] - Fw * w[2]];
      const nU = chordNormal(s, vMid);
      const nLee = toWorld([nU[0] * shape.bulgeSign, 0, nU[2] * shape.bulgeSign]);
      const sign = L[0] * nLee[0] + L[1] * nLee[1] + L[2] * nLee[2] >= 0 ? 1 : -1;
      const cl = (sign * Math.hypot(L[0], L[1], L[2])) / (q * A);
      const camp = shape.camber * (0.88 + 0.24 * vMid);
      // Stoßfreier Eintritt (thin airfoil): CL_ideal ≈ 4π·f; Abweichung → effektiver Anstellwinkel am Vorliek
      const clIdeal = 4 * Math.PI * camp * 0.85;
      const alphaEff = (((cl - clIdeal) / (2 * Math.PI)) * 180) / Math.PI;
      // Modell (abgeschätzt): Toleranzen dünner Segelprofile, CLmax nach Profiltiefe
      const tolU = (5 + 14 * (0.5 - shape.draft) + 18 * camp) * Math.sqrt(teBoost[j]);
      const tolL = 2.5 + 8 * (0.5 - shape.draft) + 8 * camp;
      const clMax = (1.0 + 5 * camp) * teBoost[j];
      const sepLE = smoothstep(tolU, tolU + 12, alphaEff);
      const sepTE = smoothstep(clMax, clMax + 0.8, cl);
      // geometrischer Anstellwinkel (Vorzeichen: + = Wind drückt auf die Luvseite des Profils)
      const cdv = toWorld(chordDir(s, vMid));
      const sinG = w[0] * nLee[0] + w[1] * nLee[1] + w[2] * nLee[2];
      const aGeo = (Math.asin(Math.max(-1, Math.min(1, sinG))) * 180) / Math.PI;
      void cdv;
      let luff = smoothstep(tolL, tolL + 9, -alphaEff);
      if (cl < 0.05 && aGeo < 12) luff = 1;
      if (aGeo < -3) luff = 1;                       // von Lee angeströmt: backstehen/killen
      luff *= 1 - smoothstep(18, 30, aGeo);          // quer zum Wind kann nichts killen
      if (s.flog) luff = 1;                        // Schot los: weht aus
      raw.push({ F, A, c: [cx, cy, cz], vMid, w, U, q, cl, alphaEff, sep: Math.max(sepLE, sepTE, smoothstep(28, 45, aGeo)), luff, nLee, camp, base, awa: (Math.atan2(-wv[2], -wv[0]) * 180) / Math.PI });
    }
    // Glättung über benachbarte Streifen (Ablösung breitet sich aus, Kopfstreifen numerisch unruhig)
    const smooth = (get: (r: Raw) => number) => raw.map((_, j) => {
      const a = raw[Math.max(0, j - 1)], b = raw[j], c = raw[Math.min(ns - 1, j + 1)];
      return 0.25 * get(a) + 0.5 * get(b) + 0.25 * get(c);
    });
    const sepS = smooth((r) => r.sep);
    const luffS = smooth((r) => r.luff);
    // Kopfbereich (oberste ~12 %): Die Sehne läuft gegen null, das Wirbelgitter überschätzt dort den
    // lokalen Auftriebsbeiwert. Echte Köpfe (Kopfbrett, Randwirbel) verhalten sich wie der Bereich darunter.
    const headStart = raw.findIndex((r) => r.vMid > 0.86);
    if (headStart > 0) {
      for (let j = headStart; j < ns; j++) {
        sepS[j] = Math.min(sepS[j], sepS[headStart - 1] + 0.1);
        luffS[j] = Math.min(luffS[j], luffS[headStart - 1] + 0.1);
      }
    }

    // Pass 2: Kräfte mit Ablöse-/Kill-Modell
    for (let j = 0; j < ns; j++) {
      const R = raw[j];
      const { F, A, w, q, nLee, camp, base } = R;
      const sep = sepS[j];
      const luff = luffS[j];
      const cd = toWorld(chordDir(s, R.vMid));
      const cosA = Math.abs(cd[0] * w[0] + cd[1] * w[1] + cd[2] * w[2]);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const cnSep = (1.05 + 2 * camp) * sinA + 0.08;
      const fSep: V3 = [nLee[0] * q * A * cnSep, nLee[1] * q * A * cnSep, nLee[2] * q * A * cnSep];
      const stripChord = (A * ns) / Math.max(1e-6, luffLen);
      const mastFactor = s.onMast ? 1 - Math.min(0.25, (0.8 * s.mastDiameter) / Math.max(0.3, stripChord)) : 1;
      const att = (1 - cloth.porosity) * mastFactor;
      const cd0 = cloth.cd0 + 0.3 * camp * camp + (s.onMast ? 0.01 : 0) + (s.furl > 0 ? 0.004 : 0);
      const dragV = q * A * (cd0 + luff * 0.1);
      const fs: V3 = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        fs[c] = (1 - luff) * ((1 - sep) * F[c] * att + sep * fSep[c]) + dragV * w[c];
      }
      const telltale: TelltaleState = luff > 0.6 ? 'killt' : luff > 0.12 ? 'luv' : sep > 0.22 ? 'lee' : 'gut';
      strips.push({
        sail: si, v: R.vMid, y: R.c[1], chord: stripChord,
        area: A, q, cl: R.cl, alphaEff: R.alphaEff, sep, luff, telltale, force: fs, pos: R.c, awa: R.awa, aws: R.U / KN,
      });
      const fac = (1 - luff) * ((1 - sep) * att + sep * 0.5);
      for (let i = 0; i < nc; i++) {
        const k = base + i;
        const f = panelF[k];
        const pn = panels[k].n;
        dcp[j * nc + i] = (Math.abs(f[0] * pn[0] + f[1] * pn[1] + f[2] * pn[2]) / (q * panels[k].area)) * fac;
      }
      sF = [sF[0] + fs[0], sF[1] + fs[1], sF[2] + fs[2]];
      sMx += R.c[1] * fs[2] - R.c[2] * fs[1];
      addMoment(R.c, fs);
      sepSum += sep * A; luffSum += luff * A; aSum += A;
    }
    totF = [totF[0] + sF[0], totF[1] + sF[1], totF[2] + sF[2]];
    // Auftrieb/Widerstand relativ zur Referenzanströmung
    const D = sF[0] * windDir[0] + sF[2] * windDir[2];
    const Lh = Math.hypot(sF[0] - D * windDir[0], sF[2] - D * windDir[2]);
    sails.push({
      geom: s, shape, area: sailArea(s), drive: sF[0], side: -sF[2], heelMoment: -sMx,
      lift: Lh, drag: D, ceHeight: Math.abs(sF[2]) > 1e-6 ? sMx / sF[2] : 0,
      grid: grids[si], dcp, strips, sepMean: sepSum / aSum, luffMean: luffSum / aSum,
    });
  });

  // ---- Parasitärer Widerstand: Masten, Drähte, Rumpf, Rollreff --------------
  let parasitic = 0;
  const addDrag = (p: V3, area: number, cd: number) => {
    const pw = toWorld(p);
    field(Math.max(0.3, pw[1]), wv);
    const U = Math.hypot(wv[0], wv[2]);
    const f = 0.5 * RHO_AIR * U * cd * area;
    const F: V3 = [wv[0] * f, 0, wv[2] * f];
    totF = [totF[0] + F[0], totF[1], totF[2] + F[2]];
    addMoment(pw, F);
    parasitic += f * U;
  };
  for (const m of rig.masts) {
    const n = 4;
    for (let k = 0; k < n; k++) {
      const y = m.base + ((k + 0.5) / n) * (m.top - m.base);
      addDrag([m.x, y, 0], (m.diameter * (m.top - m.base)) / n, 1.0);
    }
  }
  for (const [a, b] of rig.stays) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    addDrag([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], len * 0.008, 1.1);
  }
  for (const f of rig.furledStays) {
    const len = Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]);
    addDrag([(f.from[0] + f.to[0]) / 2, (f.from[1] + f.to[1]) / 2, 0], len * f.diameter, 1.0);
  }
  const h = boat.hull;
  addDrag([0, h.freeboard * 0.6, 0], h.loa * h.freeboard * 0.55, 0.45);

  let lift = 0, drag = 0;
  for (const s of sails) { lift += s.lift; drag += s.drag; }
  drag += parasitic;
  const side = -totF[2];
  const heelMoment = -Mx;
  return {
    sails, drive: totF[0], side, heelMoment, yawMoment: My,
    ceHeight: Math.abs(totF[2]) > 1e-6 ? Mx / totF[2] : 0,
    ceX: Math.abs(totF[2]) > 1e-6 ? xClr + (My - 0) / -totF[2] : 0,
    parasiticDrag: parasitic, awa, aws: awsKn, lift, drag,
    flow: { panels, gamma, wind: field }, windDir, degenerate,
  };
}
