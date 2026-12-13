
import { dayKey } from './date';
import type { SmsMessage } from '../types';

export interface GroupedMessage {
  message: SmsMessage;
  /** Premier de son groupe (même expéditeur, même jour). */
  first: boolean;
  /** Dernier de son groupe (même expéditeur, même jour). */
  last: boolean;
}

/** Regroupe les messages consécutifs d'un même expéditeur un même jour. */
export function groupMessages(messages: SmsMessage[]): GroupedMessage[] {
  return messages.map((message, index) => {
    const prev = messages[index - 1];
    const next = messages[index + 1];

    const sameDay = (other?: SmsMessage) =>
      other != null && dayKey(other.date) === dayKey(message.date);

    const sameSender = (other?: SmsMessage) =>
      other != null && other.type === message.type;

    return {
      message,
      first: !(sameDay(prev) && sameSender(prev)),
      last: !(sameDay(next) && sameSender(next)),
    };
  });
}

/** Élément affiché dans une conversation : séparateur de jour ou message. */
export type ConversationItem =
  | {
      kind: 'day';
      key: string;
      date: number;
    }
  | {
      kind: 'message';
      key: string;
      message: SmsMessage;
      first: boolean;
      last: boolean;

      /** Identifie le dernier SMS envoyé pour afficher son statut. */
      statusAnchor: boolean;
    };

/** Construit la liste d'affichage : séparateurs de jour + messages groupés. */
export function buildConversationItems(
  messages: SmsMessage[],
): ConversationItem[] {
  const out: ConversationItem[] = [];

  const lastSentIndex = messages.reduce(
    (acc, message, index) =>
      message.type === 'sent' ? index : acc,
    -1,
  );

  let lastDay: string | null = null;

  groupMessages(messages).forEach(
    ({ message, first, last }, index) => {
      const key = dayKey(message.date);

      if (key !== lastDay) {
        out.push({
          kind: 'day',
          key: `day-${key}`,
          date: message.date,
        });

        lastDay = key;
      }

      out.push({
        kind: 'message',
        key: `msg-${message.id}`,
        message,
        first,
        last,
        statusAnchor: index === lastSentIndex,
      });
    },
  );

  return out;
}
