// Feedback aus allen Seiten: Knopf in der Kopfleiste, Eintrag im Menü ☰, Startseite und Hilfe öffnen denselben Dialog.
// Gesendet wird an ein Formular bei Form.taxi, das die Nachricht als E-Mail zustellt (ADR 0026) – ohne Skript oder
// Cookie des Anbieters, erst beim Klick auf „Senden“. Klappt das nicht, bleibt der Text stehen.

import { el } from './controls';
import { FEEDBACK_URL, LINKS } from './links';

const ARTEN = [
  ['fehler', '🐞 Fehler', 'Was hast du gemacht, was ist passiert, was hättest du erwartet?'],
  ['idee', '💡 Idee', 'Was fehlt dir, oder was ginge besser?'],
  ['unklar', '❓ Unverständlich', 'Was war unklar – eine Aufgabe, ein Begriff, die Bedienung?'],
  ['lob', '👍 Lob', 'Was gefällt dir?'],
] as const;
type Art = (typeof ARTEN)[number][0];

export interface FeedbackQuelle {
  app: string;
  /** was gerade offen ist (Boot, Lektion, Karte …); leere Werte fallen weg */
  angaben?: () => Record<string, string | null | undefined>;
  /** Simulation anhalten, solange der Dialog offen ist; der Rückgabewert lässt sie weiterlaufen */
  anhalten?: () => () => void;
}
let quelle: FeedbackQuelle = { app: 'Segelschule' };

/** Betreff und Text der Mail (ohne DOM) */
export function alsMail(art: Art, text: string, app: string, angaben: [string, string][]): { betreff: string; text: string } {
  const name = ARTEN.find(([id]) => id === art)![1].replace(/^\S+ /, '');
  const anhang = angaben.length ? `\n\n-- \nAngaben zur Seite\n${angaben.map(([k, v]) => `${k}: ${v}`).join('\n')}` : '';
  return { betreff: `Feedback ${app}: ${name}`, text: text.trim() + anhang };
}
/** an das Formular senden; wirft, wenn die Nachricht nicht sicher angekommen ist */
async function sende(m: { betreff: string; text: string }, email: string, falle: string) {
  const f = new FormData();
  f.set('Nachricht', m.text);
  if (email) f.set('email', email);       // Form.taxi nimmt das Feld als Antwortadresse
  f.set('_subject', m.betreff);
  f.set('_gotcha', falle);
  // FormData und Accept: einfache Anfrage ohne Vorabfrage (CORS); Fehler meldet Form.taxi auch mit Status 200
  const r = await fetch(FEEDBACK_URL, { method: 'POST', body: f, headers: { Accept: 'application/json' }, credentials: 'omit', signal: AbortSignal.timeout(15000) });
  if (!r.ok || (await r.json()).success !== true) throw new Error('nicht angenommen');
}

function sammle(): [string, string][] {
  const a: Record<string, string | null | undefined> = {
    Seite: location.pathname + location.search, ...quelle.angaben?.(),
    Fenster: `${innerWidth} × ${innerHeight}`, Browser: navigator.userAgent,
  };
  return Object.entries(a).filter((e): e is [string, string] => !!e[1]);
}

// Startseite und Hilfe laden style.css nicht – der Dialog bringt sein Aussehen selbst mit
const CSS = `
.fb { width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto; margin: auto; padding: 18px 20px; box-sizing: border-box; color: #e6f0fa; background: #0d2234;
  border: 1px solid rgba(140,190,240,.3); border-radius: 16px; box-shadow: 0 20px 60px rgba(0,0,0,.6); font: 15px/1.45 Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif; }
.fb::backdrop { background: rgba(4,12,22,.65); }
.fb h2 { margin: 0 0 12px; font-size: 20px; }
.fb fieldset { border: 0; margin: 0 0 12px; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.fb fieldset label { position: relative; padding: 7px 11px; border: 1px solid rgba(140,190,240,.3); border-radius: 10px; cursor: pointer; font-size: 14px; }
.fb fieldset input { position: absolute; opacity: 0; }
.fb fieldset label:has(:checked) { border-color: #33e1ff; background: rgba(51,225,255,.16); }
.fb fieldset label:has(:focus-visible) { outline: 2px solid #33e1ff; outline-offset: 2px; }
.fb textarea { min-height: 120px; resize: vertical; }
.fb textarea, .fb input[type=email] { display: block; width: 100%; box-sizing: border-box; margin: 6px 0 12px; padding: 10px; color: inherit; background: #08141f; border: 1px solid rgba(140,190,240,.3); border-radius: 10px; font: inherit; font-size: 16px; }
.fb .fb-mit { display: flex; gap: 8px; align-items: center; }
.fb details { margin: 4px 0 12px; color: #a3bace; font-size: 13px; overflow-wrap: anywhere; }
.fb summary { cursor: pointer; }
.fb p { margin: 0 0 12px; color: #a3bace; font-size: 13px; }
.fb p.fb-info { color: #ffd23f; } .fb p.fb-info:empty { display: none; }
.fb button:disabled { opacity: .6; cursor: default; }
.fb .fb-falle { position: absolute; left: -9999px; }
.fb a { color: #33e1ff; }
.fb .fb-knoepfe { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.fb button { font: inherit; font-size: 14px; color: inherit; background: rgba(255,255,255,.06); border: 1px solid rgba(140,190,240,.3); border-radius: 10px; padding: 8px 14px; cursor: pointer; }
.fb button.fb-los { color: #04131f; background: #33e1ff; border-color: transparent; font-weight: 600; }
`;

