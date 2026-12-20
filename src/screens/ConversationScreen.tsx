import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Dimensions,
  FlatList,
  Keyboard,
  Linking,
  PanResponder,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { BlurView } from '@react-native-community/blur';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageSquare,
  Phone,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  Easing as ReanimatedEasing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Avatar } from '../components/Avatar';
import { Composer } from '../components/Composer';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { PressableScale } from '../components/PressableScale';
import { MessageBubble } from '../components/MessageBubble';
import type { ReactionKey } from '../components/ReactionPicker';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  copyTextToClipboard,
  deleteMessages,
  getCachedMessages,
  isMessagesCacheFresh,
  loadMessagesPage,
  markRead,
  onSmsReceived,
  playMessageSound,
  putMessagesCache,
  sendSms,
} from '../services/sms';
import { useThemeMode } from '../store/appStore';
import {
  loadAiApiKey,
  loadDraft,
  loadThreadBgs,
  loadThreadColors,
  loadThreadTextSizes,
  saveDraft,
  saveThreadColor,
  saveThreadTextSize,
  threadStorageKey,
} from '../services/storage';
import { useTheme } from '../theme';
import type { MessageEffect, SmsMessage } from '../types';
import { formatDaySeparator, formatTime } from '../utils/date';
import {
  buildConversationItems,
  type ConversationItem,
} from '../utils/messages';
import {
  extractReactions,
  formatReaction,
  parseReaction,
} from '../utils/reactions';
import { detectEffectForText } from '../utils/effects';
import { hasEnvAiKey, suggestRepliesCloud } from '../services/ai';
import { suggestReplies } from '../utils/suggestions';
import { displayName } from '../utils/phone';

interface Props {
  threadId: number;
  address: string;
  contactName?: string;
  /** Message à mettre en évidence à l'ouverture (résultat de recherche). */
  focusMessageId?: number;
  onBack: () => void;
  onOpenSettings: () => void;
  onThreadCreated: (threadId: number) => void;
}

const PENDING_WINDOW_MS = 60_000;

/** Messages chargés par page : la dernière page à l'ouverture, puis par tranches en scrollant vers le haut. */
const PAGE_SIZE = 100;

/** Convertit une couleur hexadécimale en rgba. */
function withAlpha(hex: string, alpha: number) {
  const value = hex.replace('#', '');

  const normalized =
    value.length === 3
      ? value
          .split('')
          .map(char => char + char)
          .join('')
      : value;

  const red = parseInt(normalized.slice(0, 2), 16);
  const green = parseInt(normalized.slice(2, 4), 16);
  const blue = parseInt(normalized.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

/** Fusionne deux fenêtres du même fil en dédupliquant par id, tri chronologique. */
function mergeMessages(a: SmsMessage[], b: SmsMessage[]): SmsMessage[] {
  const byId = new Map<number, SmsMessage>();
  for (const m of a) byId.set(m.id, m);
  for (const m of b) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => x.date - y.date || x.id - y.id);
}

/* ------------------------------------------------------------------ */
/* Confettis plein écran (effet « Confettis » façon iMessage)          */
/* ------------------------------------------------------------------ */

const CONFETTI_COLORS = [
  '#0A84FF',
  '#FF6B9D',
  '#FFD60A',
  '#30D158',
  '#BF5AF2',
  '#FF9F0A',
];

interface ConfettiPieceConfig {
  x: number;
  drift: number;
  spin: number;
  size: number;
  rect: boolean;
  color: string;
  duration: number;
  delay: number;
}

function ConfettiPiece({
  config,
  height,
}: {
  config: ConfettiPieceConfig;
  height: number;
}) {
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = withDelay(
      config.delay,
      withTiming(1, {
        duration: config.duration,
        easing: ReanimatedEasing.linear,
      }),
    );
  }, [p, config]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.75, 1], [1, 1, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(p.value, [0, 1], [-24, height + 40]),
      },
      {
        translateX: interpolate(p.value, [0, 1], [0, config.drift]),
      },
      {
        rotate: `${interpolate(p.value, [0, 1], [0, config.spin])}deg`,
      },
    ],
  }));

  return (
    <Reanimated.View
      style={[
        {
          position: 'absolute',
          left: config.x,
          top: 0,
          width: config.size,
          height: config.rect ? config.size * 0.5 : config.size,
          borderRadius: config.rect ? 2 : config.size / 2,
          backgroundColor: config.color,
        },
        animatedStyle,
      ]}
    />
  );
}

