// Angaben für Suchmaschinen und geteilte Links (ADR 0036), eingesetzt beim Bauen und auf dem Entwicklungsserver:
// Titel, Beschreibung, kanonische Adresse und Vorschaubild je Seite aus einer Tabelle, dazu die Hafenliste und die Sitemap.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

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
    text: 'Tastenkürzel und Hilfe zu Hafenkino, Segelplan und Kartentisch, dazu die Quellen der Karten- und Tiefendaten der Segelschule Auguste.', bild: 'segelplan',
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
        return text.replace('<!-- SEO -->', () => kopf(pfad)).replace('<!-- HAEFEN -->', () => haefen()).replace('<!-- ANZAHL -->', n);
      },
    },
    generateBundle() {
      for (const b of BILDER) this.emitFile({ type: 'asset', fileName: `segelschule/vorschau/${b}.webp`, source: readFileSync(resolve(WURZEL, `segelschule/bilder/${b}.webp`)) });
      const urls = Object.keys(SEITEN).map((p) => `  <url><loc>${DOMAIN}/${p}</loc></url>`).join('\n');
      this.emitFile({ type: 'asset', fileName: 'segelschule/sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
    },
  };
}
