import { suggestReplies } from '../src/utils/suggestions';
import { formatReaction } from '../src/utils/reactions';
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

describe('suggestReplies', () => {
  it('question « tu es où » → arrivée imminente', () => {
    const replies = suggestReplies([msg(1, 'Tu es où ?', 1000)]);
    expect(replies[0]).toBe('J’arrive');
  });

  it('merci → de rien', () => {
    expect(suggestReplies([msg(1, 'Merci beaucoup !', 1000)])).toContain(
      'De rien !',
    );
  });

  it('salutation → bonjour en retour', () => {
    expect(suggestReplies([msg(1, 'Salut', 1000)])).toContain('Salut !');
  });

  it('bonne nuit → à demain', () => {
    expect(suggestReplies([msg(1, 'Bonne nuit', 1000)])).toContain(
      'Bonne nuit !',
    );
  });

  it('question générique → oui/non', () => {
    expect(suggestReplies([msg(1, 'Tu veux venir ?', 1000)])).toEqual([
      'Oui',
      'Non',
      'Peut-être',
    ]);
  });

  it('dernier message envoyé par soi → aucune suggestion', () => {
    expect(
      suggestReplies([
        msg(1, 'Salut', 1000),
        msg(2, 'Salut !', 2000, 'sent'),
      ]),
    ).toEqual([]);
  });

  it('fil vide → aucune suggestion', () => {
    expect(suggestReplies([])).toEqual([]);
  });

  it('les SMS de réaction sont ignorés pour le contexte', () => {
    const replies = suggestReplies([
      msg(1, 'Tu es où ?', 1000),
      msg(2, formatReaction('heart', 'Tu es où ?'), 2000, 'sent'),
    ]);
    expect(replies[0]).toBe('J’arrive');
  });
});
