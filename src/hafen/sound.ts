// Ton als Rückmeldung im Hafen: alles mit Web Audio erzeugt (Oszillatoren, gefiltertes Rauschen, vorab gerechnete Schleifen
// und Stöße aus klangMotor.ts und klangStoss.ts), keine Dateien.
// Dauergeräusche folgen dem Zustand (Motor, Wasser, Wind, schlagende Segel, Bugstrahlruder), dazu kurze
// Klänge für Ereignisse (Gang rastet ein, Stoß, Grundberührung, Leine fest, Patenthalse, geschafft, Warnung).
// Browser erlauben Ton erst nach einer Bedienung: start() aus einem Klick- oder Tastenereignis aufrufen.

import type { BoatPreset } from '../model/types';
import { MOTOREN, motorSchleife, motorVon, plaetschern, RATE, SPIELE, STUFEN, type Motorart } from './klangMotor';
import { fenderKlang, gegenKlang, riggKlang, rumpfKlang, rumpfVon, schabKlang, type Gegenart, type Rumpfart, type Schabart } from './klangStoss';

export interface SoundState {
  /** eigenes Boot: bestimmt Motor und Rumpf */
  boot: BoatPreset;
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
  /** Rumpf rutscht an einer Kante entlang: Fahrt (kn), Andruck 0 … 1 */
  schaben?: { kn: number; druck: number; woran: string } | null;
}

/** Motor: drei Schleifen im selben Takt, überblendet nach Drehzahl */
interface Motor { art: Motorart; quellen: AudioBufferSourceNode[]; stufen: GainNode[]; laengen: number[]; aus: GainNode }
type Phase = 'aus' | 'anlasser' | 'laeuft';
/** Wie lange der Motor nach dem Auskuppeln im Leerlauf weiterdreht, bevor er abgestellt wird (s): Unter Segeln heißt Hebel auf null „Motor aus“ */
const NACHLAUF = 2.5;
const ANLASSER = 0.8;
/** weicher Übergang von 0 bei a nach 1 bei b */
const stufe = (a: number, b: number, x: number) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };

interface Loop { gain: GainNode; filter: BiquadFilterNode }

/** Druckluft-Typhon (Modell, nach Gehör zu beurteilen): drei leicht verstimmte Membranen mit vielen Obertönen, die beim Ansprechen von unten in die Tonhöhe ziehen; dazu
 *  Druckluft. Mit dem Abstand verschwinden die Höhen, Wasser und Ufer werfen den Ton zurück (Faltung mit ausklingendem Rauschen) */
