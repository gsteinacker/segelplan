// Angaben für Suchmaschinen und geteilte Links (ADR 0036), eingesetzt beim Bauen und auf dem Entwicklungsserver:
// Titel, Beschreibung, kanonische Adresse und Vorschaubild je Seite aus einer Tabelle, dazu die Hafenliste und die Sitemap.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { NEUES, type Neuerung } from '../src/segelschule/neues';

const WURZEL = resolve(import.meta.dirname, '..');
export const DOMAIN = 'https://auguste-von-orust.de';
/** Titel höchstens etwa 60, Beschreibung höchstens etwa 160 Zeichen: Mehr zeigen Suchmaschinen meist nicht (Faustregel) */
export const SEITEN: Record<string, { titel: string; text: string; bild: string; app?: string }> = {
  'segelschule/': {
    titel: 'Segelschule Auguste – kostenlos segeln üben im Browser',
    text: 'Segeln üben im Browser: Segel trimmen im Windkanal, An- und Ablegen im Hafenkino, Navigation am Kartentisch. Kostenlos und ohne Anmeldung.', bild: 'hafenkino',
  },
  'segelplan/': {
    titel: 'Segelplan – Segeltrimm üben im virtuellen Windkanal',
    text: 'Segel trimmen lernen im Browser: Schoten, Traveller und Holepunkt verstellen und sehen, was Strömung, Fahrt und Krängung daraus machen. Kostenlos.', bild: 'segelplan', app: 'Segelplan',
  },
  'hafenkino/': {
    titel: 'Hafenkino – An- und Ablegen üben, Hafenmanöver-Simulator',
    text: 'Hafenmanöver üben im Browser: An- und Ablegen mit Wind, Strom und Radeffekt in echten Häfen von der Dänischen Südsee bis zur Adria. Kostenlos.', bild: 'hafenkino', app: 'Hafenkino',
  },
  'hafenkino/haefen/': {
    titel: 'Häfen im Hafenkino – Dänemark, Nordsee, Holland, Adria',
    text: 'Alle nachgebauten Häfen und Ankerbuchten des Hafenmanöver-Simulators: Dänische Südsee, Smålandsfahrwasser, Nordsee, IJsselmeer, Zeeland und Adria.', bild: 'hafenkino',
  },
  'kartentisch/': {
    titel: 'Kartentisch – Navigation und Kartenarbeit online üben',
    text: 'Navigation üben wie an Bord: Kursdreieck und Zirkel auf der Seekarte, Kurse beschicken, Strom vorhalten, peilen, Tonnen und Feuer lernen. Kostenlos.', bild: 'kartentisch', app: 'Kartentisch',
  },
  'segelschule/hilfe/': {
    titel: 'Hilfe und Tastatur – Hafenkino, Segelplan, Kartentisch',
    text: 'Hilfe zur Segelschule Auguste: Tasten, Bedienung und Quellen, je eine Seite für Hafenkino, Segelplan und Kartentisch.', bild: 'segelplan',
  },
  'hafenkino/hilfe/': {
    titel: 'Hafenkino: Hilfe, Tasten und Hafenmanöver erklärt',
    text: 'Hilfe zum Hafenkino: Tasten, Leinen und Crew, dazu Manöver kurz erklärt – Eindampfen, Kräftedreieck, Muring, Ankern, Schleuse, Einlaufen bei Nacht.', bild: 'hafenkino',
  },
  'segelplan/hilfe/': {
    titel: 'Segelplan: Hilfe, Tasten und Aufgaben',
    text: 'Hilfe zum Segelplan: Tasten für Schoten, Holepunkt, Kicker und Achterstag, Ansichten und wie die Trimm-Aufgaben bewertet werden.', bild: 'segelplan',
  },
  'kartentisch/hilfe/': {
    titel: 'Kartentisch: Hilfe, Tasten und Quellen der Karten',
    text: 'Hilfe zum Kartentisch: Kursdreieck, Zirkel, Bücher, Törn und Szenarien bedienen, dazu die Quellen der Karten- und Tiefendaten.', bild: 'kartentisch',
  },
};
const BILDER = ['segelplan', 'hafenkino', 'kartentisch'];

type Hafen = { id: string; name: string; box: string; kai: string; hinweis: string; anker: boolean; schleuse: boolean; tide: boolean };
type Revier = { id: string; name: string; haefen: Hafen[] };
let reviere: Revier[] | undefined;
const liste = () => (reviere ??= JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'scripts/haefenliste.ts'], { cwd: WURZEL, encoding: 'utf8' })) as Revier[]);

