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
/** Schriftzug der Auguste nach einem Foto des Spiegels: dünne Grotesk, als Striche gezeichnet, damit er ohne passende Schrift überall gleich aussieht */
export const AUGUSTE: [string, string] = ['Auguste von Orust', 'Flensburg'];
function augusteTextur(farbe: string) {
  return einmal(`auguste:${farbe}`, () => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
    const c = cv.getContext('2d')!; c.strokeStyle = c.fillStyle = farbe; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round';
    // Buchstaben in einem Feld von 1 × 1, y nach unten; Rückgabe: Breite
    const zug: Record<string, [number, (x: number, y: number, h: number) => void]> = {
      A: [0.84, (x, y, h) => { c.moveTo(x, y + h); c.lineTo(x + 0.42 * h, y); c.lineTo(x + 0.84 * h, y + h); c.moveTo(x + 0.17 * h, y + 0.68 * h); c.lineTo(x + 0.67 * h, y + 0.68 * h); }],
      U: [0.66, (x, y, h) => { c.moveTo(x, y); c.lineTo(x, y + 0.67 * h); c.arc(x + 0.33 * h, y + 0.67 * h, 0.33 * h, Math.PI, 0, true); c.lineTo(x + 0.66 * h, y); }],
      G: [0.94, (x, y, h) => { c.moveTo(x + 0.85 * h, y + 0.18 * h); c.arc(x + 0.5 * h, y + 0.5 * h, 0.5 * h, -0.75, 0, true); c.lineTo(x + 0.55 * h, y + 0.5 * h); }],
      S: [0.5, (x, y, h) => { c.moveTo(x + 0.45 * h, y + 0.11 * h); c.bezierCurveTo(x + 0.3 * h, y - 0.08 * h, x, y, x + 0.03 * h, y + 0.25 * h); c.bezierCurveTo(x + 0.06 * h, y + 0.48 * h, x + 0.5 * h, y + 0.44 * h, x + 0.5 * h, y + 0.74 * h); c.bezierCurveTo(x + 0.5 * h, y + 1.05 * h, x + 0.1 * h, y + 1.08 * h, x, y + 0.84 * h); }],
      T: [0.62, (x, y, h) => { c.moveTo(x, y); c.lineTo(x + 0.62 * h, y); c.moveTo(x + 0.31 * h, y); c.lineTo(x + 0.31 * h, y + h); }],
      E: [0.5, (x, y, h) => { c.moveTo(x + 0.5 * h, y); c.lineTo(x, y); c.lineTo(x, y + h); c.lineTo(x + 0.5 * h, y + h); c.moveTo(x, y + 0.5 * h); c.lineTo(x + 0.45 * h, y + 0.5 * h); }],
      O: [1, (x, y, h) => { c.moveTo(x + h, y + 0.5 * h); c.arc(x + 0.5 * h, y + 0.5 * h, 0.5 * h, 0, Math.PI * 2); }],
      R: [0.55, (x, y, h) => { c.moveTo(x, y + h); c.lineTo(x, y); c.lineTo(x + 0.25 * h, y); c.arc(x + 0.25 * h, y + 0.26 * h, 0.26 * h, -Math.PI / 2, Math.PI / 2); c.lineTo(x, y + 0.52 * h); c.moveTo(x + 0.27 * h, y + 0.52 * h); c.lineTo(x + 0.55 * h, y + h); }],
    };
    const wort = (t: string, rechts: number, y: number, h: number) => {
      const luft = 0.2 * h; let x = rechts - [...t].reduce((s, b) => s + zug[b][0] * h, 0) - luft * (t.length - 1);
      const links = x; c.beginPath(); for (const b of t) { zug[b][1](x, y, h); x += zug[b][0] * h + luft; } c.stroke(); return links;
    };
    wort('AUGUSTE', 940, 40, 128);
    const l = wort('ORUST', 860, 222, 128);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.translate(l - 42, 286); c.rotate(-Math.PI / 2); c.font = '500 54px "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif'; c.fillText('von', 0, 0); c.restore();
    c.font = '500 56px "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif'; c.fillText([...AUGUSTE[1]].join('\u200A'), 600, 446);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  });
}

export function namensTextur(name: string, hafen: string, farbe: string) {
  if (name === AUGUSTE[0]) return augusteTextur(farbe);
  return einmal(`name:${name}:${hafen}:${farbe}`, () => {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const c = cv.getContext('2d')!;
    c.fillStyle = farbe; c.textAlign = 'center'; c.textBaseline = 'middle';
    const schreib = '"Snell Roundhand", "Segoe Script", "Brush Script MT", cursive', avenir = name === 'Avenir';
    // Avenir: Schreibschrift wie auf den Fotos, je nach Gerät eine ähnliche
    c.font = avenir ? `bold 80px ${schreib}` : 'italic bold 64px Georgia, "Times New Roman", serif';
    c.fillText(name, 256, 50, 490);
    c.font = avenir ? `bold 40px ${schreib}` : '28px Georgia, "Times New Roman", serif';
    c.fillText(avenir ? hafen : hafen.toUpperCase().split('').join('\u2009'), 256, 104, 470);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}
