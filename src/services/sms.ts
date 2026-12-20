import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import type { Contact, Conversation, SmsMessage } from '../types';
import { createDemoState } from './demoData';
import { normalizeAddress, sameAddress } from '../utils/phone';
import { parseReaction, REACTION_GLYPHS } from '../utils/reactions';
import {
  loadPersistedConversations,
  savePersistedConversations,
} from './storage';

/**
 * Passerelle unique vers les SMS.
 * Android : module natif Kotlin « MeelySms ».
 * iOS / simulateur : données de démo en mémoire.
 */

interface MeelySmsNative {
  isDefaultSmsApp(): Promise<boolean>;
  requestDefaultSmsRole(): Promise<boolean>;
  hasPermissions(): Promise<boolean>;
  requestPermissions(): Promise<boolean>;
  getConversations(): Promise<Conversation[]>;
  getMessages(threadId: number, address: string): Promise<SmsMessage[]>;
  getMessagesPage(
    threadId: number,
    address: string,
    limit: number,
    beforeDate: number,
  ): Promise<SmsMessage[]>;
  sendSms(address: string, body: string): Promise<number>;
  playMessageSound(): void;
  copyText(text: string): Promise<boolean>;
  markThreadRead(threadId: number): Promise<void>;
  setArchived(threadId: number, archived: boolean): Promise<void>;
  setPinned(threadId: number, pinned: boolean): Promise<void>;
  setBlocked(address: string, blocked: boolean): Promise<void>;
  setMuted(threadId: number, muted: boolean): Promise<void>;
  getNotificationPrivate(): Promise<boolean>;
  setNotificationPrivate(value: boolean): Promise<void>;
  getAppLock(): Promise<boolean>;
  setAppLock(value: boolean): Promise<void>;
  authenticateAppLock(): Promise<boolean>;
  getBlockedAddresses(): Promise<string[]>;
  getContacts(): Promise<Contact[]>;
  deleteMessages(ids: number[]): Promise<number>;
  deleteThread(threadId: number): Promise<number>;
  searchMessages(query: string): Promise<SmsMessage[]>;
  consumeLaunchAddress(): Promise<string | null>;
  consumeBubbleOpen(): Promise<{
    threadId: number;
    address: string;
  } | null>;
  cancelConversationNotification(threadId: number): Promise<void>;
}

const native: MeelySmsNative | undefined =
  Platform.OS === 'android'
    ? (NativeModules.MeelySms as MeelySmsNative | undefined)
    : undefined;

/** Vrai si les vrais SMS sont disponibles (Android + module natif). */
export const smsSupported = native != null;

/** Événement émis à la réception d'un SMS. */
const SMS_EVENT = 'MeelySmsReceived';

/* ------------------------------------------------------------------ */
/* État de démonstration (iOS / simulateur)                           */
/* ------------------------------------------------------------------ */

const demo = createDemoState();

function demoFind(address: string): Conversation | undefined {
  return demo.conversations.find(c => sameAddress(c.address, address));
}

function demoConversations(): Conversation[] {
  return [...demo.conversations].sort((a, b) => b.date - a.date);
}

function demoMessages(threadId: number, address: string): SmsMessage[] {
  const id = threadId >= 0 ? threadId : demoFind(address)?.threadId;

  if (id == null) return [];

  return [...(demo.messages[id] ?? [])].sort((a, b) => a.date - b.date);
}

function demoSend(address: string, body: string): number {
  let conv = demoFind(address);

  if (!conv) {
    conv = {
      threadId: demo.nextThreadId++,
      address,
      snippet: body,
      date: Date.now(),
      unreadCount: 0,
      archived: false,
      blocked: false,
    };

    demo.conversations.push(conv);
    demo.messages[conv.threadId] = [];
  }

  const message: SmsMessage = {
    id: demo.nextMessageId++,
    threadId: conv.threadId,
    address: conv.address,
    contactName: conv.contactName,
    body,
    date: Date.now(),
    type: 'sent',
    read: true,
  };

  demo.messages[conv.threadId] = [
    ...(demo.messages[conv.threadId] ?? []),
    message,
  ];

  conv.snippet = body;
  conv.date = message.date;

  return conv.threadId;
}

