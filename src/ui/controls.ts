export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}

export interface SliderOpts {
  label: string;
  min: number; max: number; step: number; value: number;
  fmt?: (v: number) => string;
  hint?: string;
  onInput: (v: number) => void;
}

export interface Slider { root: HTMLElement; set: (v: number) => void; input: HTMLInputElement }

export function slider(o: SliderOpts): Slider {
  const fmt = o.fmt ?? ((v: number) => String(v));
  const input = el('input', { type: 'range', min: String(o.min), max: String(o.max), step: String(o.step), value: String(o.value) });
  const out = el('span', { class: 'val' }, fmt(o.value));
  const root = el('label', { class: 'slider' }, el('div', { class: 'row' }, el('span', { class: 'lbl' }, o.label), out), input);
  if (o.hint) root.title = o.hint;
  const paint = () => {
    const p = ((Number(input.value) - o.min) / (o.max - o.min)) * 100;
    input.style.setProperty('--p', `${p}%`);
  };
  input.addEventListener('input', () => {
    const v = Number(input.value);
    out.textContent = fmt(v);
    paint();
    o.onInput(v);
  });
  paint();
  return {
    root, input,
    set: (v: number) => { input.value = String(v); out.textContent = fmt(v); paint(); },
  };
}

export function select<T extends string>(label: string, options: [T, string][], value: T, onChange: (v: T) => void): { root: HTMLElement; set: (v: T) => void } {
  const s = el('select');
  for (const [v, l] of options) s.append(el('option', { value: v }, l));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value as T));
  const root = el('label', { class: 'select' }, el('span', { class: 'lbl' }, label), s);
  return { root, set: (v: T) => { s.value = v; } };
}

export function segmented<T extends string>(options: [T, string][], value: T, onChange: (v: T) => void, cls = ''): { root: HTMLElement; set: (v: T) => void } {
  const root = el('div', { class: 'seg ' + cls });
  const btns = options.map(([v, l]) => {
    const b = el('button', { type: 'button' }, l);
    b.dataset.v = v;
    b.addEventListener('click', () => { set(v); onChange(v); });
    root.append(b);
    return b;
  });
  const set = (v: T) => btns.forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  set(value);
  return { root, set };
}

export function toggle(label: string, value: boolean, onChange: (v: boolean) => void, title?: string): { root: HTMLElement; set: (v: boolean) => void } {
  const b = el('button', { type: 'button', class: 'chip' }, label);
  if (title) b.title = title;
  let v = value;
  const paint = () => b.classList.toggle('on', v);
  b.addEventListener('click', () => { v = !v; paint(); onChange(v); });
  paint();
  return { root: b, set: (nv: boolean) => { v = nv; paint(); } };
}

export function section(title: string, ...children: (Node | null)[]): HTMLElement {
  return el('section', { class: 'sect' }, el('h3', {}, title), ...children);
}

export function tabs(names: [string, string][], onChange: (id: string) => void, initial: string): { root: HTMLElement; set: (id: string) => void } {
  const root = el('div', { class: 'tabs' });
  const btns = names.map(([id, label]) => {
    const b = el('button', { type: 'button' }, label);
    b.dataset.id = id;
    b.addEventListener('click', () => { set(id); onChange(id); });
    root.append(b);
    return b;
  });
  const set = (id: string) => btns.forEach((b) => b.classList.toggle('on', b.dataset.id === id));
  set(initial);
  return { root, set };
}
