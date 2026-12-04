import type { AppSettings } from './settings';

/**
 * Modulo "altro sport" (spento di default): partite/gare e allenamenti di uno sport oltre alla palestra.
 * Il nome è libero; per gli sport più comuni l'app sa l'icona e le parole giuste ("partita" o "gara").
 */
export interface SportInfo {
  name: string;
  icon: string;
  event: string; // partita, gara
  events: string;
  legs: boolean; // carica le gambe: niente gambe pesanti alla vigilia
}

export const SPORTS: SportInfo[] = [
  { name: 'Calcio', icon: '⚽', event: 'partita', events: 'partite', legs: true },
  { name: 'Calcetto', icon: '🥅', event: 'partita', events: 'partite', legs: true },
  { name: 'Padel', icon: '🎾', event: 'partita', events: 'partite', legs: true },
  { name: 'Tennis', icon: '🎾', event: 'partita', events: 'partite', legs: true },
  { name: 'Basket', icon: '🏀', event: 'partita', events: 'partite', legs: true },
  { name: 'Pallavolo', icon: '🏐', event: 'partita', events: 'partite', legs: true },
  { name: 'Rugby', icon: '🏉', event: 'partita', events: 'partite', legs: true },
  { name: 'Corsa', icon: '🏃', event: 'gara', events: 'gare', legs: true },
  { name: 'Ciclismo', icon: '🚴', event: 'gara', events: 'gare', legs: true },
  { name: 'Nuoto', icon: '🏊', event: 'gara', events: 'gare', legs: false },
  { name: 'Arti marziali', icon: '🥋', event: 'incontro', events: 'incontri', legs: true },
  { name: 'Sci', icon: '⛷️', event: 'gara', events: 'gare', legs: true },
];

export function sportOf(s: Pick<AppSettings, 'sportName'>): SportInfo {
  const n = (s.sportName || '').trim();
  return SPORTS.find((x) => x.name.toLowerCase() === n.toLowerCase()) ?? { name: n || 'Sport', icon: '🏅', event: 'partita', events: 'partite', legs: true };
}

/** "la partita", "la gara", "l'incontro" */
export const the = (ev: string) => (/^[aeiou]/i.test(ev) ? `l’${ev}` : `la ${ev}`);

export const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
