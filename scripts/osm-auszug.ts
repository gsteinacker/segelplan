// Overpass-Abfragen aus einem Länderauszug von Geofabrik beantworten (https://download.geofabrik.de, Format .osm.pbf), ohne fremden Server.
// Overpass ist für einzelne Abfragen da: Beim Anlegen vieler Häfen sperrt er die Adresse (so am 2026-12-27). Der Auszug ist für Mengen gedacht.
//
// Versteht nur, was unsere Skripte fragen: node, way und relation mit Bedingungen ["k"], ["k"="v"], ["k"~"regex"] und einem Ausschnitt (s,w,n,e),
// Ausgabe wie `out geom`. Genutzt von import-harbors.ts (--auszug=<datei.osm.pbf>).

import { closeSync, openSync, readSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

type Art = 'node' | 'way' | 'relation';
type Tags = Record<string, string>;
interface Bedingung { art: Art; tags: [string, ((v: string) => boolean) | null][]; box: [number, number, number, number] }

export function lies(q: string): Bedingung[] {
  const out: Bedingung[] = [];
  let rest = q.replace(/^\[out:json\]\[timeout:\d+\];/, '').replace(/out geom;$/, '');
  rest = rest.replace(/(node|way|relation)((?:\["[^"]+"(?:[=~]"[^"]*")?\])+)\(([-\d.,]+)\);/g, (_, art: Art, bed: string, box: string) => {
    const tags = [...bed.matchAll(/\["([^"]+)"(?:([=~])"([^"]*)")?\]/g)].map(([, k, op, v]): Bedingung['tags'][number] => {
      if (!op) return [k, null];
      const r = op === '~' ? new RegExp(v) : null;
      return [k, r ? (x) => r.test(x) : (x) => x === v];
    });
    out.push({ art, tags, box: box.split(',').map(Number) as Bedingung['box'] });
    return '';
  });
  // Lieber abbrechen als still etwas auslassen
  if (rest.replace(/[();\s]/g, '')) throw new Error(`Auszug: Abfrage nicht verstanden: ${rest.slice(0, 200)}`);
  return out;
}
const passt = (b: Bedingung, t: Tags) => b.tags.every(([k, f]) => t[k] !== undefined && (!f || f(t[k])));