/** Réaligne l'aperçu d'un fil de démo après une suppression. */
function demoRefreshConversation(threadId: number) {
  const conv = demo.conversations.find(c => c.threadId === threadId);
  if (!conv) return;

  const list = demo.messages[threadId] ?? [];
  const last = list[list.length - 1];

  if (last) {
    conv.snippet = last.body;
    conv.date = last.date;
  }
  conv.unreadCount = list.filter(m => m.type === 'inbox' && !m.read).length;
}

function demoDeleteMessages(ids: number[]): number {
  const wanted = new Set(ids);
  let deleted = 0;

  for (const key of Object.keys(demo.messages)) {
    const threadId = Number(key);
    const list = demo.messages[threadId] ?? [];
    const next = list.filter(message => !wanted.has(message.id));

    deleted += list.length - next.length;
    demo.messages[threadId] = next;

    if (next.length !== list.length) demoRefreshConversation(threadId);
  }

  return deleted;
}

function demoDeleteThread(threadId: number): number {
  const index = demo.conversations.findIndex(c => c.threadId === threadId);
  if (index < 0) return 0;

  const count = (demo.messages[threadId] ?? []).length;

  demo.conversations.splice(index, 1);
  delete demo.messages[threadId];

  return count;
}

/* ------------------------------------------------------------------ */
/* API publique                                                        */
/* ------------------------------------------------------------------ */

export function isDefaultSmsApp(): Promise<boolean> {
  return native ? native.isDefaultSmsApp() : Promise.resolve(true);
}

/** Ouvre l'écran système pour devenir l'app SMS par défaut. */
export function requestDefaultSmsRole(): Promise<boolean> {
  return native ? native.requestDefaultSmsRole() : Promise.resolve(false);
}

export function hasSmsPermissions(): Promise<boolean> {
  return native ? native.hasPermissions() : Promise.resolve(true);
}

export function requestSmsPermissions(): Promise<boolean> {
  return native ? native.requestPermissions() : Promise.resolve(true);
}

let conversationsCache: Conversation[] | null = null;

/** Charge les conversations. */
export function loadConversations(): Promise<Conversation[]> {
  if (!native) {
    const list = demoConversations();
    conversationsCache = list;
    return Promise.resolve(list);
  }

  return native.getConversations().then(list => {
    // Aperçu propre quand le dernier SMS du fil est une réaction.
    for (const conv of list) {
      const parsed = parseReaction(conv.snippet);
      if (parsed) {
        conv.snippet =
          parsed.key == null
            ? 'Réaction retirée'
            : `${REACTION_GLYPHS[parsed.key]} Réaction`;
      }
    }

    conversationsCache = list;
    savePersistedConversations(list);
    return list;
  });
}

/** Dernières conversations chargées. */
export function getCachedConversations(): Conversation[] | null {
  return conversationsCache;
}

/**
 * Remplit le cache depuis le disque (démarrage à froid) afin d'afficher la
 * boîte de réception sans attendre le scan natif des SMS.
 */
export async function hydrateConversations(): Promise<Conversation[] | null> {
  if (conversationsCache != null) return conversationsCache;

  const persisted = await loadPersistedConversations();

  if (persisted != null && conversationsCache == null) {
    conversationsCache = persisted;
  }

  return conversationsCache;
}

/* Messages : cache mémoire pour éviter le clignotement au (re)montage.
   Chaque entrée est datée : un fil rouvert peu après sa dernière lecture
   n'a pas besoin d'un nouveau scan natif. */

const messagesCache = new Map<string, { list: SmsMessage[]; at: number }>();

function messagesKey(threadId: number, address: string): string {
  return threadId >= 0 ? `t${threadId}` : `a${normalizeAddress(address)}`;
}

/** Derniers messages chargés pour ce fil, ou null si jamais chargés. */
export function getCachedMessages(
  threadId: number,
  address: string,
): SmsMessage[] | null {
  return messagesCache.get(messagesKey(threadId, address))?.list ?? null;
}

/** Le cache de ce fil date de moins de `maxAgeMs` ? */
export function isMessagesCacheFresh(
  threadId: number,
  address: string,
  maxAgeMs: number,
): boolean {
  const entry = messagesCache.get(messagesKey(threadId, address));
  return entry != null && Date.now() - entry.at < maxAgeMs;
}

