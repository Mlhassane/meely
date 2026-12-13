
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
  Animated,
  AppState,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Archive,
  ArchiveRestore,
  Ban,
  CheckCheck,
  Pin,
  PinOff,
  Inbox,
  Plus,
  Search,
  Settings,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type SheetAction } from '../components/ActionSheet';
import { ComposeModal } from '../components/ComposeModal';
import { ConversationRow } from '../components/ConversationRow';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { PressableScale } from '../components/PressableScale';
import { useReduceMotion } from '../hooks/useReduceMotion';
import {
  getCachedConversations,
  hasSmsPermissions,
  hydrateConversations,
  isDefaultSmsApp,
  loadConversations,
  markRead,
  onSmsReceived,
  requestDefaultSmsRole,
  requestSmsPermissions,
  setArchived,
  setBlocked,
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
  const p = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) return;

    Animated.spring(p, {
      toValue: 1,
      useNativeDriver: true,
      damping: 18,
      stiffness: 220,
      mass: 0.9,
    }).start();
  }, [p, reduce]);

  return (
    <Animated.View
      style={{
        opacity: p,
        transform: [
          {
            translateY: p.interpolate({
              inputRange: [0, 1],
              outputRange: [-distance, 0],
            }),
          },
        ],
      }}>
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
  const p = useRef(new Animated.Value(skip ? 1 : 0)).current;

  useEffect(() => {
    if (skip) return;

    Animated.timing(p, {
      toValue: 1,
      duration: 340,
      delay: index * 40,
      easing: EASE.out,
      useNativeDriver: true,
    }).start();
  }, [p, skip, index]);

  return (
    <Animated.View
      style={{
        opacity: p,
        transform: [
          {
            translateY: p.interpolate({
              inputRange: [0, 1],
              outputRange: [14, 0],
            }),
          },
        ],
      }}>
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
  const scrollY = useRef(new Animated.Value(0)).current;
  const lastY = useRef(0);
  const fabIn = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const fabHide = useRef(new Animated.Value(0)).current;
  const fabHidden = useRef(false);
  const lastRefresh = useRef(0);

  useEffect(() => {
    if (reduce) return;

    Animated.spring(fabIn, {
      toValue: 1,
      delay: 250,
      useNativeDriver: true,
      damping: 12,
      stiffness: 200,
      mass: 0.9,
    }).start();
  }, [fabIn, reduce]);

  const setFabHidden = useCallback(
    (hidden: boolean) => {
      if (fabHidden.current === hidden) return;

      fabHidden.current = hidden;

      Animated.spring(fabHide, {
        toValue: hidden ? 1 : 0,
        useNativeDriver: true,
        damping: 20,
        stiffness: 260,
        mass: 0.8,
      }).start();
    },
    [fabHide],
  );

  const onScroll = useMemo(
    () =>
      Animated.event(
        [{ nativeEvent: { contentOffset: { y: scrollY } } }],
        {
          useNativeDriver: true,
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const y = e.nativeEvent.contentOffset.y;
            const dy = y - lastY.current;

            lastY.current = y;

            if (y <= 0 || dy < -6) {
              setFabHidden(false);
            } else if (dy > 8 && y > 80) {
              setFabHidden(true);
            }
          },
        },
      ),
    [scrollY, setFabHidden],
  );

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

  // Retour sur la liste (l'écran reste monté) : synchronisation immédiate
  // depuis le cache (badges déjà à jour après lecture d'un fil), puis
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

  // Conversations actives uniquement.
  // Les conversations archivées restent conservées.
  const visible = useMemo(
    () =>
      conversations.filter(
        conv => !conv.blocked && !conv.archived,
      ),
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
        {
          label: selected.archived ? 'Désarchiver' : 'Archiver',
          icon: selected.archived ? ArchiveRestore : Archive,
          onPress: () =>
            runAction(() =>
              setArchived(selected.threadId, !selected.archived),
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
          label: 'Marquer comme lu',
          icon: CheckCheck,
          onPress: () => runAction(() => markRead(selected.threadId)),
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
        <ConversationRow
          conversation={item}
          onPress={handleOpen}
          onLongPress={handleLongPress}
        />
      </RowEntrance>
    ),
    [handleOpen, handleLongPress],
  );

  // Animations dérivées
 
  const dividerOpacity = scrollY.interpolate({
    inputRange: [0, 24],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const fabTranslateY = fabHide.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 120 + insets.bottom],
  });

  const fabScale = fabIn.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  const fabOpacity = fabIn.interpolate({
    inputRange: [0, 0.4],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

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
            <Text style={[styles.title, { color: c.text }]}>
              Messages
            </Text>
          </View>

          <View style={styles.headerActions}>
            <IconButton label="Rechercher" onPress={onOpenSearch}>
              <Search size={21} color={c.text} />
            </IconButton>

            <IconButton label="Réglages" onPress={onOpenSettings}>
              <Settings size={21} color={c.text} />
            </IconButton>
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
            <Text style={[styles.bannerText, { color: c.accentInk }]}>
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
          {
            backgroundColor: c.outline,
            opacity: Animated.multiply(dividerOpacity, 0.7),
          },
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
          {
            bottom: insets.bottom + 20,
            opacity: fabOpacity,
            transform: [
              { translateY: fabTranslateY },
              { scale: fabScale },
            ],
          },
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
        onSubmit={address => {
          setComposeOpen(false);
          onOpenConversation(-1, address);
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
    gap: 8,
  },

  headerText: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },

  title: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.25,
  },

  subtitle: {
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: -0.1,
  },

  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  subtitleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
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
    paddingBottom: 112,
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
    elevation: 2,
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
});
