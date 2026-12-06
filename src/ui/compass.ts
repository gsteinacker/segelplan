// Kompass-Widget: Boot in der Mitte, wahrer Wind (weiß) und scheinbarer Wind (cyan) als Pfeile.
// Ziehen am Rand stellt den wahren Windwinkel ein.

export class Compass {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  twa = 45;
  awa = 30;
  heel = 0;
  leeway = 0;
  mode: 'segeln' | 'windkanal' = 'segeln';
  sails: { sheet: number; len: number; x: number; color: string }[] = [];
  onChange: (twa: number) => void = () => {};

  constructor(size = 200) {
    this.canvas = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = size * dpr;
    this.canvas.height = size * dpr;
    this.canvas.style.width = size + 'px';
    this.canvas.style.height = size + 'px';
    this.canvas.className = 'compass';
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    let drag = false;
    const set = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      const y = e.clientY - r.top - r.height / 2;
      let a = (Math.atan2(Math.abs(x), -y) * 180) / Math.PI;
      a = Math.round(Math.max(0, Math.min(180, a)));
      this.onChange(a);
    };
    this.canvas.addEventListener('pointerdown', (e) => { drag = true; this.canvas.setPointerCapture(e.pointerId); set(e); });
    this.canvas.addEventListener('pointermove', (e) => { if (drag) set(e); });
    this.canvas.addEventListener('pointerup', () => { drag = false; });
  }

  draw() {
    const c = this.ctx;
    const S = this.canvas.clientWidth || 200;
    const R = S / 2 - 8;
    c.clearRect(0, 0, S, S);
    c.save();
    c.translate(S / 2, S / 2);
    // Ring
    const grd = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
    grd.addColorStop(0, 'rgba(20,60,90,0.25)');
    grd.addColorStop(1, 'rgba(10,30,50,0.65)');
    c.fillStyle = grd;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(160,210,255,0.35)';
    c.lineWidth = 1;
    c.stroke();
    // Totwinkel / Kurssektoren
    const sector = (a0: number, a1: number, col: string) => {
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, R, -Math.PI / 2 + s * (a0 * Math.PI) / 180, -Math.PI / 2 + s * (a1 * Math.PI) / 180, s < 0);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      }
    };
    sector(0, 35, 'rgba(255,80,80,0.12)');
    sector(35, 60, 'rgba(80,200,255,0.08)');
    sector(150, 180, 'rgba(255,200,80,0.08)');
    // Skala
    c.fillStyle = 'rgba(200,225,255,0.6)';
    c.font = '9px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 15) {
      const r1 = a % 45 === 0 ? R - 9 : R - 5;
      const ar = (a * Math.PI) / 180;
      c.beginPath();
      c.moveTo(Math.sin(ar) * r1, -Math.cos(ar) * r1);
      c.lineTo(Math.sin(ar) * R, -Math.cos(ar) * R);
      c.strokeStyle = 'rgba(200,225,255,0.4)';
      c.stroke();
      if (a % 45 === 0 && a <= 180) c.fillText(String(a), Math.sin(ar) * (R - 18), -Math.cos(ar) * (R - 18));
    }
    // Boot
    c.save();
    c.rotate((-this.leeway * Math.PI) / 180 * 0);
    const L = R * 0.62, B = L * 0.3;
    c.beginPath();
    c.moveTo(0, -L / 2);
    c.bezierCurveTo(B * 0.9, -L * 0.2, B * 0.6, L * 0.4, B * 0.45, L / 2);
    c.lineTo(-B * 0.45, L / 2);
    c.bezierCurveTo(-B * 0.6, L * 0.4, -B * 0.9, -L * 0.2, 0, -L / 2);
    c.fillStyle = 'rgba(235,240,245,0.92)';
    c.fill();
    // Segel (Schotwinkel)
    for (const s of this.sails) {
      const y0 = -s.x * L;
      const a = (s.sheet * Math.PI) / 180;
      c.beginPath();
      c.moveTo(0, y0);
      c.lineTo(-Math.sin(a) * s.len * L, y0 + Math.cos(a) * s.len * L);
      c.strokeStyle = s.color;
      c.lineWidth = 2.5;
      c.stroke();
    }
    c.restore();
    // Pfeile
    const arrow = (angle: number, color: string, len: number, w: number) => {
      const a = (angle * Math.PI) / 180;
      const x0 = Math.sin(a) * R * 0.98, y0 = -Math.cos(a) * R * 0.98;
      const x1 = Math.sin(a) * R * (0.98 - len), y1 = -Math.cos(a) * R * (0.98 - len);
      c.strokeStyle = color; c.fillStyle = color; c.lineWidth = w;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      const hx = Math.sin(a) * 9, hy = -Math.cos(a) * 9, px = -hy * 0.5, py = hx * 0.5;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 + hx + px, y1 + hy + py); c.lineTo(x1 + hx - px, y1 + hy - py); c.closePath(); c.fill();
    };
    if (this.mode === 'segeln') arrow(this.twa, 'rgba(255,255,255,0.95)', 0.42, 3);
    arrow(this.awa, '#33e1ff', 0.3, 3);
    c.restore();
    c.fillStyle = 'rgba(220,235,255,0.85)';
    c.font = '600 10px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    if (this.mode === 'segeln') c.fillText(`TWA ${this.twa.toFixed(0)}°`, 6, 12);
    c.fillStyle = '#33e1ff';
    c.textAlign = 'right';
    c.fillText(`AWA ${this.awa.toFixed(0)}°`, S - 6, 12);
  }
}
