import * as THREE from 'three';
import { gefaess, speise, type Becher, type Essen } from './essen';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Menschliche Figur aus starren Teilen mit Gelenken (Hüfte, Knie, Schulter, Ellbogen), ganz gerechnet: keine fremden Modelle.
// Sie steht im Ursprung auf y = 0 und blickt nach +x. Eine Haltung ist eine Liste von Gelenkwinkeln; die Figur gleitet von
// Haltung zu Haltung. Winkel um die z-Achse: positiv schwingt ein hängendes Glied nach vorn.

/** Maße in m für rund 1,75 m Körpergröße */
const SCHENKEL = 0.42, WADE = 0.48, RUMPF = 0.5, OBERARM = 0.28, UNTERARM = 0.25;

export interface Haltung {
  /** Oberkörper vor (+), Kopf gegen den Oberkörper, Drehung des Oberkörpers um die Hochachse */
  beuge: number; kopf: number; dreh: number;
  huefteL: number; knieL: number; huefteR: number; knieR: number;
  schulterL: number; ellbogenL: number; schulterR: number; ellbogenR: number;
  /** Arme seitlich abgespreizt */
  weitL: number; weitR: number;
}

const STEHEN: Haltung = { beuge: 0, kopf: 0, dreh: 0, huefteL: 0.04, knieL: -0.06, huefteR: -0.02, knieR: -0.04, schulterL: 0.05, ellbogenL: 0.25, schulterR: 0.05, ellbogenR: 0.25, weitL: 0.12, weitR: 0.12 };
const mit = (h: Partial<Haltung>): Haltung => ({ ...STEHEN, ...h });
const weich = (t: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Haltungen; t läuft in Sekunden (Uhr oder Zeit seit Beginn der Handlung) */
export const HALTUNG = {
  stehen: (t: number) => mit({ beuge: 0.02 * Math.sin(t * 1.4), kopf: 0.02 * Math.sin(t * 1.4), dreh: 0.12 * Math.sin(t * 0.31) }),
  /** phase: 2π je Doppelschritt; lauf 0 = gehen, 1 = rennen */
  gehen(phase: number, lauf: number): Haltung {
    const s = Math.sin(phase), c = Math.cos(phase), h = 0.45 + 0.25 * lauf, k = 0.75 + 0.6 * lauf, a = 0.4 + 0.35 * lauf, e = 0.35 + 0.9 * lauf;
    return mit({ beuge: 0.05 + 0.15 * lauf, dreh: 0.1 * s, huefteL: h * s, knieL: -0.08 - k * Math.max(0, c), huefteR: -h * s, knieR: -0.08 - k * Math.max(0, -c),
      schulterL: -a * s, ellbogenL: e, schulterR: a * s, ellbogenR: e });
  },
  /** sitzt auf der Bank, Füße auf dem Plichtboden */
  sitzen: (t: number) => mit({ beuge: 0.08 + 0.015 * Math.sin(t * 1.3), dreh: 0.1 * Math.sin(t * 0.27), huefteL: 1.55, knieL: -1.25, huefteR: 1.6, knieR: -1.4, schulterL: 0.55, ellbogenL: 0.75, schulterR: 0.5, ellbogenR: 0.8, weitL: 0.08, weitR: 0.08 }),
  /** hockt an Klampe oder Poller und arbeitet mit beiden Händen */
  belegen: (t: number) => mit({ beuge: 0.5, kopf: 0.2, huefteL: 1.75, knieL: -2.05, huefteR: 1.0, knieR: -1.95,
    schulterL: 1.15 + 0.22 * Math.sin(t * 6), ellbogenL: 0.45 + 0.25 * Math.cos(t * 6), schulterR: 1.15 - 0.22 * Math.sin(t * 6), ellbogenR: 0.45 - 0.25 * Math.cos(t * 6), weitL: -0.1, weitR: -0.1 }),
  /** holt Hand über Hand ein */
  holen(t: number): Haltung {
    const s = Math.sin(t * 4.5);
    return mit({ beuge: 0.32 - 0.06 * s, kopf: 0.15, dreh: 0.18 * s, huefteL: 0.55, knieL: -0.6, huefteR: -0.15, knieR: -0.35,
      schulterL: 0.95 + 0.45 * s, ellbogenL: 0.75 - 0.55 * s, schulterR: 0.95 - 0.45 * s, ellbogenR: 0.75 + 0.55 * s, weitL: -0.05, weitR: -0.05 });
  },
  /** steht mit der aufgeschossenen Leine an der Bordwand bereit */
  bereit: (t: number) => mit({ beuge: 0.1 + 0.02 * Math.sin(t * 1.4), kopf: 0.05, dreh: 0.08 * Math.sin(t * 0.5), huefteL: 0.25, knieL: -0.3, huefteR: -0.08, knieR: -0.15, schulterL: 0.5, ellbogenL: 1.05, schulterR: 0.35, ellbogenR: 1.15 }),
  /** setzt zum Übersteigen an: in die Knie, dann ein Bein hinaus */
  steigen(t: number): Haltung {
    const k = weich(t, 0.1, 0.6), b = weich(t, 0.6, 1.1);
    return mit({ beuge: 0.1 + 0.25 * k, huefteL: 0.5 * k + 0.6 * b, knieL: -0.8 * k - 0.1 * b, huefteR: 0.35 * k - 0.5 * b, knieR: -0.7 * k + 0.3 * b, schulterL: 0.4 + 0.5 * b, ellbogenL: 0.5, schulterR: 0.4 - 0.5 * b, ellbogenR: 0.6, weitL: 0.4, weitR: 0.4 });
  },
  /** Leine werfen: ausholen bis 1,0 s, Wurf bei 1,2 s */
  werfen(t: number): Haltung {
    const a = weich(t, 0.2, 0.9), w = weich(t, 1.0, 1.3);
    return mit({ beuge: -0.12 * a + 0.45 * w, dreh: -0.6 * a + 1.0 * w, huefteL: 0.45, knieL: -0.4, huefteR: -0.35, knieR: -0.2, schulterL: 0.6, ellbogenL: 0.9, schulterR: 0.3 - 1.3 * a + 3.0 * w, ellbogenR: 0.5 - 0.3 * w, weitR: 0.3 });
  },
  /** Lasso: über dem Kopf kreisen, Wurf bei 2,2 s */
  lasso(t: number): Haltung {
    const w = weich(t, 2.0, 2.3);
    return mit({ beuge: 0.05 + 0.3 * w, huefteL: 0.35, knieL: -0.35, huefteR: -0.25, knieR: -0.2, schulterL: 0.6, ellbogenL: 0.8,
      schulterR: 2.6 - 1.0 * w + 0.35 * (1 - w) * Math.sin(t * 9), ellbogenR: 0.4 - 0.3 * w, weitR: 0.3 + 0.35 * (1 - w) * Math.cos(t * 9) });
  },
  /** Hände vor der Brust, um eine Leine zu fangen */
  fangen: (t: number) => mit({ beuge: 0.08, huefteL: 0.3, knieL: -0.35, huefteR: -0.05, knieR: -0.2, schulterL: 1.25 + 0.05 * Math.sin(t * 3), ellbogenL: 0.6, schulterR: 1.25 + 0.05 * Math.sin(t * 3), ellbogenR: 0.6, weitL: 0.2, weitR: 0.2 }),
  /** mit dem Bootshaken über die Bordwand */
  haken: (t: number) => mit({ beuge: 0.55, kopf: -0.2, huefteL: 0.75, knieL: -0.85, huefteR: 0.1, knieR: -0.7, schulterL: 1.0 + 0.08 * Math.sin(t * 2), ellbogenL: 0.25, schulterR: 0.75 + 0.08 * Math.sin(t * 2), ellbogenR: 0.5 }),
  /** im Wasser: ein Arm winkt, der andere hält oben */
  winken: (t: number) => mit({ schulterL: 1.2, ellbogenL: 0.3, weitL: 0.5, schulterR: 2.85, ellbogenR: 0.1, weitR: 0.25 + 0.4 * Math.sin(t * 4) }),
};

/** Aussehen je Person; die Jacke trägt die Farbe aus dem Leinenkasten */
export interface Aussehen { jacke: string; haar: string; muetze?: string; lang?: boolean; haut?: string; /** an Land: ohne Rettungsweste */ ohneWeste?: boolean;
  /** Bart: voll mit Schnauzer (Kapitänsbart) oder Schnauzer mit Kinnbart */ bart?: { art: 'voll' | 'schnauzer'; farbe: string } }

type Teil = [THREE.BufferGeometry, string];
/** Teile einfärben und zu einem Netz zusammenfassen: je Körperglied ein Zeichenaufruf */
function netz(teile: Teil[], mat: THREE.Material): THREE.Mesh {
  const geos = teile.map(([g, farbe]) => {
    const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(farbe), q = n.getAttribute('position').count, a = new Float32Array(3 * q);
    for (let i = 0; i < q; i++) c.toArray(a, 3 * i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (n !== g) g.dispose();
    return n;
  });
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  geos.forEach((g) => g.dispose());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/** Glied: hängt vom Gelenk (0) nach unten, oben r0, unten r1 dick, mit runden Enden */
function glied(l: number, r0: number, r1: number): THREE.BufferGeometry {
  const p: THREE.Vector2[] = [];
  for (let i = 0; i <= 4; i++) { const w = (i / 4) * Math.PI / 2; p.push(new THREE.Vector2(r1 * Math.sin(w), -l - r1 * 0.6 * Math.cos(w))); }
  for (let i = 0; i <= 4; i++) { const w = (i / 4) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(0, r0 * Math.cos(w)), r0 * 0.8 * Math.sin(w))); }
  return new THREE.LatheGeometry(p, 10);
}
const kugel = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z);
const quader = (l: number, h: number, b: number, x: number, y: number, z: number) => new THREE.BoxGeometry(l, h, b).translate(x, y, z);

