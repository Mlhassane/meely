import type { SmsMessage } from '../types';
import { parseReaction } from '../utils/reactions';
import { GROQ_API_KEY } from '../config.local';

/**
 * Suggestions de réponses via IA cloud (optionnel).
 * Priorité : clé saisie dans les Réglages (OpenAI) →
 * clé Groq du fichier local `src/config.local.ts` (généré depuis `.env.local`).
 * Sans clé ou en cas d'échec/timeout, repli sur les suggestions locales
 * (voir utils/suggestions) : l'appelant ne doit jamais bloquer l'interface.
 */

const TIMEOUT_MS = 8000;

const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = 'gpt-4o-mini';
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-20b';

/** Une clé Groq est-elle configurée localement (.env.local) ? */
export const hasEnvAiKey = GROQ_API_KEY.length > 0;

interface AiProvider {
  endpoint: string;
  model: string;
  apiKey: string;
}

function resolveProvider(userApiKey: string): AiProvider | null {
  if (userApiKey) {
    return {
      endpoint: OPENAI_ENDPOINT,
      model: OPENAI_MODEL,
      apiKey: userApiKey,
    };
  }
  if (GROQ_API_KEY) {
    return {
      endpoint: GROQ_ENDPOINT,
      model: GROQ_MODEL,
      apiKey: GROQ_API_KEY,
    };
  }
  return null;
}

/** Demande au modèle 3 réponses courtes au dernier message du fil. */
export async function suggestRepliesCloud(
  messages: SmsMessage[],
  userApiKey: string,
): Promise<string[] | null> {
  const visible = messages
    .filter(m => !parseReaction(m.body))
    .slice(-8);
  const last = visible[visible.length - 1];
  if (!last || last.type !== 'inbox') return null;

  const provider = resolveProvider(userApiKey);
  if (!provider) return null;

  const transcript = visible
    .map(m => `${m.type === 'inbox' ? 'Eux' : 'Moi'} : ${m.body}`)
    .join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(provider.endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.7,
        messages: [
          {
            role: 'system',
            content:
              'Tu suggères des réponses SMS courtes en français décontracté, adaptées au dernier message. Réponds UNIQUEMENT avec un tableau JSON de 3 chaînes brèves, sans aucun texte autour.',
          },
          { role: 'user', content: transcript },
        ],
      }),
    });

    if (!response.ok) return null;

    const data: unknown = await response.json();
    const content =
      (data as { choices?: { message?: { content?: string } }[] })
        ?.choices?.[0]?.message?.content ?? '';
    const match = /\[[\s\S]*\]/.exec(content);
    if (!match) return null;

    const parsed: unknown = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return null;

    const replies = parsed
      .filter((x): x is string => typeof x === 'string' && x.trim() !== '')
      .map(x => x.trim())
      .slice(0, 3);

    return replies.length > 0 ? replies : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
