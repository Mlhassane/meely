import type { Contact, Conversation, SmsMessage } from '../types';

/**
 * Données de démonstration : utilisées sur iOS (les SMS réels sont
 * impossibles) et dans les simulateurs, pour que l'app reste utilisable.
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export interface DemoState {
  conversations: Conversation[];
  messages: Record<number, SmsMessage[]>;
  blocked: Set<string>;
  contacts: Contact[];
  /** Contenu des notifications masqué ? */
  notificationPrivate: boolean;
  nextMessageId: number;
  nextThreadId: number;
}

export function createDemoState(now = Date.now()): DemoState {
  let nextMessageId = 1;

  const msg = (
    threadId: number,
    address: string,
    contactName: string | undefined,
    body: string,
    date: number,
    type: SmsMessage['type'],
    read: boolean,
  ): SmsMessage => ({
    id: nextMessageId++,
    threadId,
    address,
    contactName,
    body,
    date,
    type,
    read,
  });

  const conversations: Conversation[] = [
    {
      threadId: 1,
      address: '06 12 34 56 78',
      contactName: 'Maman',
      snippet: "N'oublie pas le pain en rentrant 😊",
      date: now - 12 * MIN,
      unreadCount: 2,
      archived: false,
      blocked: false,
    },
    {
      threadId: 2,
      address: '07 98 76 54 32',
      contactName: 'Léa',
      snippet: 'On se retrouve à 19h au ciné ?',
      date: now - 1 * HOUR,
      unreadCount: 1,
      archived: false,
      blocked: false,
    },
    {
      threadId: 3,
      address: '3244',
      contactName: 'Free',
      snippet: 'Votre forfait : 12,4 Go restants.',
      date: now - DAY,
      unreadCount: 0,
      archived: false,
      blocked: false,
    },
    {
      threadId: 4,
      address: '06 44 22 11 00',
      contactName: 'Hugo',
      snippet: 'Merci pour les photos !',
      date: now - 2 * DAY,
      unreadCount: 0,
      archived: false,
      blocked: false,
    },
    {
      threadId: 5,
      address: '+33 6 99 00 11 22',
      snippet: 'Colis livré demain entre 9h et 12h.',
      date: now - 3 * DAY,
      unreadCount: 0,
      archived: false,
      blocked: false,
    },
    {
      threadId: 6,
      address: '36666',
      contactName: 'Banque',
      snippet: 'Votre relevé de décembre est disponible.',
      date: now - 5 * DAY,
      unreadCount: 0,
      archived: true,
      blocked: false,
    },
  ];

  const messages: Record<number, SmsMessage[]> = {
    1: [
      msg(1, '06 12 34 56 78', 'Maman', 'Tu viens dimanche ?', now - 2 * DAY, 'inbox', true),
      msg(1, '06 12 34 56 78', 'Maman', 'Oui, je ramène le dessert', now - 2 * DAY + 5 * MIN, 'sent', true),
      msg(1, '06 12 34 56 78', 'Maman', 'Parfait !', now - DAY, 'inbox', true),
      msg(1, '06 12 34 56 78', 'Maman', 'Le magasin ferme à 20h', now - 13 * MIN, 'inbox', false),
      msg(1, '06 12 34 56 78', 'Maman', "N'oublie pas le pain en rentrant 😊", now - 12 * MIN, 'inbox', false),
    ],
    2: [
      msg(2, '07 98 76 54 32', 'Léa', 'Salut ! Toujours dispo ce soir ?', now - 2 * HOUR, 'sent', true),
      msg(2, '07 98 76 54 32', 'Léa', 'On se retrouve à 19h au ciné ?', now - 1 * HOUR, 'inbox', false),
    ],
    3: [
      msg(3, '3244', 'Free', 'Votre forfait : 12,4 Go restants.', now - DAY, 'inbox', true),
    ],
    4: [
      msg(4, '06 44 22 11 00', 'Hugo', 'T’as vu les photos du week-end ?', now - 2 * DAY - 30 * MIN, 'inbox', true),
      msg(4, '06 44 22 11 00', 'Hugo', 'Trop belles, merci !', now - 2 * DAY - 25 * MIN, 'sent', true),
      msg(4, '06 44 22 11 00', 'Hugo', 'Merci pour les photos !', now - 2 * DAY, 'inbox', true),
    ],
    5: [
      msg(5, '+33 6 99 00 11 22', undefined, 'Colis livré demain entre 9h et 12h.', now - 3 * DAY, 'inbox', true),
    ],
    6: [
      msg(6, '36666', 'Banque', 'Votre relevé de décembre est disponible.', now - 5 * DAY, 'inbox', true),
    ],
  };

  return {
    conversations,
    messages,
    blocked: new Set<string>(),
    contacts: [
      { name: 'Maman', number: '06 12 34 56 78' },
      { name: 'Léa', number: '07 98 76 54 32' },
      { name: 'Hugo', number: '06 44 22 11 00' },
      { name: 'Papa', number: '06 78 90 12 34' },
      { name: 'Sarah', number: '07 11 22 33 44' },
      { name: 'Karim', number: '06 55 66 77 88' },
    ],
    nextMessageId,
    nextThreadId: conversations.length + 10,
    notificationPrivate: false,
  };
}
