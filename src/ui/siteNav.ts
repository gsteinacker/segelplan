// Navigation der Auguste-Webseite in der Kopfleiste der Apps. Nur, wenn die Apps dort unter /segelplan/
// ausgeliefert werden (Build mit --base=/segelplan/); lokal und anderswo bleibt die Leiste wie sie ist.
// Ein Knopf links („Auguste von Orust ▾“, im kompakten Layout nur ☰) öffnet ein Menü mit den Seiten
// der Webseite und dem Wechsel zwischen Segelplan, Hafenkino und Kartentisch.

const SITE = [
  ['Startseite', '/'],
  ['Boot', '/auguste-von-orust/'],
  ['Basteln', '/basteln/'],
  ['Segeln', '/segeln/'],
  ['Crew', '/crew/'],
] as const;

export function onAugusteSite(): boolean {
  return import.meta.env.BASE_URL.startsWith('/segelplan');
}

/** Menüknopf mit Ausklappmenü, oder null außerhalb der Auguste-Webseite */
export function siteNav(current: 'segelplan' | 'hafen' | 'karte', boatId?: () => string): HTMLElement | null {
  if (!onAugusteSite()) return null;
  const base = import.meta.env.BASE_URL;
  const root = document.createElement('div');
  root.className = 'sitenav';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sitenav-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.title = 'Auguste von Orust – Menü';
  btn.innerHTML = '<span class="sitenav-name"><span>Auguste</span><span>von Orust</span></span><span class="sitenav-icon" aria-hidden="true">☰</span>';
  const menu = document.createElement('nav');
  menu.className = 'sitenav-menu';
  menu.hidden = true;
  const link = (label: string, href: string, cls = '') => {
    const a = document.createElement('a');
    a.href = href; a.textContent = label;
    if (cls) a.className = cls;
    menu.append(a);
    return a;
  };
  for (const [label, href] of SITE) link(label, href);
  menu.append(Object.assign(document.createElement('hr'), {}));
  const apps: [typeof current, string, string][] = [['segelplan', '⛵ Segelplan', base], ['hafen', '⚓ Hafenkino', `${base}hafen.html`], ['karte', '🧭 Kartentisch', `${base}karte.html`]];
  for (const [id, label, href] of apps) {
    const a = link(label, href, id === current ? 'current' : '');
    if (id === current) a.setAttribute('aria-current', 'page');
    // beim Wechsel das gewählte Boot mitnehmen
    else if (boatId) a.addEventListener('click', () => { a.href = `${href}?boot=${encodeURIComponent(boatId())}`; });
  }
  link('⌨ Tastatur', `${base}hilfe.html#${current}`);

  const set = (open: boolean) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); root.classList.toggle('open', open); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!root.classList.contains('open')); });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target as Node)) set(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  root.append(btn, menu);
  return root;
}