/** threadId < 0 : conversation nouvelle, on cherche par adresse. */
export function loadMessages(
  threadId: number,
  address: string,
): Promise<SmsMessage[]> {
  const request = native
    ? native.getMessages(threadId, address)
    : Promise.resolve(demoMessages(threadId, address));

  return request.then(list => {
    const entry = { list, at: Date.now() };
    messagesCache.set(messagesKey(threadId, address), entry);

    // Un fil « nouveau » (threadId < 0) devient un vrai fil après création :
    // on met aussi en cache sous son identifiant réel pour éviter un rechargement.
    if (list.length > 0 && list[0].threadId >= 0) {
      messagesCache.set(`t${list[0].threadId}`, entry);
    }

    return list;
  });
}

/** Met à jour le cache mémoire du fil (fenêtre paginée déjà affichée). */
export function putMessagesCache(
  threadId: number,
  address: string,
  list: SmsMessage[],
): void {
  const entry = { list, at: Date.now() };
  messagesCache.set(messagesKey(threadId, address), entry);

  if (list.length > 0 && list[0].threadId >= 0) {
    messagesCache.set(`t${list[0].threadId}`, entry);
  }
}

/**
 * Page de messages d'un fil : les `limit` plus récents avant `beforeDate`
 * (0 = depuis les plus récents), en ordre chronologique.
 * Repli sur le chargement complet si le binaire natif n'a pas encore la
 * méthode paginée (avant rebuild).
 */
export function loadMessagesPage(
  threadId: number,
  address: string,
  beforeDate: number,
  limit: number,
): Promise<SmsMessage[]> {
  if (!native) {
    const all = [...demoMessages(threadId, address)].sort(
      (a, b) => a.date - b.date,
    );
    const filtered =
      beforeDate > 0 ? all.filter(m => m.date < beforeDate) : all;
    return Promise.resolve(filtered.slice(-limit));
  }

  if (typeof native.getMessagesPage !== 'function') {
    return loadMessages(threadId, address);
  }

  return native.getMessagesPage(threadId, address, limit, beforeDate);
}

/** Envoie un SMS et renvoie l'identifiant de conversation. */
export function sendSms(address: string, body: string): Promise<number> {
  return native
    ? native.sendSms(address, body)
    : Promise.resolve(demoSend(address, body));
}

/** Joue le retour sonore natif après que le système a accepté l'envoi. */
export function playMessageSound(): void {
  try {
    native?.playMessageSound?.();
  } catch {
    /* Le son reste facultatif. */
  }
}

export function markRead(threadId: number): Promise<void> {
  if (native) {
    return native.markThreadRead(threadId).then(() => {
      // Le badge de la liste doit tomber dès la lecture, sans attendre
      // le prochain scan natif des conversations.
      const conv = conversationsCache?.find(c => c.threadId === threadId);
      if (conv) conv.unreadCount = 0;
      // La bulle/notification du fil se referme dès la lecture.
      native.cancelConversationNotification(threadId).catch(() => {});
    });
  }

  const conv = demo.conversations.find(c => c.threadId === threadId);

  if (conv) {
    conv.unreadCount = 0;

    for (const message of demo.messages[threadId] ?? []) {
      message.read = true;
    }
  }

  return Promise.resolve();
}

/** Copie un texte dans le presse-papiers système. */
export function copyTextToClipboard(text: string): Promise<boolean> {
  return native ? native.copyText(text) : Promise.resolve(false);
}

export function setArchived(
  threadId: number,
  archived: boolean,
): Promise<void> {
  if (native) return native.setArchived(threadId, archived);

  const conv = demo.conversations.find(c => c.threadId === threadId);

  if (conv) conv.archived = archived;

  return Promise.resolve();
}

export function setPinned(threadId: number, pinned: boolean): Promise<void> {
  if (native) {
    return native.setPinned(threadId, pinned).then(() => {
      const conv = conversationsCache?.find(c => c.threadId === threadId);
      if (conv) conv.pinned = pinned;
    });
  }

  const conv = demo.conversations.find(c => c.threadId === threadId);
  if (conv) conv.pinned = pinned;

  return Promise.resolve();
}

export function setBlocked(address: string, blocked: boolean): Promise<void> {
  if (native) return native.setBlocked(address, blocked);

  const key = normalizeAddress(address);

  if (blocked) demo.blocked.add(key);
  else demo.blocked.delete(key);

  for (const conv of demo.conversations) {
    if (sameAddress(conv.address, address)) {
      conv.blocked = blocked;
    }
  }

  return Promise.resolve();
}

