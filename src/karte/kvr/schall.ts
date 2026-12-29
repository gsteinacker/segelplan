// Schallsignale bei verminderter Sicht (Regel 35) mit Web Audio: Typhon (lang, kurz), Glocke, Gong.
// Dauer nach Regel 32: kurzer Ton etwa 1 s, langer Ton 4–6 s (hier 4,5 s); rasches Läuten der Glocke etwa 5 s.

let ctx: AudioContext | null = null;
/** Summe des laufenden Signals; abgehängt verstummt es */
let ausgang: GainNode | null = null;

/** laufendes Signal abbrechen */
export function stoppe() { ausgang?.disconnect(); ausgang = null; }

/** Folge abspielen: – lang, · kurz, G Glockenschlag, O Gong, _ kurze Pause; liefert die Dauer in ms */
export function spiele(folge: string): number {
  ctx ??= new AudioContext();
  if ((ctx.state as string) !== 'running') ctx.resume().catch(() => {}); // Safari: nach Anruf oder Sperre „interrupted“
  stoppe();
  const a = ctx, t0 = a.currentTime + 0.05, aus = a.createGain();
  aus.connect(a.destination); ausgang = aus;
  let t = t0;
  for (let i = 0; i < folge.length; i++) {
    const z = folge[i];
    if (z === '–' || z === '·') {
      const d = z === '–' ? 4.5 : 1;
      const o1 = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
      o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 140; o2.frequency.value = 141.5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.08); g.gain.setValueAtTime(0.18, t + d - 0.1); g.gain.linearRampToValueAtTime(0, t + d);
      const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(aus);
      o1.start(t); o2.start(t); o1.stop(t + d); o2.stop(t + d);
      t += d + (z === '–' && folge[i + 1] === '–' ? 2 : 1); // zwei lange: Zwischenraum etwa 2 s (Regel 35 b)
    } else if (z === '_') {
      t += 0.25; // Pause zwischen einzelnen Glockenschlägen
    } else {
      // Glocke bzw. Gong: kurzer Anschlag mit Obertönen, schnell abklingend
      const gong = z === 'O', base = gong ? 180 : 1250;
      for (const [mul, vol] of [[1, 0.25], [2.76, 0.1], [5.4, 0.05]] as const) {
        const o = a.createOscillator(), g = a.createGain();
        o.frequency.value = base * mul; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + (gong ? 1.6 : 0.5));
        o.connect(g); g.connect(aus); o.start(t); o.stop(t + (gong ? 1.6 : 0.5));
      }
      t += gong ? 0.6 : 0.2;
    }
  }
  return (t - t0) * 1000;
}
