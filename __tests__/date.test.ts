import {
  dayKey,
  formatDaySeparator,
  formatListTime,
  formatTime,
} from '../src/utils/date';

/** 11 décembre 2026, 15:00 heure locale. */
const NOW = new Date(2026, 11, 11, 15, 0, 0).getTime();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatTime', () => {
  it('formate en HH:MM', () => {
    expect(formatTime(new Date(2026, 11, 11, 9, 5).getTime())).toBe('09:05');
  });
});

describe('formatListTime', () => {
  it('affiche l’heure pour aujourd’hui', () => {
    expect(formatListTime(NOW - 2 * HOUR, NOW)).toBe('13:00');
  });

  it('affiche « Hier »', () => {
    expect(formatListTime(NOW - DAY, NOW)).toBe('Hier');
  });

  it('affiche le jour de la semaine cette semaine', () => {
    expect(formatListTime(NOW - 3 * DAY, NOW)).toBe('mar.');
  });

  it('affiche la date au-delà d’une semaine', () => {
    expect(formatListTime(NOW - 20 * DAY, NOW)).toBe('21/11/26');
  });
});

describe('formatDaySeparator', () => {
  it('affiche « Aujourd’hui »', () => {
    expect(formatDaySeparator(NOW, NOW)).toBe("Aujourd'hui");
  });

  it('affiche « Hier »', () => {
    expect(formatDaySeparator(NOW - DAY, NOW)).toBe('Hier');
  });

  it('affiche jour + mois cette semaine', () => {
    expect(formatDaySeparator(NOW - 2 * DAY, NOW)).toBe('mer. 9 déc.');
  });

  it('affiche la date complète au-delà', () => {
    expect(formatDaySeparator(new Date(2026, 0, 5).getTime(), NOW)).toBe(
      '5 janv. 2026',
    );
  });
});

describe('dayKey', () => {
  it('regroupe les messages du même jour', () => {
    const morning = new Date(2026, 11, 11, 8, 0).getTime();
    const evening = new Date(2026, 11, 11, 22, 0).getTime();
    expect(dayKey(morning)).toBe(dayKey(evening));
  });

  it('sépare deux jours différents', () => {
    expect(dayKey(NOW)).not.toBe(dayKey(NOW - DAY));
  });
});
