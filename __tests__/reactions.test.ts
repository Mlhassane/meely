import {
  extractReactions,
  formatReaction,
  parseReaction,
  reactionHash,
} from '../src/utils/reactions';
import type { SmsMessage } from '../src/types';

function msg(
  id: number,
  body: string,
  date: number,
  type: SmsMessage['type'] = 'inbox',
): SmsMessage {
  return {
    id,
    threadId: 1,
    address: '+33600000000',
    body,
    date,
    type,
    read: true,
  };
}

describe('formatReaction / parseReaction', () => {
  it('round-trip pour chaque réaction', () => {
    const body = 'On se voit à 18 h ?';
    for (const key of ['heart', 'laugh', 'thumbsUp'] as const) {
      const parsed = parseReaction(formatReaction(key, body));
      expect(parsed).toEqual({ key, hash: reactionHash(body) });
    }
  });

  it('round-trip du retrait', () => {
    const body = 'Un message';
    expect(parseReaction(formatReaction(null, body))).toEqual({
      key: null,
      hash: reactionHash(body),
    });
  });

  it('ignore les textes ordinaires et les glyphes inconnus', () => {
    expect(parseReaction('Un message normal')).toBeNull();
    expect(
      parseReaction(`🔥 MeelyReact ‹${reactionHash('x')}› «x»`),
    ).toBeNull();
    expect(parseReaction('❤️ MeelyReact ‹zz› «x»')).toBeNull();
  });

  it('hash stable malgré les espaces superflus', () => {
    expect(reactionHash('Salut  les\namis')).toBe(
      reactionHash(' Salut les amis '),
    );
  });
});

describe('extractReactions', () => {
  it('masque le SMS de réaction et pose le badge sur la cible', () => {
    const target = msg(1, 'On se voit ?', 1000);
    const reaction = msg(
      2,
      formatReaction('heart', target.body),
      2000,
      'sent',
    );
    const other = msg(3, 'Oui !', 3000);

    const { visible, byId } = extractReactions([target, reaction, other]);

    expect(visible.map(m => m.id)).toEqual([1, 3]);
    expect(byId.get(1)).toBe('heart');
  });

  it('résout le doublon le plus proche dans le temps', () => {
    const first = msg(1, 'Salut', 1000);
    const second = msg(2, 'Salut', 5000);
    const reaction = msg(
      3,
      formatReaction('laugh', 'Salut'),
      5500,
      'sent',
    );

    const { byId } = extractReactions([first, second, reaction]);

    expect(byId.get(2)).toBe('laugh');
    expect(byId.has(1)).toBe(false);
  });

  it('la dernière réaction gagne et le retrait efface', () => {
    const target = msg(1, 'Salut', 1000);
    const r1 = msg(2, formatReaction('laugh', 'Salut'), 2000, 'sent');
    const r2 = msg(3, formatReaction('thumbsUp', 'Salut'), 3000, 'sent');
    const off = msg(4, formatReaction(null, 'Salut'), 4000, 'sent');

    expect(extractReactions([target, r1, r2]).byId.get(1)).toBe('thumbsUp');
    expect(extractReactions([target, r1, r2, off]).byId.has(1)).toBe(false);
  });

  it('réaction sans cible chargée : masquée, aucun badge', () => {
    const reaction = msg(
      9,
      formatReaction('heart', 'Message absent'),
      1000,
      'sent',
    );
    const { visible, byId } = extractReactions([reaction]);

    expect(visible).toEqual([]);
    expect(byId.size).toBe(0);
  });
});
