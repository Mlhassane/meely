
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  Ban,
  Bell,
  BellOff,
  MailOpen,
  Pin,
  PinOff,
  Inbox,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type SheetAction } from '../components/ActionSheet';
import { ComposeModal } from '../components/ComposeModal';
import { ConversationRow } from '../components/ConversationRow';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { PressableScale } from '../components/PressableScale';
import { SwipeableRow } from '../components/SwipeableRow';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  deleteThread,
  getCachedConversations,
  hasSmsPermissions,
  hydrateConversations,
  isDefaultSmsApp,
  loadConversations,
  markRead,
  onSmsReceived,
  requestDefaultSmsRole,
  requestSmsPermissions,
  sendSms,
  setArchived,
  setBlocked,
  setMuted,
  setPinned,
  smsSupported,
} from '../services/sms';
import { useTheme } from '../theme';
import type { Conversation } from '../types';
import { EASE } from '../utils/motion';

interface Props {
  onOpenConversation: (
    threadId: number,
    address: string,
    contactName?: string,
  ) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  /** Incrémenté au retour sur la liste : rafraîchissement silencieux si besoin. */
  refreshTick?: number;
}

const EMPTY = {
  title: 'Aucun message',
  subtitle: 'Tes SMS apparaîtront ici.',
};

const STAGGER_COUNT = 9;

/* -------------------------------------------------------------------------- */
/* Animations                                                                 */
/* -------------------------------------------------------------------------- */

function Reveal({
  children,
  distance = 10,
}: {
  children: ReactNode;
  distance?: number;
}) {
  const reduce = useReduceMotion();
  const p = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;

    p.value = withSpring(1, {
      damping: 18,
      stiffness: 220,
      mass: 0.9,
    });
  }, [p, reduce]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [
      {
        translateY: interpolate(p.value, [0, 1], [-distance, 0]),
      },
    ],
  }));

  return (
    <Animated.View style={animatedStyle}>
      {children}
    </Animated.View>
  );
}

const RowEntrance = memo(function RowEntranceContent({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const skip = reduce || index >= STAGGER_COUNT;
  const p = useSharedValue(skip ? 1 : 0);

  useEffect(() => {
    if (skip) return;

    p.value = withDelay(
      index * 40,
      withTiming(1, { duration: 340, easing: EASE.out }),
    );
  }, [p, skip, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [
      {
        translateY: interpolate(p.value, [0, 1], [14, 0]),
      },
    ],
  }));

  return (
    <Animated.View style={animatedStyle}>
      {children}
    </Animated.View>
  );
});

/* -------------------------------------------------------------------------- */
/* Écran                                                                      */
/* -------------------------------------------------------------------------- */

