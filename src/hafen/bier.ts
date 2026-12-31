// Bierpause: Antworten der Crew beim Anstoßen und Sprüche, mit denen sie Kommandos verweigert. Nur Worte, ohne DOM.
// Der Skipper hat eigene Trinksprüche (fluchen.ts, Anlass „prost“).

const ANTWORT = ['Skål!', 'Auf Rasmus!', 'Auf die Gesundheit!', 'Auf den Skipper!', 'Prost! Und keiner schaut auf den Verklicker.', 'Auf Neptun!', 'Nich lang schnacken!', 'Auf uns!', 'Prost! Das haben wir uns verdient.', 'Auf die Handbreit!', 'Zum Wohl!', 'Auf Wind von achtern!'];
const WEIGERT = ['Jetzt nicht, wir trinken!', 'Mit der Flasche in der Hand? Vergiss es.', 'Gleich! Erst austrinken.', 'Bierpause ist Bierpause, Skipper.', 'Ich hab nur zwei Hände, und in einer ist ein Bier.', 'Steht nicht im Vertrag. Im Vertrag steht: Bier.', 'Rasmus wäre beleidigt, wenn wir jetzt aufstehen.', 'Meuterei! Aber nur bis die Flasche leer ist.', 'Nur noch einen Schluck. Na gut, zwei.'];
const WEITER = ['So, weiter geht’s!', 'Leer. Was liegt an, Skipper?', 'Flasche leer, Hände frei!', 'Wieder an die Arbeit.'];

/** Zieht reihum in zufälliger Folge: Jeder Spruch kommt erst wieder, wenn alle anderen dran waren, und nie zweimal hintereinander */
export class Spruchbeutel<T> {
  private rest: T[] = []; private letzter: T | null = null;
  constructor(private alle: readonly T[], private zufall: () => number = Math.random) {}
  zieh(): T {
    if (!this.rest.length) this.rest = [...this.alle];
    let i = Math.min(this.rest.length - 1, Math.floor(this.zufall() * this.rest.length));
    if (this.rest[i] === this.letzter && this.rest.length > 1) i = (i + 1) % this.rest.length;
    return (this.letzter = this.rest.splice(i, 1)[0]);
  }
}
/** Eigene Trinksprüche in einem Hafen. Gelting: Angeliter Dunkel, mit Gruß an Hannes, den Braumeister. Fällt sein Name, muss auch „Angeliter“ fallen (Wunsch des Eigners) */
const ORTSPROST: Record<string, Spruchbeutel<string>> = {
  gelting: new Spruchbeutel(['Auf Hannes und sein Angeliter Dunkel! Prost!', 'Angeliter Dunkel! Hannes, du bist ein Künstler!', 'Hannes, dein Angeliter Dunkel ist das Beste an der ganzen Geltinger Bucht!', 'Ein Hoch auf den Braumeister! Hannes, Prost, auf dein Angeliter!', 'Schöne Grüße an Hannes. Und noch ein Angeliter, bitte.']),
};
export const antwort = (hafen: string | undefined) => (ORTSPROST[hafen ?? ''] ?? sprueche.antwort).zieh();
export const sprueche = { antwort: new Spruchbeutel(ANTWORT), weigert: new Spruchbeutel(WEIGERT), weiter: new Spruchbeutel(WEITER) };
