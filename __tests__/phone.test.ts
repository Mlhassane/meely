import {
  colorFor,
  displayName,
  formatPhone,
  initialsFor,
  normalizeAddress,
  sameAddress,
} from '../src/utils/phone';

describe('normalizeAddress', () => {
  it('garde les chiffres et le + initial', () => {
    expect(normalizeAddress('+33 6 12 34 56 78')).toBe('+33612345678');
    expect(normalizeAddress('06.12.34.56.78')).toBe('0612345678');
    expect(normalizeAddress(' 3244 ')).toBe('3244');
  });
});

describe('sameAddress', () => {
  it('reconnaît le même numéro avec des préfixes différents', () => {
    expect(sameAddress('+33 6 12 34 56 78', '06 12 34 56 78')).toBe(true);
  });

  it('distingue deux numéros différents', () => {
    expect(sameAddress('06 12 34 56 78', '06 12 34 56 79')).toBe(false);
  });

  it('compare aussi les codes courts', () => {
    expect(sameAddress('3244', '3244')).toBe(true);
  });

  it('refuse les adresses vides', () => {
    expect(sameAddress('', '')).toBe(false);
  });
});

describe('formatPhone', () => {
  it('groupe un numéro français en paires', () => {
    expect(formatPhone('0612345678')).toBe('06 12 34 56 78');
  });

  it('garde un code court tel quel', () => {
    expect(formatPhone('3244')).toBe('3244');
  });

  it('gère le format international', () => {
    expect(formatPhone('+33612345678')).toBe('+33 61 23 45 67 8');
  });

  it('renvoie la valeur brute si non numérique', () => {
    expect(formatPhone('MEELY')).toBe('MEELY');
  });
});

describe('initialsFor', () => {
  it('prend les initiales de deux mots', () => {
    expect(initialsFor('Marie Curie')).toBe('MC');
  });

  it('prend deux caractères pour un seul mot', () => {
    expect(initialsFor('Maman')).toBe('MA');
  });

  it('gère une chaîne vide', () => {
    expect(initialsFor('')).toBe('?');
  });
});

describe('displayName', () => {
  it('préfère le nom du contact', () => {
    expect(displayName('Léa', '0798765432')).toBe('Léa');
  });

  it('retombe sur le numéro formaté', () => {
    expect(displayName(undefined, '0612345678')).toBe('06 12 34 56 78');
  });
});

describe('colorFor', () => {
  it('est stable pour une même adresse', () => {
    expect(colorFor('0612345678')).toBe(colorFor('0612345678'));
  });

  it('varie selon l’adresse', () => {
    const colors = new Set(
      ['0612345678', '0798765432', '3244', '0644221100'].map(colorFor),
    );
    expect(colors.size).toBeGreaterThan(1);
  });
});
