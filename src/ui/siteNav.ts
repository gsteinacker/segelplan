// Menü links in der Kopfleiste aller Apps: Wechsel zwischen Segelplan, Hafenkino und Kartentisch, dazu die Karten
// des Kartentischs, die Hilfe, ganz oben die Startseite der Segelschule und die Auguste-Webseite. Auf der Auguste-Webseite (Build im Modus „auguste“)
// stehen oben auch die Seiten der Webseite, und der Knopf heißt „Auguste von Orust ☰“; sonst nur ☰.

import { oeffneFeedback } from './feedback';
import { LINKS, onAugusteSite } from './links';
import { zaehleKlick } from './zaehler';

const SITE = [
  ['Startseite', '/'],
  ['Boot', '/auguste-von-orust/'],
  ['Basteln', '/basteln/'],
  ['Segeln', '/segeln/'],
  ['Crew', '/crew/'],
] as const;

/** Karten des Kartentischs (wie REVIERE in karte/reviere.ts – der Selbsttest prüft, dass beides übereinstimmt).
 *  Hier als eigene Liste, damit Segelplan und Hafenkino nicht den Kartentisch laden. */
export const KARTEN = [
  ['suedsee', 'Dänische Südsee'],
  ['deutsche-bucht', 'Deutsche Bucht'],
  ['ostfriesland', 'Ostfriesisches Watt'],
  ['kanalinseln', 'Kanalinseln'],
] as const;

export { onAugusteSite };

/** Menüknopf mit Ausklappmenü */
export function siteNav(current: 'segelplan' | 'hafen' | 'karte', boatId?: () => string): HTMLElement {
  const site = onAugusteSite();
  const root = document.createElement('div');
  root.className = 'sitenav';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sitenav-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.title = site ? 'Auguste von Orust – Menü: Webseite, Apps und Karten' : 'Menü: Segelplan, Hafenkino, Kartentisch und Karten';
  btn.innerHTML = `${site ? '<span class="sitenav-name"><span>Auguste</span><span>von Orust</span></span>' : ''}<span class="sitenav-icon" aria-hidden="true">☰</span>`;
  const menu = document.createElement('nav');
  menu.className = 'sitenav-menu';
  menu.hidden = true;
  const link = (label: string, href: string, cls = '') => {
    const a = document.createElement('a');
    a.href = href; a.textContent = label;
    if (cls) a.className = cls;
    const u = new URL(href, location.href);
    zaehleKlick(a, 'menue', u.origin !== location.origin ? u.hostname : (u.pathname.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'startseite') + (u.searchParams.get('karte') ? `-${u.searchParams.get('karte')}` : ''));
    menu.append(a);
    return a;
  };
  if (site) {
    for (const [label, href] of SITE) link(label, href);
    menu.append(document.createElement('hr'));
  }
  link('🎓 Segelschule', LINKS.segelschule);
  // auf der Webseite steht sie schon oben als „Startseite“
  if (!site) link('⛵ Auguste von Orust', LINKS.auguste);
  menu.append(document.createElement('hr'));
  const apps: [typeof current, string, string][] = [['segelplan', '⛵ Segelplan', LINKS.segelplan], ['hafen', '⚓ Hafenkino', LINKS.hafen], ['karte', '🧭 Kartentisch', LINKS.karte]];
  for (const [id, label, href] of apps) {
    const a = link(label, href, id === current ? 'current' : '');
    if (id === current) a.setAttribute('aria-current', 'page');
    // beim Wechsel das gewählte Boot mitnehmen
    else if (boatId) a.addEventListener('click', () => { a.href = `${href}?boot=${encodeURIComponent(boatId())}`; });
  }
  // Karten des Kartentischs direkt
  const revier = current === 'karte' ? new URLSearchParams(location.search).get('karte') ?? localStorage.getItem('karte.revier') ?? KARTEN[0][0] : null;
  for (const [id, name] of KARTEN) {
    const a = link(`🗺️ ${name}`, `${LINKS.karte}?karte=${id}`, `sub${id === revier ? ' current' : ''}`);
    if (id === revier) a.setAttribute('aria-current', 'page');
  }
  menu.append(document.createElement('hr'));
  link('⌨ Tastatur und Hilfe', { segelplan: LINKS.hilfeSegelplan, hafen: LINKS.hilfeHafen, karte: LINKS.hilfeKarte }[current]);
  const fb = document.createElement('button');
  fb.type = 'button'; fb.textContent = '💬 Feedback geben';
  fb.addEventListener('click', () => { set(false); oeffneFeedback(); });
  menu.append(fb);
  // im neuen Tab, damit das laufende Manöver nicht verloren geht; nur ein Link, von PayPal lädt vor dem Klick nichts
  const spende = document.createElement('a');
  spende.href = LINKS.spende; spende.target = '_blank'; spende.rel = 'noopener'; spende.textContent = '☕ Unterstützen';
  spende.title = 'Die Segelschule ist kostenlos. Freiwillig unterstützen über PayPal (neuer Tab)'; spende.dataset.spende = '';
  spende.addEventListener('click', () => set(false));
  zaehleKlick(spende, `menue-${current}`, 'spende');
  menu.append(spende);
  link('Impressum', LINKS.impressum, 'small');
  link('Datenschutz', LINKS.datenschutz, 'small');

  const set = (open: boolean) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); root.classList.toggle('open', open); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!root.classList.contains('open')); });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target as Node)) set(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  root.append(btn, menu);
  return root;
}
