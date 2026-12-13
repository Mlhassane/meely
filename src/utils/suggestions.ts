import type { SmsMessage } from '../types';
import { parseReaction } from './reactions';

/**
 * Réponses suggérées locales (hors-ligne, sans serveur) : on regarde le
 * dernier message reçu du fil et on propose jusqu'à trois réponses courtes
 * adaptées. Si une clé API est configurée (Réglages → Intelligence
 * artificielle), ces suggestions locales servent de repli immédiat pendant
 * que le modèle cloud répond.
 */

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/’/g, "'");
}

interface Rule {
  test: (text: string) => boolean;
  replies: string[];
}

const RULES: Rule[] = [
  {
    test: t =>
      /ou est|t'es ou|tes ou|tu es ou|ou tu es|t es ou/.test(t),
    replies: ['J’arrive', 'Je suis là', 'Presque là'],
  },
  {
    test: t => /tu fais quoi|qu'est-ce que tu fais|tu faisais quoi/.test(t),
    replies: ['Je teste un truc', 'Rien de spécial'],
  },
  {
    test: t => /tu vas bien|ca va|la forme/.test(t),
    replies: ['Ça va, merci ! Et toi ?', 'Super, et toi ?'],
  },
  {
    test: t => /tu as mange|t'as mange|tu mange/.test(t),
    replies: ["Oui, j’ai mangé", 'Pas encore'],
  },
  {
    test: t => /tu dors|tu dors pas|t'as dormi/.test(t),
    replies: ['Non, je suis réveillé', 'Si, je dormais'],
  },
  {
    test: t => /quand|a quelle heure|quelle heure|a quelle heure/.test(t),
    replies: ['À 18 h', 'Je te confirme'],
  },
  {
    test: t =>
      /demain|on se voit|rendez-vous|tu viens|tu peux venir/.test(t),
    replies: ['Ok pour demain', 'Demain, ça me va', 'Je viens'],
  },
  {
    test: t => /merci/.test(t),
    replies: ['De rien !', 'Avec plaisir'],
  },
  {
    test: t => /desole|pardon|excuse/.test(t),
    replies: ['Pas de souci', 'T’inquiète'],
  },
  {
    test: t =>
      /bonne nuit|a demain|bonne journee|bonne soiree|bye|bisous/.test(t),
    replies: ['Bonne nuit !', 'À demain', 'Bisous'],
  },
  {
    test: t => /^(salut|coucou|bonjour|bonsoir|hello|yo)\b/.test(t),
    replies: ['Salut !', 'Coucou !', 'Salut, ça va ?'],
  },
  {
    test: t =>
      /t'es le meilleur|t'es la meilleure|j'adore|trop bien/.test(t),
    replies: ['Merci !', 'Ça me fait plaisir'],
  },
  {
    test: t => /^(ok|d'accord|dac|entendu|parfait)\b/.test(t),
    replies: ['Parfait', 'Ok 👍'],
  },
];

const FALLBACK = ['Ok', "D'accord", 'Je te rappelle'];
const YES_NO = ['Oui', 'Non', 'Peut-être'];

/**
 * Jusqu'à trois réponses suggérées pour le dernier message du fil.
 * Vide si le dernier message visible est envoyé par soi-même (rien à répondre).
 */
export function suggestReplies(messages: SmsMessage[]): string[] {
  const visible = messages.filter(m => !parseReaction(m.body));
  const last = visible[visible.length - 1];
  if (!last || last.type !== 'inbox') return [];

  const text = normalize(last.body);

  for (const rule of RULES) {
    if (rule.test(text)) {
      return [...new Set(rule.replies)].slice(0, 3);
    }
  }

  if (text.trim().endsWith('?')) return YES_NO;
  return FALLBACK;
}
