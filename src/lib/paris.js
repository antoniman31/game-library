// Heure de Paris (règle commune) : tout jour et toute heure affichés ou calculés sont ceux de Paris, quel que soit le fuseau de l'appareil.
// `toISOString().slice(0, 10)` donnait le jour UTC : la veille, entre minuit et 1 h (2 h l'été) à Paris.

const PARIS = 'Europe/Paris';
const PARTIES = new Intl.DateTimeFormat('en-US', { timeZone: PARIS, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const partiesDe = (instant) => Object.fromEntries(PARTIES.formatToParts(instant).map((p) => [p.type, p.value]));

// « AAAA-MM-JJ » à Paris.
export function jourParis(instant = new Date()) {
  const p = partiesDe(instant);
  return `${p.year}-${p.month}-${p.day}`;
}

// Le même jour décalé de n jours : calcul sur le calendrier, donc juste les jours de 23 h et de 25 h.
export function decalerJour(jour, n) {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// L'instant (ms) où il est telle heure à Paris tel jour. Le décalage se mesure deux fois : la première estimation peut tomber de
// l'autre côté d'un changement d'heure.
export function instantParis(jour, heure = 0, minute = 0) {
  const vise = Date.parse(`${jour}T00:00:00Z`) + (heure * 60 + minute) * 60000;
  const decalage = (t) => {
    const p = partiesDe(new Date(t));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  };
  return vise - decalage(vise - decalage(vise));
}

// Affichage en français, à l'heure de Paris. Un jour civil (« AAAA-MM-JJ ») se lit minuit UTC, soit 1 h ou 2 h du même jour à Paris.
export const dateParis = (v, options) => new Date(v).toLocaleDateString('fr-FR', { ...options, timeZone: PARIS });
export const heureParis = (v) => new Date(v).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: PARIS });
export const dateHeureParis = (v) => new Date(v).toLocaleString('fr-FR', { timeZone: PARIS });
