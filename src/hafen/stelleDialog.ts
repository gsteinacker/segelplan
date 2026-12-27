import { el } from '../ui/controls';
import type { Stelle } from './stelle';

// Dialog zu „Stelle merken“: Name, Link teilen, im Browser merken, gemerkte Stellen anfahren oder löschen.

interface Opts {
  jetzt(): Stelle; link(s: Stelle): string; liste(): Stelle[]; speichere(l: Stelle[]): boolean; name(s: string): string; hafenName(id: string): string;
  /** Spiel anhalten; der Rückgabewert lässt es weiterlaufen */
  anhalten(): () => void;
  gemerkt(): void; geteilt(): void;
}

/** Öffnet den Dialog; ohne `hier` (Lektion, Startleiste) nur die Liste */
export function stelleDialog(o: Opts): (hier: boolean) => void {
  let s: Stelle, weiter: (() => void) | undefined;
  const name = el('input', { type: 'text', maxlength: '40', id: 'stelle-name', placeholder: 'z. B. Vor der engen Box', autocomplete: 'off' });
  const info = el('p', { class: 'stelle-info', role: 'status' }), feld = el('input', { type: 'text', readonly: '', class: 'stelle-link', 'aria-label': 'Link zu dieser Stelle' });
  const teilen = el('button', { type: 'button', class: 'los' }, 'Link teilen'), merken = el('button', { type: 'button' }, 'Merken'), zu = el('button', { type: 'button' }, 'Schließen');
  const liste = el('ul', {}), listeKopf = el('h3', {}), titel = el('h2', {});
  const neu = el('div', {}, el('label', { for: 'stelle-name' }, 'Name (freiwillig)'), name, el('p', {}, 'Der Link enthält Hafen, Boot, Ort, Kurs, Fahrt, Wind und den Namen. Leinen und Crew gehören nicht dazu.'), feld, el('div', { class: 'stelle-knoepfe' }, merken, teilen));
  const root = el('dialog', { class: 'stelle-dialog', 'aria-label': 'Stelle merken' }, titel, neu, info, listeKopf, liste, el('div', { class: 'stelle-knoepfe' }, zu)) as HTMLDialogElement;
  const mitName = () => ({ ...s, name: o.name(name.value) });
  const frisch = () => { feld.value = o.link(mitName()); };
  function render() {
    const l = o.liste();
    listeKopf.textContent = l.length ? `Deine gemerkten Stellen (${l.length}), nur in diesem Browser` : 'Deine gemerkten Stellen';
    liste.replaceChildren(...(l.length ? l.map((q, i) => {
      const weg = el('button', { type: 'button', title: 'Löschen', 'aria-label': `${q.name || 'Stelle'} löschen` }, '✕');
      weg.addEventListener('click', () => { o.speichere(o.liste().filter((_, k) => k !== i)); render(); });
      return el('li', {}, el('a', { href: o.link(q) }, q.name || 'Ohne Namen', el('small', {}, o.hafenName(q.hafen))), weg);
    }) : [el('li', { class: 'leer' }, 'Noch keine. Du kannst dir mehrere merken, auch in verschiedenen Häfen: unterwegs auf 📍 tippen, dann „Merken“.')]));
  }
  name.addEventListener('input', frisch);
  // Tasten im Dialog steuern sonst das Boot
  root.addEventListener('keydown', (e) => e.stopPropagation());
  merken.addEventListener('click', () => {
    const ok = o.speichere([{ ...mitName() }, ...o.liste()]);
    info.textContent = ok ? 'Gemerkt.' : 'Der Browser speichert nichts. Bewahr stattdessen den Link auf.';
    if (ok) o.gemerkt(); render();
  });
  teilen.addEventListener('click', async () => {
    frisch();
    // Auf dem Handy das Teilen-Menü, sonst in die Zwischenablage
    if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: `Hafenkino: ${o.name(name.value) || o.hafenName(s.hafen)}`, url: feld.value }); o.geteilt(); } catch { /* abgebrochen */ }
      return;
    }
    try { await navigator.clipboard.writeText(feld.value); info.textContent = 'Link kopiert.'; o.geteilt(); } catch { feld.focus(); feld.select(); info.textContent = 'Kopieren ging nicht: Der Link ist markiert, kopier ihn von Hand.'; }
  });
  zu.addEventListener('click', () => root.close());
  root.addEventListener('close', () => { weiter?.(); weiter = undefined; });
  return (hier) => {
    if (!root.isConnected) document.body.append(root);
    if (root.open) return;
    weiter = o.anhalten();
    s = o.jetzt(); name.value = ''; info.textContent = ''; neu.hidden = !hier; titel.textContent = hier ? '📍 Stelle merken' : '📍 Gemerkte Stellen'; frisch(); render();
    root.showModal();
  };
}
