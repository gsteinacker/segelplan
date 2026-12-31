// Interne Schalterseite (/segelschule/schalter/): nicht verlinkt, ohne Gestaltung, nur zum Testen. Legt die Schalter dieses
// Geräts um (wie ?probe=) und springt an die Stelle, an der man sie sieht.
import { geraetStand, ladeSchalter, ladeWebseite, SCHALTER, setzeGeraet, type Schalter, type SchalterId } from '../ui/schalter';
import { ERFUNDEN, PLANS } from '../hafen/plans';
import { HARBOR_BOATS } from '../model/boats';

ladeSchalter();
const LISTE = SCHALTER as Record<SchalterId, Schalter>, ids = Object.keys(SCHALTER) as SchalterId[];
const tbody = document.querySelector('#schalter tbody')!;
const text = (v: boolean | undefined) => (v === undefined ? '–' : v ? 'an' : 'aus');

async function zeichne() {
  const geraet = geraetStand(), webseite = await ladeWebseite();
  tbody.replaceChildren(...ids.map((id) => {
    const s = LISTE[id], tr = document.createElement('tr');
    const wahl = document.createElement('select');
    for (const [w, t] of [['', 'nicht gesetzt'], ['an', 'an'], ['aus', 'aus']]) wahl.append(new Option(t, w, false, (geraet[id] === undefined ? '' : geraet[id] ? 'an' : 'aus') === w));
    wahl.addEventListener('change', () => { const neu = { ...geraetStand() }; if (wahl.value) neu[id] = wahl.value === 'an'; else delete neu[id]; setzeGeraet(neu); location.reload(); });
    const ziel = s.ziel ? Object.assign(document.createElement('a'), { href: s.ziel, textContent: s.ziel }) : document.createTextNode('');
    const zelle = (...k: (Node | string)[]) => { const td = document.createElement('td'); td.append(...k); return td; };
    const name = document.createElement('span'); name.append(Object.assign(document.createElement('b'), { textContent: id }), document.createElement('br'), s.name);
    tr.append(zelle(name), zelle(wahl), zelle(Object.assign(document.createElement('b'), { textContent: (geraet[id] ?? webseite[id] ?? s.an) ? 'an' : 'aus' })), zelle(text(webseite[id])), zelle(text(s.an)), zelle(s.seit), zelle(ziel));
    tr.dataset.schalter = id;
    return tr;
  }));
  if (!ids.length) tbody.append(Object.assign(document.createElement('tr'), { innerHTML: '<td colspan="7">Derzeit gibt es keinen Schalter.</td>' }));
}
document.getElementById('zurueck')!.addEventListener('click', () => { setzeGeraet({}); location.reload(); });

const form = document.querySelector<HTMLFormElement>('#springen')!;
const hafen = form.elements.namedItem('hafen') as HTMLSelectElement, boot = form.elements.namedItem('boot') as HTMLSelectElement;
for (const [id, name] of [...ERFUNDEN, ...PLANS.map((p) => [p.id, p.name] as const).sort((a, b) => a[1].localeCompare(b[1], 'de'))]) hafen.append(new Option(`${name} (${id})`, id));
for (const b of HARBOR_BOATS) boot.append(new Option(b.name, b.id));
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(form), q = new URLSearchParams();
  for (const k of ['hafen', 'boot', 'zeit'] as const) if (f.get(k)) q.set(k, String(f.get(k)));
  const mehr = String(f.get('mehr') ?? '').replace(/^[?&]/, '');
  location.href = `${f.get('seite')}${q.size || mehr ? `?${[q.toString(), mehr].filter(Boolean).join('&')}` : ''}`;
});
// häufige Stellen
const links: [string, string][] = [['Hafenkino, Startseite', '/hafenkino/'], ['Flensburg', '/hafenkino/?hafen=flensburg'], ['Fördeby, Übungshafen', '/hafenkino/?hafen=uebung'],
  ['Schleuse Fördeby', '/hafenkino/?boot=auguste&hafen=schleuse'], ['Gelting und Wackerballig', '/hafenkino/?hafen=gelting'], ['Lemmer im Ort', '/hafenkino/?hafen=lemmer-ort'], ['Segelplan', '/segelplan/'], ['Kartentisch', '/kartentisch/'], ['Segelschule', '/segelschule/']];
document.getElementById('links')!.append(...links.map(([t, h]) => { const li = document.createElement('li'); li.append(Object.assign(document.createElement('a'), { href: h, textContent: t })); return li; }));
void zeichne();
