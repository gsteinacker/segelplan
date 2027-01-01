import type { BoatPreset, WindState } from '../model/types';
import type { VppLite } from '../physics/protocol';
import type { SailResult } from '../physics/aero';
import { CLOTH, KN } from '../physics/aero';

export interface Insight { level: 'good' | 'tip' | 'warn' | 'info' | 'model'; title: string; text: string }

function share<T>(arr: T[], pred: (x: T) => boolean): number {
  return arr.filter(pred).length / Math.max(1, arr.length);
}

function sailAdvice(s: SailResult, out: Insight[]) {
  const st = s.strips;
  const n = st.length;
  // Bereiche, in denen auch echte Telltales sitzen
  const low = st.filter((x) => x.v > 0.08 && x.v < 0.42);
  const high = st.filter((x) => x.v > 0.58 && x.v < 0.88);
  const name = s.geom.label;
  const lee = share(st, (x) => x.telltale === 'lee');
  const luv = share(st, (x) => x.telltale === 'luv' || x.telltale === 'killt');
  const killt = share(st, (x) => x.telltale === 'killt');
  const head = s.geom.headsail;
  if (killt > 0.5) {
    out.push({ level: 'warn', title: `${name} killt`, text: `Das Segel steht fast parallel zum Wind und schlägt. ${head ? 'Schot dichter holen' : 'Großschot dichter / Traveller nach Luv'} – oder abfallen.` });
    return;
  }
  if (lee > 0.45) {
    out.push({ level: 'warn', title: `${name}: Strömung reißt in Lee ab`, text: head
      ? 'Die Lee-Fäden (rot) tanzen oder hängen: der Anstellwinkel ist zu groß, die Strömung löst sich auf der Leeseite. Schot fieren – oder anluven.'
      : 'Die Achterliek-Fäden klappen nach Lee weg: das Groß ist überzogen. Großschot fieren, Traveller nach Lee oder mehr Twist (Kicker lösen).' });
  } else if (luv > 0.35) {
    out.push({ level: 'tip', title: `${name}: Luv-Fäden steigen`, text: 'Das Vorliek wird von Lee angeströmt und beginnt zu killen. Schot dichter holen – oder abfallen.' });
  }
  // Twist-Diagnose
  const lowGood = share(low, (x) => x.telltale === 'gut');
  const highLuv = share(high, (x) => x.telltale === 'luv' || x.telltale === 'killt');
  const highLee = share(high, (x) => x.telltale === 'lee');
  const lowLee = share(low, (x) => x.telltale === 'lee');
  if (lowGood > 0.6 && highLuv > 0.5) {
    out.push({ level: 'tip', title: `${name}: zu viel Twist`, text: `Oben killt es zuerst, unten strömt es sauber. ${head ? 'Holepunkt nach vorn' : 'Kicker / Großschot dichter'} schließt das Achterliek.` });
  } else if (lowGood > 0.6 && highLee > 0.5) {
    out.push({ level: 'tip', title: `${name}: zu wenig Twist`, text: `Oben reißt die Strömung ab, unten nicht. ${head ? 'Holepunkt nach achtern' : 'Kicker lösen'} öffnet das Achterliek – der Wind dreht in der Höhe ohnehin raumer (Windgradient).` });
  } else if (lowLee > 0.5 && highLee < 0.2) {
    out.push({ level: 'tip', title: `${name}: unten überzogen`, text: 'Unten löst sich die Strömung, oben nicht – mehr Twist wäre hier falsch. Schot etwas fieren und Twist reduzieren.' });
  }
  if (lee < 0.15 && luv < 0.15 && s.drive > 0) {
    out.push({ level: 'good', title: `${name} steht gut`, text: 'Beide Fäden strömen sauber nach achtern – Anstellwinkel im Arbeitsbereich.' });
  }
}

