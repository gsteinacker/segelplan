// Browser-Tests auf mehrere Prozesse verteilen (ADR 0043). Jeder Prozess bekommt den nächsten Test, sobald er frei ist. Tests, die Zeit oder
// Bilder je Sekunde messen (`allein`), laufen danach einzeln, und ebenso noch einmal jeder, der nebenher gescheitert ist: Es zählt das Ergebnis
// ohne Nachbarn. Wer nebenher scheitert und allein besteht, wird genannt; kommt das öfter vor, gehört er nach E2E_ALLEIN (testplan.ts).

import { fork, type ChildProcess } from 'node:child_process';

interface Ergebnis { name: string; fails: number; checks: number; sek: number }

/** `melde` bekommt am Ende jedes gültige Ergebnis (scripts/testlauf.ts) */
export async function nebeneinander(datei: string, namen: string[], allein: readonly string[], plaetze: number, extra: string[], melde?: (e: { test: string; ok: boolean; sek: number }[]) => void): Promise<boolean> {
  const t0 = Date.now(), fertig = new Map<string, Ergebnis>(), nochmal: string[] = [], kinder = new Set<ChildProcess>();
  process.on('exit', () => kinder.forEach((k) => k.kill()));
  const zeige = (r: Ergebnis, text: string, zusatz = '') => console.log(`${r.name}\n${text}── ${r.name}: ${r.fails ? 'FEHLGESCHLAGEN' : 'bestanden'} (${r.sek.toFixed(1)} s)${zusatz}\n`);

  /** ein Browser arbeitet die Schlange ab; stirbt er mitten in einem Test, gilt der als gescheitert und ein neuer übernimmt */
  const platz = (nr: number, schlange: string[], letzter: boolean) => new Promise<void>((ende) => {
    if (!schlange.length) return ende();
    let text = '', jetzt: string | undefined;
    const k = fork(datei, [`--platz=${nr}`, ...extra], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    kinder.add(k);
    const sammle = (d: Buffer) => { text += d; };
    k.stdout!.on('data', sammle); k.stderr!.on('data', sammle);
    const werte = (r: Ergebnis) => {
      if (r.fails && !letzter) { nochmal.push(r.name); zeige(r, text, ' – gleich noch einmal allein'); } else { fertig.set(r.name, r); zeige(r, text); }
      text = '';
    };
    const naechster = () => { jetzt = schlange.shift(); k.send(jetzt ?? 'ende'); };
    // Die Ausgabe kommt über einen anderen Weg als die Meldung: kurz warten, bis sie da ist
    k.on('message', (m: Ergebnis | 'bereit') => { if (m === 'bereit') return naechster(); jetzt = undefined; setTimeout(() => { werte(m); naechster(); }, 60); });
    k.on('exit', (code) => {
      kinder.delete(k);
      if (jetzt) werte({ name: jetzt, fails: 1, checks: 1, sek: 0 });
      else if (code) { console.log(`${text}Browser ${nr} endete mit ${code}.`); return ende(); } // kam gar nicht erst hoch: Der Rest bleibt für die anderen, sonst fehlt er am Ende
      if (schlange.length) void platz(nr, schlange, letzter).then(ende); else ende();
    });
  });

  const parallel = plaetze > 1 ? namen.filter((n) => !allein.includes(n)) : [], einzeln = namen.filter((n) => !parallel.includes(n));
  const wartend = [...parallel];
  await Promise.all(Array.from({ length: Math.min(plaetze, parallel.length) }, (_, i) => platz(i + 1, wartend, false)));
  if (nochmal.length) console.log(`Nebenher gescheitert, jetzt allein: ${nochmal.join(', ')}\n`);
  const zweifel = [...nochmal];
  await platz(0, [...nochmal, ...einzeln], true);

  const alle = [...fertig.values()], fehlt = namen.filter((n) => !fertig.has(n)), rot = alle.filter((r) => r.fails).map((r) => r.name);
  if (fehlt.length) console.log(`FEHLER: nicht gelaufen: ${fehlt.join(', ')}`);
  const nurNebenher = zweifel.filter((n) => !rot.includes(n) && !fehlt.includes(n));
  if (nurNebenher.length) console.log(`Nur nebenher gescheitert, allein bestanden: ${nurNebenher.join(', ')}`);
  if (rot.length) console.log(`Fehlgeschlagen: ${rot.join(', ')}`);
  const zahl = alle.reduce((a, r) => a + r.checks, 0), schlecht = alle.reduce((a, r) => a + r.fails, 0);
  console.log(`${zahl - schlecht}/${zahl} Prüfungen bestanden (${namen.length} Tests, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  melde?.(alle.map((r) => ({ test: r.name, ok: !r.fails, sek: r.sek })));
  return !rot.length && !fehlt.length;
}