let dialog: { root: HTMLDialogElement; text: HTMLTextAreaElement; zeige: () => void } | null = null;
let weiter: (() => void) | undefined;

function baue() {
  document.head.append(el('style', {}, CSS));
  const text = el('textarea', { id: 'fb-text', maxlength: '4000' });
  const arten = el('fieldset', { 'aria-label': 'Art des Feedbacks' }, ...ARTEN.map(([id, name]) => {
    const i = el('input', { type: 'radio', name: 'fb-art', value: id });
    i.checked = id === 'fehler';
    return el('label', {}, i, name);
  }));
  const art = () => arten.querySelector<HTMLInputElement>('input:checked')!.value as Art;
  const hinweis = () => { text.placeholder = ARTEN.find(([id]) => id === art())![2]; };
  arten.addEventListener('change', hinweis);
  hinweis();
  const mit = el('input', { type: 'checkbox' });
  mit.checked = true;
  const liste = el('div');
  const info = el('p', { class: 'fb-info', role: 'status' });
  let angaben: [string, string][] = [];
  const mail = () => alsMail(art(), text.value, quelle.app, mit.checked ? angaben : []);
  const leer = () => {
    if (text.value.trim()) return false;
    info.textContent = 'Schreib bitte erst ein paar Worte.';
    text.focus();
    return true;
  };
  const email = el('input', { type: 'email', id: 'fb-email', autocomplete: 'email', maxlength: '200', placeholder: 'nur wenn du eine Antwort möchtest' });
  const falle = el('input', { type: 'text', class: 'fb-falle', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
  const los = el('button', { type: 'button', class: 'fb-los' }, 'Senden');
  los.addEventListener('click', async () => {
    if (leer()) return;
    if (!email.checkValidity()) { info.textContent = 'Die E-Mail-Adresse sieht nicht richtig aus. Du kannst das Feld auch leer lassen.'; email.focus(); return; }
    los.disabled = true; los.textContent = 'Wird gesendet …'; info.textContent = '';
    const gesendet = text.value;
    try {
      await sende(mail(), email.value.trim(), falle.value);
      // inzwischen weitergeschrieben: den neuen Text nicht löschen
      if (text.value === gesendet) text.value = '';
      info.textContent = '✓ Danke, deine Nachricht ist angekommen!';
    } catch {
      info.textContent = `Das Senden hat nicht geklappt. Dein Text ist noch da: Versuch es noch einmal oder schreib an ${LINKS.feedbackMail}.`;
    }
    los.disabled = false; los.textContent = 'Senden';
  });
  const zu = el('button', { type: 'button' }, 'Schließen');
  const root = el('dialog', { class: 'fb', 'aria-labelledby': 'fb-titel' },
    el('h2', { id: 'fb-titel' }, '💬 Feedback'), arten,
    el('label', { for: 'fb-text' }, 'Deine Nachricht'), text,
    el('label', { for: 'fb-email' }, 'Deine E-Mail-Adresse (freiwillig)'), email, falle,
    el('label', { class: 'fb-mit' }, mit, 'Angaben zur Seite anhängen (hilft bei Fehlern)'),
    el('details', {}, el('summary', {}, 'Was wird angehängt?'), liste),
    el('p', {}, 'Die Nachricht geht über den Dienst Form.taxi (Server in der EU) als E-Mail an uns. Er speichert dazu auch IP-Adresse und Browserkennung. Lieber direkt? ',
      el('a', { href: `mailto:${LINKS.feedbackMail}` }, LINKS.feedbackMail), '. ', el('a', { href: LINKS.datenschutz, target: '_blank', rel: 'noopener' }, 'Datenschutz')),
    info, el('div', { class: 'fb-knoepfe' }, zu, los));
  zu.addEventListener('click', () => root.close());
  root.addEventListener('close', () => { weiter?.(); weiter = undefined; });
  // Tasten im Dialog sind keine Tastenkürzel der App (Esc schließt trotzdem: das macht der Browser)
  root.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(root);
  // der Text bleibt beim Schließen stehen, falls man noch einmal nachsehen will
  return { root, text, zeige: () => { angaben = sammle(); liste.replaceChildren(...angaben.map(([k, v]) => el('div', {}, `${k}: ${v}`))); info.textContent = ''; } };
}

export function oeffneFeedback() {
  dialog ??= baue();
  if (dialog.root.open) return;
  dialog.zeige();
  weiter = quelle.anhalten?.();
  dialog.root.showModal();
  dialog.text.focus();
}

/** Seite anmelden; liefert den Knopf für die Kopfleiste */
/** ohne eigenen Knopf: Feedback über das Menü ☰ */
export function feedbackAngaben(q: FeedbackQuelle) { quelle = q; }
export function feedbackKnopf(q: FeedbackQuelle): HTMLButtonElement {
  quelle = q;
  const b = el('button', { type: 'button', class: 'tb-toggle fb-knopf', title: 'Feedback geben: Fehler, Ideen, Unverständliches', 'aria-label': 'Feedback geben' }, '💬', el('span', { class: 'fb-lbl' }, ' Feedback'));
  b.addEventListener('click', oeffneFeedback);
  return b;
}

/** Startseite und Hilfe: Knöpfe mit data-feedback im HTML */
export function feedbackImHtml(app: string) {
  quelle = { app };
  for (const b of document.querySelectorAll('[data-feedback]')) b.addEventListener('click', oeffneFeedback);
}