/** Pluie de confettis déclenchée à l'envoi. */
function ConfettiBurst({ onDone }: { onDone: () => void }) {
  const { width, height } = Dimensions.get('window');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const pieces = useMemo<ConfettiPieceConfig[]>(
    () =>
      Array.from({ length: 36 }, () => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * 180,
        spin: (Math.random() - 0.5) * 1080,
        size: 6 + Math.random() * 7,
        rect: Math.random() > 0.5,
        color:
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        duration: 1300 + Math.random() * 600,
        delay: Math.random() * 250,
      })),
    [width],
  );

  useEffect(() => {
    const timer = setTimeout(() => doneRef.current(), 2400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        elevation: 40,
      }}
    >
      {pieces.map((config, i) => (
        <ConfettiPiece key={i} config={config} height={height} />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Ballons qui montent (effet « Ballons »)                             */
/* ------------------------------------------------------------------ */

interface BalloonConfig {
  x: number;
  drift: number;
  sway: number;
  w: number;
  h: number;
  color: string;
  duration: number;
  delay: number;
}

function BalloonPiece({
  config,
  height,
}: {
  config: BalloonConfig;
  height: number;
}) {
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = withDelay(
      config.delay,
      withTiming(1, {
        duration: config.duration,
        easing: ReanimatedEasing.linear,
      }),
    );
  }, [p, config]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.85, 1], [1, 1, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(
          p.value,
          [0, 1],
          [height + 60, -(config.h + 60)],
        ),
      },
      {
        translateX: interpolate(p.value, [0, 1], [0, config.drift]),
      },
      {
        rotate: `${interpolate(p.value, [0, 0.5, 1], [0, config.sway, 0])}deg`,
      },
    ],
  }));

  return (
    <Reanimated.View
      style={[
        {
          position: 'absolute',
          left: config.x,
          top: 0,
          width: config.w,
          alignItems: 'center',
        },
        animatedStyle,
      ]}
    >
      <View
        style={{
          width: config.w,
          height: config.h,
          borderRadius: config.w / 2,
          backgroundColor: config.color,
        }}
      />
      <View
        style={{
          width: 6,
          height: 6,
          marginTop: -3,
          backgroundColor: config.color,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          width: 1,
          height: 26,
          backgroundColor: 'rgba(255,255,255,0.35)',
        }}
      />
    </Reanimated.View>
  );
}

/** Ballons colorés qui s’envolent (effet d’envoi « Ballons »). */
function BalloonsBurst({ onDone }: { onDone: () => void }) {
  const { width, height } = Dimensions.get('window');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const pieces = useMemo<BalloonConfig[]>(
    () =>
      Array.from({ length: 12 }, () => {
        const w = 38 + Math.random() * 22;
        return {
          x: Math.random() * Math.max(1, width - 60),
          drift: (Math.random() - 0.5) * 140,
          sway: (Math.random() - 0.5) * 16,
          w,
          h: w * 1.25,
          color:
            CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          duration: 2800 + Math.random() * 1000,
          delay: Math.random() * 500,
        };
      }),
    [width],
  );

  useEffect(() => {
    const timer = setTimeout(() => doneRef.current(), 4200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        elevation: 40,
      }}
    >
      {pieces.map((config, i) => (
        <BalloonPiece key={i} config={config} height={height} />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Feux d’artifice (effet « Feux d’artifice »)                         */
/* ------------------------------------------------------------------ */

interface SparkConfig {
  dx: number;
  dy: number;
  size: number;
  color: string;
}

function Spark({
  x,
  y,
  spark,
  delay,
}: {
  x: number;
  y: number;
  spark: SparkConfig;
  delay: number;
}) {
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = withDelay(
      delay,
      withTiming(1, {
        duration: 1150,
        easing: ReanimatedEasing.linear,
      }),
    );
  }, [p, delay]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.5, 1], [1, 1, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateX: interpolate(p.value, [0, 1], [0, spark.dx]),
      },
      {
        translateY: interpolate(p.value, [0, 1], [0, spark.dy + 90]),
      },
      {
        scale: interpolate(p.value, [0, 1], [1, 0.4]),
      },
    ],
  }));

  return (
    <Reanimated.View
      style={[
        {
          position: 'absolute',
          left: x,
          top: y,
          width: spark.size,
          height: spark.size,
          borderRadius: spark.size / 2,
          backgroundColor: spark.color,
        },
        animatedStyle,
      ]}
    />
  );
}

function Firework({ x, y, delay }: { x: number; y: number; delay: number }) {
  const sparks = useMemo<SparkConfig[]>(
    () =>
      Array.from({ length: 22 }, () => {
        const angle = Math.random() * Math.PI * 2;
        const dist = 70 + Math.random() * 150;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          size: 3 + Math.random() * 4,
          color:
            CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        };
      }),
    [],
  );

  return (
    <>
      {sparks.map((spark, i) => (
        <Spark key={i} x={x} y={y} spark={spark} delay={delay} />
      ))}
    </>
  );
}

/** Trois gerbes qui éclatent (effet d’envoi « Feux d’artifice »). */
function FireworksBurst({ onDone }: { onDone: () => void }) {
  const { width, height } = Dimensions.get('window');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const bursts = useMemo(
    () => [
      { x: width * (0.25 + Math.random() * 0.2), y: height * 0.28, delay: 0 },
      { x: width * (0.55 + Math.random() * 0.25), y: height * 0.2, delay: 350 },
      { x: width * (0.35 + Math.random() * 0.3), y: height * 0.38, delay: 700 },
    ],
    [width, height],
  );

  useEffect(() => {
    const timer = setTimeout(() => doneRef.current(), 2600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        elevation: 40,
      }}
    >
      {bursts.map((burst, i) => (
        <Firework key={i} {...burst} />
      ))}
    </View>
  );
}

