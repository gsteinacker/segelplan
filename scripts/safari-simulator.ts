// Die App in echtem Safari auf dem iPhone- oder iPad-Simulator aus Xcode: Startseite, Hafen, Menü und Hilfe ansehen, Bilder machen und melden,
// was seitlich herausragt oder abgeschnitten ist. Nur auf dem Mac mit Xcode. Tempo, Wärme und Speichergrenzen zeigt nur ein echtes Gerät.
//
// Aufruf: npx tsx scripts/safari-simulator.ts [--geraet="iPhone 17e"] [--probe=startbild] [--aus=<Ordner>]
// Mit --tempo=<hafen,hafen>: statt der Bilder Tag, Abend und Nacht in drei Grafikstufen messen (E16).
// Ohne `safaridriver`: Der findet die Simulatoren von Xcode 27 nicht („no session hosts“, 2026-12-28). Stattdessen liefert ein kleiner Server die App mit einem
// Botenskript aus, das sich Aufgaben abholt und Ergebnisse zurückschickt; Bilder macht `simctl`.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baue } from './hafen-chrome';

const wert = (n: string, sonst: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? sonst;
const geraet = wert('geraet', 'iPhone 17e'), probe = wert('probe', ''), tempo = wert('tempo', ''), aus = wert('aus', '') || mkdtempSync(join(tmpdir(), 'segelplan-safari-'));
const warte = (ms: number) => new Promise((r) => setTimeout(r, ms)), simctl = (...a: string[]) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8' });

type Sim = { name: string; udid: string; state: string };
const sim = Object.values((JSON.parse(simctl('list', 'devices', 'available', '--json')) as { devices: Record<string, Sim[]> }).devices).flat().find((d) => d.name === geraet);
if (!sim) { console.error(`Kein Simulator „${geraet}“. Vorhandene: xcrun simctl list devices available`); process.exit(1); }

/** Bote in der Seite: holt Aufgaben (langes Warten), führt sie aus, meldet Ergebnis und Fehler */
const BOTE = `<script>window.__fehler=[];addEventListener('error',e=>__fehler.push('Fehler: '+(e.message||(e.target&&e.target.src)||'?')),true);addEventListener('unhandledrejection',e=>__fehler.push('Fehler: '+e.reason));
(async()=>{const seite=Math.random().toString(36).slice(2);for(;;){try{const r=await fetch('/__aufgabe?seite='+seite);if(r.status!==200)continue;const a=await r.json();let w;try{w={wert:await new Function(a.js)()}}catch(e){w={fehler:String(e)}}await fetch('/__ergebnis',{method:'POST',body:JSON.stringify({nr:a.nr,...w})})}catch{await new Promise(r=>setTimeout(r,300))}}})()</script>`;
let wartend: ServerResponse | null = null, nr = 0, seite = '', aufgabe: { nr: number; js: string } | null = null;
const offen = new Map<number, (e: { wert?: any; fehler?: string }) => void>();
const gib = () => { if (wartend && aufgabe) { wartend.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(aufgabe)); wartend = null; aufgabe = null; } };
/** Skript in der gerade offenen Seite ausführen */
async function js(code: string): Promise<any> {
  const n = ++nr; aufgabe = { nr: n, js: code };
  const e = await new Promise<{ wert?: any; fehler?: string }>((ok, nein) => { const t = setTimeout(() => nein(new Error('Seite antwortet seit 60 s nicht')), 60_000); offen.set(n, (x) => { clearTimeout(t); ok(x); }); gib(); });
  if (e.fehler) throw new Error(e.fehler); return e.wert;
}

/** läuft in der Seite: sichtbare Bedienelemente, die aus dem Bild ragen oder deren Text nicht hineinpasst */
const MESSEN = `const b = innerWidth, m = [];
for (const e of document.querySelectorAll('button, a, select, label, h1, h2, h3, p, [role=dialog]')) {
  const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 4 || r.height < 4 || s.visibility === 'hidden' || s.opacity === '0' || r.bottom < 0 || r.top > innerHeight) continue;
  let rollt = false; for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth + 1) rollt = true;
  const t = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 50);
  if (!rollt && (r.left < -1 || r.right > b + 1)) m.push('ragt heraus: ' + e.tagName + ' „' + t + '“ ' + Math.round(r.left) + '…' + Math.round(r.right) + ' von ' + b);
  else if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && s.overflowX !== 'visible' && !/auto|scroll/.test(s.overflowX)) m.push('abgeschnitten: ' + e.tagName + ' „' + t + '“');
}
return { b, h: innerHeight, breit: document.documentElement.scrollWidth, m: [...new Set(m)], fehler: window.__fehler || [] };`;

/** läuft in der Seite: Tag, Abend, Nacht nacheinander. Der Simulator zeichnet mit der Grafik des Macs und höchstens 60 Bilder je Sekunde: Der Vergleich der Tageszeiten zählt, nicht die Zahl selbst */
const TEMPO = `return (async () => { const H = window.__hafen, r = H.stage.renderer, alt = r.render.bind(r), out = {}; let cpu = 0; r.render = (...a) => { const t = performance.now(); alt(...a); cpu += performance.now() - t; };
const bilder = async (n) => { const z = []; for (let v = performance.now(); z.length < n;) { await new Promise((f) => requestAnimationFrame(f)); const j = performance.now(); z.push(j - v); v = j; } return z.sort((a, b) => a - b); };
for (const zeit of ['tag', 'abend', 'nacht']) { H.stelleZeit(zeit); const w = await bilder(40); cpu = 0; const z = await bilder(180); out[zeit] = { mitte: z[90], p95: z[171], cpu: cpu / 180, wechsel: w[39] }; }
return { out, fehler: window.__fehler || [] }; })();`;

