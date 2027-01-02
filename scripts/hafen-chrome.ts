// Gemeinsames für hafen-bilder.ts und hafen-tempo.ts: App bauen und ausliefern, Chrome mit Grafikkarte, Hafen öffnen

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import { build, preview } from 'vite';
import { starteChrome } from './chrome';
import { PLANS } from '../src/hafen/plans';
import { BOATS, SCHAERENKREUZER } from '../src/model/boats';

/** Häfen hinter einem Schalter: mit `probe` in der Adresse, sonst öffnet der Übungshafen */
/** Schalter für Hafen und Boot als Probe in der Adresse */
export const probe = (hafen: string, boot?: string) => {
  const s = [...new Set([PLANS.find((p) => p.id === hafen)?.schalter, boot ? [...BOATS, SCHAERENKREUZER].find((b) => b.id === boot)?.schalter : undefined].filter(Boolean))];
  return s.length ? `&probe=${s.join(',')}` : '';
};

/** Fertigen Bau statt Vite-Entwicklungsserver: Nur so stimmen Ladezeit und Bildzeit */
export async function baue(root: string): Promise<{ url: string; ende(): Promise<void> }> {
  const outDir = mkdtempSync(join(tmpdir(), 'segelplan-hafen-')), configFile = join(root, 'vite.config.ts');
  await build({ root, configFile, logLevel: 'error', build: { outDir, emptyOutDir: true } });
  const s = await preview({ root, configFile, logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1', open: false } });
  return { url: s.resolvedUrls!.local[0], ende: async () => { await s.close(); rmSync(outDir, { recursive: true, force: true }); } };
}

/** `frei`: ohne Bildwiederholrate, um die reine Rechenzeit je Bild zu messen */
export function chrome(frei = false): Promise<Browser> {
  const pfad = process.env.CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(existsSync);
  if (!pfad) { console.error('Kein Chrome gefunden – CHROME_PATH setzen.'); process.exit(1); }
  return starteChrome({ executablePath: pfad, headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), ...(frei ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
}

export async function oeffne(b: Browser, url: string, hafen: string, stufe = 'hoch'): Promise<Page> {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.error('Fehler in der Seite:', String(e)));
  await p.evaluateOnNewDocument(`globalThis.__name = (f) => f; localStorage.setItem("hafen.qualitaet", "${stufe}")`);
  await p.goto(`${url}hafenkino/?boot=hr352&hafen=${hafen}${probe(hafen)}`, { waitUntil: 'load' });
  await p.waitForFunction(() => !document.getElementById('laden') && (window as any).__hafen, { timeout: 40_000 });
  return p;
}