export function hornSignal(ctx: BaseAudioContext, ziel: AudioNode, rauschen: AudioBuffer, ton: number, weit: number, toene = 5) {
  const LANG = 1.15, PAUSE = 0.65, t0 = ctx.currentTime + 0.03 + weit / 340, ende = t0 + toene * (LANG + PAUSE), laut = 0.62 / (1 + weit / 160);
  const n = 26, re = new Float32Array(n), im = new Float32Array(n);
  // Obertöne: kräftig bis rund 900 Hz, zwei Schalltrichter-Resonanzen, darüber schnell weniger
  for (let k = 1; k < n; k++) { const f = k * ton; im[k] = (1 / k ** 0.55) * Math.exp(-f / 1100) * (1 + 0.9 * Math.exp(-(((f - 420) / 150) ** 2)) + 0.5 * Math.exp(-(((f - 900) / 220) ** 2))) * (k === 1 ? 0.8 : 1); re[k] = im[k] * 0.3 * Math.sin(k * 2.4); }
  const klang = ctx.createPeriodicWave(re, im), huelle = ctx.createGain(), hoehe = ctx.createBiquadFilter(), aus = ctx.createGain();
  huelle.gain.value = 0; hoehe.type = 'lowpass'; hoehe.Q.value = 0.4; aus.gain.value = laut;
  const hell = Math.max(500, 2600 / (1 + weit / 220));
  hoehe.frequency.value = 220;
  const quellen: AudioScheduledSourceNode[] = [];
  for (const [f, v] of [[1, 0.42], [1.0045, 0.36], [0.5, 0.16]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.setPeriodicWave(klang); g.gain.value = v; o.connect(g).connect(huelle); quellen.push(o); o.frequency.value = ton * f;
    for (let i = 0; i < toene; i++) { const a = t0 + i * (LANG + PAUSE); o.frequency.setValueAtTime(ton * f * 0.93, a); o.frequency.exponentialRampToValueAtTime(ton * f, a + 0.16); o.frequency.setValueAtTime(ton * f, a + LANG); o.frequency.exponentialRampToValueAtTime(ton * f * 0.95, a + LANG + 0.25); }
  }
  const luft = ctx.createBufferSource(), band = ctx.createBiquadFilter(), lg = ctx.createGain(); luft.buffer = rauschen; luft.loop = true; band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6; lg.gain.value = 0.05; luft.connect(band).connect(lg).connect(huelle); quellen.push(luft);
  for (let i = 0; i < toene; i++) {
    const a = t0 + i * (LANG + PAUSE), g = huelle.gain, h = hoehe.frequency;
    g.setValueAtTime(0, a); g.linearRampToValueAtTime(0.75, a + 0.09); g.linearRampToValueAtTime(1, a + 0.3); g.setValueAtTime(1, a + LANG); g.setTargetAtTime(0, a + LANG, 0.075); g.setValueAtTime(0, a + LANG + 0.5);
    h.setValueAtTime(220, a); h.exponentialRampToValueAtTime(hell, a + 0.22); h.setValueAtTime(hell, a + LANG); h.exponentialRampToValueAtTime(260, a + LANG + 0.3);
  }
  huelle.connect(hoehe).connect(aus).connect(ziel);
  // Hall über Wasser und Ufer: 2,6 s, die ersten Echos nach gut 0,2 s; je weiter weg, desto mehr davon
  const r = ctx.sampleRate, ir = ctx.createBuffer(2, Math.ceil(r * 2.6), r);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let tief = 0; for (let i = 0; i < d.length; i++) { const t = i / r; tief += 0.16 * (Math.random() * 2 - 1 - tief); d[i] = tief * Math.exp(-t * 2.1) * Math.min(1, t / 0.12) * (1 + 1.4 * Math.exp(-(((t - 0.24 - c * 0.05) / 0.03) ** 2)) + Math.exp(-(((t - 0.61 + c * 0.07) / 0.05) ** 2))); } }
  const hall = ctx.createConvolver(), nass = ctx.createGain(); hall.buffer = ir; nass.gain.value = 0.5 + Math.min(0.5, weit / 500); aus.connect(hall).connect(nass).connect(ziel);
  for (const q of quellen) { q.start(t0); q.stop(ende + 0.6); }
  quellen[0].onended = () => setTimeout(() => { aus.disconnect(); nass.disconnect(); }, 3500);
}