export function getBlockedAddresses(): Promise<string[]> {
  return native
    ? native.getBlockedAddresses()
    : Promise.resolve([...demo.blocked]);
}

/** Coupe (ou rétablit) les notifications d'une conversation. */
export function setMuted(
  threadId: number,
  muted: boolean,
): Promise<void> {
  if (native) {
    return native.setMuted(threadId, muted).then(() => {
      const conv = conversationsCache?.find(c => c.threadId === threadId);
      if (conv) conv.muted = muted;
    });
  }

  const conv = demo.conversations.find(c => c.threadId === threadId);
  if (conv) conv.muted = muted;

  return Promise.resolve();
}

/** Contenu des notifications masqué sur l'écran verrouillé ? */
export function getNotificationPrivate(): Promise<boolean> {
  return native
    ? native.getNotificationPrivate()
    : Promise.resolve(demo.notificationPrivate);
}

export function setNotificationPrivate(value: boolean): Promise<void> {
  if (native) return native.setNotificationPrivate(value);

  demo.notificationPrivate = value;
  return Promise.resolve();
}

/* Verrou d'app (mode démo : simple mémoire, pas de biométrie). */
let demoAppLock = false;

export function getAppLock(): Promise<boolean> {
  return native ? native.getAppLock() : Promise.resolve(demoAppLock);
}

export function setAppLock(value: boolean): Promise<void> {
  if (native) return native.setAppLock(value);

  demoAppLock = value;
  return Promise.resolve();
}

/** Demande le code/empreinte du téléphone. Résout true si déverrouillé. */
export function authenticateAppLock(): Promise<boolean> {
  return native ? native.authenticateAppLock() : Promise.resolve(true);
}

/** Contacts du carnet d'adresses (nom + numéro). */
export function getContacts(): Promise<Contact[]> {
  return native ? native.getContacts() : Promise.resolve(demo.contacts);
}

/** Supprime des messages par identifiant. Renvoie le nombre supprimé. */
export function deleteMessages(ids: number[]): Promise<number> {
  if (native) return native.deleteMessages(ids);

  messagesCache.clear();
  return Promise.resolve(demoDeleteMessages(ids));
}

/** Supprime une conversation entière. Renvoie le nombre de messages supprimés. */
export function deleteThread(threadId: number): Promise<number> {
  if (!native) {
    messagesCache.clear();
    return Promise.resolve(demoDeleteThread(threadId));
  }

  return native.deleteThread(threadId).then(deleted => {
    messagesCache.clear();

    if (conversationsCache) {
      const index = conversationsCache.findIndex(
        conv => conv.threadId === threadId,
      );
      if (index >= 0) conversationsCache.splice(index, 1);
    }

    return deleted;
  });
}

export function searchMessages(query: string): Promise<SmsMessage[]> {
  if (native) return native.searchMessages(query);

  const q = query.trim().toLowerCase();

  if (!q) return Promise.resolve([]);

  const all = Object.values(demo.messages).flat();

  return Promise.resolve(
    all
      .filter(
        message =>
          message.body.toLowerCase().includes(q) ||
          message.address.toLowerCase().includes(q) ||
          (message.contactName ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.date - a.date)
      .slice(0, 100),
  );
}

/** Adresse reçue via un lien sms: (notification ou ACTION_SENDTO). */
export function consumeLaunchAddress(): Promise<string | null> {
  return native ? native.consumeLaunchAddress() : Promise.resolve(null);
}

/** Fil cible d'une ouverture via la bulle Android, consommé une seule fois. */
export function consumeBubbleOpen(): Promise<{
  threadId: number;
  address: string;
} | null> {
  return native ? native.consumeBubbleOpen() : Promise.resolve(null);
}

/** Ferme la notification (et la bulle) d'un fil qui vient d'être lu. */
export function cancelConversationNotification(
  threadId: number,
): Promise<void> {
  return native
    ? native.cancelConversationNotification(threadId)
    : Promise.resolve();
}

/** S'abonne aux SMS reçus. Renvoie la fonction de désabonnement. */
export function onSmsReceived(callback: (threadId: number) => void): () => void {
  const sub = DeviceEventEmitter.addListener(SMS_EVENT, (threadId: number) => {
    // Un nouveau SMS rend les fils en cache périmés.
    messagesCache.clear();
    callback(threadId);
  });

  return () => sub.remove();
}