export function InboxScreen({
  onOpenConversation,
  onOpenSearch,
  onOpenSettings,
  refreshTick,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [conversations, setConversations] = useState<Conversation[]>(
    () => getCachedConversations() ?? [],
  );

  const [loading, setLoading] = useState(
    () => getCachedConversations() == null,
  );

  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [defaultApp, setDefaultApp] = useState(true);
  const [permissions, setPermissions] = useState(true);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);

  // Animations
  const scrollY = useSharedValue(0);
  const lastY = useSharedValue(0);
  const fabIn = useSharedValue(reduce ? 1 : 0);
  const fabHide = useSharedValue(0);
  const fabHidden = useSharedValue(false);
  const lastRefresh = useRef(0);

  useEffect(() => {
    if (reduce) return;

    fabIn.value = withDelay(
      250,
      withSpring(1, {
        damping: 12,
        stiffness: 200,
        mass: 0.9,
      }),
    );
  }, [fabIn, reduce]);

  // Suivi du scroll sur le thread UI : le FAB se masque en descendant,
  // réapparaît en haut de liste ou dès qu'on remonte.
  const onScroll = useAnimatedScrollHandler({
    onScroll: event => {
      const y = event.contentOffset.y;
      const dy = y - lastY.value;

      scrollY.value = y;
      lastY.value = y;

      if ((y <= 0 || dy < -6) && fabHidden.value) {
        fabHidden.value = false;
        fabHide.value = withSpring(0, {
          damping: 20,
          stiffness: 260,
          mass: 0.8,
        });
      } else if (dy > 8 && y > 80 && !fabHidden.value) {
        fabHidden.value = true;
        fabHide.value = withSpring(1, {
          damping: 20,
          stiffness: 260,
          mass: 0.8,
        });
      }
    },
  });

  // Données
  const refresh = useCallback(async () => {
    lastRefresh.current = Date.now();
    try {
      const [list, isDefault, perms] = await Promise.all([
        loadConversations(),
        isDefaultSmsApp(),
        hasSmsPermissions(),
      ]);

      setConversations(list);
      setDefaultApp(isDefault);
      setPermissions(perms);
      setError(null);
    } catch {
      setError('Impossible de lire les SMS. Vérifie les autorisations.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Affiche immédiatement la dernière liste connue (cache persistant) avant
  // le scan natif, pour éviter un écran de chargement à chaque ouverture.
  useEffect(() => {
    let alive = true;

    hydrateConversations()
      .then(list => {
        if (!alive || !list || list.length === 0) return;

        setConversations(prev => (prev.length === 0 ? list : prev));
        setLoading(false);
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const unsubscribe = onSmsReceived(() => refresh());

    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });

    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [refresh]);

  // Retour sur la liste : synchronisation immédiate depuis le cache, puis
  // rafraîchissement natif seulement si le dernier scan date un peu.
  useEffect(() => {
    if (!refreshTick) return;

    const cached = getCachedConversations();
    if (cached) setConversations([...cached]);

    if (Date.now() - lastRefresh.current < 15_000) return;
    refresh();
  }, [refreshTick, refresh]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  // Les conversations bloquées restent masquées de la boîte de réception.
  const visible = useMemo(
    () => conversations.filter(conv => !conv.blocked && !conv.archived),
    [conversations],
  );
 

  const runAction = useCallback(
    async (action: () => Promise<void>) => {
      setSelected(null);

      try {
        await action();
      } catch {
        // L'erreur sera visible au prochain rafraîchissement.
      }

      await refresh();
    },
    [refresh],
  );

  const sheetActions: SheetAction[] = selected
    ? [
        {
          label: selected.pinned ? 'Désépingler' : 'Épingler',
          icon: selected.pinned ? PinOff : Pin,
          onPress: () =>
            runAction(() =>
              setPinned(selected.threadId, !selected.pinned),
            ),
        },
        ...(selected.unreadCount > 0
          ? [
              {
                label: 'Marquer comme lu',
                icon: MailOpen,
                onPress: () =>
                  runAction(() => markRead(selected.threadId)),
              },
            ]
          : []),
        {
          label: selected.muted ? 'Réactiver le son' : 'Mettre en sourdine',
          icon: selected.muted ? Bell : BellOff,
          onPress: () =>
            runAction(() =>
              setMuted(selected.threadId, !selected.muted),
            ),
        },
        {
          label: selected.blocked ? 'Débloquer' : 'Bloquer',
          icon: Ban,
          destructive: !selected.blocked,
          onPress: () =>
            runAction(() =>
              setBlocked(selected.address, !selected.blocked),
            ),
        },
        {
          label: 'Supprimer',
          icon: Trash2,
          destructive: true,
          onPress: () => {
            const target = selected;
            setSelected(null);
            Alert.alert(
              'Supprimer la conversation ?',
              `Tous les messages avec ${
                target.contactName || target.address
              } seront définitivement supprimés.`,
              [
                { text: 'Annuler', style: 'cancel' },
                {
                  text: 'Supprimer',
                  style: 'destructive',
                  onPress: () => {
                    deleteThread(target.threadId)
                      .then(() => refresh())
                      .catch(() =>
                        setError(
                          'La conversation n’a pas pu être supprimée.',
                        ),
                      );
                  },
                },
              ],
            );
          },
        },
      ]
    : [];

  const banner = (() => {
    if (!smsSupported) {
      return {
        text: 'Mode démo : les vrais SMS sont disponibles sur Android.',
        action: undefined as
          | { label: string; onPress: () => void }
          | undefined,
      };
    }

    if (!permissions) {
      return {
        text: "meely n'a pas accès à tes SMS.",
        action: {
          label: 'Autoriser',
          onPress: () => requestSmsPermissions().then(refresh),
        },
      };
    }

    if (!defaultApp) {
      return {
        text: "meely n'est pas encore l'app SMS par défaut.",
        action: {
          label: 'Définir',
          onPress: () => requestDefaultSmsRole().then(refresh),
        },
      };
    }

    return null;
  })();

  const handleOpen = useCallback(
    (conversation: Conversation) => {
      onOpenConversation(
        conversation.threadId,
        conversation.address,
        conversation.contactName,
      );
    },
    [onOpenConversation],
  );

  const handleLongPress = useCallback(
    (conversation: Conversation) => setSelected(conversation),
    [],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: Conversation; index: number }) => (
      <RowEntrance index={index}>
        <SwipeableRow
          enabled={!item.blocked}
          onArchive={() =>
            setArchived(item.threadId, true)
              .then(() => refresh())
              .catch(() =>
                setError("La conversation n'a pas pu être archivée."),
              )
          }
        >
          <ConversationRow
            conversation={item}
            onPress={handleOpen}
            onLongPress={handleLongPress}
          />
        </SwipeableRow>
      </RowEntrance>
    ),
    [handleOpen, handleLongPress, refresh],
  );

  // Animations dérivées
  const dividerStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(
        scrollY.value,
        [0, 24],
        [0, 1],
        Extrapolation.CLAMP,
      ) * 0.7,
  }));

  const fabStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      fabIn.value,
      [0, 0.4],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateY: interpolate(
          fabHide.value,
          [0, 1],
          [0, 120 + insets.bottom],
        ),
      },
      {
        scale: interpolate(fabIn.value, [0, 1], [0.4, 1]),
      },
    ],
  }));

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      {/* Header */}
      <View style={styles.headerShell}>
        <View
          style={[
            styles.header,
            { paddingTop: insets.top + 8 },
          ]}>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: c.text }]}>Messages</Text>
          </View>

          <View style={styles.headerActions}>
            <View style={[styles.headerIcon, { backgroundColor: c.surface, borderColor: c.outline }]}>
              <IconButton label="Rechercher" onPress={onOpenSearch}>
                <Search size={20} color={c.text} />
              </IconButton>
            </View>

            <View style={[styles.headerIcon, { backgroundColor: c.surface, borderColor: c.outline }]}>
              <IconButton label="Réglages" onPress={onOpenSettings}>
                <Settings size={20} color={c.text} />
              </IconButton>
            </View>
          </View>
        </View>
      </View>

      {/* Banner */}
      {banner ? (
        <Reveal key={banner.text}>
          <View
            style={[
              styles.banner,
              { backgroundColor: c.accentSoft },
            ]}>
            <Text style={[styles.bannerText, { color: c.text }]}>
              {banner.text}
            </Text>

            {banner.action ? (
              <Pressable
                onPress={banner.action.onPress}
                accessibilityRole="button"
                accessibilityLabel={banner.action.label}
                style={({ pressed }) => [
                  styles.bannerButton,
                  {
                    backgroundColor: c.accent,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}>
                <Text
                  style={[
                    styles.bannerButtonText,
                    { color: c.accentInk },
                  ]}>
                  {banner.action.label}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Reveal>
      ) : null}

      <Animated.View
        pointerEvents="none"
        style={[
          styles.divider,
          dividerStyle,
          { backgroundColor: c.outline },
        ]}
      />

      {/* Error */}
      {error ? (
        <Reveal distance={6}>
          <Text style={[styles.error, { color: c.danger }]}>
            {error}
          </Text>
        </Reveal>
      ) : null}

      {/* Conversation list */}
      <View style={styles.listWrap}>
        <Animated.FlatList
          data={visible}
          keyExtractor={item => String(item.threadId)}
          renderItem={renderItem}
          ListEmptyComponent={
            loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={c.accent} />

                <Text style={[styles.loadingText, { color: c.muted }]}>
                  Chargement des messages…
                </Text>
              </View>
            ) : (
              <Reveal distance={12}>
                <EmptyState
                  icon={<Inbox size={30} color={c.muted} />}
                  title={EMPTY.title}
                  subtitle={EMPTY.subtitle}
                />
              </Reveal>
            )
          }
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={c.muted}
              colors={[c.accent]}
            />
          }
          onScroll={onScroll}
          scrollEventThrottle={16}
          initialNumToRender={12}
          windowSize={9}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
        />
      </View>

      {/* Nouveau message */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.fabHost,
          fabStyle,
          { bottom: insets.bottom + 20 },
        ]}>
        <PressableScale
          onPress={() => setComposeOpen(true)}
          accessibilityLabel="Nouveau message"
          scaleTo={0.9}
          containerStyle={styles.fabContainer}
          style={[
            styles.fab,
            { backgroundColor: c.accent },
          ]}>
          <Plus size={24} color={c.accentInk} />
        </PressableScale>
      </Animated.View>

      {/* Actions conversation */}
      <ActionSheet
        visible={selected != null}
        title={
          selected
            ? selected.contactName || selected.address
            : undefined
        }
        actions={sheetActions}
        onClose={() => setSelected(null)}
      />

      {/* Composer */}
      <ComposeModal
        visible={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSubmit={async (addresses, body) => {
          setComposeOpen(false);

          let failed = 0;
          let first: { threadId: number; address: string } | null = null;

          for (const address of addresses) {
            try {
              const threadId = await sendSms(address, body);
              if (!first) first = { threadId, address };
            } catch {
              failed++;
            }
          }

          if (failed > 0) {
            setError(
              failed === 1
                ? "1 message n'a pas pu être envoyé."
                : `${failed} messages n'ont pas pu être envoyés.`,
            );
          }

          refresh();

          // Un seul destinataire : on ouvre sa conversation pour voir l'envoi.
          if (addresses.length === 1 && first) {
            onOpenConversation(first.threadId, first.address);
          }
        }}
      />
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                     */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  headerShell: {
    zIndex: 2,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 4,
    gap: 8,
  },

  headerText: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },

  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1.1,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  headerIcon: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 17,
  },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
  },

  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },

  bannerButton: {
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },

  bannerButtonText: {
    fontWeight: '600',
    fontSize: 12,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
  },

  error: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    fontSize: 13,
  },

  listWrap: {
    flex: 1,
  },

  listContent: {
    flexGrow: 1,
    paddingTop: 2,
    paddingBottom: 118,
  },

  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 60,
  },

  loadingText: {
    fontSize: 13,
    fontWeight: '400',
  },

  fabHost: {
    position: 'absolute',
    right: 20,
  },

  fabContainer: {
    alignSelf: 'flex-start',
  },

  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowOpacity: 0.16,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
  },
});
