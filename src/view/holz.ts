import * as THREE from 'three';

// Holz für die Boote im Hafenkino, beim ersten Gebrauch auf ein Canvas gezeichnet (keine Bilddateien, keine Lizenzen).
// Alle Texturen sind kachelbar und in Metern bemessen: u längs der Faser, v quer dazu – siehe MASS.

/** immer gleiche Zufallszahlen, damit jedes Boot bei jedem Laden gleich aussieht */
function zufall(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const MASS = { maserung: [2.4, 0.6], teakdeck: [1.6, 0.4] } as const;

function textur(w: number, h: number, mass: readonly [number, number], zeichne: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  zeichne(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / mass[0], 1 / mass[1]);
  t.anisotropy = 8; // flache Blickwinkel über das Deck: sonst verschwimmen die Fugen
  return t;
}
/** Faserlinien, waagerecht nahtlos (ganze Wellen) und senkrecht umlaufend */
function fasern(c: CanvasRenderingContext2D, r: () => number, y0: number, h: number, n: number, dunkel: string, hell: string, hub: number) {
  const W = c.canvas.width;
  for (let i = 0; i < n; i++) {
    const y = y0 + r() * h, k = 1 + Math.floor(r() * 2), a = hub * (0.3 + r()), p = r() * 6.28, p2 = r() * 6.28;
    c.strokeStyle = r() < 0.6 ? dunkel : hell;
    c.globalAlpha = 0.05 + r() * 0.2;
    c.lineWidth = 0.6 + r() * r() * 4;
    c.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const t = (x / W) * 6.2832;
      const yy = y + a * Math.sin(k * t + p) + a * 0.35 * Math.sin(3 * t + p2);
      if (x) c.lineTo(x, yy); else c.moveTo(x, yy);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}
/** Holz ohne Fugen: Aufbauten, Leisten, Rumpfplanken */
function maserung(seed: number, grund: string, dunkel: string, hell: string) {
  return textur(1024, 256, MASS.maserung, (c) => {
    const r = zufall(seed), W = 1024, H = 256;
    c.fillStyle = grund; c.fillRect(0, 0, W, H);
    for (const dy of [0, H, -H]) { const q = zufall(seed + 1); c.save(); c.translate(0, dy); fasern(c, q, 0, H, 330, dunkel, hell, 7); c.restore(); }
    // Poren: kurze dunkle Striche längs der Faser
    c.fillStyle = dunkel;
    for (let i = 0; i < 2600; i++) { c.globalAlpha = 0.12 + r() * 0.25; c.fillRect(r() * W, r() * H, 4 + r() * 14, 1); }
    c.globalAlpha = 1;
  });
}
/** Stabdeck: Stäbe von 5 cm mit schwarzen Fugen von rund 5 mm (übliche Maße, Faustregel) */
function stabdeck() {
  return textur(1024, 512, MASS.teakdeck, (c) => {
    const r = zufall(11), W = 1024, H = 512, n = 8, s = H / n;
    for (let i = 0; i < n; i++) {
      const l = 50 + r() * 9, y = i * s;
      c.save();
      c.beginPath(); c.rect(0, y, W, s); c.clip();
      c.fillStyle = `hsl(${30 + r() * 5} ${34 + r() * 8}% ${l}%)`;
      c.fillRect(0, y, W, s);
      fasern(c, r, y, s, 34, '#5f3f20', '#e2bd86', 2);
      // ein Stoß je Stab, versetzt
      c.fillStyle = '#17130f';
      c.fillRect(((i * 0.375 + r() * 0.1) % 1) * W, y, 4, s);
      c.restore();
      c.fillStyle = '#17130f';
      c.fillRect(0, y, W, 6);
    }
  });
}

const schonDa = new Map<string, THREE.CanvasTexture>();
function einmal(k: string, f: () => THREE.CanvasTexture) { let t = schonDa.get(k); if (!t) schonDa.set(k, t = f()); return t; }
export const mahagoniTextur = () => einmal('mahagoni', () => maserung(3, '#a04f26', '#5c2610', '#d88c4c'));
export const teakTextur = () => einmal('teak', () => maserung(7, '#b4834d', '#6f4722', '#dcb47c'));
export const teakdeckTextur = () => einmal('teakdeck', stabdeck);

/** Unbehandeltes Teak wird an der Luft silbergrau: Farbe fast ganz entsättigt und aufgehellt, Fugen bleiben */
function vergraut(quelle: THREE.CanvasTexture) {
  const q = quelle.image as HTMLCanvasElement, cv = document.createElement('canvas');
  cv.width = q.width; cv.height = q.height;
  const c = cv.getContext('2d')!;
  c.drawImage(q, 0, 0);
  const d = c.getImageData(0, 0, cv.width, cv.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2], hell = l < 40 ? l : 70 + l * 0.62;
    p[i] = hell * 0.98 + (p[i] - l) * 0.12; p[i + 1] = hell * 0.97 + (p[i + 1] - l) * 0.12; p[i + 2] = hell * 0.93 + (p[i + 2] - l) * 0.12;
  }
  c.putImageData(d, 0, 0);
  const t = quelle.clone();
  t.image = cv;
  t.needsUpdate = true;
  return t;
}
export const teakGrauTextur = () => einmal('teakGrau', () => vergraut(teakTextur()));
export const teakdeckGrauTextur = () => einmal('teakdeckGrau', () => vergraut(teakdeckTextur()));

/** Name und Heimathafen am Spiegel; Schrift in Bootsfarbe, Grund durchsichtig */
export function namensTextur(name: string, hafen: string, farbe: string) {
  return einmal(`name:${name}:${hafen}:${farbe}`, () => {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const c = cv.getContext('2d')!;
    c.fillStyle = farbe; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'italic bold 64px Georgia, "Times New Roman", serif';
    c.fillText(name, 256, 50, 490);
    c.font = '28px Georgia, "Times New Roman", serif';
    c.fillText(hafen.toUpperCase().split('').join('\u2009'), 256, 104, 470);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}
