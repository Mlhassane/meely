import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';
import type { Conversation, ThemeMode } from '../types';
import { normalizeAddress } from '../utils/phone';

const THEME_KEY = 'meely.theme.v1';
const CONVERSATIONS_KEY = 'meely.conversations.v1';

/** Charge la préférence de thème (système par défaut). */
export async function loadThemeMode(): Promise<ThemeMode> {
  try {
    const raw = await AsyncStorage.getItem(THEME_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

/** Sauvegarde la préférence de thème. */
export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_KEY, mode);
  } catch {
    // Une erreur de sauvegarde ne doit pas casser l'app.
  }
}

/**
 * Dernières conversations persistées. Sert à afficher la boîte de réception
 * instantanément au démarrage à froid, avant le scan natif des SMS.
 */
export async function loadPersistedConversations(): Promise<
  Conversation[] | null
> {
  try {
    const raw = await AsyncStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Conversation[]) : null;
  } catch {
    return null;
  }
}

/** Sauvegarde glissante des conversations (best effort). */
export async function savePersistedConversations(
  list: Conversation[],
): Promise<void> {
  try {
    await AsyncStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(list));
  } catch {
    // Le cache persisté est optionnel.
  }
}

/* ------------------------------------------------------------------ */
/* Brouillons par conversation                                        */
/* ------------------------------------------------------------------ */

/** Clé de stockage stable d'un fil (id natif, sinon adresse normalisée). */
export function threadStorageKey(threadId: number, address: string): string {
  return threadId >= 0 ? `t${threadId}` : `a${normalizeAddress(address)}`;
}

const DRAFT_PREFIX = 'meely.draft.';

/** Brouillon en cours du fil, ou chaîne vide si aucun. */
export async function loadDraft(
  threadId: number,
  address: string,
): Promise<string> {
  try {
    return (
      (await AsyncStorage.getItem(
        DRAFT_PREFIX + threadStorageKey(threadId, address),
      )) ?? ''
    );
  } catch {
    return '';
  }
}

/** Sauvegarde le brouillon du fil (texte vide = suppression). */
export async function saveDraft(
  threadId: number,
  address: string,
  text: string,
): Promise<void> {
  const key = DRAFT_PREFIX + threadStorageKey(threadId, address);
  try {
    if (text) await AsyncStorage.setItem(key, text);
    else await AsyncStorage.removeItem(key);
  } catch {
    // Best effort.
  }
}

/* ------------------------------------------------------------------ */
/* Couleur de bulle par conversation                                  */
/* ------------------------------------------------------------------ */

const THREAD_COLORS_KEY = 'meely.threadColors.v1';
const THREAD_TEXT_SIZES_KEY = 'meely.threadTextSizes.v1';
const THREAD_BGS_KEY = 'meely.threadBgs.v1';

type ThreadRecord = Record<string, string>;

async function loadRecord(storeKey: string): Promise<ThreadRecord> {
  try {
    const raw = await AsyncStorage.getItem(storeKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed != null && typeof parsed === 'object'
      ? (parsed as ThreadRecord)
      : {};
  } catch {
    return {};
  }
}

async function saveRecordValue(
  storeKey: string,
  threadKey: string,
  value: string,
): Promise<void> {
  try {
    const record = await loadRecord(storeKey);
    if (value) record[threadKey] = value;
    else delete record[threadKey];
    await AsyncStorage.setItem(storeKey, JSON.stringify(record));
  } catch {
    // Best effort.
  }
}

/** Couleurs de bulle choisies par fil (clé = threadStorageKey). */
export function loadThreadColors(): Promise<ThreadRecord> {
  return loadRecord(THREAD_COLORS_KEY);
}

/** Définit (ou efface avec `''`) la couleur de bulle d'un fil. */
export function saveThreadColor(key: string, color: string): Promise<void> {
  return saveRecordValue(THREAD_COLORS_KEY, key, color);
}

/** Tailles de texte choisies par fil (valeurs `s`/`m`/`l`). */
export function loadThreadTextSizes(): Promise<ThreadRecord> {
  return loadRecord(THREAD_TEXT_SIZES_KEY);
}

/** Définit (ou efface avec `''`) la taille de texte d'un fil. */
export function saveThreadTextSize(key: string, size: string): Promise<void> {
  return saveRecordValue(THREAD_TEXT_SIZES_KEY, key, size);
}

/** Fonds de conversation choisis par fil (valeur hexadécimale). */
export function loadThreadBgs(): Promise<ThreadRecord> {
  return loadRecord(THREAD_BGS_KEY);
}

/** Définit (ou efface avec `''`) le fond de conversation d'un fil. */
export function saveThreadBg(key: string, bg: string): Promise<void> {
  return saveRecordValue(THREAD_BGS_KEY, key, bg);
}

/* ------------------------------------------------------------------ */
/* Préférence d'effets plein écran                                    */
/* ------------------------------------------------------------------ */

const EFFECTS_KEY = 'meely.effects.v1';
const SEND_SOUND_KEY = 'meely.sendSound.v1';

export async function loadSendSoundEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SEND_SOUND_KEY)) !== '0';
  } catch {
    return true;
  }
}

export async function saveSendSoundEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(SEND_SOUND_KEY, enabled ? '1' : '0');
  } catch {
    /* Best effort. */
  }
}

/** Effets plein écran automatiques activés ? (défaut : oui). */
export async function loadEffectsEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(EFFECTS_KEY)) !== '0';
  } catch {
    return true;
  }
}

/** Sauvegarde la préférence d'effets plein écran. */
export async function saveEffectsEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(EFFECTS_KEY, enabled ? '1' : '0');
  } catch {
    // Best effort.
  }
}

/* ------------------------------------------------------------------ */
/* Clé API IA (suggestions cloud optionnelles, stockée sur l'appareil) */
/* ------------------------------------------------------------------ */

const AI_KEY = 'meely.aiKey.v1';

/** Clé API configurée par l'utilisateur, ou chaîne vide. */
export async function loadAiApiKey(): Promise<string> {
  if (Platform.OS === 'android' && NativeModules.MeelySms?.getAiApiKey) {
    try {
      const secured = await NativeModules.MeelySms.getAiApiKey();
      if (secured) return secured;
      // One-time migration from older releases that kept this value in plain
      // AsyncStorage. It is removed only after secure storage accepts it.
      const legacy = (await AsyncStorage.getItem(AI_KEY)) ?? '';
      if (legacy) {
        await NativeModules.MeelySms.saveAiApiKey(legacy);
        await AsyncStorage.removeItem(AI_KEY);
      }
      return legacy;
    } catch {
      return '';
    }
  }
  try {
    return (await AsyncStorage.getItem(AI_KEY)) ?? '';
  } catch {
    return '';
  }
}

/** Sauvegarde la clé API (vide = suppression). */
export async function saveAiApiKey(key: string): Promise<void> {
  if (Platform.OS === 'android' && NativeModules.MeelySms?.saveAiApiKey) {
    await NativeModules.MeelySms.saveAiApiKey(key);
    await AsyncStorage.removeItem(AI_KEY).catch(() => {});
    return;
  }
  try {
    if (key) await AsyncStorage.setItem(AI_KEY, key);
    else await AsyncStorage.removeItem(AI_KEY);
  } catch {
    // Best effort.
  }
}
