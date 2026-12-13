import type { SmsMessage } from '../types';
import type { ReactionKey } from '../components/ReactionPicker';

/**
 * Protocole de réactions par SMS (repli classique, façon Google Messages) :
 * la réaction voyage dans un SMS ordinaire au format convenu
 *   ❤️ MeelyReact ‹hash8› «extrait du message ciblé»
 * L'app qui reçoit reconnaît le format, masque la bulle et pose le badge
 * sur le message d'origine. Dans une autre app SMS, le texte reste visible
 * tel quel — c'est assumé, le SMS ne transporte aucun champ « réaction ».
 * Le retrait utilise le même format préfixé de `-off`, sans glyphe.
 */

export const REACTION_GLYPHS: Record<ReactionKey, string> = {
  thumbsUp: '👍',
  heart: '❤️',
  laugh: '😂',
  wow: '😮',
  sad: '😢',
  angry: '😠',
};

const GLYPH_TO_KEY: Record<string, ReactionKey> = Object.fromEntries(
  Object.entries(REACTION_GLYPHS).map(([key, glyph]) => [glyph, key]),
) as Record<string, ReactionKey>;

function normalize(body: string): string {
  return body.trim().replace(/\s+/g, ' ');
}

/** FNV-1a 32 bits sur le texte normalisé → 8 caractères hexadécimaux, stable entre appareils. */
export function reactionHash(body: string): string {
  const text = normalize(body);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    // eslint-disable-next-line no-bitwise -- FNV-1a volontaire
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // eslint-disable-next-line no-bitwise -- FNV-1a volontaire
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function snippetOf(body: string): string {
  const flat = normalize(body);
  return flat.length <= 40 ? flat : `${flat.slice(0, 40)}…`;
}

/** Formate le SMS de réaction (`key` non nul) ou de retrait (`key` nul). */
export function formatReaction(
  key: ReactionKey | null,
  targetBody: string,
): string {
  const hash = reactionHash(targetBody);
  const snippet = snippetOf(targetBody);
  return key == null
    ? `MeelyReact-off ‹${hash}› «${snippet}»`
    : `${REACTION_GLYPHS[key]} MeelyReact ‹${hash}› «${snippet}»`;
}

export interface ParsedReaction {
  /** Glyphe converti en clé ; `null` = retrait de la réaction. */
  key: ReactionKey | null;
  hash: string;
}

const REACTION_RE =
  /^(?:(\S+) )?MeelyReact(-off)? ‹([0-9a-f]{8})› «[\s\S]*»$/;

/** Reconnaît un SMS de réaction ; `null` si ce n'en est pas un. */
export function parseReaction(body: string): ParsedReaction | null {
  const match = REACTION_RE.exec(body.trim());
  if (!match) return null;

  const [, glyph, off, hash] = match;

  if (off) {
    return glyph ? null : { key: null, hash };
  }

  if (!glyph) return null;
  const key = GLYPH_TO_KEY[glyph];
  return key ? { key, hash } : null;
}

/**
 * Sépare les SMS de réaction des messages normaux d'un fil (chronologique)
 * et résout leurs badges : chaque réaction est associée au message de même
 * hash le plus proche dans le temps ; la dernière réaction sur une cible
 * gagne, un retrait l'efface.
 */
export function extractReactions(messages: SmsMessage[]): {
  visible: SmsMessage[];
  byId: Map<number, ReactionKey>;
} {
  const visible: SmsMessage[] = [];
  const reactions: { parsed: ParsedReaction; date: number }[] = [];

  for (const message of messages) {
    const parsed = parseReaction(message.body);
    if (parsed) {
      reactions.push({ parsed, date: message.date });
    } else {
      visible.push(message);
    }
  }

  const byId = new Map<number, ReactionKey>();
  if (reactions.length === 0) return { visible, byId };

  const byHash = new Map<string, SmsMessage[]>();
  for (const message of visible) {
    const hash = reactionHash(message.body);
    const list = byHash.get(hash);
    if (list) list.push(message);
    else byHash.set(hash, [message]);
  }

  reactions.sort((a, b) => a.date - b.date);

  for (const { parsed, date } of reactions) {
    const candidates = byHash.get(parsed.hash);
    if (!candidates?.length) continue;

    let best = candidates[0];
    let bestDelta = Math.abs(best.date - date);
    for (const candidate of candidates) {
      const delta = Math.abs(candidate.date - date);
      if (delta < bestDelta) {
        best = candidate;
        bestDelta = delta;
      }
    }

    if (parsed.key == null) byId.delete(best.id);
    else byId.set(best.id, parsed.key);
  }

  return { visible, byId };
}
