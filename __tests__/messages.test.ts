import type { SmsMessage } from '../src/types';
import {
  buildConversationItems,
  groupMessages,
} from '../src/utils/messages';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 11, 15, 0, 0).getTime();

function msg(id: number, type: SmsMessage['type'], date: number): SmsMessage {
  return {
    id,
    threadId: 1,
    address: '0612345678',
    body: `message ${id}`,
    date,
    type,
    read: true,
  };
}

describe('groupMessages', () => {
  it('regroupe des messages consécutifs du même expéditeur', () => {
    const grouped = groupMessages([
      msg(1, 'inbox', NOW - 3000),
      msg(2, 'inbox', NOW - 2000),
      msg(3, 'inbox', NOW - 1000),
    ]);
    expect(grouped.map(g => g.first)).toEqual([true, false, false]);
    expect(grouped.map(g => g.last)).toEqual([false, false, true]);
  });

  it('sépare les groupes quand l’expéditeur change', () => {
    const grouped = groupMessages([
      msg(1, 'inbox', NOW - 3000),
      msg(2, 'sent', NOW - 2000),
      msg(3, 'inbox', NOW - 1000),
    ]);
    expect(grouped.every(g => g.first && g.last)).toBe(true);
  });

  it('sépare les groupes quand le jour change', () => {
    const grouped = groupMessages([
      msg(1, 'inbox', NOW - DAY),
      msg(2, 'inbox', NOW),
    ]);
    expect(grouped.map(g => g.first)).toEqual([true, true]);
    expect(grouped.map(g => g.last)).toEqual([true, true]);
  });

  it('gère une liste vide', () => {
    expect(groupMessages([])).toEqual([]);
  });
});

describe('buildConversationItems', () => {
  it('insère un séparateur de jour avant chaque nouveau jour', () => {
    const items = buildConversationItems([
      msg(1, 'inbox', NOW - DAY),
      msg(2, 'sent', NOW - DAY + 500),
      msg(3, 'inbox', NOW),
    ]);
    const kinds = items.map(i => i.kind);
    expect(kinds).toEqual(['day', 'message', 'message', 'day', 'message']);
  });

  it('transmet les indicateurs de groupe aux messages', () => {
    const items = buildConversationItems([
      msg(1, 'inbox', NOW - 2000),
      msg(2, 'inbox', NOW - 1000),
    ]);
    const messages = items.filter(i => i.kind === 'message');
    expect(messages.length).toBe(2);
    if (messages[0].kind === 'message' && messages[1].kind === 'message') {
      expect(messages[0].first).toBe(true);
      expect(messages[0].last).toBe(false);
      expect(messages[1].first).toBe(false);
      expect(messages[1].last).toBe(true);
    }
  });

  it('marque « Lu » uniquement sur le dernier message envoyé', () => {
    const items = buildConversationItems([
      msg(1, 'sent', NOW - 3000),
      msg(2, 'inbox', NOW - 2000),
      msg(3, 'sent', NOW - 1000),
      msg(4, 'inbox', NOW),
    ]);
    const messages = items.filter(i => i.kind === 'message');
    const receipts = messages.map(i =>
      i.kind === 'message' ? i.statusAnchor : false,
    );
    expect(receipts).toEqual([false, false, true, false]);
  });
});
