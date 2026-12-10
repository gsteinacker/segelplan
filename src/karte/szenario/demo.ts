// Demo im Willkommensfenster: Ein Beispielszenario (nicht aus der Auswahl) spielt sich selbst vor – Planung mit
// Schema, Schmierzettel und Rechenhilfe, Übergabe, Fahrt mit Meldungen des Steuermanns, Nachbesprechung. Mit festem
// Zufall, damit die Demo immer gleich verläuft. Die Bildunterschrift erklärt, was gerade passiert.

import { el } from '../../ui/controls';
import { rhumb } from '../chart';
import { adiff, fmtTime, holdAgainst, mgkFromMwk, mwFor, norm, variationIn } from '../course';
import { markName, peilName } from '../lessons';
import { revier } from '../reviere';
import type { V } from '../fahrt';
import type { Szenario } from './szenario';
import { DEMO } from './vorlagen';

const STOP = Symbol('stop');
/** Zeichengeräte auf dem Kartentisch, von der Seite bereitgestellt */
export interface DemoTools {
  kurs(a: V, b: V): Promise<void>;
  zirkel(a: V, b: V): Promise<void>;
  skala(y: number): Promise<void>;
  focus(pts: V[]): void;
}
/** fester Zufall (mulberry32), damit Wind, Strom und Boot in der Demo immer gleich sind */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const p3 = (v: number) => String(Math.round(norm(v)) % 360).padStart(3, '0');
const sg = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v)}`;
const dec = (v: number) => v.toFixed(1).replace('.', ',');
const dir = (d: number): V => [Math.sin((d * Math.PI) / 180), -Math.cos((d * Math.PI) / 180)];

export class Demo {
  readonly bar: HTMLElement;
  private caption = el('div', { class: 'demo-caption' });
  private where = el('span', { class: 'demo-where' });
  /** bisherige Erklärungen; view: die gerade gezeigte (null: die aktuelle) */
  private history: string[] = [];
  private view: number | null = null;
  private pauseBtn: HTMLButtonElement;
  private paused = false;
  private stopped = false;
  private skip = false;
  private running = false;
  /** fester Zufall: ausgesucht, damit Wind und Strom eine Abweichung zeigen und das Boot ankommt */
  seed = 10;

  /** open: Szenario-Feld zeigen; done: Demo zu Ende (own: der Nutzer will gleich selbst ein Szenario) */
  constructor(private sz: Szenario, private open: () => void, private done: (own: boolean) => void, private tools: DemoTools) {
    const btn = (label: string, title: string, f: () => void) => { const b = el('button', { type: 'button', class: 'chip', title }, label); b.addEventListener('click', f); return b; };
    this.pauseBtn = btn('⏸ Pause', 'Anhalten / weiter', () => this.setPaused(!this.paused));
    this.bar = el('div', { class: 'panel demo-bar', hidden: '' },
      el('div', { class: 'demo-head' }, el('span', { class: 'demo-tag' }, 'Demo'), this.where,
        el('span', { class: 'demo-btns' }, btn('◀', 'Zurück: die vorige Erklärung noch einmal lesen (hält an)', () => this.back()), this.pauseBtn,
          btn('▶', 'Vor: nächste Erklärung bzw. weiter', () => this.forward()), btn('✕', 'Demo beenden', () => this.stop()))),
      this.caption);
  }
  get isRunning() { return this.running; }
  private setPaused(on: boolean) { this.paused = on; this.pauseBtn.textContent = on ? '▶ Weiter' : '⏸ Pause'; }
  /** frühere Erklärung zeigen (nur der Text – die Karte bleibt, wie sie ist) */
  private back() {
    if (!this.history.length) return;
    this.setPaused(true);
    this.view = Math.max(0, (this.view ?? this.history.length - 1) - 1);
    this.show();
  }
  private forward() {
    // ältere Erklärung: eine weiter; bei der aktuellen angekommen, läuft die Demo gleich weiter
    if (this.view !== null && this.view < this.history.length - 2) { this.view++; this.show(); return; }
    if (this.view !== null) { this.view = null; this.show(); this.setPaused(false); return; }
    // bei der aktuellen Erklärung: weiter (aus der Pause) bzw. den nächsten Schritt beginnen
    const was = this.paused;
    this.view = null; this.show(); this.setPaused(false);
    if (!was) this.skip = true;
  }
  private show() {
    const i = this.view ?? this.history.length - 1, old = this.view !== null && this.view < this.history.length - 1;
    this.caption.textContent = this.history[i] ?? '';
    this.caption.classList.toggle('old', old);
    this.where.textContent = old ? `frühere Erklärung ${i + 1} von ${this.history.length} – ▶ geht vor` : '';
    this.caption.classList.remove('flash'); void this.caption.offsetWidth; this.caption.classList.add('flash');
  }
  stop() { this.stopped = true; this.paused = false; }

  async run() {
    if (this.running) return;
    this.running = true; this.stopped = false; this.history = []; this.view = null;
    this.setPaused(false);
    this.bar.hidden = false;
    const random = Math.random;
    Math.random = seeded(this.seed);
    let own = false;
    try { own = await this.script(); } catch (e) { if (e !== STOP) throw e; } finally {
      Math.random = random;
      this.bar.hidden = true;
      this.running = false;
      this.sz.demo.reset();
      this.done(own);
    }
  }

  // ── Werkzeuge ──
  /** warten; Pause und Zurückblättern halten die Zeit an, ▶ bzw. Vor beenden das Warten */
  private async wait(ms: number) {
    this.skip = false;
    let t = 0;
    for (;;) {
      if (this.stopped) throw STOP;
      const held = this.paused || this.view !== null;
      if (this.skip && !held) { this.skip = false; return; }
      if (!held && t >= ms) return;
      await new Promise((r) => setTimeout(r, 100));
      if (!held) t += 100;
    }
  }
  /** Erklärung zeigen und lesen lassen: mindestens ms, bei langen Texten länger (etwa 20 Zeichen je Sekunde) */
  private async say(text: string, ms = 4500) {
    this.history.push(text);
    if (this.view === null) this.show();
    await this.wait(Math.max(ms, 1500 + text.length * 50));
  }
  /** Wert ins Feld tippen – wie von Hand, Zeichen für Zeichen */
  private async type(x: HTMLInputElement, value: string, fast = false) {
    x.scrollIntoView({ block: 'nearest' });
    x.classList.add('demo-hl');
    x.value = '';
    for (const ch of value) { x.value += ch; x.dispatchEvent(new Event('input')); if (!fast) await this.wait(70); }
    if (!fast) await this.wait(250);
    x.classList.remove('demo-hl');
  }
  private sketchButton(label: string) { return [...this.sz.sketch.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label)); }

  // ── Ablauf ──
  private async script(): Promise<boolean> {
    const D = this.sz.demo;
    this.open();
    D.begin(DEMO);
    const { T } = D.state(), f = D.fahrt();
    await this.say('Willkommen zur Demo. Du bist Navigator auf einer Fahrtenyacht und sollst von Ærøskøbing nach Søby. Erst planst du, dann fährt der Steuermann deinen Plan. Oben an dieser Erklärung: ◀ blättert zurück, ▶ geht vor, „Pause“ hält an, ✕ beendet die Demo.', 7000);
    await this.say('Rechts steht das Briefing: Boot, Wind, Stromvorhersage, Wasserstand. Daraus entsteht der Plan.', 5000);

    // Wegpunkte
    await this.say('Zuerst die Route: Wegpunkte in die Karte setzen – dort, wo man sie sicher erkennt und mit Abstand zum Flachen. Hier nimmt die Demo eine fertige Route.', 5000);
    D.route(T.route);
    D.focus(T.route);
    await this.wait(2500);

    // kurze Strecken auf Sicht
    const legs = D.state().legs, wps = D.state().wps, nm: number[] = [];
    for (let i = 0; i < legs.length; i++) nm.push(this.legLength(i));
    const sicht = nm.map((d, i) => d <= 1 && (i < 3 || i >= legs.length - 3));
    if (sicht.some(Boolean)) {
      await this.say('Die kurzen Stücke in der Hafenausfahrt und vor dem Ziel fährt man auf Sicht: 👁 – der Steuermann folgt dem Tonnenstrich. Das geht nur, solange man die Tonnen sieht.', 5500);
      for (let i = 0; i < legs.length; i++) if (sicht[i]) { D.sicht(i); await this.wait(350); }
    }

    // die erste Kompass-Strecke ausführlich
    const vals = (i: number, eta0: number) => {
      const c = this.legCheck(i), kueg = Math.round(c.trueRwk), dist = Math.round(c.trueNm * 10) / 10;
      const ha = holdAgainst(kueg, T.fdw, f.currentAt(T, wps[i], T.start, false))!;
      const kdw = Math.round(ha.kdw), bw = f.bwForKdw(T, kdw), rwk = norm(kdw - bw), mw = mwFor(revier.meta, f.year), mwk = norm(rwk - mw);
      const { mgk, abl } = mgkFromMwk(mwk), fueg = Math.round(ha.fueg * 10) / 10, zeit = Math.round((dist / fueg) * 60);
      return { kueg: p3(kueg), dist: dec(dist), KdW: p3(kdw), BW: sg(bw), rwK: p3(rwk), Mw: sg(mw), mwK: p3(mwk), Abl: sg(abl), MgK: p3(mgk), FueG: dec(fueg), Zeit: `${Math.floor(zeit / 60)}:${String(zeit % 60).padStart(2, '0')}`, eta: eta0 + zeit, zeit };
    };
    let eta = T.start;
    const order = legs.map((_, i) => i).filter((i) => !sicht[i]);
    for (let n = 0; n < legs.length; n++) {
      if (sicht[n]) { eta += Math.round((nm[n] / T.fdw) * 60); continue; }
      const v = vals(n, eta), F = D.fields(n), first = n === order[0];
      eta = v.eta;
      const [kIn, dIn] = F.main, [kdwIn, bwIn, rwkIn, mwIn, mwkIn, ablIn, fuegIn, zeitIn, etaIn] = F.schema.ins;
      if (!first) {
        if (n === order[1]) await this.say('Die übrigen Strecken genauso – hier im Schnelldurchlauf.', 3000);
        await this.type(kIn, v.kueg, true); await this.type(dIn, v.dist, true);
        for (const [x, val] of [[kdwIn, v.KdW], [bwIn, v.BW], [rwkIn, v.rwK], [mwIn, v.Mw], [mwkIn, v.mwK], [ablIn, v.Abl], [fuegIn, v.FueG], [zeitIn, v.Zeit], [etaIn, fmtTime(eta)]] as const) await this.type(x, val, true);
        await this.type(F.schema.mgk, v.MgK, true);
        await this.wait(400);
        continue;
      }
      const a = wps[n], b = wps[n + 1];
      this.tools.focus([a, b]);
      await this.say(`Strecke ${n + 1}: Kurs und Distanz misst man in der Karte.`, 2500);
      await this.tools.kurs(a, b);
      await this.say(`Das Kursdreieck mit der langen Kante auf die Kurslinie legen und so verschieben, dass ein Meridian (eine Nord-Süd-Linie des Gradnetzes) durch die Mitte geht. Am Meridian liest man den Kurs ab: ${v.kueg}° – die Ablesehilfe zeigt ihn, falls man unsicher ist.`, 7000);
      await this.type(kIn, v.kueg);
      await this.tools.zirkel(a, b);
      await this.say('Mit dem Zirkel die Strecke abgreifen: die Spitzen auf Anfang und Ende setzen …', 3500);
      await this.tools.skala((a[1] + b[1]) / 2);
      await this.say(`… und mit derselben Spanne an die Breitenskala am Kartenrand, in Höhe der Strecke: Eine Minute Breite ist eine Seemeile. Hier ${v.dist} sm. Die Längenskala oben und unten taugt dafür nicht.`, 7000);
      await this.type(dIn, v.dist);
      this.tools.focus(T.route);
      await this.say('Daraus wird der Steuerkurs für den Steuermann. Das Beschickungsschema öffnet ✎ – Schritt für Schritt von der Karte zum Kompass.', 4500);
      F.schema.row.hidden = false; F.schema.row.scrollIntoView({ block: 'nearest' });
      await this.wait(1200);
      await this.say('Der Strom versetzt das Boot. Darum zeichnet man das Stromdreieck – auf dem Schmierzettel mit 📐 Schritt für Schritt.', 4000);
      D.sketch(n, 'KdW');
      for (let k = 0; k < 3; k++) { await this.wait(3500); this.sketchButton('Schritt ▶')?.click(); }
      await this.say('Ergebnis: der Kurs durchs Wasser (KdW) und die Fahrt über Grund (FüG). Wer die Skizze nutzt, findet das in der Nachbesprechung wieder – erst selbst zeichnen ist besser.', 5500);
      await this.type(kdwIn, v.KdW);
      await this.say('Der Wind schiebt das Boot zur Seite: die Abdrift BW. Auch dafür gibt es eine Skizze.', 3500);
      D.sketch(n, 'BW');
      for (let k = 0; k < 2; k++) { await this.wait(3000); this.sketchButton('Schritt ▶')?.click(); }
      await this.wait(3500);
      await this.type(bwIn, v.BW); await this.type(rwkIn, v.rwK);
      await this.say('Missweisung aus der Kompassrose der Karte, Ablenkung aus der Tabelle des Boots (Bücherschapp). Am Ende steht der MgK – der Kompasskurs für den Steuermann.', 5000);
      await this.type(mwIn, v.Mw); await this.type(mwkIn, v.mwK); await this.type(ablIn, v.Abl); await this.type(F.schema.mgk, v.MgK);
      await this.say(`Noch die ETA: Fahrzeit = Distanz ÷ FüG. Die Rechenhilfe 🧮 zeigt die 6-Minuten-Regel: In 6 Minuten fährt man ein Zehntel der Fahrt.`, 4000);
      await this.type(fuegIn, v.FueG);
      D.rechner(n);
      await this.wait(5000);
      await this.type(zeitIn, v.Zeit); await this.type(etaIn, fmtTime(eta));
      this.sz.sketch.hidden = true;
      F.schema.row.hidden = true;
    }

    // Prüfen und übergeben
    await this.say('Im Übungsmodus wird der Plan vor dem Ablegen geprüft. Im Ernstfall nicht – dann zeigen sich Fehler erst unterwegs.', 4000);
    D.check();
    await this.say(`Prüfung: „${D.message()}“`, 3500);
    D.handOver();
    await this.say('Vor dem Ablegen: der Wetterbericht vom Morgen. Hat sich der Wind gedreht, muss man nachrechnen. Heute passt alles.', 4500);
    D.castOff();
    D.focus(T.route);
    await this.say('Leinen los! Ab jetzt läuft die Zeit im Zeitraffer, bis sich der Steuermann meldet.', 4000);

    // Fahrt
    let fixes = 0;
    for (let n = 0; n < 40 && D.state().phase === 'fahrt'; n++) {
      D.weiter();
      const S = D.state(), A = S.task;
      if (S.phase !== 'fahrt' || !A) continue;
      await this.say(`Der Steuermann meldet sich: „${A.text}“`, 5500);
      if (A.needOrt) {
        // die ersten beiden Orte mit Kreuzpeilung vorführen, danach im Zeitraffer
        const fix = fixes < 2 ? await this.crossBearing() : null;
        if (fix) { fixes++; D.ort(fix); await this.wait(2500); D.lines([]); }
        else {
          await this.say('Der Navigator bestimmt den Ort – peilen, beschicken, Standlinien zeichnen – und trägt ihn ein (hier im Zeitraffer).', 3500);
          const p = S.T.pos, mm = 1.2;   // ein beobachteter Ort liegt nie ganz genau
          D.ort([p[0] + (Math.random() - 0.5) * mm, p[1] + (Math.random() - 0.5) * mm] as V);
          await this.wait(1500);
        }
      }
      if (A.needKurs && !D.state().task?.kursDone) {
        const mgk = this.courseToNext();
        await this.say(A.art === 'wegpunkt' ? `Der Kurs für die nächste Strecke: MgK ${p3(mgk)}. Steht man neben der Linie, korrigiert man ihn.` : A.art === 'planende' ? `Ort eingetragen – das Ziel liegt noch voraus. Kurs dorthin: MgK ${p3(mgk)}.` : `Neuer Kurs zurück zur geplanten Linie: MgK ${p3(mgk)}.`, 3500);
        D.kurs(mgk);
      }
      await this.wait(800);
    }

    // Nachbesprechung
    await this.say('Angekommen. Die Nachbesprechung zeigt den wahren Track (rot) neben deinem Plan, wie genau deine Orte waren, ob die ETAs gepasst haben – und wo du Hilfe genutzt hast.', 8000);
    this.view = null; this.where.textContent = ''; this.caption.classList.remove('old');
    this.caption.replaceChildren(el('span', {}, 'Das war die Demo. Jetzt du: Wähle ein Szenario – im Übungsmodus wird dein Plan vorher geprüft. '),
      ...this.endButtons());
    for (;;) { if (this.stopped) throw STOP; if (this.choice !== null) return this.choice; await new Promise((r) => setTimeout(r, 100)); }
  }
  private choice: boolean | null = null;
  private endButtons() {
    this.choice = null;
    const b = (label: string, own: boolean) => { const x = el('button', { type: 'button', class: own ? 'chip primary' : 'chip' }, label); x.addEventListener('click', () => { this.choice = own; }); return x; };
    return [b('🧭 Eigenes Szenario', true), b('Schließen', false)];
  }

  /** Kreuzpeilung vorführen: zwei Objekte in Sicht mit dem Peilkompass im Rundumblick peilen, beschicken, als
   *  Standlinien in die Karte zeichnen. Liefert den Schnittpunkt (beobachteter Ort) – oder null, wenn nichts Passendes in Sicht ist */
  private async crossBearing(): Promise<V | null> {
    const D = this.sz.demo, T = D.state().T, { proj: P, data, meta } = D.chart(), f = D.fahrt();
    const cands = data.marks.map((m) => {
      const name = peilName(m) ?? markName(m)?.split(' auf ')[0];
      const p: V = [P.x(m.lon), P.y(m.lat)], r = rhumb(P, T.pos[0], T.pos[1], p[0], p[1]);
      return { m, name, p, brg: r.course, nm: r.nm, fest: !m.type.startsWith('buoy') };
    }).filter((c) => c.name && c.nm >= 0.4 && c.nm <= 6 && this.sz.pano.sees(T.pos, c.m));
    let best: [typeof cands[number], typeof cands[number]] | null = null, score = 1e9;
    for (const a of cands) for (const b of cands) {
      if (a === b) continue;
      // möglichst rechtwinklig, nah, und feste Objekte (Kirche, Leuchtturm) vor Tonnen – Tonnen können vertreiben
      const ang = Math.abs(adiff(a.brg, b.brg)), sc = Math.abs(90 - ang) + (a.nm + b.nm) * 4 + (a.fest ? 0 : 15) + (b.fest ? 0 : 15);
      if (ang >= 40 && ang <= 140 && sc < score) { score = sc; best = [a, b]; }
    }
    if (!best) return null;
    const mw = mwFor(meta, f.year), lines: { a: V; b: V; label: string }[] = [];
    await this.say('Ort bestimmen mit einer Kreuzpeilung: zwei Objekte, die etwa im rechten Winkel zueinander stehen – am besten feste wie Kirchen oder Leuchttürme –, mit dem Handpeilkompass im Rundumblick peilen.', 4500);
    D.compass();
    for (const [k, c] of best.entries()) {
      this.sz.pano.aimAt(c.brg);
      await this.say(`${k + 1}. Peilung: ${c.name} in den Peilstrich nehmen …`, 3000);
      this.sz.pano.takeBearing();
      const mwP = Math.round(norm(c.brg - variationIn(meta, f.year))) % 360, rwP = norm(mwP + mw);
      await this.say(`… abgelesen ${p3(mwP)}° missweisend. Beschicken: + Mw (${sg(mw)}°) = ${p3(rwP)}° rechtweisend. In der Karte die Gegenpeilung ${p3(rwP + 180)}° vom Objekt aus zeichnen – das ist die Standlinie.`, 6000);
      const back = dir(rwP + 180), mm = P.mmPerNm(c.p[1]), len = (c.nm + 0.6) * mm;
      lines.push({ a: c.p, b: [c.p[0] + back[0] * len, c.p[1] + back[1] * len], label: `${p3(rwP)}°` });
      D.lines(lines.slice());
    }
    D.closePano();
    D.focus([best[0].p, best[1].p, ...lines.map((l) => l.b)]);
    await this.say('Wo sich die beiden Standlinien schneiden, steht das Boot: der beobachtete Ort (Ob). Er kommt ins Logbuch.', 4500);
    // Schnittpunkt der beiden Standlinien
    const [l1, l2] = lines, d1: V = [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]], d2: V = [l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((l2.a[0] - l1.a[0]) * d2[1] - (l2.a[1] - l1.a[1]) * d2[0]) / den;
    return [l1.a[0] + d1[0] * t, l1.a[1] + d1[1] * t];
  }

  /** Länge (sm) und Kurs der Strecke i laut Karte – aus der Planprüfung des Szenarios */
  private legCheck(i: number) { return this.sz.demo.leg(i); }
  private legLength(i: number) { return this.legCheck(i).trueNm; }
  /** MgK vom wahren Ort zum nächsten Wegpunkt – mit der Stromvorhersage beschickt, wie es ein Navigator nach einem guten Ort täte */
  private courseToNext(): number {
    const S = this.sz.demo.state(), T = S.T, f = this.sz.demo.fahrt();
    const next = S.task?.art === 'wegpunkt' ? S.leg + 2 : S.leg + 1, tgt = S.wps[Math.min(next, S.wps.length - 1)], p = T.pos;
    // Kartenmillimeter sind winkeltreu (Mercator): die Richtung im Blatt ist der rechtweisende Kurs
    const dx = tgt[0] - p[0], dy = -(tgt[1] - p[1]);
    const rw = Math.round(norm((Math.atan2(dx, dy) * 180) / Math.PI));
    const m = f.diagnose(T, 0, rw, 'KueG').text.match(/Richtig wäre etwa MgK (\d+)/);
    return m ? +m[1] : 0;
  }
}
