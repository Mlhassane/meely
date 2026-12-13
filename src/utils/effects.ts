import type { MessageEffect } from '../types';

/**
 * Déclencheurs automatiques façon iMessage : certains mots dans le texte
 * d'un message lancent un effet plein écran, à l'envoi comme à la
 * réception, sans que personne ait à le choisir dans le sélecteur.
 */
const TRIGGERS: { pattern: RegExp; effect: MessageEffect }[] = [
  {
    pattern: /joyeux anniversaire|bon anniversaire/i,
    effect: 'confetti',
  },
  {
    pattern: /bonne ann[eé]e/i,
    effect: 'fireworks',
  },
  {
    pattern: /bonne f[eê]te/i,
    effect: 'balloons',
  },
];

/** Effet plein écran associé au texte, ou `undefined` si aucun déclencheur. */
export function detectEffectForText(
  body: string,
): MessageEffect | undefined {
  for (const { pattern, effect } of TRIGGERS) {
    if (pattern.test(body)) return effect;
  }
  return undefined;
}
