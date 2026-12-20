/** Types partagés de meely. */

/** Type d'un message, aligné sur les constantes Android du fournisseur SMS. */
export type MessageType = 'inbox' | 'sent' | 'draft' | 'outbox' | 'failed';

/** Effet d'envoi iMessage-like choisi au long-press sur Envoyer. */
export type MessageEffect =
  | 'slam'
  | 'gentle'
  | 'confetti'
  | 'balloons'
  | 'fireworks'
  | 'none';

export interface SmsMessage {
  id: number;
  threadId: number;
  address: string;
  contactName?: string;
  body: string;
  /** Date en millisecondes (epoch). */
  date: number;
  type: MessageType;
  read: boolean;
  /** Accusé d'envoi/livraison (messages envoyés, Android). */
  status?: 'sent' | 'delivered' | 'failed';
  /** Effet d'entrée choisi à l'envoi (optimiste uniquement, absent = lancement par défaut). */
  effect?: MessageEffect;
}

export interface Conversation {
  threadId: number;
  address: string;
  contactName?: string;
  snippet: string;
  /** Date du dernier message, en millisecondes. */
  date: number;
  unreadCount: number;
  archived: boolean;
  pinned?: boolean;
  /** Notifications de ce fil coupées. */
  muted?: boolean;
  blocked: boolean;
}

/** Contact du carnet d'adresses du téléphone. */
export interface Contact {
  name: string;
  number: string;
}

/** Préférence de thème : suivre le système, ou forcer clair/sombre. */
export type ThemeMode = 'system' | 'light' | 'dark';

/** Taille de texte d'un fil : petit / moyen / grand. */
export type ThreadTextSize = 's' | 'm' | 'l';

/** Une entrée de la pile de navigation. */
export type Route =
  | { name: 'inbox' }
  | {
      name: 'conversation';
      threadId: number;
      address: string;
      contactName?: string;
      /** Message à mettre en évidence en ouvrant le fil (résultat de recherche). */
      focusMessageId?: number;
    }
  | {
      name: 'conversation-settings';
      threadId: number;
      address: string;
      contactName?: string;
    }
  | { name: 'search' }
  | { name: 'settings' };
