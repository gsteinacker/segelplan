import * as THREE from 'three';

// Nationalflaggen am Heck der Nachbarboote. Welches Boot welche führt, ist erfunden (HarborView); gezeichnet als leicht
// gewelltes Tuch an einem schrägen Stock. Wappen sind stark vereinfacht: Im Bild ist das Tuch nur wenige Punkte groß.

export type Land = 'AT' | 'HR' | 'IT' | 'DE' | 'SI' | 'NL' | 'DK' | 'BE' | 'SE';

/** waagerechte Streifen von oben; Italien und Belgien stehen senkrecht */
const STREIFEN: Record<Land, string[]> = {
  AT: ['#c8102e', '#ffffff', '#c8102e'], HR: ['#d5202a', '#ffffff', '#1d3a8f'], IT: ['#008c45', '#f4f5f0', '#cd212a'],
  DE: ['#111111', '#d00000', '#ffce00'], SI: ['#ffffff', '#0b4ea2', '#ed1c24'], NL: ['#ae1c28', '#ffffff', '#21468b'],
  DK: ['#c8102e', '#c8102e', '#c8102e'], SE: ['#006aa7', '#006aa7', '#006aa7'], BE: ['#111111', '#fdda24', '#ef3340'],
};

const stoffe = new Map<Land, THREE.MeshStandardMaterial>();
function stoff(land: Land): THREE.MeshStandardMaterial {
  let m = stoffe.get(land);
  if (m) return m;
  const c = document.createElement('canvas'); c.width = 96; c.height = 64;
  const g = c.getContext('2d')!;
  STREIFEN[land].forEach((f, i) => { g.fillStyle = f; if (land === 'IT' || land === 'BE') g.fillRect(i * 32, 0, 32, 64); else g.fillRect(0, Math.round((i * 64) / 3), 96, 22); });
  // Dannebrog: Kreuz zum Stock hin versetzt
  if (land === 'DK') { g.fillStyle = '#c8102e'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#ffffff'; g.fillRect(28, 0, 9, 64); g.fillRect(0, 27, 96, 9); }
  if (land === 'SE') { g.fillStyle = '#006aa7'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#fecc02'; g.fillRect(28, 0, 11, 64); g.fillRect(0, 26, 96, 11); }
  if (land === 'HR') for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.fillStyle = (x + y) % 2 ? '#ffffff' : '#d5202a'; g.fillRect(38 + x * 4, 20 + y * 5, 4, 5); }
  if (land === 'SI') { g.fillStyle = '#0b4ea2'; g.fillRect(20, 10, 16, 20); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(21, 28); g.lineTo(28, 15); g.lineTo(35, 28); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 });
  stoffe.set(land, m);
  return m;
}

/** Flagge mit Stock; Ursprung am Fuß des Stocks, +x zeigt zum Bug */
export function buildFlagge(land: Land, hoch = 0.5): THREE.Group {
  const g = new THREE.Group(), lang = 1.35, neigung = 0.35, breit = hoch * 1.5;
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, lang, 6), new THREE.MeshStandardMaterial({ color: '#8a5a2c', roughness: 0.6 }));
  stock.position.set((-Math.sin(neigung) * lang) / 2, (Math.cos(neigung) * lang) / 2, 0);
  stock.rotation.z = neigung;
  const geo = new THREE.PlaneGeometry(breit, hoch, 8, 1), p = geo.getAttribute('position');
  // vom Stock (u = 0) nach achtern hängend, das freie Ende sackt durch
  for (let i = 0; i < p.count; i++) {
    const u = 0.5 - p.getX(i) / breit, v = p.getY(i) / hoch + 0.5;
    p.setXYZ(i, -u * breit * 0.93, v * hoch - u * u * 0.12, Math.sin(u * 7) * 0.05 * (0.3 + u));
  }
  // PlaneGeometry läuft von −x nach +x; am Stock soll der Anfang der Textur liegen
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  geo.computeVertexNormals();
  const tuch = new THREE.Mesh(geo, stoff(land));
  tuch.position.set(-Math.sin(neigung) * (lang - hoch - 0.03), Math.cos(neigung) * (lang - hoch - 0.03), 0);
  g.add(stock, tuch);
  return g;
}
