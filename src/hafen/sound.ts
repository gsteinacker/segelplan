// Ton als Rückmeldung im Hafen: alles mit Web Audio erzeugt (Oszillatoren, gefiltertes Rauschen), keine Dateien.
// Dauergeräusche folgen dem Zustand (Motor, Wasser, Wind, schlagende Segel, Bugstrahlruder), dazu kurze
// Klänge für Ereignisse (Gang rastet ein, Stoß, Grundberührung, Leine fest, Patenthalse, geschafft, Warnung).
// Browser erlauben Ton erst nach einer Bedienung: start() aus einem Klick- oder Tastenereignis aufrufen.

export interface SoundState {
  /** Gashebel −1 … 1 */
  throttle: number;
  /** Motor läuft (sonst still, auch im Leerlauf) */
  engineOn: boolean;
  /** Fahrt durchs Wasser (m/s) */
  speed: number;
  /** scheinbarer Wind am Boot (m/s) */
  aws: number;
  /** wie stark die Segel schlagen, 0 … 1 */
  flog: number;
  /** Bugstrahlruder −1 … 1 */
  bow: number;
  /** Simulation angehalten: Dauergeräusche aus */
  paused: boolean;
}

interface Loop { gain: GainNode; filter: BiquadFilterNode }

export class HarborSound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engine!: { o1: OscillatorNode; o2: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode };
  private water!: Loop;
  private wind!: Loop;
  private flog!: Loop & { lfo: OscillatorNode; depth: GainNode };
  private thruster!: { osc: OscillatorNode; loop: Loop };
  private on: boolean;

  constructor(enabled: boolean) { this.on = enabled; }

  get enabled() { return this.on; }

  /** Ton ein- oder ausschalten (leise ein- und ausblenden) */
  setEnabled(on: boolean) {
    this.on = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.08);
  }

  /** aus einer Bedienung heraus aufrufen (Klick, Taste) – baut den Audiograph beim ersten Mal */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? 0.8 : 0;
    // sanfter Begrenzer gegen Übersteuern bei mehreren Ereignissen zugleich
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    // 2 s weißes Rauschen als Grundstoff für Wasser, Wind, Segel, Stöße
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Motor: zwei leicht verstimmte Sägezähne durch einen Tiefpass, mit Zündtakt (LFO auf der Lautstärke)
    const eg = ctx.createGain(); eg.gain.value = 0;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 220; ef.Q.value = 2;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 30;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 60.7;
    const o2g = ctx.createGain(); o2g.gain.value = 0.4;
    const chug = ctx.createGain(); chug.gain.value = 0.75;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 15;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.25;
    lfo.connect(lfoG).connect(chug.gain);
    o1.connect(ef); o2.connect(o2g).connect(ef);
    ef.connect(chug).connect(eg).connect(this.master);
    o1.start(); o2.start(); lfo.start();
    this.engine = { o1, o2, filter: ef, gain: eg, lfo };

    this.water = this.noiseLoop('lowpass', 300, 0.7);
    this.wind = this.noiseLoop('bandpass', 900, 0.6);
    // Schlagende Segel: Rauschen um 300 Hz, im Takt des Flatterns an- und abschwellend
    const fl = this.noiseLoop('bandpass', 320, 1.1);
    const am = ctx.createGain(); am.gain.value = 0;
    fl.gain.disconnect(); fl.gain.connect(am).connect(this.master);
    const flLfo = ctx.createOscillator(); flLfo.type = 'square'; flLfo.frequency.value = 7;
    const depth = ctx.createGain(); depth.gain.value = 0;
    flLfo.connect(depth).connect(am.gain);
    flLfo.start();
    fl.gain.gain.value = 1;
    this.flog = { gain: am, filter: fl.filter, lfo: flLfo, depth };
    // Bugstrahlruder: Surren (Sägezahn) plus Rauschen
    const tl = this.noiseLoop('bandpass', 1100, 1.5);
    const tosc = ctx.createOscillator(); tosc.type = 'sawtooth'; tosc.frequency.value = 170;
    const tog = ctx.createGain(); tog.gain.value = 0.25;
    tosc.connect(tog).connect(tl.filter);
    tosc.start();
    this.thruster = { osc: tosc, loop: tl };
  }

  private noiseLoop(type: BiquadFilterType, freq: number, q: number): Loop {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    // jede Schleife an anderer Stelle des Rauschens beginnen, sonst klingen sie gleich
    src.start(0, Math.random() * 2);
    return { gain, filter };
  }

  /** einmal je Bild: Dauergeräusche dem Zustand nachführen */
  update(s: SoundState) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, k = 0.12;
    const mute = s.paused ? 0 : 1;
    const thr = Math.abs(s.throttle);
    // Motor: Leerlauf leise, Drehzahl und Lautstärke mit dem Gashebel
    const rpm = s.engineOn ? 1 + 2.2 * thr : 0;
    this.engine.o1.frequency.setTargetAtTime(28 * rpm || 28, t, 0.25);
    this.engine.o2.frequency.setTargetAtTime(56.7 * rpm || 56, t, 0.25);
    this.engine.lfo.frequency.setTargetAtTime(14 * rpm || 14, t, 0.25);
    this.engine.filter.frequency.setTargetAtTime(200 + 500 * thr, t, 0.25);
    this.engine.gain.gain.setTargetAtTime(mute * (s.engineOn ? 0.1 + 0.22 * thr : 0), t, 0.2);
    // Wasser: lauter und heller mit der Fahrt
    const sp = Math.min(1, Math.abs(s.speed) / 3);
    this.water.filter.frequency.setTargetAtTime(220 + 500 * sp, t, k);
    this.water.gain.gain.setTargetAtTime(mute * (0.006 + 0.06 * sp * sp), t, k);
    // Wind: erst ab einer leichten Brise hörbar
    const w = Math.max(0, Math.min(1, (s.aws - 3) / 12));
    this.wind.filter.frequency.setTargetAtTime(600 + 600 * w, t, 0.3);
    this.wind.gain.gain.setTargetAtTime(mute * 0.025 * w * w, t, 0.3);
    // Segel schlagen: Takt und Stärke mit dem Wind
    const fl = Math.max(0, Math.min(1, s.flog)) * Math.min(1, s.aws / 6);
    this.flog.lfo.frequency.setTargetAtTime(5 + 0.6 * s.aws, t, 0.2);
    this.flog.depth.gain.setTargetAtTime(mute * 0.09 * fl, t, 0.08);
    this.flog.gain.gain.setTargetAtTime(mute * 0.09 * fl, t, 0.08);
    // Bugstrahlruder
    const b = Math.min(1, Math.abs(s.bow));
    this.thruster.osc.frequency.setTargetAtTime(120 + 90 * b, t, 0.15);
    this.thruster.loop.gain.gain.setTargetAtTime(mute * 0.16 * b, t, 0.08);
  }

  // ── Ereignisse ──────────────────────────────────────────────────────

  /** kurzer Rauschstoß durch einen Filter, mit Hüllkurve */
  private burst(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1, delay = 0) {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }

  /** Ton mit Tonhöhenverlauf und Hüllkurve */
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** Gang rastet ein bzw. aus */
  clunk() { this.burst('lowpass', 500, 120, 0.09, 0.35); this.tone('sine', 110, 70, 0.1, 0.25); }

  /** Berührung mit Kai, Steg, Dalben, Boot – Stärke 0 … 1 */
  bump(strength: number) {
    const s = Math.max(0.15, Math.min(1, strength));
    this.tone('sine', 85, 38, 0.18 + 0.25 * s, 0.25 + 0.5 * s);
    this.burst('lowpass', 400 + 600 * s, 90, 0.12 + 0.2 * s, 0.2 + 0.5 * s);
  }

  /** Zusammenstoß, je nach Gegenüber: Stein knirscht, Holz pocht und ächzt, ein Boot dröhnt hohl und das Rigg klirrt. Ab gut 1 kn scheppert unter Deck das Geschirr */
  krach(woran: 'kai' | 'steg' | 'dalbe' | 'boot' | 'boje' | 'grund', kn: number) {
    const s = Math.max(0.15, Math.min(1, kn / 1.5));
    this.bump(s);
    if (kn < 0.3) return;
    if (woran === 'kai') { this.burst('bandpass', 2600, 700, 0.25 + 0.5 * s, 0.35 * s, 1.5, 0.04); this.burst('highpass', 3800, 1800, 0.18 + 0.3 * s, 0.16 * s, 0.8, 0.1); }
    else if (woran === 'steg' || woran === 'dalbe') { this.tone('triangle', 230, 120, 0.12, 0.4 * s); this.burst('bandpass', 750, 380, 0.14, 0.5 * s, 4); for (let i = 0; i < 4; i++) this.tone('sawtooth', 190 - i * 18, 140 - i * 12, 0.1, 0.07 * s, 0.22 + i * 0.09); }
    else if (woran === 'boot') { for (const [ab, v] of [[0, 1], [0.24, 0.5]]) { this.tone('sine', 150, 78, 0.32, 0.5 * s * v, ab); this.burst('bandpass', 420, 180, 0.22, 0.45 * s * v, 3, ab); } }
    if (woran !== 'boje') for (let i = 0; i < 3 + 5 * s; i++) this.tone('sine', 1900 + 900 * Math.random(), 1800, 0.12, 0.03 * s, 0.08 + i * 0.07 + 0.03 * Math.random()); // Fallen und Wanten
    if (kn > 1.1) for (let i = 0; i < 5 + 7 * s; i++) { const f = 2400 + 2600 * Math.random(), ab = 0.18 + 0.75 * Math.random(); this.tone('triangle', f, f * 0.92, 0.07, 0.07 * s, ab); if (i % 3 === 0) this.burst('highpass', 5200, 3500, 0.05, 0.12 * s, 1, ab); }
  }

  /** Der Skipper brummelt ohne Worte: je Silbe ein Brummton durch zwei wandernde Filter, wie eine Stimme hinter der Kajütwand */
  brummeln(wort: string) {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    const silben = Math.max(3, Math.min(16, (wort.match(/[aeiouyäöü]+/gi) ?? []).length)), laut = wort.endsWith('!') ? 1 : 0.75;
    let t = ctx.currentTime + 0.35;
    for (let i = 0; i < silben; i++) {
      const lang = 0.1 + 0.09 * Math.random(), hoch = (105 + 45 * Math.random()) * (i === silben - 1 ? 0.8 : 1), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hoch * 1.12, t); o.frequency.exponentialRampToValueAtTime(hoch * 0.86, t + lang);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * laut, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + lang);
      for (const [von, bis, q] of [[320, 650, 6], [900, 1700, 8]]) { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(von + (bis - von) * Math.random(), t); f.frequency.linearRampToValueAtTime(von + (bis - von) * Math.random(), t + lang); o.connect(f).connect(g); }
      g.connect(this.master); o.start(t); o.stop(t + lang + 0.03);
      t += lang + 0.03 + (Math.random() < 0.2 ? 0.12 : 0);
    }
  }
  /** Motor und Wasser zurücknehmen, solange jemand spricht */
  leiser(an: boolean) { if (this.ctx && this.on) this.master.gain.setTargetAtTime(an ? 0.35 : 0.8, this.ctx.currentTime, 0.1); }

  /** Zuschauer an Land: zwei alte Herren lachen (kurze, fallende Töne) bzw. klatschen */
  lachen() {
    for (const [f, ab] of [[175, 0.25], [140, 0.6]]) for (let i = 0; i < 6; i++) this.tone('triangle', f * (1.15 - 0.05 * i), f * (0.85 - 0.04 * i), 0.1, 0.13 - 0.012 * i, ab + i * 0.17);
  }
  klatschen() { for (let i = 0; i < 12; i++) setTimeout(() => this.burst('bandpass', 1500 + 500 * Math.random(), 900, 0.05, 0.16, 1.5), i * 135 + 50 * Math.random()); }

  /** Kiel schrammt über Grund */
  scrape() { this.burst('bandpass', 1400, 350, 1.1, 0.35, 2); this.tone('sine', 60, 40, 0.6, 0.3); }

  /** Leine wird belegt: knarzen */
  creak() {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    for (let i = 0; i < 3; i++) this.tone('sawtooth', 150 - i * 12, 120 - i * 10, 0.07, 0.07, i * 0.08);
  }

  /** Patenthalse oder gerissene Leine: Knall */
  bang() { this.burst('lowpass', 3000, 150, 0.35, 0.8); this.tone('sine', 70, 35, 0.35, 0.5); }

  /** etwas fällt ins Wasser: Platschen */
  splash() { this.burst('bandpass', 1800, 300, 0.5, 0.5, 1.2); this.tone('sine', 140, 60, 0.25, 0.25); }

    /** geschafft: zwei helle Töne */
  chime() { this.tone('sine', 880, 880, 0.5, 0.12); this.tone('sine', 1320, 1320, 0.7, 0.1, 0.12); }

  /** Warnung: zwei fallende Töne */
  alert() { this.tone('triangle', 520, 500, 0.16, 0.14); this.tone('triangle', 390, 370, 0.24, 0.14, 0.17); }
}
