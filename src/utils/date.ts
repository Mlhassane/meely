/** Formatage des dates (pur, testable). */

const DAY = 24 * 60 * 60 * 1000;

const WEEKDAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function daysAgo(ts: number, now: number): number {
  return Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
}

/** « 14:32 » */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`;
}

/** Heure compacte pour la liste : HH:MM, Hier, jour de la semaine, date. */
export function formatListTime(ts: number, now = Date.now()): string {
  const days = daysAgo(ts, now);
  if (days <= 0) return formatTime(ts);
  if (days === 1) return 'Hier';
  const d = new Date(ts);
  if (days < 7) return WEEKDAYS[d.getDay()];
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;
}

/** Libellé de la séparation de jour dans une conversation. */
export function formatDaySeparator(ts: number, now = Date.now()): string {
  const days = daysAgo(ts, now);
  const d = new Date(ts);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return 'Hier';
  if (days < 7) return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Clé d'un jour calendaire, pour regrouper les messages. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
