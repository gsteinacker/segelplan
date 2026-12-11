// Willkommensfenster des Kartentischs: kurz erklären, was es hier gibt, und den Einstieg anbieten – Demo, Szenario,
// Aufgaben, Törn oder einfach die Karte. Erscheint beim Öffnen, bis man es abwählt; ein Klick auf den Titel holt es zurück.

import { el } from '../ui/controls';
import { KARTEN } from '../ui/siteNav';
import { revier } from './reviere';
import { LINKS } from '../ui/links';

const KEY = 'karte.willkommen';

export interface WillkommenHost {
  demo(): void;
  szenario(): void;
  aufgaben(): void;
  toern(): void;
  trainer(): void;
  /** Demo in diesem Revier möglich? Sonst führt der Knopf in die Dänische Südsee */
  demoHier: boolean;
}

export class Willkommen {
  readonly root: HTMLElement;
  constructor(h: WillkommenHost) {
    const go = (label: string, cls: string, f: () => void, title = '') => { const b = el('button', { type: 'button', class: cls, title }, label); b.addEventListener('click', () => { this.hide(); f(); }); return b; };
    const never = el('input', { type: 'checkbox' });
    never.checked = localStorage.getItem(KEY) === 'aus';
    never.addEventListener('change', () => localStorage.setItem(KEY, never.checked ? 'aus' : 'an'));
    const close = el('button', { type: 'button', class: 'm-close', title: 'Schließen (Esc)' }, '×');
    close.addEventListener('click', () => this.hide());
    const item = (icon: string, name: string, text: string) => el('li', {}, el('b', {}, `${icon} ${name}`), ' – ', text);
    this.root = el('div', { class: 'panel welcome', hidden: '', role: 'dialog', 'aria-label': 'Willkommen am Kartentisch' },
      el('div', { class: 'm-title' }, el('span', {}, '🧭 Willkommen am Kartentisch'), close),
      el('p', {}, 'Navigation wie an Bord: eine Seekarte auf dem Tisch, dazu Kursdreieck, Zirkel und Bleistift. Hier übst du Kurse beschicken, Strom vorhalten, peilen und koppeln – und planst ganze Törns.'),
      el('ul', { class: 'welcome-list' },
        item('🧭', 'Szenario', 'du bist Navigator: Route planen, Kurse beschicken, ETA rechnen. Der Steuermann fährt deinen Plan und meldet sich, wenn ihm etwas auffällt.'),
        item('📝', 'Aufgaben', 'einzelne Übungen von der Missweisung bis zum Stromdreieck, jede mit Prüfung und Lösung.'),
        item('⛵', 'Törn', 'frei fahren mit Logbuch, Ausguck und Rundumblick – bei Tag, Nacht oder Nebel.'),
        item('💡', 'Trainer', 'Kennungen der Feuer bei Nacht und Tonnen erkennen – kurz zwischendurch, auch auf dem Smartphone.'),
        item('📚', 'Bücherschapp', 'Leuchtfeuerverzeichnis, Karte 1, Ablenkungstabelle, Spickzettel.')),
      el('p', { class: 'welcome-karten' }, '🗺️ Karten: ', ...KARTEN.flatMap(([id, name], i) => [i ? ' · ' : '', id === revier.id ? el('b', {}, name) : el('a', { href: `${LINKS.karte}?karte=${id}` }, name)]),
        ' – auch oben über 🗺️ oder das Menü ☰.'),
      el('p', { class: 'welcome-apps' }, 'Auch hier: ', el('a', { href: LINKS.segelplan }, '⛵ Segelplan'), ' – Segel trimmen im Windkanal · ', el('a', { href: LINKS.hafen }, '⚓ Hafenkino'), ' – An- und Ablegen.'),
      el('div', { class: 'welcome-actions' },
        go('🗺️ Zur Karte', 'chip primary', () => {}),
        go('🧭 Szenario', 'chip', () => h.szenario()), go('📝 Aufgaben', 'chip', () => h.aufgaben()), go('⛵ Törn', 'chip', () => h.toern()),
        go('💡 Trainer', 'chip', () => h.trainer())),
      el('p', { class: 'welcome-demo' }, 'Neu hier? ',
        go('▶ Demo ansehen', 'linkish', () => h.demo(), h.demoHier ? 'Ein Beispielszenario spielt sich selbst vor' : 'Die Demo läuft in der Dänischen Südsee – die Seite lädt mit dieser Karte neu'),
        ' – in drei Minuten, wie ein Szenario abläuft.'),
      el('label', { class: 'welcome-never' }, never, ' Beim Öffnen nicht mehr zeigen – ein Klick auf „Kartentisch“ oben links holt dieses Fenster zurück.'),
      el('p', { class: 'welcome-note' }, 'Übungskarte aus OpenStreetMap/OpenSeaMap und Tiefendaten – nicht zur Navigation.'));
  }
  get isOpen() { return !this.root.hidden; }
  show() { this.root.hidden = false; }
  hide() { this.root.hidden = true; }
  /** beim Öffnen der Seite zeigen, wenn nicht abgewählt – je Sitzung nur einmal, nicht nach jedem Kartenwechsel */
  static wanted() {
    if (localStorage.getItem(KEY) === 'aus' || sessionStorage.getItem(`${KEY}.gezeigt`)) return false;
    sessionStorage.setItem(`${KEY}.gezeigt`, '1');
    return true;
  }
}
