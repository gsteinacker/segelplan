// Hält „Was ist neu?“ aktuell (ADR 0039): Zu jedem Commit an den Apps muss entschieden sein, ob er in die Liste gehört.
// Läuft in `npm run pruefen`, im Git-Hook vor dem Push und in `npm run ausliefern`. Entschieden ist ein Commit, wenn
//   - er selbst oder ein späterer src/segelschule/neues.ts ändert (auch noch nicht committet), oder
//   - in seiner Nachricht eine Zeile mit „Neues: nein“ beginnt (Fehlerbehebung, Feinarbeit, Umbau), oder
//   - eine spätere Nachricht eine Zeile „Neues: durchgesehen“ hat (für schon gepushte Commits ohne Angabe).

import { execFileSync } from 'node:child_process';

const LISTE = 'src/segelschule/neues.ts';
/** was Nutzer der Apps sehen können; Tests, Doku und Werkzeuge zählen nicht */
const APPS = ['src', 'hafenkino', 'kartentisch', 'segelplan', ':(exclude)src/segelschule'];

/** Commits ohne Entscheidung, neueste zuerst („abc1234 Betreff“) */
export function offeneNeuerungen(cwd = process.cwd()): string[] {
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', cwd }).trim();
  if (git('status', '--porcelain', '--', LISTE)) return [];
  const bis = [git('log', '-1', '--format=%H', '--', LISTE), git('log', '-1', '--format=%H', '--extended-regexp', '--grep=^Neues: durchgesehen')].filter(Boolean);
  if (!bis.length) return [];
  return git('log', '--no-merges', '--format=%h %s', '--extended-regexp', '--invert-grep', '--grep=^Neues: nein', 'HEAD', ...bis.map((c) => `^${c}`), '--', ...APPS).split('\n').filter(Boolean);
}

/** Meldung ausgeben; true: alles entschieden */
export function pruefeNeues(): boolean {
  const offen = offeneNeuerungen();
  if (!offen.length) return true;
  console.log(`\n✗ „Was ist neu?“: ${offen.length} Commit(s) ohne Entscheidung\n${offen.map((c) => `    ${c}`).join('\n')}
  Größere Neuerung (Hafen, Boot, Funktion, Lektion, deutlich andere Optik): Eintrag oben in ${LISTE}, ggf. mit Bild.
  Sonst: Zeile „Neues: nein“ in die Commit-Nachricht (git commit --amend).
  Schon gepusht: git commit --allow-empty -m "Neuerungen geprüft" -m "Neues: durchgesehen"`);
  return false;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(pruefeNeues() ? 0 : 1);
