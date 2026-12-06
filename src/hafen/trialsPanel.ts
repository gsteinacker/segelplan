import type { BoatPreset, ManoeuvreTrim } from '../model/types';
import { buildManeuverParams } from '../physics/maneuver';
import { calibrate, runTrial, TRIALS, TRIM_MAX, TRIM_MIN, withTrim, type TrialId } from '../physics/trials';
import { el } from '../ui/controls';

// Probefahrt & Abgleich: Simulation gegen gemessene Werte vom echten Boot.
// Messwerte und Abgleich werden je Boot im Browser gespeichert (localStorage).

interface Stored { measured: Partial<Record<TrialId, number>>; driftWind?: number; trim?: ManoeuvreTrim }

const key = (id: string) => `hafen.probefahrt.${id}`;
export function loadStored(id: string): Stored {
  try { return JSON.parse(localStorage.getItem(key(id)) ?? '') as Stored; } catch { return { measured: {} }; }
}
function save(id: string, s: Stored) { localStorage.setItem(key(id), JSON.stringify(s)); }

const FACTOR_NAME: Record<keyof ManoeuvreTrim, string> = { power: 'Schub voraus', astern: 'Schub achteraus', rudder: 'Ruderwirkung', walk: 'Radeffekt', windage: 'Windangriff' };
const fmt = (v: number, d = 1) => (isFinite(v) ? v.toFixed(d).replace('.', ',') : '–');
const parse = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() && isFinite(v) ? v : undefined; };

/**
 * Baut das Fenster. getBoat liefert das Boot mit den Original-Bootsdaten (ohne gespeicherten Abgleich),
 * onTrim übernimmt einen neuen Abgleich (oder null = zurücksetzen).
 */
export function trialsPanel(getBoat: () => BoatPreset, onTrim: (t: ManoeuvreTrim | null) => void, toast: (msg: string, kind?: 'ok' | 'warn' | 'info') => void) {
  const root = el('section', { id: 'trials', class: 'panel' });
  root.hidden = true;
  const title = el('h2', {}, 'Probefahrt & Abgleich');
  const close = el('button', { type: 'button', class: 'ghost close' }, '✕');
  close.addEventListener('click', () => { root.hidden = true; });
  const intro = el('p', { class: 'hint' });
  const table = el('table');
  const factors = el('div', { class: 'factors' });
  const calBtn = el('button', { type: 'button', class: 'primary' }, 'Abgleichen');
  const resetBtn = el('button', { type: 'button', class: 'ghost' }, 'Abgleich zurücksetzen');
  const copyBtn = el('button', { type: 'button', class: 'ghost' }, 'Messwerte kopieren');
  root.append(el('div', { class: 'trials-head' }, title, close), intro, table, factors, el('div', { class: 'btnrow' }, calBtn, resetBtn, copyBtn));

  const inputs = new Map<TrialId, HTMLInputElement>();
  const simCells = new Map<TrialId, HTMLElement>();
  const driftWind = el('input', { type: 'text', inputmode: 'decimal', class: 'num small', placeholder: '15' }) as HTMLInputElement;

  function stored(): Stored { return loadStored(getBoat().id); }

  function measured(): Stored {
    const m: Partial<Record<TrialId, number>> = {};
    for (const d of TRIALS) { const v = parse(inputs.get(d.id)!.value); if (v != null) m[d.id] = v; }
    return { measured: m, driftWind: parse(driftWind.value), trim: stored().trim };
  }

  /** Messwerte normiert (Treibfahrt auf 15 kn Wind umgerechnet: Treibfahrt ∝ Wind) */
  function normalized(s: Stored): Partial<Record<TrialId, number>> {
    const m = { ...s.measured };
    if (m.drift != null && s.driftWind) m.drift = m.drift * (15 / s.driftWind);
    return m;
  }

  function render() {
    const b = getBoat();
    const s = stored();
    const trimmed = s.trim ? withTrim(b, s.trim) : b;
    const p = buildManeuverParams(trimmed);
    intro.textContent = `${b.name}: Fahr diese Manöver auf dem Wasser und trag die Werte ein. „Abgleichen“ passt die Modellfaktoren so an, dass die Simulation die Messungen trifft. Spalte „Simulation“ zeigt das Modell ${s.trim ? 'mit' : 'ohne'} Abgleich.`;
    table.replaceChildren(el('tr', {}, el('th', {}, 'Manöver'), el('th', {}, 'Simulation'), el('th', {}, 'gemessen'), el('th', {}, '')));
    for (const d of TRIALS) {
      const inp = el('input', { type: 'text', inputmode: 'decimal', class: 'num', placeholder: '–' }) as HTMLInputElement;
      const v = s.measured[d.id];
      if (v != null) inp.value = String(v).replace('.', ',');
      inputs.set(d.id, inp);
      const sim = el('td', { class: 'sim' }, `${fmt(runTrial(p, d.id))} ${d.unit}`);
      simCells.set(d.id, sim);
      const extra = d.id === 'drift' ? el('span', { class: 'extra' }, ' bei ', driftWind, ' kn Wind') : null;
      if (d.id === 'drift' && s.driftWind) driftWind.value = String(s.driftWind).replace('.', ',');
      const row = el('tr', {}, el('td', {}, el('b', {}, d.label), el('small', {}, d.how)), sim, el('td', {}, inp, ` ${d.unit}`, extra), el('td', {}));
      table.append(row);
    }
    const t = s.trim;
    factors.replaceChildren(el('h4', {}, 'Abgleichfaktoren'), ...(['power', 'astern', 'rudder', 'walk', 'windage'] as (keyof ManoeuvreTrim)[]).map((k) => {
      const f = t?.[k] ?? 1;
      const edge = f <= TRIM_MIN * 1.05 || f >= TRIM_MAX * 0.95;
      const row = el('div', { class: 'kv' + (edge ? ' edge' : '') }, el('span', {}, FACTOR_NAME[k]), el('b', {}, `${fmt(f, 2)}×${edge ? ' – am Rand: Modell passt hier nicht' : ''}`));
      return row;
    }));
  }

  calBtn.addEventListener('click', () => {
    const s = measured();
    if (!Object.keys(s.measured).length) { toast('Erst Messwerte eintragen', 'warn'); return; }
    calBtn.disabled = true; calBtn.textContent = 'rechnet …';
    setTimeout(() => {
      const trim = calibrate(getBoat(), normalized(s));
      save(getBoat().id, { ...s, trim });
      onTrim(trim);
      calBtn.disabled = false; calBtn.textContent = 'Abgleichen';
      render();
      toast('Abgleich übernommen ✓', 'ok');
    }, 30);
  });
  resetBtn.addEventListener('click', () => {
    const s = measured();
    save(getBoat().id, { ...s, trim: undefined });
    onTrim(null);
    render();
  });
  copyBtn.addEventListener('click', async () => {
    const s = measured();
    save(getBoat().id, s);
    const text = JSON.stringify({ boot: getBoat().id, gemessen: s.measured, treibwind: s.driftWind, abgleich: stored().trim ?? null }, null, 2);
    try { await navigator.clipboard.writeText(text); toast('Messwerte in die Zwischenablage kopiert', 'ok'); }
    catch { toast('Kopieren nicht möglich', 'warn'); }
  });
  root.addEventListener('change', () => save(getBoat().id, measured()));

  return { root, open: () => { render(); root.hidden = false; }, render };
}