const frisch = sim.state !== 'Booted', app = await baue(process.cwd());
const server = createServer(async (q, a) => {
  const u = new URL(q.url!, 'http://x');
  if (u.pathname === '/__aufgabe') { wartend?.writeHead(204).end(); wartend = a; seite = u.searchParams.get('seite')!; const t = setTimeout(() => { if (wartend === a) { a.writeHead(204).end(); wartend = null; } }, 20_000); a.on('close', () => { clearTimeout(t); if (wartend === a) wartend = null; }); return gib(); }
  if (u.pathname === '/__ergebnis') { let t = ''; for await (const s of q) t += s; const e = JSON.parse(t); offen.get(e.nr)?.(e); offen.delete(e.nr); return void a.writeHead(204).end(); }
  const r = await fetch(app.url.replace(/\/$/, '') + q.url), art = r.headers.get('content-type') ?? '';
  a.writeHead(r.status, { 'content-type': art, 'cache-control': 'no-store' }).end(art.includes('html') ? (await r.text()).replace(/<head[^>]*>/, (h) => h + BOTE) : Buffer.from(await r.arrayBuffer()));
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const basis = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
try {
  if (frisch) simctl('boot', sim.udid);
  simctl('bootstatus', sim.udid, '-b');
  mkdirSync(aus, { recursive: true });
  let auffaellig = 0;
  const schau = async (name: string) => {
    await warte(1200); const r = await js(MESSEN);
    execFileSync('xcrun', ['simctl', 'io', sim.udid, 'screenshot', join(aus, `${name}.png`)], { stdio: 'ignore' });
    const alles = [...(r.breit > r.b + 1 ? [`Seite ${r.breit} statt ${r.b} breit`] : []), ...r.m, ...r.fehler]; auffaellig += alles.length;
    console.log(`${alles.length ? '✗' : '✓'} ${name} (${r.b} × ${r.h})${alles.map((x: string) => `\n    ${x}`).join('')}`);
  };
  const zu = async (pfad: string) => {
    const vorher = seite; if (seite) await js(`setTimeout(() => location.assign(${JSON.stringify(pfad)}), 50)`); else simctl('openurl', sim.udid, basis + pfad); // im selben Tab bleiben
    for (let i = 0; seite === vorher; i++) { if (i > 240) throw new Error(`${pfad} öffnet nicht`); await warte(250); }
    for (let i = 0; i < 120 && (await js(`return !!document.getElementById('laden') || document.readyState !== 'complete'`)); i++) await warte(500);
  };
  const tippe = (wahl: string) => js(`const e = [...document.querySelectorAll(${JSON.stringify(wahl)})].find((x) => x.offsetParent || x.getClientRects().length); if (!e) return false; e.click(); return true`);
  const q = probe ? `probe=${probe}` : '';
  if (tempo) for (const hafen of tempo.split(',')) for (const stufe of ['einfach', 'normal', 'hoch']) {
    if (seite) await js(`localStorage.setItem('hafen.qualitaet', '${stufe}')`); else { await zu('/hafenkino/hilfe/'); await js(`localStorage.setItem('hafen.qualitaet', '${stufe}')`); }
    await zu(`/hafenkino/?hafen=${hafen}&boot=hr352&zeit=tag`); await warte(2500);
    const e = await js(TEMPO); if (e.fehler.length) auffaellig += e.fehler.length;
    for (const [zeit, o] of Object.entries(e.out as Record<string, { mitte: number; p95: number; cpu: number; wechsel: number }>)) console.log(`${hafen} ${stufe} ${zeit}: Bildabstand ${o.mitte.toFixed(1)} ms, langsamste 5 % ab ${o.p95.toFixed(1)} ms, Rechenzeit je Bild ${o.cpu.toFixed(1)} ms, längstes Bild beim Umschalten ${o.wechsel.toFixed(0)} ms`);
    for (const f of e.fehler) console.log('    ' + f);
  }
  else {
  await zu('/segelschule/'); await schau('1-segelschule');
  await zu(`/hafenkino/?${q}`); await schau('2-hafenkino-start');
  await zu(`/hafenkino/?hafen=langballigau${q && `&${q}`}`); await schau('3-hafenkino-hafen');
  if (await tippe('#startleiste .los, #startdock .los, .sb-los')) await schau('4-hafenkino-fahrt');
  await zu('/hafenkino/hilfe/'); await schau('5-hafenkino-hilfe');
  await zu('/segelplan/'); await schau('6-segelplan');
  await zu('/kartentisch/'); await schau('7-kartentisch');
  }
  console.log(`${auffaellig ? `${auffaellig} Auffälligkeiten` : 'Nichts auffällig'}. Bilder: ${aus}`);
} finally {
  server.closeAllConnections(); server.close(); await app.ende();
  // Nur ausschalten, was dieses Skript eingeschaltet hat
  if (frisch) try { simctl('shutdown', sim.udid); } catch { /* schon aus */ }
}
process.exit(0);