export function ConversationScreen({
  threadId,
  address,
  contactName,
  focusMessageId,
  onBack,
  onOpenSettings,
  onThreadCreated,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const keyboardStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.value,
  }));
  const reduceMotion = useReduceMotion();
  const { effectsEnabled, sendSoundEnabled, dark } = useThemeMode();

  const listRef = useRef<FlatList<ConversationItem>>(null);
  const pinned = useRef(true);
  const loadingOlderRef = useRef(false);
  const cloudForRef = useRef(-1);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fxCursorRef = useRef<number | null>(null);

  const [messages, setMessages] = useState<SmsMessage[]>(
    () => getCachedMessages(threadId, address) ?? [],
  );
  const [freshIncomingIds, setFreshIncomingIds] = useState<Set<number>>(
    () => new Set(),
  );
  const knownMessageIds = useRef(new Set(messages.map(message => message.id)));
  const [loaded, setLoaded] = useState(
    () => getCachedMessages(threadId, address) != null,
  );
  const [outgoing, setOutgoing] = useState<SmsMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [effectOpen, setEffectOpen] = useState(false);
  const [screenFx, setScreenFx] = useState<{
    kind: 'confetti' | 'balloons' | 'fireworks';
    key: number;
  } | null>(null);
  const [bubbleColor, setBubbleColor] = useState<string | null>(null);
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [textScale, setTextScale] = useState(1);
  const [bgColor, setBgColor] = useState<string | null>(null);
  const [pendingReactions, setPendingReactions] = useState<
    Record<number, ReactionKey | null>
  >({});
  // Message mis en évidence après un saut depuis la recherche.
  const [highlightId, setHighlightId] = useState<number | null>(null);
  // Messages échoués renvoyés avec succès : masqués localement en attendant
  // qu'une API native puisse les supprimer du fournisseur SMS.
  const [hiddenIds, setHiddenIds] = useState<Set<number>>(() => new Set());
  // Mode sélection multiple (entré depuis le menu d'une bulle).
  const [selectedIds, setSelectedIds] = useState<Set<number>>(
    () => new Set(),
  );
  // Message cité dans le composer (réponse).
  const [replyTo, setReplyTo] = useState<SmsMessage | null>(null);

  const name = displayName(contactName, address);

  const load = useCallback(async (animateIncoming = false) => {
    try {
      // Dernière page seulement : fusionnée à la fenêtre déjà affichée
      // (les pages anciennes éventuellement chargées sont conservées).
      const page = await loadMessagesPage(threadId, address, 0, PAGE_SIZE);

      if (animateIncoming) {
        const arrived = page
          .filter(message => message.type === 'inbox' && !knownMessageIds.current.has(message.id))
          .map(message => message.id);
        if (arrived.length) {
          setFreshIncomingIds(prev => new Set([...prev, ...arrived].slice(-24)));
        }
      }
      page.forEach(message => knownMessageIds.current.add(message.id));

      setMessages(prev => {
        const merged = mergeMessages(prev, page);
        putMessagesCache(threadId, address, merged);
        return merged;
      });
      setHasMoreOlder(page.length >= PAGE_SIZE);

      // Fil ouvert = lu, y compris pour les messages arrivés entre-temps.
      if (threadId >= 0) markRead(threadId).catch(() => {});
    } catch {
      setError('Impossible de charger cette conversation.');
    } finally {
      setLoaded(true);
    }
  }, [threadId, address]);

  // Défilement vers le haut : charge la page de messages suivante (plus anciens).
  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current || !hasMoreOlder) return;

    const oldest = messages[0];
    if (!oldest) return;

    loadingOlderRef.current = true;
    try {
      const page = await loadMessagesPage(
        threadId,
        address,
        oldest.date,
        PAGE_SIZE,
      );

      if (page.length < PAGE_SIZE) {
        setHasMoreOlder(false);
      }

      if (page.length > 0) {
        setMessages(prev => {
          const merged = mergeMessages(prev, page);
          putMessagesCache(threadId, address, merged);
          return merged;
        });
      }
    } catch {
      // Échec silencieux : nouvel essai au prochain défilement en haut.
    } finally {
      loadingOlderRef.current = false;
    }
  }, [threadId, address, messages, hasMoreOlder]);

  useEffect(() => {
    // Cache mémoire récent : pas la peine de re-scanner le fil natif, la
    // liste affichée est déjà à jour (les SMS entrants invalident le cache).
    if (!isMessagesCacheFresh(threadId, address, 15_000)) {
      load();
    }

    if (threadId >= 0) {
      markRead(threadId).catch(() => {});
    }
  }, [load, threadId, address]);

  // Brouillon persistant : restauré à l'ouverture, sauvegardé (débouncé)
  // à chaque frappe pour retrouver un message commencé.
  useEffect(() => {
    let alive = true;
    loadDraft(threadId, address).then(saved => {
      if (alive && saved) setDraft(prev => (prev ? prev : saved));
    });
    return () => {
      alive = false;
    };
  }, [threadId, address]);

  useEffect(() => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      saveDraft(threadId, address, draft).catch(() => {});
    }, 400);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [draft, threadId, address]);

  // Apparence du fil (panneau + / page de détail) : couleur, taille du
  // texte et fond, persistées par conversation.
  useEffect(() => {
    let alive = true;
    const key = threadStorageKey(threadId, address);
    Promise.all([
      loadThreadColors(),
      loadThreadTextSizes(),
      loadThreadBgs(),
    ]).then(([colors, sizes, bgs]) => {
      if (!alive) return;
      setBubbleColor(colors[key] ?? null);
      const size = sizes[key];
      setTextScale(size === 's' ? 0.9 : size === 'l' ? 1.15 : 1);
      setBgColor(bgs[key] ?? null);
    });
    return () => {
      alive = false;
    };
  }, [threadId, address]);

  useEffect(
    () =>
      onSmsReceived(receivedThreadId => {
        load(true);
        if (
          receivedThreadId === threadId &&
          sendSoundEnabled &&
          AppState.currentState === 'active'
        ) {
          playMessageSound();
        }
      }),
    [load, sendSoundEnabled, threadId],
  );

  // La bannière d'erreur s'efface toute seule après quelques secondes.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  // Maintient la position sur le dernier message lorsque le clavier apparaît.
  useEffect(() => {
    if (keyboard.visible && pinned.current) {
      listRef.current?.scrollToOffset({
        offset: 0,
        animated: true,
      });
    }
  }, [keyboard.visible]);

  // Zoom pincé sur le texte (deux doigts) : aperçu en direct, puis
  // accrochage à Petit / Moyen / Grand et sauvegarde par conversation.
  const textScaleRef = useRef(textScale);
  textScaleRef.current = textScale;

  const pinchStart = useRef({ distance: 0, scale: 1 });
  const lastPinchUpdate = useRef(0);

  const pinchResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: event =>
          event.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponderCapture: event =>
          event.nativeEvent.touches.length === 2,
        onPanResponderGrant: event => {
          const [a, b] = event.nativeEvent.touches;
          pinchStart.current = {
            distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
            scale: textScaleRef.current,
          };
        },
        onPanResponderMove: event => {
          const touches = event.nativeEvent.touches;
          if (touches.length !== 2) return;

          const now = Date.now();
          if (now - lastPinchUpdate.current < 60) return;
          lastPinchUpdate.current = now;

          const [a, b] = touches;
          const distance = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
          const ratio =
            distance / (pinchStart.current.distance || distance || 1);
          const next = Math.min(
            1.4,
            Math.max(0.8, pinchStart.current.scale * ratio),
          );
          setTextScale(next);
        },
        onPanResponderRelease: () => {
          const scale = textScaleRef.current;
          const size = scale <= 0.95 ? 's' : scale >= 1.08 ? 'l' : 'm';

          setTextScale(size === 's' ? 0.9 : size === 'l' ? 1.15 : 1);
          saveThreadTextSize(
            threadStorageKey(threadId, address),
            size === 'm' ? '' : size,
          ).catch(() => {});
        },
      }),
    [threadId, address],
  );

  // Envoi du message.
  const send = useCallback(
    async (effect?: MessageEffect, bodyOverride?: string) => {
      const raw = (bodyOverride ?? draft).trim();

      if (!raw || sending) return;

      // Réponse citée : convention texte « > … » lisible par tous les SMS.
      const quoted = replyTo
        ? `> ${replyTo.body.replace(/\n/g, '\n> ').slice(0, 160)}\n\n`
        : '';
      const body = quoted + raw;

      // Détection automatique façon iMessage : un mot-clé festif dans le
      // texte déclenche l'effet plein écran, sauf choix manuel prioritaire
      // (et sauf si les effets sont désactivés dans les réglages).
      const resolvedEffect = effectsEnabled
        ? effect ?? detectEffectForText(body)
        : undefined;

      // Le brouillon part avec le message : on vide le stockage du fil.
      saveDraft(threadId, address, '').catch(() => {});

      const optimistic: SmsMessage = {
        id: -Date.now(),
        threadId,
        address,
        contactName,
        body,
        date: Date.now(),
        type: 'sent',
        read: true,
        effect: resolvedEffect,
      };

      setSending(true);
      setError(null);
      setEffectOpen(false);
      setAttachOpen(false);
      setShowSuggestions(false);
      cloudForRef.current = -1;
      setDraft('');
      setReplyTo(null);
      pinned.current = true;

      // La bulle optimiste apparaît aussitôt dans le fil ; son animation
      // d'entrée la fait jaillir depuis le composer (voir MessageBubble),
      // ce qui relie visuellement le champ de saisie au message envoyé.
      setOutgoing(prev => [...prev, optimistic]);

      if (
        (resolvedEffect === 'confetti' ||
          resolvedEffect === 'balloons' ||
          resolvedEffect === 'fireworks') &&
        !reduceMotion
      ) {
        setScreenFx({ kind: resolvedEffect, key: Date.now() });
      }

      listRef.current?.scrollToOffset({
        offset: 0,
        animated: true,
      });

      try {
        const createdThreadId = await sendSms(address, body);
        if (sendSoundEnabled) playMessageSound();

        if (threadId < 0 && createdThreadId >= 0) {
          onThreadCreated(createdThreadId);
        }

        await load();
      } catch {
        setOutgoing(prev =>
          prev.filter(message => message.id !== optimistic.id),
        );

        setDraft(prev => (prev ? `${body}\n${prev}` : body));
        setError("Le message n'a pas pu être envoyé.");
      } finally {
        setSending(false);
      }
    },
    [
      draft,
      sending,
      threadId,
      address,
      contactName,
      onThreadCreated,
      load,
      reduceMotion,
      effectsEnabled,
      sendSoundEnabled,
      replyTo,
    ],
  );

  // Construction de la liste et suppression des doublons provisoires.
  const { items, reactionsById } = useMemo(() => {
    const pending = outgoing.map(message => ({
      type: message.type,
      body: message.body,
      date: message.date,
    }));

    const covered = (message: SmsMessage) =>
      pending.some(
        pendingMessage =>
          pendingMessage.type === message.type &&
          pendingMessage.body === message.body &&
          Math.abs(message.date - pendingMessage.date) < PENDING_WINDOW_MS,
      );

    // Les SMS de réaction (format MeelyReact) sont masqués et résolus en
    // badges sur leurs messages d'origine.
    const { visible, byId } = extractReactions([
      ...messages.filter(
        message => !covered(message) && !hiddenIds.has(message.id),
      ),
      ...outgoing,
    ]);

    const chronological = buildConversationItems(visible);

    return { items: chronological.reverse(), reactionsById: byId };
  }, [messages, outgoing, hiddenIds]);

  // Une réaction optimiste devient inutile dès que le SMS correspondant
  // est résolu dans l'historique chargé.
  useEffect(() => {
    setPendingReactions(prev => {
      let changed = false;
      const next = { ...prev };
      for (const id of reactionsById.keys()) {
        if (id in next) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [reactionsById]);

  // Clé API IA (optionnelle) : sans elle, suggestions 100 % locales.
  useEffect(() => {
    let alive = true;
    loadAiApiKey().then(k => {
      if (alive && k) setAiApiKey(k);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Réponses suggérées : locales immédiates, remplacées par le cloud
  // (si clé configurée) dès qu'un nouveau message reçu arrive.
  const localSuggestions = useMemo(() => suggestReplies(messages), [messages]);
  const lastIncomingId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m && m.type === 'inbox') return m.id;
    }
    return -1;
  }, [messages]);

  // Suggestions masquées par défaut : seul le bouton ✦ est affiché.
  // Un tap révèle les puces ; l'envoi (et chaque nouveau message reçu)
  // les referme.
  useEffect(() => {
    setShowSuggestions(false);
    cloudForRef.current = -1;
  }, [lastIncomingId]);

  // Déclenchement explicite : génère une réponse et la place dans le composer.
  const forceCloudSuggestions = () => {
    if (aiLoading) return;
    if (cloudForRef.current === lastIncomingId) return;
    cloudForRef.current = lastIncomingId;
    setAiLoading(true);
    suggestRepliesCloud(messages, aiApiKey)
      .then(s => {
        if (s) {
          setDraft(s);
          setShowSuggestions(false);
        }
        else {
          cloudForRef.current = -1;
          setError('L’IA n’a pas pu générer de suggestions. Vérifie la clé et la connexion.');
        }
      })
      .catch(error => {
        cloudForRef.current = -1;
        setError(
          error instanceof Error
            ? error.message
            : 'Impossible de joindre le service IA. Vérifie la connexion.',
        );
      })
      .finally(() => setAiLoading(false));
  };

  // Déclencheur local façon iMessage : un SMS fraîchement reçu contenant
  // un mot-clé festif lance l'effet sur ce téléphone uniquement.
  useEffect(() => {
    if (messages.length === 0) return;

    const last = messages[messages.length - 1];
    if (!last) return;
    const newest = last.date;
    const cursor = fxCursorRef.current;

    if (cursor == null) {
      fxCursorRef.current = newest;
      return;
    }
    if (newest <= cursor) return;
    fxCursorRef.current = newest;

    if (reduceMotion || !effectsEnabled) return;

    const fresh = messages.filter(
      m => m.date > cursor && m.type === 'inbox' && !parseReaction(m.body),
    );
    for (const m of fresh) {
      const fx = detectEffectForText(m.body);
      if (fx === 'confetti' || fx === 'balloons' || fx === 'fireworks') {
        setScreenFx({ kind: fx, key: Date.now() });
        break;
      }
    }
  }, [messages, reduceMotion, effectsEnabled]);

  // Retire les messages optimistes dès que l'historique les confirme, pour
  // éviter qu'une bulle « provisoire » reste affichée indéfiniment.
  useEffect(() => {
    setOutgoing(prev => {
      if (prev.length === 0) return prev;

      const confirmed = (optimistic: SmsMessage) =>
        messages.some(
          real =>
            real.type === optimistic.type &&
            real.body === optimistic.body &&
            Math.abs(real.date - optimistic.date) < PENDING_WINDOW_MS,
        );

      const next = prev.filter(message => !confirmed(message));

      return next.length === prev.length ? prev : next;
    });
  }, [messages]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    pinned.current = event.nativeEvent.contentOffset.y < 80;
  };

  const call = () => {
    // Nettoie l'adresse : les espaces/tirets empêchent `tel:` d'aboutir
    // sur certains appareils, ce qui donne l'impression d'un bouton mort.
    const number = address.replace(/[^\d+]/g, '');

    if (!number) {
      setError('Numéro indisponible pour cet appel.');
      return;
    }

    Linking.openURL(`tel:${number}`).catch(() => {
      setError("L'appel n'a pas pu être lancé.");
    });
  };

  const toggleAttach = () => {
    setAttachOpen(open => {
      if (!open) Keyboard.dismiss();
      return !open;
    });
  };

  const copyNumber = () => {
    copyTextToClipboard(address).catch(() => {});
    setAttachOpen(false);
  };

  const pickBubbleColor = (color: string | null) => {
    setBubbleColor(color);
    saveThreadColor(threadStorageKey(threadId, address), color ?? '').catch(
      () => {},
    );
  };

  const quickReply = (text: string) => {
    send(undefined, text);
  };

  // Réaction : badge local immédiat, puis SMS de réaction au correspondant
  // (format reconnu par Meely à la réception, voir utils/reactions).
  const handleReact = useCallback(
    (message: SmsMessage, key: ReactionKey | null) => {
      const id = message.id;
      setPendingReactions(prev => ({ ...prev, [id]: key }));

      sendSms(address, formatReaction(key, message.body)).catch(() => {
        setPendingReactions(prev => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        setError("La réaction n'a pas pu être envoyée.");
      });
    },
    [address],
  );

  // Renvoie un message échoué. La réussite masque la bulle d'origine en
  // local (le fournisseur SMS garde la ligne « failed » tant qu'on n'a pas
  // d'API native de suppression).
  const retry = useCallback(
    (message: SmsMessage) => {
      if (sending) return;

      setSending(true);
      sendSms(address, message.body)
        .then(() => {
          setHiddenIds(prev => new Set(prev).add(message.id));
          load();
        })
        .catch(() => setError("Le message n'a pas pu être renvoyé."))
        .finally(() => setSending(false));
    },
    [address, sending, load],
  );

  const copyMessage = useCallback((message: SmsMessage) => {
    copyTextToClipboard(message.body).catch(() => {});
  }, []);

  const shareMessage = useCallback((message: SmsMessage) => {
    Share.share({ message: message.body }).catch(() => {});
  }, []);

  /* ------------------------- Sélection multiple ------------------------- */

  const selectedMessages = useMemo(
    () => messages.filter(message => selectedIds.has(message.id)),
    [messages, selectedIds],
  );

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const toggleSelected = useCallback((id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const copySelected = () => {
    const text = selectedMessages.map(message => message.body).join('\n');
    if (text) copyTextToClipboard(text).catch(() => {});
    clearSelection();
  };

  const shareSelected = () => {
    const text = selectedMessages.map(message => message.body).join('\n');
    if (text) Share.share({ message: text }).catch(() => {});
    clearSelection();
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;

    const all = [...selectedIds];
    const idSet = new Set(all);
    const nativeIds = all.filter(id => id >= 0);

    clearSelection();
    setOutgoing(prev => prev.filter(message => !idSet.has(message.id)));

    if (nativeIds.length === 0) return;

    deleteMessages(nativeIds)
      .then(() => {
        setMessages(prev => {
          const next = prev.filter(message => !idSet.has(message.id));
          putMessagesCache(threadId, address, next);
          return next;
        });
      })
      .catch(() =>
        setError("Les messages n'ont pas pu être supprimés."),
      );
  };

  const deleteMessage = useCallback(
    (message: SmsMessage) => {
      // Bulle optimiste pas encore en base : simple retrait local.
      if (message.id < 0) {
        setOutgoing(prev => prev.filter(m => m.id !== message.id));
        return;
      }

      deleteMessages([message.id])
        .then(() => {
          setMessages(prev => {
            const next = prev.filter(m => m.id !== message.id);
            putMessagesCache(threadId, address, next);
            return next;
          });
        })
        .catch(() =>
          setError("Le message n'a pas pu être supprimé."),
        );
    },
    [threadId, address],
  );

  // Saut vers un message trouvé dans la recherche : une seule fois, quand
  // la liste est rendue.
  const jumpedRef = useRef(false);

  useEffect(() => {
    if (focusMessageId == null || jumpedRef.current || items.length === 0) {
      return;
    }

    const index = items.findIndex(
      item => item.kind === 'message' && item.message.id === focusMessageId,
    );

    if (index < 0) return;

    jumpedRef.current = true;
    pinned.current = false;
    setHighlightId(focusMessageId);

    requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({
        index,
        viewPosition: 0.5,
        animated: true,
      });
    });
  }, [focusMessageId, items]);

  // La surbrillance s'éteint toute seule.
  useEffect(() => {
    if (highlightId == null) return;

    const timer = setTimeout(() => setHighlightId(null), 2400);

    return () => clearTimeout(timer);
  }, [highlightId]);

  const renderItem = useCallback(
    ({ item }: { item: ConversationItem }) =>
      item.kind === 'day' ? (
        <View style={styles.dayRow}>
          <Text
            style={[
              styles.day,
              {
                backgroundColor: withAlpha(c.surfaceAlt, 0.7),
                color: c.muted,
              },
            ]}
          >
            {formatDaySeparator(item.date)} à {formatTime(item.date)}
          </Text>
        </View>
      ) : (
        <MessageBubble
          message={item.message}
          first={item.first}
          last={item.last}
          fresh={item.message.id < 0 || freshIncomingIds.has(item.message.id)}
          statusAnchor={item.statusAnchor}
          outColor={bubbleColor ?? undefined}
          textScale={textScale}
          reaction={
            item.message.id in pendingReactions
              ? pendingReactions[item.message.id]
              : reactionsById.get(item.message.id) ?? null
          }
          onReact={key => handleReact(item.message, key)}
          onCopy={() => copyMessage(item.message)}
          onShare={() => shareMessage(item.message)}
          onRetry={
            item.message.type === 'failed'
              ? () => retry(item.message)
              : undefined
          }
          onDelete={() => deleteMessage(item.message)}
          selectable={selectedIds.size > 0}
          selected={selectedIds.has(item.message.id)}
          onToggleSelect={() => toggleSelected(item.message.id)}
          onSelectMode={() => setSelectedIds(new Set([item.message.id]))}
          onReply={() => setReplyTo(item.message)}
          highlight={highlightId != null && item.message.id === highlightId}
        />
      ),
    [
      c,
      reactionsById,
      pendingReactions,
      handleReact,
      copyMessage,
      shareMessage,
      retry,
      deleteMessage,
      highlightId,
      selectedIds,
      toggleSelected,
      bubbleColor,
      textScale,
      freshIncomingIds,
    ],
  );

  const suggestions = localSuggestions;
  const hasProvider = aiApiKey !== '' || hasEnvAiKey;
  const canReplyToLatest = messages[messages.length - 1]?.type === 'inbox';

  return (
    <Reanimated.View
      style={[
        styles.root,
        keyboardStyle,
        {
          backgroundColor: bgColor ?? c.bg,
        },
      ]}
    >
      {/* Conversation : les messages passent derrière le header */}
      <View style={styles.body} {...pinchResponder.panHandlers}>
        {items.length === 0 ? (
          loaded ? (
            <EmptyState
              icon={<MessageSquare size={30} color={c.muted} />}
              title="Pas encore de message"
              subtitle="Écris le premier message de cette conversation."
            />
          ) : (
            <View style={styles.loading}>
              <ActivityIndicator color={c.muted} />
            </View>
          )
        ) : (
          <FlatList
            ref={listRef}
            inverted
            data={items}
            keyExtractor={item => item.key}
            renderItem={renderItem}
            initialNumToRender={15}
            maxToRenderPerBatch={15}
            windowSize={7}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingTop: 88 + insets.bottom,
              },
            ]}
            onScroll={onScroll}
            scrollEventThrottle={100}
            onScrollToIndexFailed={info => {
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }}
            onContentSizeChange={() => {
              if (pinned.current) {
                listRef.current?.scrollToOffset({
                  offset: 0,
                  animated: false,
                });
              }
            }}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Composer */}
        <View style={styles.composerContainer}>
          {/* Réponse citée en cours */}
          {replyTo ? (
            <View
              style={[
                styles.replyBar,
                {
                  backgroundColor: c.surface,
                  borderColor: c.outline,
                },
              ]}
            >
              <View
                style={[
                  styles.replyAccent,
                  { backgroundColor: c.accent },
                ]}
              />
              <View style={styles.replyContent}>
                <Text
                  style={[styles.replyName, { color: c.accent }]}
                  numberOfLines={1}
                >
                  {displayName(replyTo.contactName, replyTo.address)}
                </Text>
                <Text
                  style={[styles.replyText, { color: c.muted }]}
                  numberOfLines={1}
                >
                  {replyTo.body}
                </Text>
              </View>
              <Pressable
                onPress={() => setReplyTo(null)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Annuler la réponse"
              >
                <X size={16} color={c.muted} />
              </Pressable>
            </View>
          ) : null}
          {/* Réponses suggérées (locales, ou IA si clé configurée) */}
          {(localSuggestions.length > 0 || hasProvider) &&
          canReplyToLatest &&
          draft.trim() === '' &&
          !attachOpen &&
          !effectOpen ? (
            <View style={styles.suggestRow}>
              {hasProvider ? (
                <Pressable
                  onPress={forceCloudSuggestions}
                  disabled={aiLoading}
                  accessibilityLabel="Générer des suggestions avec l’IA"
                  style={[
                    styles.suggestSparkle,
                    { backgroundColor: c.surfaceAlt },
                  ]}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={c.accent} />
                  ) : (
                    <Sparkles size={14} color={c.accent} />
                  )}
                </Pressable>
              ) : null}
              {showSuggestions || !hasProvider
                ? suggestions.map(text => (
                    <Pressable
                      key={text}
                      onPress={() => {
                        setDraft(text);
                        setShowSuggestions(false);
                      }}
                      accessibilityLabel={`Insérer dans le message « ${text} »`}
                      style={[
                        styles.suggestChip,
                        { backgroundColor: c.surfaceAlt },
                      ]}
                    >
                      <Text style={[styles.suggestText, { color: c.text }]}>
                        {text}
                      </Text>
                    </Pressable>
                  ))
                : null}
            </View>
          ) : null}

          {/* Sélecteur d'effet (appui long sur Envoyer) */}
          {effectOpen ? (
            <View
              style={[
                styles.effectBar,
                { backgroundColor: c.bg, borderTopColor: c.outline },
              ]}
            >
              <View style={styles.effectHeader}>
                <Text style={[styles.effectTitle, { color: c.muted }]}>
                  Effet d'envoi
                </Text>
                <Pressable
                  onPress={() => setEffectOpen(false)}
                  accessibilityLabel="Fermer les effets"
                  hitSlop={8}
                >
                  <X size={16} color={c.muted} />
                </Pressable>
              </View>
              <View style={styles.effectRow}>
                <Pressable
                  onPress={() => send('slam')}
                  accessibilityLabel="Effet Slam"
                  style={[styles.effectPill, { backgroundColor: c.surfaceAlt }]}
                >
                  <Text style={[styles.effectPillText, { color: c.text }]}>
                    Slam
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => send('gentle')}
                  accessibilityLabel="Effet Doux"
                  style={[styles.effectPill, { backgroundColor: c.surfaceAlt }]}
                >
                  <Text style={[styles.effectPillText, { color: c.text }]}>
                    Doux
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => send('confetti')}
                  accessibilityLabel="Effet Confettis"
                  style={[styles.effectPill, { backgroundColor: c.surfaceAlt }]}
                >
                  <Text style={[styles.effectPillText, { color: c.text }]}>
                    Confettis
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => send('balloons')}
                  accessibilityLabel="Effet Ballons"
                  style={[styles.effectPill, { backgroundColor: c.surfaceAlt }]}
                >
                  <Text style={[styles.effectPillText, { color: c.text }]}>
                    Ballons
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => send('fireworks')}
                  accessibilityLabel="Effet Feux d'artifice"
                  style={[styles.effectPill, { backgroundColor: c.surfaceAlt }]}
                >
                  <Text style={[styles.effectPillText, { color: c.text }]}>
                    Feux d'artifice
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <Composer
            value={draft}
            onChangeText={setDraft}
            onSend={send}
            sending={sending}
            keyboardOpen={keyboard.visible}
            attachOpen={attachOpen}
            onToggleAttach={toggleAttach}
            onCall={() => {
              setAttachOpen(false);
              call();
            }}
            onCopyNumber={copyNumber}
            onQuickReply={quickReply}
            bubbleColor={bubbleColor}
            onPickBubbleColor={pickBubbleColor}
            onLongPressSend={() => {
              setAttachOpen(false);
              setEffectOpen(true);
            }}
            onFocus={() => setAttachOpen(false)}
          />
        </View>
      </View>

      {/* Barre de sélection multiple */}
      {selectedIds.size > 0 ? (
        <View
          style={[
            styles.selectionBar,
            {
              top: insets.top + 58,
              backgroundColor: c.surface,
              borderColor: c.outline,
            },
          ]}
        >
          <Pressable
            onPress={clearSelection}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Annuler la sélection"
          >
            <X size={19} color={c.text} />
          </Pressable>

          <Text style={[styles.selectionCount, { color: c.text }]}>
            {selectedIds.size}
          </Text>

          <View style={styles.selectionActions}>
            <Pressable
              onPress={copySelected}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Copier les messages"
            >
              <Copy size={19} color={c.text} />
            </Pressable>

            <Pressable
              onPress={shareSelected}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Transférer les messages"
            >
              <Share2 size={19} color={c.text} />
            </Pressable>

            <Pressable
              onPress={deleteSelected}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Supprimer les messages"
            >
              <Trash2 size={19} color={c.danger} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {screenFx && !reduceMotion ? (
        screenFx.kind === 'confetti' ? (
          <ConfettiBurst key={screenFx.key} onDone={() => setScreenFx(null)} />
        ) : screenFx.kind === 'balloons' ? (
          <BalloonsBurst key={screenFx.key} onDone={() => setScreenFx(null)} />
        ) : (
          <FireworksBurst key={screenFx.key} onDone={() => setScreenFx(null)} />
        )
      ) : null}

      {/* HEADER LIQUID GLASS */}
      <View
        pointerEvents="box-none"
        style={[
          styles.header,
          {
            paddingTop: insets.top + 5,
            borderBottomColor: withAlpha(c.outline, 0.2),
          },
        ]}
      >
        {/* Verre dépoli natif */}
        <BlurView
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          blurType={dark ? 'dark' : 'light'}
          blurAmount={22}
          reducedTransparencyFallbackColor={c.bg}
          overlayColor={withAlpha(c.bg, 0.22)}
        />

        {/* Reflet et légère teinte */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: withAlpha(c.surface, 0.12),
            },
          ]}
        />

        {/* Retour */}
        <View
          style={[
            styles.headerSide,
            styles.headerControl,
            {
              backgroundColor: withAlpha(c.surface, 0.55),
              borderColor: withAlpha(c.outline, 0.3),
            },
          ]}
        >
          <IconButton label="Retour" onPress={onBack}>
            <ChevronLeft size={27} color={c.accent} />
          </IconButton>
        </View>

        {/* Contact : taper le nom lance l'appel */}
        <View style={styles.headerCenter}>
          <PressableScale
            onPress={onOpenSettings}
            accessibilityLabel={`Détails de ${name}`}
            style={styles.headerCenterInner}
          >
            <View style={styles.headerAvatar}>
              <Avatar name={name} address={address} size={36} />
            </View>

            <View
              style={[
                styles.headerNameRow,
                {
                  backgroundColor: withAlpha(c.surface, 0.65),
                  borderColor: withAlpha(c.outline, 0.25),
                },
              ]}
            >
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                {name}
              </Text>

              <ChevronRight size={13} color={c.muted} />
            </View>
          </PressableScale>
        </View>

        {/* Appel */}
        <View
          style={[
            styles.headerSide,
            styles.headerControl,
            {
              backgroundColor: withAlpha(c.surface, 0.55),
              borderColor: withAlpha(c.outline, 0.3),
            },
          ]}
        >
          <IconButton label="Appeler" onPress={call}>
            <Phone size={19} color={c.accent} />
          </IconButton>
        </View>
      </View>

      {/* Erreur : pilule flottante sous le header */}
      {error ? (
        <View
          pointerEvents="none"
          style={[styles.errorWrap, { top: insets.top + 92 }]}
        >
          <Text
            style={[
              styles.errorPill,
              {
                color: c.danger,
                backgroundColor: withAlpha(c.danger, 0.14),
                borderColor: withAlpha(c.danger, 0.35),
              },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  body: {
    flex: 1,
  },

  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 20,
    elevation: 20,
  },

  headerSide: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    // Au-dessus du BlurView et du reflet (frères en absoluteFill).
    zIndex: 1,
  },

  headerControl: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },

  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 1,
  },

  headerCenterInner: {
    alignItems: 'center',
  },

  headerAvatar: {
    marginBottom: 4,
  },

  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 230,
  },

  name: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
    maxWidth: 200,
  },

  headerSub: {
    fontSize: 11,
    fontWeight: '400',
  },

  listContent: {
    paddingBottom: 12,
  },

  selectionBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 30,
    elevation: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },

  selectionCount: {
    fontSize: 15,
    fontWeight: '700',
    minWidth: 18,
  },

  selectionActions: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 24,
  },

  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },

  replyAccent: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
  },

  replyContent: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },

  replyName: {
    fontSize: 12,
    fontWeight: '600',
  },

  replyText: {
    fontSize: 13,
  },

  composerContainer: {position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },

  suggestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },

  suggestSparkle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  suggestChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },

  suggestText: {
    fontSize: 13,
    fontWeight: '500',
  },

  effectBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  effectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  effectTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },

  effectRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },

  effectPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },

  effectPillText: {
    fontSize: 14,
    fontWeight: '600',
  },

  dayRow: {
    alignItems: 'center',
    marginVertical: 12,
  },

  day: {
    fontSize: 11,
    fontWeight: '500',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },

  errorWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 30,
    elevation: 30,
  },

  errorPill: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
