// Demo im Willkommensfenster: Ein Beispielszenario (nicht aus der Auswahl) spielt sich selbst vor – Planung mit
// Schema, Schmierzettel und Rechenhilfe, Übergabe, Fahrt mit Meldungen des Steuermanns, Nachbesprechung. Mit festem
// Zufall, damit die Demo immer gleich verläuft. Die Bildunterschrift erklärt, was gerade passiert.
// Zwei Teile: „Karte & Aufgaben“ (Kopfleiste, Aufgabenfeld) und „Szenario“ – nacheinander oder einzeln. Was die Demo
// anklickt, zeigt kurz vorher ein Pulsring. Die Strecke des Szenarios hängt vom Revier ab.

import { el } from '../../ui/controls';
import { rhumb } from '../chart';
import { adiff, fmtTime, holdAgainst, mgkFromMwk, mwFor, norm, variationIn } from '../course';
import { markName, peilName } from '../lessons';
import { revier } from '../reviere';
import type { DemoTeil } from '../willkommen';
import type { V } from '../fahrt';
import type { Szenario } from './szenario';
import { DEMO, type Vorlage } from './vorlagen';

/** Demo-Strecke je Revier: kurz, bei gutem Wetter, mit einem Ort unterwegs */
const STRECKEN: Record<string, { von: string; nach: string; text: string }> = {
  suedsee: { von: 'Ærøskøbing', nach: 'Søby', text: DEMO.text },
  'deutsche-bucht': { von: 'Cuxhaven', nach: 'Helgoland', text: 'Von Cuxhaven die Elbe hinaus nach Helgoland, bei gutem Wetter. Der Gezeitenstrom setzt etwas anders als vorhergesagt.' },
  ostfriesland: { von: 'Ansteuerung Accumer Ee', nach: 'Langeoog', text: 'Durchs Seegat Accumer Ee nach Langeoog, bei gutem Wetter und genug Wasser. Der Gezeitenstrom setzt etwas anders als vorhergesagt.' },
  kanalinseln: { von: 'St Helier', nach: 'Gorey', text: 'An der Südostküste von Jersey entlang von St Helier nach Gorey, bei gutem Wetter. Der Gezeitenstrom setzt etwas anders als vorhergesagt.' },
};
/** Demo-Vorlage für das gewählte Revier – ohne eigene Strecke die ersten beiden Häfen */
export function demoVorlage(): Vorlage {
  const s = STRECKEN[revier.id] ?? { von: revier.harbours[0].name, nach: revier.harbours[1].name, text: 'Eine kurze Strecke bei gutem Wetter.' };
  const v = { ...DEMO, revier: revier.id, von: s.von, nach: s.nach, titel: `Demo: ${s.von} → ${s.nach}`, text: s.text,
    // im Gezeitenstrom öfter nach dem Ort fragen, damit die Demo rechtzeitig nachsteuert
    kontrolle: revier.gezeiten ? 10 : DEMO.kontrolle,
    // Gezeitenstrom ist schon stark – nur wenig Abweichung von der Vorhersage
    strom: revier.gezeiten ? { set: 10, rate: [1, 1.1] } : DEMO.strom } as Vorlage & Record<string, unknown>;
  // Ausweich- bzw. Fluchthafen der Vorlage: der Abgangshafen (feste Südsee-Angabe nicht übernehmen)
  for (const k of ['ausweich', 'flucht', 'fluchthafen']) if (k in v) v[k] = revier.harbours.some((x) => x.name === s.von) ? s.von : s.nach;
  return v;
}
/** Seite: Aufgabenfeld öffnen bzw. schließen */
export interface DemoHost { aufgaben(open: boolean): void }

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
  constructor(private sz: Szenario, private open: () => void, private done: (own: boolean) => void, private tools: DemoTools, private host: DemoHost) {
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

  async run(teil: DemoTeil = 'alle') {
    if (this.running) return;
    this.running = true; this.stopped = false; this.history = []; this.view = null;
    this.setPaused(false);
    this.bar.hidden = false;
    const random = Math.random;
    Math.random = seeded(this.seed);
    let own = false;
    try {
      if (teil !== 'szenario') {
        const weiter = await this.karte(teil === 'alle');
        if (!weiter) return;
        this.history = []; this.view = null;
        Math.random = seeded(this.seed);
      }
      own = await this.script();
    } catch (e) { if (e !== STOP) throw e; } finally {
      Math.random = random;
      this.ring.remove();
      for (const x of document.querySelectorAll('.demo-hl')) x.classList.remove('demo-hl');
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
  /** Pulsring um ein Element: zeigt, wohin die Demo schaut bzw. was sie gleich anklickt */
  private ring = el('div', { class: 'demo-ring', 'aria-hidden': 'true' });
  private mark(x: Element | null | undefined, klick = false) {
    if (!x) { this.ring.remove(); return; }
    (x as HTMLElement).scrollIntoView?.({ block: 'nearest' });
    const r = x.getBoundingClientRect(), m = 4;
    Object.assign(this.ring.style, { left: `${r.left - m}px`, top: `${r.top - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
    this.ring.classList.toggle('klick', klick);
    document.body.append(this.ring);
    this.ring.classList.remove('puls'); void this.ring.offsetWidth; this.ring.classList.add('puls');
  }
  /** sichtbar klicken: erst der Ring, dann der Klick */
  private async klick(x: Element | null | undefined, ms = 900) {
    if (!x) return;
    this.mark(x, true);
    await this.wait(ms);
    (x as HTMLElement).click();
    await this.wait(350);
    this.mark(null);
  }
  private sketchButton(label: string) { return [...this.sz.sketch.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label)); }

  // ── Teil 1: Karte & Aufgaben ──
  /** liefert true, wenn es mit dem Szenario weitergehen soll */
  private async karte(weiter: boolean): Promise<boolean> {
    const top = document.getElementById('topbar'), knopf = (t: string) => [...(top?.querySelectorAll('button, select') ?? [])].find((b) => (b.textContent ?? '').includes(t));
    await this.say(`Teil 1: Karte & Aufgaben. Vor dir liegt die Seekarte „${revier.name}“. Ziehen verschiebt sie, Mausrad oder zwei Finger zoomen. Oben an dieser Erklärung: ◀ blättert zurück, ▶ geht vor, „Pause“ hält an, ✕ beendet die Demo.`, 7000);
    this.mark(top?.querySelector('.tb-revier')); await this.say('Hier wechselst du das Revier – die Seite lädt dann mit der anderen Karte.', 3500);
    this.mark(knopf('Navischapp')); await this.say('Im Navischapp liegen die Zeichengeräte: Bleistift, Radierer, Kursdreieck, Zirkel und die Ablesehilfe.', 4000);
    this.mark(knopf('Bücherschapp')); await this.say('Im Bücherschapp: Leuchtfeuerverzeichnis, Karte 1 mit allen Zeichen, Ablenkungstabelle und Spickzettel.', 4000);
    this.mark(null);
    await this.say('Zum Üben gibt es Aufgaben – einzelne Übungen von der Missweisung bis zum Stromdreieck.', 3500);
    const aufg = knopf('Aufgaben');
    if (aufg) await this.klick(aufg); else this.host.aufgaben(true);
    const P = document.querySelector('.lesson-panel');
    await this.wait(600);
    const wahl = P?.querySelector('.l-wahl');
    if (wahl) { this.mark(wahl); await this.say('Das Aufgabenfeld beginnt mit der Auswahl. Oben filterst du nach Schein; das „i“ sagt, wofür eine Aufgabe gebraucht wird.', 4500); }
    const item = P?.querySelector('.l-pickitem[data-id="kurs"]') ?? P?.querySelector('.l-pickitem');
    if (item) { this.mark(item); await this.say(`Zum Beispiel: „${item.firstElementChild?.textContent ?? ''}“.`, 3000); await this.klick(item, 500); }
    else this.mark(null);
    await this.wait(600);
    this.mark(P?.querySelector('input'));
    await this.say('Darunter die Aufgabe selbst: lesen, in der Karte messen und zeichnen, das Ergebnis in die Felder eintragen. Start und Ziel holt die Karte ins Bild.', 5500);
    const btn = (t: string) => [...(P?.querySelectorAll('button') ?? [])].find((b) => (b.textContent ?? '').includes(t));
    this.mark(btn('Prüfen')); await this.say('„Prüfen“ sagt, ob es stimmt – und wenn nicht, wo es hakt.', 3500);
    const hilfe = btn('Lösung') ?? btn('Hilfe');
    if (hilfe) { this.mark(hilfe); await this.say('Kommst du nicht weiter, zeigt die Lösung den Rechenweg; die Grundlagen stehen gleich dabei.', 3500); }
    const neu = P?.querySelector('.l-nochmal') ?? P?.querySelector('.l-naechste');
    if (neu) { this.mark(neu); await this.say('Dieselbe Aufgabe mit neuen Werten oder gleich die nächste – so oft du willst.', 3000); }
    const zur = P?.querySelector('.l-zurueck');
    if (zur) { this.mark(zur); await this.say('„↩ Zur Auswahl“ bringt dich zurück zur Liste.', 2500); await this.klick(zur, 600); }
    this.mark(null);
    this.host.aufgaben(false);
    if (weiter) { await this.say('Weiter mit Teil 2: ein ganzes Szenario – planen, übergeben, fahren.', 3500); return true; }
    this.view = null; this.where.textContent = ''; this.caption.classList.remove('old');
    this.choice = null;
    const b = (label: string, v: string, cls = 'chip') => { const x = el('button', { type: 'button', class: cls }, label); x.addEventListener('click', () => { this.choice = v; }); return x; };
    this.caption.replaceChildren(el('span', {}, 'Das war Teil 1. '), b('▶ Teil 2: Szenario', 'weiter', 'chip primary'), b('📝 Selbst üben', 'aufgaben'), b('Schließen', 'zu'));
    for (;;) {
      if (this.stopped) throw STOP;
      if (this.choice === 'aufgaben') this.host.aufgaben(true);
      if (this.choice !== null) return this.choice === 'weiter';
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  // ── Teil 2: Szenario ──
  private async script(): Promise<boolean> {
    const D = this.sz.demo, v = demoVorlage();
    this.open();
    D.begin(v);
    const { T } = D.state(), f = D.fahrt();
    await this.say(`Teil 2: Szenario. Du bist Navigator auf einer Fahrtenyacht und sollst von ${v.von} nach ${v.nach}. Erst planst du, dann fährt der Steuermann deinen Plan. Oben an dieser Erklärung: ◀ blättert zurück, ▶ geht vor, „Pause“ hält an, ✕ beendet die Demo.`, 7000);
    await this.say(`Rechts steht das Briefing: Boot, Wind, Stromvorhersage, Wasserstand. Daraus entsteht der Plan.${revier.gezeiten ? ' Im Gezeitenrevier gehören Hoch- und Niedrigwasser dazu: Wann ist genug Wasser, wann setzt der Strom günstig?' : ''}`, 5000);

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
      for (let k = 0; k < 3; k++) { await this.wait(2600); await this.klick(this.sketchButton('Schritt ▶')); }
      await this.say('Ergebnis: der Kurs durchs Wasser (KdW) und die Fahrt über Grund (FüG). Wer die Skizze nutzt, findet das in der Nachbesprechung wieder – erst selbst zeichnen ist besser.', 5500);
      await this.type(kdwIn, v.KdW);
      await this.say('Der Wind schiebt das Boot zur Seite: die Abdrift BW. Auch dafür gibt es eine Skizze.', 3500);
      D.sketch(n, 'BW');
      for (let k = 0; k < 2; k++) { await this.wait(2100); await this.klick(this.sketchButton('Schritt ▶')); }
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
    for (let n = 0; n < 100 && D.state().phase === 'fahrt'; n++) {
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
    for (;;) { if (this.stopped) throw STOP; if (this.choice !== null) return this.choice === 'own'; await new Promise((r) => setTimeout(r, 100)); }
  }
  private choice: string | null = null;
  private endButtons() {
    this.choice = null;
    const b = (label: string, own: boolean) => { const x = el('button', { type: 'button', class: own ? 'chip primary' : 'chip' }, label); x.addEventListener('click', () => { this.choice = own ? 'own' : 'zu'; }); return x; };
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
