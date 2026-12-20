import { spawn } from 'node:child_process';
import puppeteer, { type Browser, type LaunchOptions } from 'puppeteer-core';

/**
 * Chrome für Browser-Tests und Bilder starten. Endet das Skript normal, mit Strg-C oder mit einem Fehler, schließt Puppeteer
 * den Browser. Wird es hart beendet (kill -9, Zeitlimit), bliebe er unsichtbar übrig und rechnete tagelang weiter. Darum
 * wartet ein kleiner Wächter daneben: Ist das Skript weg, beendet er den Browser; ist der Browser weg, endet er selbst.
 */
export async function starteChrome(o: LaunchOptions): Promise<Browser> {
  const b = await puppeteer.launch(o);
  const pid = b.process()?.pid;
  if (pid && process.platform !== 'win32') {
    spawn('/bin/sh', ['-c', 'while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 2; done; kill "$2" 2>/dev/null', 'chrome-waechter', String(process.pid), String(pid)],
      { detached: true, stdio: 'ignore' }).unref();
  }
  return b;
}
