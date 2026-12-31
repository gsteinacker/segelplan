// Menü ganz rechts in der Kopfleiste aller Apps, nach Nähe sortiert: Segelschule und ihre Apps, dann Neues, Hilfe, Feedback und
// Unterstützung, unten die Auguste-Webseite und die Pflichtangaben. Die Karten des Kartentischs wählt man dort in der Kopfleiste.
// Auf der Auguste-Webseite (Build im Modus „auguste“) stehen statt des einen Verweises die Seiten der Webseite, und der Knopf
// heißt „Auguste von Orust ☰“; sonst nur ☰.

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

export { onAugusteSite };

/** Menüknopf mit Ausklappmenü */
export function siteNav(current: 'segelplan' | 'hafen' | 'karte', boatId?: () => string, /** Zeilen ganz oben im Menü */ einstellungen?: HTMLElement[]): HTMLElement {
  const site = onAugusteSite();
  const root = document.createElement('div');
  root.className = 'sitenav';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sitenav-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.title = site ? 'Auguste von Orust – Menü: Apps, Neues, Hilfe und Webseite' : 'Menü: Apps, Neues, Hilfe und Webseite';
  btn.innerHTML = `${site ? '<span class="sitenav-name"><span>Auguste</span><span>von Orust</span></span>' : ''}<span class="sitenav-icon" aria-hidden="true">☰</span>`;
  const menu = document.createElement('nav');
  menu.className = 'sitenav-menu';
  menu.hidden = true;
  const link = (label: string, href: string, cls = '') => {
    const a = document.createElement('a');
    a.href = href; a.textContent = label;
    if (cls) a.className = cls;
    const u = new URL(href, location.href);
    zaehleKlick(a, 'menue', u.origin !== location.origin ? u.hostname : (u.pathname.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'startseite') + u.hash.replace('#', '-'));
    menu.append(a);
    return a;
  };
  if (einstellungen) {
    const kopf = document.createElement('div'); kopf.className = 'einst-kopf'; kopf.textContent = 'Einstellungen';
    menu.append(kopf, ...einstellungen, document.createElement('hr'));
  }
  link('🎓 Segelschule', LINKS.segelschule);
  const apps: [typeof current, string, string][] = [['segelplan', '⛵ Segelplan', LINKS.segelplan], ['hafen', '⚓ Hafenkino', LINKS.hafen], ['karte', '🧭 Kartentisch', LINKS.karte]];
  for (const [id, label, href] of apps) {
    const a = link(label, href, id === current ? 'current' : '');
    if (id === current) a.setAttribute('aria-current', 'page');
    // beim Wechsel das gewählte Boot mitnehmen
    else if (boatId) a.addEventListener('click', () => { a.href = `${href}?boot=${encodeURIComponent(boatId())}`; });
  }
  menu.append(document.createElement('hr'));
  link('✨ Was ist neu?', LINKS.neues);
  link('⌨ Tastatur und Hilfe', { segelplan: LINKS.hilfeSegelplan, hafen: LINKS.hilfeHafen, karte: LINKS.hilfeKarte }[current]);
  const fb = document.createElement('button');
  fb.type = 'button'; fb.className = 'fb-menue'; fb.textContent = '💬 Feedback geben';
  fb.addEventListener('click', () => { set(false); oeffneFeedback(); });
  menu.append(fb);
  // im neuen Tab, damit das laufende Manöver nicht verloren geht; nur ein Link, von PayPal lädt vor dem Klick nichts
  const spende = document.createElement('a');
  spende.href = LINKS.spende; spende.target = '_blank'; spende.rel = 'noopener'; spende.textContent = '☕ Unterstützen';
  spende.title = 'Die Segelschule ist kostenlos. Freiwillig unterstützen über PayPal (neuer Tab)'; spende.dataset.spende = '';
  spende.addEventListener('click', () => set(false));
  zaehleKlick(spende, `menue-${current}`, 'spende');
  menu.append(spende);
  menu.append(document.createElement('hr'));
  if (site) for (const [label, href] of SITE) link(label, href);
  else link('⛵ Auguste von Orust', LINKS.auguste);
  menu.append(document.createElement('hr'));
  link('Impressum', LINKS.impressum, 'small');
  link('Datenschutz', LINKS.datenschutz, 'small');

  const set = (open: boolean) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); root.classList.toggle('open', open); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!root.classList.contains('open')); });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target as Node)) set(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  root.append(btn, menu);
  return root;
}