export function makeInsights(boat: BoatPreset, wind: WindState, r: VppLite): Insight[] {
  const out: Insight[] = [];
  const a = r.aero;
  const sailing = wind.mode === 'segeln';
  if (a.degenerate) out.push({ level: 'warn', title: 'Segel liegen fast aneinander', text: 'Achterliek des Vorsegels und Groß berühren sich nahezu (Schot zu dicht, Holepunkt zu weit innen). In der Realität würde das Vorsegel am Groß „backstehen“; die Rechnung ist hier unsicher.' });
  for (const s of a.sails) if (!s.geom.topp) sailAdvice(s, out); // das Toppsegel hat keine eigene Schot

  // Windgradient / scheinbarer Wind dreht
  const strips = a.sails.flatMap((s) => s.strips);
  if (strips.length) {
    const lo = strips.reduce((m, s) => (s.y < m.y ? s : m));
    const hi = strips.reduce((m, s) => (s.y > m.y ? s : m));
    const d = hi.awa - lo.awa;
    if (sailing && Math.abs(d) > 2) {
      out.push({ level: 'info', title: `Scheinbarer Wind dreht ${d.toFixed(0)}° mit der Höhe`, text: `Unten ${lo.aws.toFixed(1)} kn aus ${lo.awa.toFixed(0)}°, im Topp ${hi.aws.toFixed(1)} kn aus ${hi.awa.toFixed(0)}°. Oben weht mehr Wind (Reibung am Wasser bremst unten), deshalb kommt der scheinbare Wind oben raumer – darum braucht ein Segel Twist.` });
    }
  }
  if (sailing && r.res) {
    if (r.heel > 28) out.push({ level: 'warn', title: `Starke Krängung ${r.heel.toFixed(0)}°`, text: 'Ein großer Teil der Segelkraft drückt das Boot nur auf die Seite; die wirksame Segelfläche sinkt mit cos²(Krängung), Ruderdruck und Widerstand steigen. Reffen, Groß flacher trimmen und twisten, Traveller nach Lee.' });
    else if (r.heel > 20) out.push({ level: 'tip', title: `Krängung ${r.heel.toFixed(0)}°`, text: 'Grenzbereich: Flacher trimmen (Achterstag/Unterliek) und Twist geben, bevor gerefft werden muss. Crew auf die Kante verlagert das Gewicht nach Luv.' });
    const helm = r.res.helm;
    if (r.speed < 1) { /* Ruderwirkung ohne Fahrt bedeutungslos */ }
    else if (helm > 5) out.push({ level: 'warn', title: `Luvgierig: ${helm.toFixed(1)}° Ruder`, text: 'Der Segeldruckpunkt liegt achterlicher als der Lateraldruckpunkt bzw. die Krängung versetzt die Vortriebskraft nach Lee. Das Ruder bremst. Groß auffieren / Traveller nach Lee, Groß reffen oder Vorsegel vergrößern.' });
    else if (helm < -2) out.push({ level: 'tip', title: `Leegierig: ${(-helm).toFixed(1)}° Gegenruder`, text: 'Der Segeldruckpunkt liegt vor dem Lateraldruckpunkt – das Boot will abfallen. Groß dichter, Vorsegel verkleinern. Leichte Luvgierigkeit (2–4°) ist ideal: das Ruder trägt dann mit.' });
    else out.push({ level: 'good', title: `Ausbalanciert: ${helm.toFixed(1)}° Ruder`, text: 'Segeldruckpunkt und Lateraldruckpunkt passen zusammen; leichter Ruderdruck nach Luv ist erwünscht.' });
    if (r.res.leeway > 6 && r.speed > 0.3) out.push({ level: 'tip', title: `Abdrift ${r.res.leeway.toFixed(1)}°`, text: `Der Kiel braucht Anströmung, um Querkraft zu erzeugen: Querkraft ∝ Fahrt². Etwas abfallen bringt Fahrt – und damit oft mehr Höhe über Grund.` });
    const fn = r.res.fn;
    if (fn > 0.36) {
      const wave = r.res.rr / r.res.total;
      out.push({ level: 'info', title: `Rumpfgeschwindigkeit erreicht (Fn ${fn.toFixed(2)})`, text: `${(wave * 100).toFixed(0)} % des Widerstands sind Wellenwiderstand. Das Boot klettert die eigene Bugwelle hinauf – mehr Segelkraft bringt kaum noch Fahrt, nur Krängung.` });
    }
  }
  // Tuch
  const cloth = CLOTH[boat.rig.cloth];
  for (const s of a.sails) {
    const grow = s.shape.camber / (s.geom.trim.camber * (1 + 1.1 * s.geom.furl)) - 1;
    if (grow > 0.08 && s.geom.furl === 0) {
      out.push({ level: 'info', title: `${s.geom.label}: Tuch reckt (+${(grow * 100).toFixed(0)} % Profiltiefe)`, text: `${cloth.name}: ${cloth.info} Bauchlage jetzt bei ${(s.shape.draft * 100).toFixed(0)} %.` });
      break;
    }
  }
  const jib = a.sails.find((s) => s.geom.role === 'jib');
  if (jib && jib.geom.furl > 0.05) {
    out.push({ level: 'info', title: `Rollfock ${Math.round(jib.geom.furl * 100)} % eingerollt`, text: `Fläche nur noch ${jib.area.toFixed(1)} m², aber das Profil wird bauchiger (${(jib.shape.camber * 100).toFixed(0)} % statt ${(jib.geom.trim.camber * 100).toFixed(0)} %) und die Bauchlage wandert nach achtern. Eine kleinere Stagreiter-Fock wäre flacher und höher am Wind.` });
  }
  const j2 = a.sails.find((s) => s.geom.role === 'jib2');
  if (j2) {
    const ratio = j2.drive / Math.max(1, Math.abs(j2.side));
    out.push({ level: 'info', title: `${j2.geom.label}: ${Math.round(j2.drive)} N Vortrieb, ${Math.round(j2.side)} N Seitenkraft`, text: ratio < 0.6 && a.awa < 50
      ? 'Am Wind steht das zweite Vorsegel im Abwind des vorderen und bekommt den Wind spitzer: es erzeugt vergleichsweise viel Seitenkraft (Krängung, Abdrift) und wenig Vortrieb.'
      : 'Mit raumerem Wind arbeitet das zweite Vorsegel frei und liefert echten Vortrieb.' });
  }
  if (a.awa > 115) {
    out.push({ level: 'model', title: 'Raumschots: Widerstandsprinzip', text: 'Bei achterlichem Wind arbeiten die Segel überwiegend mit abgelöster Strömung – sie „bremsen“ den Wind. Diesen Bereich berechnet das Wirbelgitter-Verfahren nicht; er wird über ein Ablösemodell (Normalkraftbeiwert) abgeschätzt und ist deutlich ungenauer als am Wind.' });
  }
  if (sailing && a.awa < 22 && r.speed < 1.5) {
    out.push({ level: 'warn', title: 'Zu hoch am Wind', text: 'Der scheinbare Wind kommt zu spitz – die Segel können keinen Anstellwinkel mehr aufbauen. Abfallen!' });
  }
  const order = { warn: 0, tip: 1, info: 2, model: 3, good: 4 };
  return out.sort((x, y) => order[x.level] - order[y.level]);
}

export function speedKn(r: VppLite): number {
  return r.speed / KN;
}
