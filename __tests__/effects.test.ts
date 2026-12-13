import { detectEffectForText } from '../src/utils/effects';

describe('detectEffectForText', () => {
  it('anniversaire → confettis', () => {
    expect(detectEffectForText('Joyeux anniversaire !')).toBe('confetti');
    expect(detectEffectForText('Bon anniversaire mon amour')).toBe(
      'confetti',
    );
  });

  it('nouvel an → feux d’artifice', () => {
    expect(detectEffectForText('Bonne année 2026 !')).toBe('fireworks');
    expect(detectEffectForText('bonne annee à tous')).toBe('fireworks');
  });

  it('fête → ballons', () => {
    expect(detectEffectForText('Bonne fête maman')).toBe('balloons');
    expect(detectEffectForText('bonne fete !')).toBe('balloons');
  });

  it('texte ordinaire → aucun effet', () => {
    expect(detectEffectForText('On se voit à 18 h ?')).toBeUndefined();
    expect(detectEffectForText('Merci beaucoup')).toBeUndefined();
  });

  it('insensible à la casse, détecte au milieu d’une phrase', () => {
    expect(
      detectEffectForText('Eh, JOYEUX ANNIVERSAIRE au fait !'),
    ).toBe('confetti');
  });
});