/** Protobuf lesen: Felder einer Nachricht nacheinander */
class Leser {
  p: number;
  constructor(readonly b: Uint8Array, von = 0, readonly ende = b.length) { this.p = von; }
  zahl(): number { let r = 0, m = 1, x: number; do { x = this.b[this.p++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; }
  /** Zickzack: vorzeichenbehaftete Differenzen */
  diff(): number { const v = this.zahl(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  feld(): [number, number] | null { if (this.p >= this.ende) return null; const v = this.zahl(); return [Math.floor(v / 8), v % 8]; }
  teil(): Leser { const n = this.zahl(), l = new Leser(this.b, this.p, this.p + n); this.p += n; return l; }
  weg(art: number) { if (art === 0) this.zahl(); else if (art === 2) { const n = this.zahl(); this.p += n; } else if (art === 5) this.p += 4; else this.p += 8; }
  alle(f: (l: Leser) => number): number[] { const r: number[] = []; while (this.p < this.ende) r.push(f(this)); return r; }
}
const text = new TextDecoder();

/** Blöcke der Datei nacheinander, ausgepackt */
function* bloecke(datei: string): Generator<Uint8Array> {
  const fd = openSync(datei, 'r');
  try {
    const kopf = Buffer.alloc(4);
    while (readSync(fd, kopf, 0, 4, null) === 4) {
      const h = Buffer.alloc(kopf.readUInt32BE(0)); readSync(fd, h, 0, h.length, null);
      let art = '', groesse = 0; const l = new Leser(h);
      for (let f = l.feld(); f; f = l.feld()) if (f[0] === 1) { const t = l.teil(); art = text.decode(h.subarray(t.p, t.ende)); } else if (f[0] === 3) groesse = l.zahl(); else l.weg(f[1]);
      const roh = Buffer.alloc(groesse); if (readSync(fd, roh, 0, groesse, null) !== groesse) throw new Error('Auszug: Datei endet zu früh');
      if (art !== 'OSMData') continue;
      const b = new Leser(roh); let daten: Uint8Array | null = null;
      for (let f = b.feld(); f; f = b.feld()) if (f[0] === 1 || f[0] === 3) { const t = b.teil(), s = roh.subarray(t.p, t.ende); daten = f[0] === 3 ? inflateSync(s) : s; } else b.weg(f[1]);
      if (!daten) throw new Error('Auszug: unbekannte Kompression');
      yield daten;
    }
  } finally { closeSync(fd); }
}

interface Weg { id: number; refs: number[]; tags: Tags }
interface Rel { id: number; tags: Tags; glieder: { type: Art; ref: number; role: string }[] }
/** Punkte liegen in der Datei nach Nummer sortiert: drei wachsende Felder, gesucht wird durch Halbieren */
class Punkte {
  n = 0; id = new Float64Array(1 << 22); la = new Int32Array(1 << 22); lo = new Int32Array(1 << 22);
  dazu(id: number, la: number, lo: number) {
    if (this.n && id <= this.id[this.n - 1]) throw new Error('Auszug: Punkte nicht sortiert');
    if (this.n === this.id.length) { const g = <T extends Float64Array | Int32Array>(a: T): T => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b; }; this.id = g(this.id); this.la = g(this.la); this.lo = g(this.lo); }
    this.id[this.n] = id; this.la[this.n] = Math.round(la * 1e7); this.lo[this.n++] = Math.round(lo * 1e7);
  }
  ort(id: number): { lat: number; lon: number } | null {
    let a = 0, b = this.n - 1;
    while (a <= b) { const m = (a + b) >> 1, v = this.id[m]; if (v === id) return { lat: this.la[m] / 1e7, lon: this.lo[m] / 1e7 }; if (v < id) a = m + 1; else b = m - 1; }
    return null;
  }
}
type Ort = { lat: number; lon: number };
const drin = (p: Ort, [s, w, n, e]: Bedingung['box']) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;
/** Kreuzt die Strecke den Ausschnitt, auch ohne Punkt darin? */
function kreuzt(a: Ort, b: Ort, [s, w, n, e]: Bedingung['box']): boolean {
  let t0 = 0, t1 = 1;
  for (const [p, d, u, o] of [[a.lat, b.lat - a.lat, s, n], [a.lon, b.lon - a.lon, w, e]]) {
    if (!d) { if (p < u || p > o) return false; continue; }
    const x = (u - p) / d, y = (o - p) / d; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y));
  }
  return t0 <= t1;
}
const trifft = (g: Ort[], box: Bedingung['box']) => g.some((p, i) => drin(p, box) || (i > 0 && kreuzt(g[i - 1], p, box)));

/** Alle Abfragen in einem Durchgang; Ergebnis je Abfrage wie von Overpass */
export function schneide(datei: string, abfragen: string[]): any[] {
  const bed = abfragen.map(lies), von = (art: Art) => bed.flat().filter((b) => b.art === art), schluessel = new Set(bed.flat().map((b) => b.tags[0][0]));
  const [nB, wB, rB] = [von('node'), von('way'), von('relation')];
  const punkte = new Punkte(), knoten: (Ort & { id: number; tags: Tags })[] = [], wege = new Map<number, Weg>(), rels: Rel[] = [];
  const lauf = (nurWege: Set<number> | null) => {
    for (const d of bloecke(datei)) {
      const l = new Leser(d), gruppen: Leser[] = []; let worte: Uint8Array[] = [], fein = 100, la0 = 0, lo0 = 0;
      for (let f = l.feld(); f; f = l.feld()) {
        if (f[0] === 1) { const t = l.teil(); for (let g = t.feld(); g; g = t.feld()) { const w = t.teil(); worte.push(d.subarray(w.p, w.ende)); } }
        else if (f[0] === 2) gruppen.push(l.teil()); else if (f[0] === 17) fein = l.zahl(); else if (f[0] === 19) la0 = l.zahl(); else if (f[0] === 20) lo0 = l.zahl(); else l.weg(f[1]);
      }
      const merk: string[] = [], wort = (i: number) => (merk[i] ??= text.decode(worte[i])), such = new Set<number>();
      worte.forEach((_, i) => { if (schluessel.has(wort(i))) such.add(i); });
      const mitTags = (k: number[], v: number[]): Tags => Object.fromEntries(k.map((x, i) => [wort(x), wort(v[i])]));
      for (const g of gruppen) for (let f = g.feld(); f; f = g.feld()) {
        const t = g.teil();
        if (f[0] === 1) throw new Error('Auszug: einzelne Punkte werden nicht gelesen'); // Geofabrik schreibt dichte Blöcke
        if (f[0] === 2 && !nurWege) {
          let ids: number[] = [], la: number[] = [], lo: number[] = [], kv: number[] = [];
          for (let q = t.feld(); q; q = t.feld()) if (q[0] === 1) ids = t.teil().alle((x) => x.diff()); else if (q[0] === 8) la = t.teil().alle((x) => x.diff()); else if (q[0] === 9) lo = t.teil().alle((x) => x.diff()); else if (q[0] === 10) kv = t.teil().alle((x) => x.zahl()); else t.weg(q[1]);
          let id = 0, a = 0, o = 0, z = 0;
          for (let i = 0; i < ids.length; i++) {
            id += ids[i]; a += la[i]; o += lo[i]; const lat = (la0 + fein * a) / 1e9, lon = (lo0 + fein * o) / 1e9; punkte.dazu(id, lat, lon);
            if (!kv.length) continue;
            const k: number[] = [], v: number[] = []; while (kv[z]) { k.push(kv[z++]); v.push(kv[z++]); } z++;
            if (k.some((x) => such.has(x)) && nB.some((b) => drin({ lat, lon }, b.box))) knoten.push({ id, lat: Math.round(lat * 1e7) / 1e7, lon: Math.round(lon * 1e7) / 1e7, tags: mitTags(k, v) });
          }
        } else if (f[0] === 3) {
          let id = 0, k: number[] = [], v: number[] = [], refs: Leser | null = null;
          for (let q = t.feld(); q; q = t.feld()) if (q[0] === 1) id = t.zahl(); else if (q[0] === 2) k = t.teil().alle((x) => x.zahl()); else if (q[0] === 3) v = t.teil().alle((x) => x.zahl()); else if (q[0] === 8) refs = t.teil(); else t.weg(q[1]);
          if (nurWege ? !nurWege.has(id) || wege.has(id) : !k.some((x) => such.has(x))) continue;
          const tags = mitTags(k, v); if (!nurWege && !wB.some((b) => passt(b, tags))) continue;
          let r = 0; const alle = refs ? refs.alle((x) => (r += x.diff())) : [];
          if (!nurWege && !wB.some((b) => passt(b, tags) && trifft(alle.flatMap((x) => punkte.ort(x) ?? []), b.box))) continue;
          wege.set(id, { id, refs: alle, tags });
        } else if (f[0] === 4 && !nurWege) {
          let id = 0, k: number[] = [], v: number[] = [], rolle: number[] = [], ref: number[] = [], art: number[] = [];
          for (let q = t.feld(); q; q = t.feld()) if (q[0] === 1) id = t.zahl(); else if (q[0] === 2) k = t.teil().alle((x) => x.zahl()); else if (q[0] === 3) v = t.teil().alle((x) => x.zahl()); else if (q[0] === 8) rolle = t.teil().alle((x) => x.zahl());
            else if (q[0] === 9) ref = t.teil().alle((x) => x.diff()); else if (q[0] === 10) art = t.teil().alle((x) => x.zahl()); else t.weg(q[1]);
          if (!k.some((x) => such.has(x))) continue;
          const tags = mitTags(k, v); if (!rB.some((b) => passt(b, tags))) continue;
          let r = 0; rels.push({ id, tags, glieder: ref.map((x, i) => ({ type: (['node', 'way', 'relation'] as const)[art[i]], ref: (r += x), role: wort(rolle[i]) })) });
        }
      }
    }
  };
  lauf(null);
  const eigene = new Set(wege.keys()), fehlen = new Set(rels.flatMap((r) => r.glieder.filter((g) => g.type === 'way' && !wege.has(g.ref)).map((g) => g.ref)));
  if (fehlen.size) lauf(fehlen);
  const form = (id: number): Ort[] => (wege.get(id)?.refs ?? []).flatMap((r) => punkte.ort(r) ?? []);
  const rahmen = (g: Ort[]) => ({ minlat: Math.min(...g.map((p) => p.lat)), minlon: Math.min(...g.map((p) => p.lon)), maxlat: Math.max(...g.map((p) => p.lat)), maxlon: Math.max(...g.map((p) => p.lon)) });
  const formen = new Map([...wege.keys()].map((id) => [id, form(id)]));
  return bed.map((bs) => {
    const w = [...eigene].sort((a, b) => a - b).map((id) => wege.get(id)!), hat = (art: Art, tags: Tags, wo: (b: Bedingung) => boolean) => bs.some((b) => b.art === art && passt(b, tags) && wo(b));
    return { version: 0.6, generator: 'scripts/osm-auszug.ts', osm3s: { copyright: 'The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.' }, elements: [
      ...knoten.filter((k) => hat('node', k.tags, (b) => drin(k, b.box))).map((k) => ({ type: 'node', ...k })),
      ...w.filter((x) => hat('way', x.tags, (b) => trifft(formen.get(x.id)!, b.box))).map((x) => ({ type: 'way', id: x.id, bounds: rahmen(formen.get(x.id)!), nodes: x.refs, geometry: formen.get(x.id), tags: x.tags })),
      ...rels.filter((r) => hat('relation', r.tags, (b) => r.glieder.some((g) => (g.type === 'way' ? trifft(formen.get(g.ref) ?? [], b.box) : g.type === 'node' && !!punkte.ort(g.ref) && drin(punkte.ort(g.ref)!, b.box))))).sort((a, b) => a.id - b.id)
        .map((r) => ({ type: 'relation', id: r.id, members: r.glieder.map((g) => ({ ...g, ...(g.type === 'way' ? { geometry: formen.get(g.ref) } : g.type === 'node' ? punkte.ort(g.ref) ?? {} : {}) })), tags: r.tags })),
    ] };
  });
}