const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function kopf(pfad: string): string {
  const s = SEITEN[pfad], url = `${DOMAIN}/${pfad}`, bild = `${DOMAIN}/segelschule/vorschau/${s.bild}.webp`;
  const daten = pfad === 'segelschule/'
    ? { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Segelschule Auguste', url, inLanguage: 'de', description: s.text }
    : s.app && { '@context': 'https://schema.org', '@type': 'WebApplication', name: s.app, url, image: bild, description: s.text, inLanguage: 'de', applicationCategory: 'EducationalApplication', operatingSystem: 'Browser', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } };
  return [
    `<title>${html(s.titel)}</title>`,
    `<meta name="description" content="${html(s.text)}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />', '<meta property="og:locale" content="de_DE" />', '<meta property="og:site_name" content="Segelschule Auguste" />',
    `<meta property="og:title" content="${html(s.titel)}" />`, `<meta property="og:description" content="${html(s.text)}" />`,
    `<meta property="og:url" content="${url}" />`, `<meta property="og:image" content="${bild}" />`,
    '<meta property="og:image:width" content="800" />', '<meta property="og:image:height" content="500" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    ...(daten ? [`<script type="application/ld+json">${JSON.stringify(daten).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n  ');
}

function haefen(): string {
  const r = liste(), satz = (h: Hafen) => {
    const plaetze = [h.box, h.kai].filter(Boolean).join(' oder ');
    return [h.anker ? 'Ankerbucht: Ankern üben, mit schwojenden Nachbarn.' : plaetze && `Liegeplatz ${plaetze}.`, h.schleuse && 'Mit Schleuse.', h.tide && 'Mit Tide.', h.hinweis].filter(Boolean).join(' ');
  };
  return `<nav aria-label="Reviere">${r.map((v) => `<a href="#${v.id}">${html(v.name)}</a>`).join(' ')}</nav>\n`
    + r.map((v) => `    <section id="${v.id}">\n      <h2>${html(v.name)}</h2>\n      <ul>\n${v.haefen.map((h) => `        <li><h3><a href="/hafenkino/?hafen=${h.id}">${html(h.name)}</a></h3><p>${html(satz(h))}</p></li>`).join('\n')}\n      </ul>\n    </section>`).join('\n');
}

/** Tag als Text; prüft zugleich die Schreibweise */
function tag(datum: string): string {
  const d = new Date(`${datum}T12:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(datum) || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== datum) throw new Error(`neues.ts: Datum „${datum}“ ist kein Tag (JJJJ-MM-TT)`);
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** So viele Einträge stehen unter den drei vorderen offen, ältere hinter „Mehr“ */
export const OFFEN = 10;
/** „Was ist neu?“ auf der Startseite (ADR 0039). Fehler in der Liste brechen den Build ab. */
export function neues(liste: Neuerung[] = NEUES): string {
  liste.forEach((n, i) => {
    if (i && n.datum > liste[i - 1].datum) throw new Error(`neues.ts: „${n.titel}“ steht unter einem älteren Eintrag – Neueste zuerst`);
    if (n.bild && !existsSync(resolve(WURZEL, `segelschule/bilder/neues/${n.bild.name}.webp`))) throw new Error(`neues.ts: Bild zu „${n.titel}“ fehlt – npm run screenshots -- neues/${n.bild.name}`);
  });
  const eintrag = (n: Neuerung) => `<li${n.bild ? ' class="mit-bild"' : ''}>`
    + (n.bild ? `<img src="./bilder/neues/${n.bild.name}.webp" alt="${html(n.bild.alt)}" width="960" height="600" loading="lazy" />` : '')
    + `<div><span class="app">${html(n.app)}</span><h4>${html(n.titel)}</h4><p>${html(n.text)}</p>${n.link ? `<a href="${html(n.link.href)}">${html(n.link.text)} →</a>` : ''}</div></li>`;
  const vorn = liste.filter((n) => n.vorn).slice(0, 3), rest = liste.filter((n) => !vorn.includes(n)), mehr = rest.slice(OFFEN);
  const nachTagen = (l: Neuerung[]) => [...new Set(l.map((n) => n.datum))].map((t) => `      <h3><time datetime="${t}">${tag(t)}</time></h3>\n      <ul>\n${l.filter((n) => n.datum === t).map((n) => `        ${eintrag(n)}`).join('\n')}\n      </ul>`).join('\n');
  if (vorn.length < 3 || vorn.some((n) => !n.bild)) throw new Error('neues.ts: drei Einträge mit Bild brauchen „vorn: true“');
  return `<section class="neu-vorn" id="neues" aria-label="Was ist neu?">
      <h2>✨ Was ist neu?</h2>
      <ul>
${vorn.map((n) => `        ${eintrag(n)}`).join('\n')}
      </ul>
      <p class="spende-zeile"><span>☕ Gefällt dir, was hier entsteht?</span> <a href="https://www.paypal.com/donate/?hosted_button_id=ZD9Z2XABKEBJ4" target="_blank" rel="noopener" data-spende="neues">Mit PayPal unterstützen</a></p>
    </section>
    <section class="neues" id="neues-liste" aria-label="Weitere Neuerungen">
${nachTagen(rest.slice(0, OFFEN))}
${mehr.length ? `      <details id="neues-alle">
      <summary><h2>Mehr</h2><span class="zuletzt">${mehr.length} ältere Neuerungen</span></summary>
${nachTagen(mehr)}
      </details>
` : ''}      <p class="quelle">Bilder aus der App. Kartendaten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a> (ODbL), Häuser in den Niederlanden © <a href="https://3dbag.nl/">3DBAG by tudelft3d and 3DGI</a> (CC BY 4.0, vereinfacht). Nicht zur Navigation.</p>
    </section>`;
}

export function seo(): Plugin {
  return {
    name: 'seo',
    transformIndexHtml: {
      order: 'pre',
      handler(text, ctx) {
        const pfad = ctx.path.replace(/^\//, '').replace(/index\.html$/, '');
        if (!SEITEN[pfad]) return text;
        if (!text.includes('<!-- SEO -->')) throw new Error(`${pfad}index.html: Platzhalter <!-- SEO --> fehlt`);
        const n = () => String(liste().reduce((s, r) => s + r.haefen.length, 0));
        return text.replace('<!-- SEO -->', () => kopf(pfad)).replace('<!-- HAEFEN -->', () => haefen()).replace('<!-- ANZAHL -->', n).replace('<!-- NEUES -->', () => neues());
      },
    },
    generateBundle() {
      for (const b of BILDER) this.emitFile({ type: 'asset', fileName: `segelschule/vorschau/${b}.webp`, source: readFileSync(resolve(WURZEL, `segelschule/bilder/${b}.webp`)) });
      const urls = Object.keys(SEITEN).map((p) => `  <url><loc>${DOMAIN}/${p}</loc></url>`).join('\n');
      this.emitFile({ type: 'asset', fileName: 'segelschule/sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
    },
  };
}
