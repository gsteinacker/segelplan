import type { HarborSound } from './sound';

// Der Skipper schimpft hörbar: mit einer deutschen Stimme, die auf dem Gerät installiert ist (Web Speech API). Stimmen, für die der Browser
// den Text an einen Dienst schickt (localService = false), bleiben außen vor. Gibt es keine eigene, brummelt er unverständlich (HarborSound).

/** tiefe Männerstimmen zuerst, so heißen sie auf Apple-Geräten, Windows und Android (Auswahl nach Gehör geschätzt) */
const VORLIEBE = [/grandpa|opa/i, /rocko|reed|eddy/i, /markus|viktor|yannick|martin|stefan|conrad|hans/i];

export class Stimme {
  private stimme: SpeechSynthesisVoice | null = null;
  private frei = false;
  constructor(private ton: HarborSound) {
    const s = window.speechSynthesis; if (!s) return;
    const suche = () => {
      const de = s.getVoices().filter((v) => /^de/i.test(v.lang) && v.localService);
      this.stimme = VORLIEBE.map((r) => de.find((v) => r.test(v.name))).find(Boolean) ?? de[0] ?? null;
    };
    suche(); s.addEventListener?.('voiceschanged', suche);
  }
  /** beim ersten Tippen: iPhone und iPad sprechen sonst später nicht von selbst */
  freigeben() {
    if (this.frei || !window.speechSynthesis) return;
    this.frei = true;
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
  }
  /** wut 0 … 1: lauter und schneller */
  schimpfe(wort: string, wut = 0.5) {
    this.still();
    if (!this.ton.enabled || document.hidden) return;
    if (!this.stimme) { this.ton.brummeln(wort); return; }
    // Großgeschriebenes würde buchstabiert
    const u = new SpeechSynthesisUtterance(wort.replace(/\p{Lu}{3,}/gu, (g) => g[0] + g.slice(1).toLowerCase()).replace(/…/g, ','));
    u.voice = this.stimme; u.lang = this.stimme.lang; u.pitch = 0.7 + 0.25 * wut; u.rate = 1.05 + 0.2 * wut; u.volume = 0.9;
    u.onstart = () => this.ton.leiser(true);
    u.onend = u.onerror = () => this.ton.leiser(false);
    speechSynthesis.speak(u);
  }
  still() { if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) speechSynthesis.cancel(); this.ton.leiser(false); }
}
