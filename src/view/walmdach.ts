// Walmdach über einem beliebigen Umriss (gerades Skelett): Die Traufe wandert von allen Seiten gleich schnell nach innen, jede Wand trägt die
// Dachfläche, die ihre Kante dabei überstreicht. So bekommen auch verwinkelte und breite Häuser ein Dach mit Graten und Kehlen.

type P = [number, number];
type P3 = [number, number, number];
interface Kante { ax: number; ay: number; nx: number; ny: number; links: P3[]; rechts: P3[] }

const flaeche = (p: readonly (readonly number[])[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Schnitt der um t nach innen verschobenen Geraden a und b; parallele Kanten treffen sich nicht */
function ecke(a: Kante, b: Kante, t: number): P | null {
  const d = a.nx * b.ny - a.ny * b.nx, ca = a.nx * a.ax + a.ny * a.ay + t, cb = b.nx * b.ax + b.ny * b.ay + t;
  return Math.abs(d) < 1e-9 ? null : [(ca * b.ny - cb * a.ny) / d, (a.nx * cb - b.nx * ca) / d];
}

/** Doppelte und auf einer Geraden liegende Ecken entfernen (Abweichung unter 0,15 m) */
function glatt(pts: P[]): P[] {
  let p = [...pts];
  for (let i = 0; i < p.length && p.length > 3;) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const quer = l < 0.05 ? 0 : Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l;
    if (quer < 0.15 || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.15) { p = p.filter((_, k) => k !== i); i = Math.max(0, i - 1); } else i++;
  }
  return p;
}

/** Dachflächen als Vielecke mit Höhe über der Traufe (neigung = Höhe je Meter); überstand m vor der Wand. null, wenn die Zerlegung nicht aufgeht */
export function walmdach(umriss: P[], neigung: number, ueberstand = 0.3, ecken = 40): P3[][] | null {
  // Ecken um höchstens einen Zentimeter versetzt: Sonst fallen bei rechten Winkeln mehrere Ereignisse zusammen, und Kanten liegen genau parallel
  const pts = glatt(flaeche(umriss) > 0 ? umriss : [...umriss].reverse()).map(([x, y], i): P => [x + 0.01 * Math.sin(i * 7.3 + 1), y + 0.01 * Math.sin(i * 4.1 + 2)]), n = pts.length, aus: P3[][] = [];
  if (n < 3 || n > ecken) return null;
  const rand: Kante[] = pts.map(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % n], l = Math.hypot(bx - ax, by - ay); return { ax, ay, nx: -(by - ay) / l, ny: (bx - ax) / l, links: [], rechts: [] }; });
  const t0 = -ueberstand, z = (t: number) => t * neigung, start: P[] = [];
  for (let i = 0; i < n; i++) { const e = ecke(rand[(i + n - 1) % n], rand[i], t0); if (!e || Math.hypot(e[0] - pts[i][0], e[1] - pts[i][1]) > 6 * ueberstand) return null; start.push(e); }
  rand.forEach((k, i) => { k.links = [[...start[i], z(t0)]]; k.rechts = [[...start[(i + 1) % n], z(t0)]]; });
  const fertig = (k: Kante) => { const p = [...k.rechts, ...[...k.links].reverse()]; if (p.length > 2) aus.push(p); };
  const offen: { ring: Kante[]; t: number }[] = [{ ring: rand, t: t0 }];
  for (let runde = 0; offen.length; runde++) {
    if (runde > 6 * n) return null;
    const { ring, t } = offen.pop()!, m = ring.length;
    if (m < 3) { ring.forEach(fertig); continue; }
    // nächstes Ereignis: eine Kante schrumpft auf null, oder eine einspringende Ecke trifft auf eine Kante gegenüber
    let best = Infinity, kante = -1, trifft = -1, ort: P = [0, 0];
    for (let i = 0; i < m; i++) {
      const a = ring[(i + m - 1) % m], b = ring[i], c = ring[(i + 1) % m];
      const p0 = ecke(a, b, 0), p1 = ecke(a, b, 1), q0 = ecke(b, c, 0), q1 = ecke(b, c, 1);
      if (!p0 || !p1) return null;
      if (q0 && q1) {
        const l0 = (q0[0] - p0[0]) * b.ny - (q0[1] - p0[1]) * b.nx, l1 = (q1[0] - p1[0]) * b.ny - (q1[1] - p1[1]) * b.nx; // Länge der Kante, linear in t
        const te = l1 < l0 - 1e-9 ? l0 / (l0 - l1) : Infinity;
        if (te > t - 1e-6 && te < best - 1e-9) { best = te; kante = i; trifft = -1; ort = ecke(a, b, te)!; }
      }
      if (a.nx * b.ny - a.ny * b.nx > -1e-9) continue;             // nur einspringende Ecken teilen
      for (let j = 0; j < m; j++) {
        const k = ring[j]; if (k === a || k === b) continue;
        const d0 = (p0[0] - k.ax) * k.nx + (p0[1] - k.ay) * k.ny, v = (p1[0] - p0[0]) * k.nx + (p1[1] - p0[1]) * k.ny;
        if (v > 1 - 1e-6) continue;
        const te = d0 / (1 - v); if (te < t - 1e-6 || te > best - 1e-9) continue;
        const o = ecke(a, b, te)!, l = ecke(ring[(j + m - 1) % m], k, te), r = ecke(k, ring[(j + 1) % m], te); if (!l || !r) continue;
        const u = (p: P) => p[0] * k.ny - p[1] * k.nx;
        if (u(o) < u(l) - 1e-4 || u(o) > u(r) + 1e-4) continue;
        best = te; kante = i; trifft = j; ort = o;
      }
    }
    if (kante < 0 || best > 60) return null;
    const p: P3 = [...ort, z(best)], b = ring[kante], a = ring[(kante + m - 1) % m];
    if (trifft < 0) {
      const c = ring[(kante + 1) % m];
      b.links.push(p); a.rechts.push(p); c.links.push(p); fertig(b);
      const rest = ring.filter((_, i) => i !== kante);
      // Zuletzt laufen zwei Kanten gegeneinander: Der First ist fertig
      if (rest.length === 2) rest.forEach(fertig); else offen.push({ ring: rest, t: best });
      continue;
    }
    // Teilung: Die getroffene Kante behält beide Enden, das Dreieck zwischen ihren Anfängen und p ist fertig
    const k = ring[trifft], l0 = k.links[k.links.length - 1], r0 = k.rechts[k.rechts.length - 1];
    aus.push([...k.rechts, p, ...[...k.links].reverse()]);
    const kl: Kante = { ...k, links: [l0], rechts: [p] }, kr: Kante = { ...k, links: [p], rechts: [r0] };
    a.rechts.push(p); b.links.push(p);
    const teil = (von: number, bis: number) => { const r: Kante[] = []; for (let i = von; i !== bis; i = (i + 1) % m) r.push(ring[i]); return r; };
    offen.push({ ring: [...teil(kante, trifft), kl], t: best }, { ring: [kr, ...teil((trifft + 1) % m, kante)], t: best });
  }
  // Probe: Im Grundriss decken die Flächen den Umriss samt Überstand genau
  const soll = flaeche(start), ist = aus.reduce((s, p) => s + flaeche(p), 0), betrag = aus.reduce((s, p) => s + Math.abs(flaeche(p)), 0);
  return Math.abs(ist - soll) < 0.01 * soll && betrag < 1.01 * soll ? aus.filter((p) => Math.abs(flaeche(p)) > 1e-3) : null;
}

/** Dach in der Höhe `oben` über der Traufe abplatten: steile Seiten, darüber eine flache Plattform. So bleibt ein breites Haus niedrig */
export function gekappt(dach: P3[][], oben: number): P3[][] {
  return dach.flatMap((p) => {
    if (p.every((v) => v[2] <= oben)) return [p];
    const unten: P3[] = [], platt: P3[] = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if (a[2] <= oben) unten.push(a);
      if (a[2] >= oben) platt.push([a[0], a[1], oben]);
      if ((a[2] < oben && b[2] > oben) || (a[2] > oben && b[2] < oben)) { const t = (oben - a[2]) / (b[2] - a[2]), s: P3 = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), oben]; unten.push(s); platt.push(s); }
    });
    return [unten, platt].filter((q) => q.length > 2);
  });
}