const HOSE = '#26323f', WESTE = '#1d2126', GURT = '#c9ced2', SCHUH = '#e6e3da';

export class Figur {
  readonly group = new THREE.Group();
  /** Hände (Drehpunkt am Handteller); hier hängen Flasche, Leine und Bootshaken */
  readonly handL = new THREE.Group(); readonly handR = new THREE.Group();
  readonly flasche = new THREE.Group(); readonly bund: THREE.Mesh; readonly haken: THREE.Mesh; private imbiss: THREE.Mesh | null = null; private essen: Essen = 'hotdog'; private becher: Becher = 'flasche'; private glas: THREE.Mesh | null = null; private mat!: THREE.Material;
  private huefte = new THREE.Group(); private oben = new THREE.Group(); private hals = new THREE.Group();
  private gelenke: Record<'hL' | 'kL' | 'hR' | 'kR' | 'sL' | 'eL' | 'sR' | 'eR', THREE.Group>;
  private ist: Haltung = { ...STEHEN };

  constructor(a: Aussehen) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), haut = a.haut ?? '#dca983';
    const g = () => new THREE.Group();
    this.gelenke = { hL: g(), kL: g(), hR: g(), kR: g(), sL: g(), eL: g(), sR: g(), eR: g() };
    const j = this.gelenke;
    // Becken und Oberkörper mit automatischer Rettungsweste (Schlauch um den Nacken, Gurt um die Brust)
    this.huefte.add(netz([[kugel(0.155, 0, 0.02, 0, 0.8, 0.75, 1.02), HOSE]], mat));
    const rumpf = new THREE.LatheGeometry([[0, 0], [0.145, 0.0], [0.15, 0.08], [0.148, 0.2], [0.165, 0.34], [0.158, 0.44], [0.11, 0.5], [0.055, 0.54], [0, 0.545]].map(([x, y]) => new THREE.Vector2(x, y)), 16).scale(0.74, 1, 1.12);
    const kragen = new THREE.TorusGeometry(0.1, 0.036, 7, 14, Math.PI * 1.25).rotateZ(-Math.PI * 0.625).rotateX(Math.PI / 2).rotateY(Math.PI).translate(-0.0, 0.5, 0);
    this.oben.add(netz(a.ohneWeste ? [[rumpf, a.jacke]] : [[rumpf, a.jacke], [kragen, WESTE],
      ...[-1, 1].map((s): Teil => [new THREE.CapsuleGeometry(0.036, 0.24, 3, 8).rotateX(s * 0.1).translate(0.115, 0.35, s * 0.075), WESTE]),
      [new THREE.CylinderGeometry(0.163, 0.158, 0.035, 16, 1, true).scale(0.8, 1, 1.13).translate(0, 0.27, 0), WESTE],
      [quader(0.02, 0.05, 0.05, 0.133, 0.27, 0), GURT]], mat));
    // Kopf: Haare als Schale, bei „lang“ mit Zopf; Mütze mit Schirm
    const kopf: Teil[] = [[new THREE.CylinderGeometry(0.048, 0.055, 0.1, 10).translate(0, 0.02, 0), haut], [kugel(0.105, 0.012, 0.15, 0, 0.98, 1.16, 0.88), haut], [kugel(0.018, 0.115, 0.14, 0), haut],
      [kugel(0.011, 0.104, 0.168, 0.036), '#23282d'], [kugel(0.011, 0.104, 0.168, -0.036), '#23282d'],
      [new THREE.SphereGeometry(0.114, 14, 8, 0, 2 * Math.PI, 0, Math.PI * 0.52).scale(1, 1.12, 0.92).rotateZ(0.42).translate(-0.004, 0.16, 0), a.haar]];
    if (a.bart) {
      const schnauzer = new THREE.CapsuleGeometry(0.013, 0.05, 2, 6).rotateX(Math.PI / 2).translate(0.113, 0.118, 0);
      kopf.push([schnauzer, a.bart.farbe], a.bart.art === 'voll' ? [kugel(0.082, 0.045, 0.085, 0, 1, 1.05, 1.2), a.bart.farbe] : [kugel(0.024, 0.1, 0.07, 0, 1, 1.4, 1), a.bart.farbe]);
    }
    if (a.lang) kopf.push([new THREE.CapsuleGeometry(0.034, 0.16, 3, 8).rotateZ(-0.25).translate(-0.125, 0.08, 0), a.haar]);
    if (a.muetze) kopf.push([new THREE.SphereGeometry(0.121, 14, 6, 0, 2 * Math.PI, 0, Math.PI * 0.46).scale(1, 1.05, 0.93).rotateZ(0.1).translate(0, 0.175, 0), a.muetze],
      [new THREE.CylinderGeometry(0.085, 0.085, 0.012, 14).scale(1, 1, 0.9).translate(0.1, 0.19, 0), a.muetze]);
    this.hals.add(netz(kopf, mat));
    this.hals.position.y = RUMPF + 0.03;
    this.oben.add(this.hals);
    this.oben.position.y = 0.05;
    this.huefte.add(this.oben);
    for (const [s, h, k, o, e, hand] of [[-1, j.hL, j.kL, j.sL, j.eL, this.handL], [1, j.hR, j.kR, j.sR, j.eR, this.handR]] as const) {
      h.position.set(0, 0, s * 0.088);
      h.add(netz([[glied(SCHENKEL, 0.088, 0.062), HOSE]], mat));
      k.position.y = -SCHENKEL;
      k.add(netz([[glied(WADE - 0.1, 0.062, 0.046), HOSE], [new THREE.CapsuleGeometry(0.046, 0.15, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.95, 0.95).translate(0.055, -WADE + 0.044, 0), SCHUH]], mat));
      h.add(k); this.huefte.add(h);
      o.position.set(0, 0.44, s * 0.2);
      o.add(netz([[glied(OBERARM, 0.062, 0.047), a.jacke]], mat));
      e.position.y = -OBERARM;
      e.add(netz([[glied(UNTERARM - 0.05, 0.047, 0.038), a.jacke], [kugel(0.043, 0.005, -UNTERARM - 0.02, 0, 0.9, 1.25, 0.65), haut]], mat));
      hand.position.y = -UNTERARM - 0.03;
      e.add(hand); o.add(e); this.oben.add(o);
    }
    this.group.add(this.huefte);
    // Zubehör: Bierflasche, aufgeschossene Leine, Bootshaken
    const glas = new THREE.MeshStandardMaterial({ color: '#5a3410', roughness: 0.25, metalness: 0.1 });
    this.flasche.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), glas), new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.09, 8).translate(0, 0.125, 0), glas),
      new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#e9dcb0', roughness: 0.8 })));
    this.handR.add(this.flasche);
    this.mat = mat;
    this.bund = netz([0, 1, 2].map((i): Teil => [new THREE.TorusGeometry(0.14 - 0.012 * i, 0.014, 6, 20).scale(0.72, 1, 1).rotateY(0.25 * (i - 1)).translate(0, -0.12, 0.012 * (i - 1)), '#e8e4d8']), mat);
    this.handL.add(this.bund);
    this.haken = netz([[new THREE.CylinderGeometry(0.014, 0.014, 2.1, 7).rotateZ(-0.55).translate(0.35, -0.55, 0), '#c4cad1'], [new THREE.TorusGeometry(0.05, 0.012, 5, 10, Math.PI).translate(0.9, -1.45, 0), '#c8342b']], mat);
    this.handR.add(this.haken);
    this.zubehoer({});
    this.setze(STEHEN);
  }

  /** Essen in der linken Hand, gebaut erst, wenn es welches gibt */
  private nimmEssen(): THREE.Mesh {
    if (!this.imbiss) { this.imbiss = netz(speise(this.essen), this.mat); this.imbiss.position.set(0.03, -0.03, 0); this.handL.add(this.imbiss); }
    return this.imbiss;
  }
  zubehoer(z: { flasche?: boolean; bund?: boolean; haken?: boolean; hotdog?: boolean; essen?: Essen; becher?: Becher }) {
    if (z.essen && z.essen !== this.essen) { this.essen = z.essen; if (this.imbiss) { this.imbiss.removeFromParent(); this.imbiss.geometry.dispose(); this.imbiss = null; } }
    const becher = z.becher ?? 'flasche';
    if (becher !== this.becher) {
      this.becher = becher; if (this.glas) { this.glas.removeFromParent(); this.glas.geometry.dispose(); (this.glas.material as THREE.Material).dispose(); this.glas = null; }
      for (const c of this.flasche.children) c.visible = becher === 'flasche';
      if (becher !== 'flasche') this.flasche.add((this.glas = gefaess(becher)));
    }
    this.flasche.visible = !!z.flasche; if (z.hotdog || this.imbiss) this.nimmEssen().visible = !!z.hotdog; this.bund.visible = !!z.bund; this.haken.visible = !!z.haken;
  }

  /** auf die Haltung zugleiten; schnelle Bewegungen (Gang, Wurf) mit großem tempo (1/s) */
  bewege(h: Haltung, dt: number, tempo = 9) {
    const k = 1 - Math.exp(-dt * tempo), i = this.ist;
    for (const n of Object.keys(i) as (keyof Haltung)[]) i[n] += (h[n] - i[n]) * k;
    this.setze(i);
  }

  private setze(h: Haltung) {
    const j = this.gelenke;
    // Hüfthöhe aus dem längeren Standbein: So bleibt immer ein Fuß am Boden
    const bein = (a: number, b: number) => SCHENKEL * Math.cos(a) + WADE * Math.cos(a + b) + 0.11 * Math.max(0, -Math.sin(a + b)); // zuletzt: Fußspitze
    this.huefte.position.y = Math.max(bein(h.huefteL, h.knieL), bein(h.huefteR, h.knieR));
    j.hL.rotation.z = h.huefteL; j.kL.rotation.z = h.knieL; j.hR.rotation.z = h.huefteR; j.kR.rotation.z = h.knieR;
    this.oben.rotation.set(0, h.dreh, -h.beuge);
    this.hals.rotation.set(0, -0.6 * h.dreh, 0.6 * h.beuge - h.kopf);
    // seitlich spreizen: links nach −z, rechts nach +z
    j.sL.rotation.set(h.weitL, 0, h.schulterL); j.sR.rotation.set(-h.weitR, 0, h.schulterR);
    j.eL.rotation.z = h.ellbogenL; j.eR.rotation.z = h.ellbogenR;
    // Leine und Bootshaken hängen senkrecht aus der Hand
    this.bund.rotation.z = h.beuge - h.schulterL - h.ellbogenL;
    this.haken.rotation.z = h.beuge - h.schulterR - h.ellbogenR;
  }

  /** Anlegebier: t Sekunden seit dem Zuprosten – anstoßen, ein Schluck, dann Flasche in der Hand */
  prost(t: number, sitzt: boolean, isst = false): Haltung {
    const p = weich(t, 0, 0.8) * (1 - weich(t, 1.4, 2)), s = weich(t, 2, 2.7) * (1 - weich(t, 3.6, 4.3));
    const h = sitzt ? HALTUNG.sitzen(t) : HALTUNG.stehen(t);
    h.schulterR = 0.4 + 0.95 * p + 0.45 * s; h.ellbogenR = 1.05 - 0.75 * p + 1.15 * s; h.kopf -= 0.3 * s; h.beuge += 0.15 * p;
    const i = this.ist; // Flasche gegen die Armdrehung aufrecht, nur beim Trinken kippt sie zum Mund
    this.flasche.rotation.z = i.beuge - i.schulterR - i.ellbogenR + 1.5 * s - 0.2 * p;
    if (isst) {
      // links das Essen: alle 5 s ein Bissen
      const q = (t % 5) / 5, b = t > 4.5 ? weich(q, 0.1, 0.28) * (1 - weich(q, 0.45, 0.62)) : 0;
      h.schulterL = 0.45 + 0.35 * b; h.ellbogenL = 1.15 + 0.95 * b; h.kopf -= 0.05 * b;
      this.nimmEssen().rotation.z = i.beuge - i.schulterL - i.ellbogenL;
    }
    return h;
  }
}
