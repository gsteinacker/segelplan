// Kennung eines Leuchtfeuers: Takt aus Licht und Dunkel. Gemeinsam für Kartentisch und Hafenkino.

/** Angaben wie in der Seekarte (OpenSeaMap): Art (F, Fl, Oc, Iso, Q …), Gruppe, Wiederkehr in s */
export interface Kennung { char?: string; group?: string | number; period?: number }

/** Licht/Dunkel-Folge (Sekunden, beginnt mit Licht) für eine Wiederkehr; leer = Festfeuer */
export function lightSequence(l: Kennung): number[] {
  const ch = (l.char ?? 'F').toUpperCase(), n = Math.max(1, parseInt(String(l.group ?? '1'), 10) || 1);
  const P = l.period ?? 0;
  const fill = (seq: number[], period: number) => {
    const used = seq.reduce((a, b) => a + b, 0);
    if (seq.length % 2 === 1) seq.push(0);
    seq[seq.length - 1] += Math.max(0.3, period - used);
    return seq;
  };
  if (ch === 'F') return [];
  if (ch.startsWith('Q+LFL') || ch.startsWith('VQ+LFL')) {
    const on = ch.startsWith('VQ') ? 0.2 : 0.4, off = ch.startsWith('VQ') ? 0.3 : 0.6, seq: number[] = [];
    for (let i = 0; i < n; i++) seq.push(on, off);
    seq.push(2);
    return fill(seq, P || 15);
  }
  if (ch === 'Q' || ch === 'VQ') {
    const on = ch === 'VQ' ? 0.2 : 0.4, off = ch === 'VQ' ? 0.3 : 0.6;
    if (!l.group) return [on, off];   // ununterbrochen
    const seq: number[] = []; for (let i = 0; i < n; i++) seq.push(on, off);
    return fill(seq, P || (ch === 'VQ' ? 5 : 10));
  }
  if (ch === 'ISO') { const h = (P || 4) / 2; return [h, h]; }
  if (ch === 'LFL') return fill([2], P || 10);
  if (ch === 'FL') {
    const per = P || (n > 1 ? 4 + 1.5 * n : 5), fl = per <= 2 ? 0.3 : 0.5, gap = Math.min(1, (per - n * fl) / (n + 2));
    const seq: number[] = []; for (let i = 0; i < n; i++) { seq.push(fl); if (i < n - 1) seq.push(gap); }
    return fill(seq, per);
  }
  if (ch === 'OC') {
    // Dunkelpausen kürzer als das Licht: erst Licht, dann n Pausen mit kurzem Licht dazwischen
    const per = P || 5, ec = Math.min(1, per / (2 * n + 2)), seq = [Math.max(ec, per - (2 * n - 1) * ec)];
    for (let i = 0; i < n; i++) { seq.push(ec); if (i < n - 1) seq.push(ec); }
    return seq;
  }
  if (ch.startsWith('MO')) {
    const letter = (String(l.group ?? 'A').match(/[A-Z]/i)?.[0] ?? 'A').toUpperCase();
    const MORSE: Record<string, string> = { A: '.-', U: '..-', D: '-..', K: '-.-', N: '-.', R: '.-.', T: '-', O: '---' };
    const seq: number[] = [];
    for (const c of MORSE[letter] ?? '.-') seq.push(c === '.' ? 0.5 : 1.5, 0.5);
    seq.pop();
    return fill(seq, P || 8);
  }
  return fill([0.5], P || 5);
}

/** Ist das Feuer zur Zeit t (s) an? Die Folge beginnt mit Licht. */
export function leuchtet(seq: number[], t: number): boolean {
  if (!seq.length) return true;
  let r = t % seq.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seq.length; i++) { if (r < seq[i]) return i % 2 === 0; r -= seq[i]; }
  return false;
}