export class HarborSound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engine: Motor | null = null;
  /** gemeinsamer Weg aller Motoren: dumpf im Leerlauf, offen unter Last */
  private maschine!: { filter: BiquadFilterNode; druck: BiquadFilterNode; gain: GainNode };
  private kuehlwasser: GainNode | null = null;
  private schraube!: Loop & { lfo: OscillatorNode };
  private boot: BoatPreset | null = null;
  private phase: Phase = 'aus';
  private phaseSeit = 0;
  /** seit wann der Motor nicht mehr gebraucht wird */
  private ruhtSeit = -1;
  /** Drehzahl im Bereich 0 … 1, folgt dem Hebel träge */
  private dreh = 0;
  private zuletzt = -1;
  /** langsames Schwanken, damit sich die Schleifen nicht erkennbar wiederholen */
  private wandern = 0;
  private stoesse: { rumpf: AudioBuffer[]; gegen: Partial<Record<Gegenart, AudioBuffer[]>>; rigg: AudioBuffer[]; fender: AudioBuffer[] } = { rumpf: [], gegen: {}, rigg: [], fender: [] };
  private rumpf: Rumpfart = 'gfk';
  private schaben: Partial<Record<Schabart, { quelle: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode }>> = {};
  private arbeit: (() => void)[] = [];
  private arbeitet = false;
  private water!: Loop;
  private wind!: Loop;
  private flog!: Loop & { lfo: OscillatorNode; depth: GainNode };
  private thruster!: { osc: OscillatorNode; loop: Loop };
  private on: boolean;

  /** iPhone: Der Stummschalter an der Seite schaltet auch Web Audio stumm. Wer den Ton hier selbst einschaltet, will ihn hören;
   *  von allein bleibt die Seite bei stummem Telefon still (Safari ab 16.4, andere Browser kennen das nicht) */
  trotzStumm(ja: boolean) { const a = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (a) a.type = ja ? 'playback' : 'auto'; }

  constructor(enabled: boolean) { this.on = enabled; }

  get enabled() { return this.on; }

  /** Ton ein- oder ausschalten (leise ein- und ausblenden) */
  setEnabled(on: boolean) {
    this.on = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.08);
  }

  /** aus einer Bedienung heraus aufrufen (Klick, Taste) – baut den Audiograph beim ersten Mal */
  start() {
    // „interrupted“ gibt es nur in Safari: nach Anruf, Sperre oder Wechsel der App
    if (this.ctx) { if ((this.ctx.state as string) !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? 0.8 : 0;
    // sanfter Begrenzer gegen Übersteuern bei mehreren Ereignissen zugleich
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 6;
    // Danach eine feste Grenze: bis 0,8 unverändert, darüber weich auf höchstens 0,97 – auch wenn alles zugleich klingt, übersteuert nichts
    const halb = ctx.createGain(), grenze = ctx.createWaveShaper(), kurve = new Float32Array(4097); halb.gain.value = 0.25;
    for (let i = 0; i < kurve.length; i++) { const v = (i / 2048 - 1) * 4, b = Math.abs(v); kurve[i] = Math.sign(v) * (b < 0.8 ? b : 0.8 + 0.17 * Math.tanh((b - 0.8) / 0.17)); }
    grenze.curve = kurve;
    this.master.connect(comp).connect(halb).connect(grenze).connect(ctx.destination);
    // 2 s weißes Rauschen als Grundstoff für Wasser, Wind, Segel, Stöße
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Motor: Schleifen kommen in baueMotor dazu, sobald das Boot bekannt ist
    const eg = ctx.createGain(); eg.gain.value = 0;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 2400; ef.Q.value = 0.5;
    const druck = ctx.createBiquadFilter(); druck.type = 'lowshelf'; druck.frequency.value = 140; druck.gain.value = 0;
    ef.connect(druck).connect(eg).connect(this.master);
    this.maschine = { filter: ef, druck, gain: eg };
    // Schraubenwasser: Gurgeln, im Takt der Flügel an- und abschwellend
    const wirbel = this.noiseLoop('bandpass', 260, 0.6), takt = ctx.createGain();
    wirbel.gain.disconnect(); wirbel.gain.connect(takt).connect(this.master);
    const wl = ctx.createOscillator(); wl.frequency.value = 9; const tiefe = ctx.createGain(); tiefe.gain.value = 0.35;
    wl.connect(tiefe).connect(takt.gain); wl.start();
    this.schraube = { ...wirbel, lfo: wl };
    // Rechnen in kleinen Happen, damit der erste Klick nicht hakt
    this.spaeter(() => {
      const src = ctx.createBufferSource(); src.buffer = this.puffer(plaetschern()); src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g).connect(this.master); src.start();
      // dasselbe Wasser langsam abgespielt: große Blasen im Schraubenstrahl
      const tief = ctx.createBufferSource(); tief.buffer = src.buffer; tief.loop = true; tief.playbackRate.value = 0.37;
      const tg = ctx.createGain(); tg.gain.value = 1.4;
      tief.connect(tg).connect(this.schraube.gain); tief.start(0, 2);
      this.kuehlwasser = g;
    });
    for (const a of ['stein', 'holz', 'boot'] as const) this.spaeter(() => {
      const quelle = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(); quelle.buffer = this.puffer(schabKlang(a)); quelle.loop = true;
      filter.type = 'lowpass'; filter.Q.value = 0.4; gain.gain.value = 0; quelle.connect(filter).connect(gain).connect(this.master); quelle.start(); this.schaben[a] = { quelle, filter, gain };
    });
    for (let i = 0; i < 2; i++) {
      for (const a of ['stein', 'holz', 'boot', 'boje'] as const) this.spaeter(() => { (this.stoesse.gegen[a] ??= []).push(this.puffer(gegenKlang(a))); });
      this.spaeter(() => { this.stoesse.fender.push(this.puffer(fenderKlang())); });
      this.spaeter(() => { this.stoesse.rigg.push(this.puffer(riggKlang())); });
    }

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

  private puffer(d: Float32Array<ArrayBuffer>): AudioBuffer {
    const b = this.ctx!.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); return b;
  }
  /** nacheinander rechnen, je Happen wenige Millisekunden, dazwischen kommt das Bild dran */
  private spaeter(f: () => void) {
    this.arbeit.push(f);
    if (this.arbeitet) return;
    this.arbeitet = true;
    const weiter = () => { this.arbeit.shift()?.(); if (this.arbeit.length) setTimeout(weiter, 25); else this.arbeitet = false; };
    setTimeout(weiter, 0);
  }

  /** anderes Boot: Motor und Rumpf neu rechnen, der alte Motor klingt aus */
  private setzeBoot(b: BoatPreset) {
    const ctx = this.ctx!, art = MOTOREN[motorVon(b)], alt = this.engine;
    this.boot = b; this.engine = null; this.phase = 'aus'; this.dreh = 0; this.rumpf = rumpfVon(b); this.stoesse.rumpf = [];
    if (alt) { alt.aus.gain.setTargetAtTime(0, ctx.currentTime, 0.1); for (const q of alt.quellen) q.stop(ctx.currentTime + 0.6); }
    const felder: Float32Array<ArrayBuffer>[] = [];
    // vorn anstellen: Der Motor wird zuerst gebraucht. Hat das Boot inzwischen gewechselt, gilt das Ergebnis nicht mehr
    const rest = this.arbeit.splice(0);
    for (const x of STUFEN) this.spaeter(() => { if (this.boot === b) felder.push(motorSchleife(art, x)); });
    this.spaeter(() => { if (this.boot === b) this.starteMotor(art, felder); });
    for (let i = 0; i < 2; i++) this.spaeter(() => { if (this.boot === b) this.stoesse.rumpf.push(this.puffer(rumpfKlang(this.rumpf))); });
    this.arbeit.push(...rest);
  }
  private starteMotor(art: Motorart, felder: Float32Array<ArrayBuffer>[]) {
    const ctx = this.ctx!, aus = ctx.createGain(), t = ctx.currentTime + 0.02;
    aus.connect(this.maschine.filter);
    const quellen: AudioBufferSourceNode[] = [], stufen: GainNode[] = [];
    // alle zugleich und mit gleich vielen Arbeitsspielen je Sekunde: So fallen die Zündungen der drei Schleifen zusammen
    for (const f of felder) {
      const q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = this.puffer(f); q.loop = true;
      q.playbackRate.value = this.tempo(f.length, 0.2 * art.drehzahl[0]); g.gain.value = 0;
      q.connect(g).connect(aus); q.start(t); quellen.push(q); stufen.push(g);
    }
    this.engine = { art, quellen, stufen, laengen: felder.map((f) => f.length), aus };
  }
  /** Abspieltempo einer Schleife für diese Drehzahl: ein Arbeitsspiel dauert zwei Umdrehungen */
  private tempo(laenge: number, u: number) { return ((u / 120) * laenge) / (SPIELE * RATE); }

  /** Motor, Kühlwasser und Schraubenwasser nachführen */
  private motor(s: SoundState, t: number, dt: number, mute: number) {
    const e = this.engine; if (!e) return;
    const { art } = e, [leer, hoch] = s.boot.hull.drehzahl ?? art.drehzahl, hebel = Math.min(1, Math.abs(s.throttle));
    if (s.engineOn) this.ruhtSeit = -1; else if (this.ruhtSeit < 0) this.ruhtSeit = t;
    const wechsle = (p: Phase) => { this.phase = p; this.phaseSeit = t; };
    if (this.phase === 'aus' && s.engineOn && !s.paused) { wechsle('anlasser'); this.anlasser(); }
    else if (this.phase === 'anlasser' && t - this.phaseSeit > ANLASSER) { wechsle('laeuft'); this.dreh = 0.16; } // kurz hochdrehen, dann in den Leerlauf
    else if (this.phase === 'laeuft' && !s.engineOn && t - this.ruhtSeit > NACHLAUF) { wechsle('aus'); this.tone('sine', 62, 30, 0.3, 0.12, 0.55); } // Schütteln beim Stehenbleiben
    // Die Schwungmasse folgt dem Hebel träge; solange sie nachhinkt, arbeitet der Motor unter mehr Last
    const soll = this.phase === 'laeuft' ? hebel : 0, zug = Math.max(0, soll - this.dreh);
    this.dreh += (soll - this.dreh) * (1 - Math.exp(-dt / 0.4));
    const x = this.dreh, last = Math.min(1, x + 0.6 * zug + (s.throttle < 0 ? 0.12 : 0));
    this.wandern += -this.wandern * dt / 1.5 + (Math.random() - 0.5) * Math.sqrt(dt) * art.unrund * (1 - 0.7 * x);
    const u = this.phase === 'laeuft' ? (leer + (hoch - leer) * x) * (1 + 0.03 * this.wandern) : this.phase === 'anlasser' ? 0.3 * leer : 0.12 * leer;
    const tr = this.phase === 'aus' ? 0.45 : 0.08;
    e.quellen.forEach((q, i) => q.playbackRate.setTargetAtTime(this.tempo(e.laengen[i], u), t, tr));
    const ab = stufe(0.05, STUFEN[1], x), auf = stufe(STUFEN[1], 0.95, x);
    [1 - ab, ab * (1 - auf), auf].forEach((g, i) => e.stufen[i].gain.setTargetAtTime(g, t, 0.08));
    const m = this.maschine, an = this.phase === 'laeuft' ? 1 : 0;
    m.filter.frequency.setTargetAtTime(950 + 1900 * last, t, 0.15);
    m.druck.gain.setTargetAtTime(3 + 2 * last, t, 0.2);
    m.gain.gain.setTargetAtTime(mute * art.laut * (an ? 0.14 + 0.21 * last : this.phase === 'anlasser' ? 0.05 : 0), t, this.phase === 'aus' ? 0.3 : 0.12);
    this.kuehlwasser?.gain.setTargetAtTime(mute * an * art.wasser * (0.07 + 0.05 * x), t, 0.25);
    // Schraubenwasser: achteraus wirft die Schraube den Strahl gegen den Rumpf, voraus geht er nach hinten weg und verliert sich mit der Fahrt
    const w = this.schraube, zurueck = s.throttle < 0, fahrt = Math.min(1, s.speed / 2.5);
    w.gain.gain.setTargetAtTime(mute * an * (zurueck ? 0.2 : 0.06 * (1 - 0.7 * fahrt)) * Math.pow(x, 0.8) * (1 + 0.5 * this.wandern), t, 0.3);
    w.filter.frequency.setTargetAtTime(130 + (zurueck ? 200 : 100) * x, t, 0.3);
    w.lfo.frequency.setTargetAtTime((u / 60 / 2.5) * 0.5, t, 0.3); // Welle rund 2,5-fach untersetzt (Richtwert); halber Umlauf je Schwall, geschätzt
  }
  /** Anlasser: Surren des Ritzels, von jeder Verdichtung gebremst */
  private anlasser() {
    for (let i = 0; i < 5; i++) { const ab = 0.02 + i * 0.15; this.tone('sawtooth', 330 + 14 * i, 255 + 14 * i, 0.15, 0.045, ab); this.burst('bandpass', 900, 620, 0.13, 0.1, 2, ab); }
    this.burst('lowpass', 700, 200, 0.06, 0.25);
  }

  /** je Bild aufrufen, wirkt 20-mal je Sekunde: Dauergeräusche dem Zustand nachführen */
  update(s: SoundState) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, k = 0.12;
    if (s.boot.id !== this.boot?.id) this.setzeBoot(s.boot);
    const dt = this.zuletzt < 0 ? 0.05 : t - this.zuletzt;
    if (dt < 0.045) return;
    this.zuletzt = t;
    const mute = s.paused ? 0 : 1;
    this.motor(s, t, Math.min(0.5, dt), mute);
    // Schaben an Mauer, Steg oder Boot: ab 0,12 kn, mit der Fahrt lauter, heller und schneller; loses Anliegen am Fender bleibt still
    const sch = s.schaben, art: Schabart = sch?.woran === 'boot' || sch?.woran === 'boje' ? 'boot' : sch?.woran === 'steg' || sch?.woran === 'dalbe' ? 'holz' : 'stein';
    for (const a of Object.keys(this.schaben) as Schabart[]) {
      const q = this.schaben[a]!, x = sch && a === art ? stufe(0.12, 1.6, sch.kn) : 0, v = x > 0 ? Math.sqrt(x) * (0.35 + 0.65 * sch!.druck) : 0;
      q.gain.gain.setTargetAtTime(mute * 0.55 * v, t, v > 0 ? 0.05 : 0.09);
      if (v > 0) { q.filter.frequency.setTargetAtTime(700 + 2600 * x, t, 0.1); q.quelle.playbackRate.setTargetAtTime(0.7 + 0.5 * x, t, 0.12); }
    }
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

  /** Schiffshorn: fünf kurze Töne von je gut einer Sekunde, „Deine Absicht ist unklar“ (KVR Regel 34 d); ton: Grundton (Hz), weit: Abstand (m) */
  horn(ton: number, weit: number) {
    const ctx = this.ctx; if (!ctx || !this.on) return;
    hornSignal(ctx, this.master!, this.noise!, ton, weit);
  }

  /** Gang rastet ein bzw. aus */
  clunk() { this.burst('lowpass', 500, 120, 0.09, 0.35); this.tone('sine', 110, 70, 0.1, 0.25); }

  /** Berührung mit Kai, Steg, Dalben, Boot – Stärke 0 … 1 */
  bump(strength: number) {
    const s = Math.max(0.15, Math.min(1, strength));
    this.tone('sine', 85, 38, 0.18 + 0.25 * s, 0.25 + 0.5 * s);
    this.burst('lowpass', 400 + 600 * s, 90, 0.12 + 0.2 * s, 0.2 + 0.5 * s);
  }

  /** Baustein abspielen: zufällige Fassung, Tonhöhe und Klangfarbe, darum klingt kein Stoß wie der andere. `hell`: Grenzfrequenz (Hz) */
  private spiele(fassungen: AudioBuffer[] | undefined, vol: number, hell = 9000, delay = 0, spiel = 0.12) {
    const ctx = this.ctx; if (!ctx || !this.on || !fassungen?.length || vol < 0.004) return;
    const src = ctx.createBufferSource(); src.buffer = fassungen[Math.floor(Math.random() * fassungen.length)];
    src.playbackRate.value = 1 + spiel * (2 * Math.random() - 1);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = hell * (0.85 + 0.3 * Math.random());
    const g = ctx.createGain(); g.gain.value = vol * (0.88 + 0.24 * Math.random());
    src.connect(f).connect(g).connect(this.master);
    src.start(ctx.currentTime + delay);
  }

  /** Zusammenstoß: Gegenüber (Stein mahlt, Holz pocht, ein Boot antwortet hohl) und eigener Rumpf (GFK kracht, Holz ächzt, Metall dröhnt).
   *  Sanft angelegt quietschen nur die Fender; ab 0,3 kn pocht der Mast nach. Nichts klirrt */
  krach(woran: 'kai' | 'steg' | 'dalbe' | 'boot' | 'boje' | 'grund', kn: number) {
    const s = Math.max(0.12, Math.min(1, kn / 1.5)), k = this.stoesse, gegen: Gegenart = woran === 'kai' || woran === 'grund' ? 'stein' : woran === 'boot' || woran === 'boje' ? woran : 'holz';
    if (!k.rumpf.length) { this.bump(s); return; } // noch nicht fertig gerechnet
    // Wie weit der Stoß durch die Fender schlägt: unter 0,5 kn fangen sie ihn ab, ab 1 kn trifft der Rumpf selbst (geschätzt)
    const hart = woran === 'boje' ? 0.35 : stufe(0.35, 1, kn);
    this.spiele(k.rumpf, 0.16 + 0.62 * s * (0.35 + 0.65 * hart), 260 + 3600 * hart * s);
    this.spiele(k.gegen[gegen], 0.62 * s * (0.2 + 0.8 * hart), 450 + 3500 * hart, 0.006);
    if (woran !== 'boje') this.spiele(k.fender, 0.1 * (1 - 0.8 * hart) * (0.6 + 0.4 * Math.min(1, kn / 0.4)), 3200, 0.05, 0.2);
    if (kn < 0.3) return;
    if (this.boot && !this.boot.motor) this.spiele(k.rigg, 0.12 * s * s, 1500, 0.05);
  }

  /** Motor und Wasser zurücknehmen, solange jemand spricht */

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

  /** Flaschen stoßen an: zwei kurze, unreine Glastöne */
  anstossen() { this.tone('sine', 2350, 2320, 0.28, 0.07); this.tone('sine', 3710, 3680, 0.18, 0.045, 0.015); }

  /** Bügelflaschen gehen auf, eine nach der anderen: kurzer, hohler Knall und etwas Zischen */
  plop(flaschen = 1) { for (let i = 0; i < flaschen; i++) { const ab = 0.7 + i * 0.55; this.tone('sine', 420, 950, 0.07, 0.3, ab); this.tone('sine', 190, 120, 0.09, 0.25, ab); this.burst('highpass', 5200, 3800, 0.32, 0.03, 0.7, ab + 0.04); } }

  /** Platschen, Schnaufen, Feuer für die Scherze */
  rausch(hz: number, dauer: number, laut: number) { this.burst('bandpass', hz, hz * 0.6, dauer, laut, 0.8); }

  /** Warnung: zwei fallende Töne */
  alert() { this.tone('triangle', 520, 500, 0.16, 0.14); this.tone('triangle', 390, 370, 0.24, 0.14, 0.17); }
}
