// Willkommensfenster des Kartentischs: knapp der Einstieg – Demo für Neue, Boot und Revier, Planer, Simulator,
// Trainer und Hilfe. Die übrige Segelschule steht abgesetzt darunter. Erscheint beim Öffnen, bis man es abwählt;
// ein Klick auf den Titel holt es zurück.

import { el } from '../ui/controls';
import { REVIERE, revier } from './reviere';
import { LINKS } from '../ui/links';

const KEY = 'karte.willkommen';

/** Teile der Demo: beide nacheinander oder einzeln */
export type DemoTeil = 'alle' | 'karte' | 'szenario';

export interface WillkommenHost {
  demo(teil: DemoTeil): void;
  /** Revier wechseln (lädt die Seite neu) */
  revier(id: string): void;
  boot(): void;
  planer(): void;
  simulator(): void;
  trainer(): void;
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
    const revSel = el('select', { class: 'welcome-revier', title: 'Revier (Seekarte) wählen – lädt die Seite mit der anderen Karte neu' },
      ...REVIERE.map((r) => el('option', { value: r.id }, `🗺️ ${r.name}`)));
    revSel.value = revier.id;
    revSel.addEventListener('change', () => h.revier(revSel.value));
    this.root = el('div', { class: 'panel welcome', hidden: '', role: 'dialog', 'aria-label': 'Willkommen am Kartentisch' },
      el('div', { class: 'm-title' }, el('span', {}, '🧭 Willkommen am Kartentisch'), close),
      el('p', {}, 'Navigation wie an Bord: Seekarte, Kursdreieck, Zirkel und Bleistift.'),
      el('div', { class: 'welcome-demo' },
        go('▶ Demo ansehen', 'chip primary welcome-demo-btn', () => h.demo('alle'), `Neu hier? Die Demo spielt sich selbst vor – in diesem Revier (${revier.name})`),
        el('span', { class: 'welcome-teile' }, 'oder einzeln: ',
          go('Teil 1: Karte & Aufgaben', 'linkish', () => h.demo('karte')), ' · ',
          go('Teil 2: Szenario', 'linkish', () => h.demo('szenario')))),
      el('div', { class: 'welcome-actions' },
        go('⛵ Boot wählen', 'chip', () => h.boot(), 'Boot für den Simulator: Tiefgang und Fahrt'),
        el('label', { class: 'welcome-revier-l' }, revSel),
        go('🧭 Planer starten', 'chip', () => h.planer(), 'Szenario: du planst als Navigator, der Steuermann fährt deinen Plan'),
        go('⛵ Simulator starten', 'chip', () => h.simulator(), 'Törn: frei fahren mit Logbuch, Ausguck und Rundumblick'),
        go('💡 Trainer', 'chip', () => h.trainer(), 'Feuer bei Nacht und Tonnen erkennen – kurz zwischendurch'),
        el('a', { class: 'chip', href: `${LINKS.hilfe}#karte`, target: '_blank', rel: 'noopener' }, '❓ Hilfe')),
      el('label', { class: 'welcome-never' }, never, ' Beim Öffnen nicht mehr zeigen – ein Klick auf „Kartentisch“ oben links holt dieses Fenster zurück.'),
      el('p', { class: 'welcome-note' }, 'Übungskarte aus OpenStreetMap/OpenSeaMap und Tiefendaten – nicht zur Navigation.'),
      el('nav', { class: 'welcome-schule', 'aria-label': 'Segelschule' }, 'Segelschule: ',
        el('a', { href: LINKS.segelschule }, '🎓 Startseite'), ' · ', el('a', { href: LINKS.segelplan }, '⛵ Segelplan'), ' · ', el('a', { href: LINKS.hafen }, '⚓ Hafenkino')));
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
