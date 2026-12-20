import { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, StatusBar, StyleSheet, View } from 'react-native';
import { useThemeMode } from '../store/appStore';
import type { Route } from '../types';
import { consumeBubbleOpen, consumeLaunchAddress } from '../services/sms';
import { ScreenTransition, type TransitionMode } from '../components/ScreenTransition';
import { routeKey } from './routes';
import { ConversationScreen } from '../screens/ConversationScreen';
import { ConversationSettingsScreen } from '../screens/ConversationSettingsScreen';
import { InboxScreen } from '../screens/InboxScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

/** Pile de navigation maison : une seule route affichée à la fois. */
export function Navigator() {
  const { dark } = useThemeMode();
  const [stack, setStack] = useState<Route[]>([{ name: 'inbox' }]);
  const [transition, setTransition] = useState<TransitionMode>('push');
  const [inboxRefreshTick, setInboxRefreshTick] = useState(0);
  const top = stack[stack.length - 1];

  const push = useCallback((route: Route) => {
    setTransition('push');
    setStack(s => [...s, route]);
  }, []);

  const pop = useCallback(() => {
    setTransition('pop');
    if (stack.length <= 1) return;

    const next = stack.slice(0, -1);
    setStack(next);

    // Retour sur la liste : synchroniser les nouveaux messages.
    if (next[next.length - 1].name === 'inbox') {
      setInboxRefreshTick(tick => tick + 1);
    }
  }, [stack]);

  // Retour direct à la liste après blocage depuis le détail.
  const popToInbox = useCallback(() => {
    setTransition('pop');
    setStack(s => [s[0]]);
    setInboxRefreshTick(tick => tick + 1);
  }, []);

  const replace = useCallback((route: Route) => {
    setTransition('fade');
    setStack(s => [...s.slice(0, -1), route]);
  }, []);

  // Bouton retour Android.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        pop();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, pop]);

  // Lien sms: reçu depuis une notification ou ACTION_SENDTO.
  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        const address = await consumeLaunchAddress();
        if (address && mounted) {
          push({ name: 'conversation', threadId: -1, address });
          return;
        }

        // Bulle Android : fil cible dans les extras de l'activité bulle.
        const bubble = await consumeBubbleOpen();
        if (bubble && mounted) {
          push({
            name: 'conversation',
            threadId: bubble.threadId,
            address: bubble.address,
          });
        }
      } catch {
        // Rien à faire : pas de lien à consommer.
      }
    };
    check();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') check();
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [push]);

  const screen = (() => {
    switch (top.name) {
      case 'conversation':
        return (
          <ConversationScreen
            key={top.address}
            threadId={top.threadId}
            address={top.address}
            contactName={top.contactName}
            focusMessageId={top.focusMessageId}
            onBack={pop}
            onOpenSettings={() =>
              push({
                name: 'conversation-settings',
                threadId: top.threadId,
                address: top.address,
                contactName: top.contactName,
              })
            }
            onThreadCreated={threadId => replace({ ...top, threadId })}
          />
        );
      case 'conversation-settings':
        return (
          <ConversationSettingsScreen
            threadId={top.threadId}
            address={top.address}
            contactName={top.contactName}
            onBack={pop}
            onDone={popToInbox}
          />
        );
      case 'search':
        return (
          <SearchScreen
            onBack={pop}
            onOpenConversation={(threadId, address, contactName, messageId) =>
              replace({
                name: 'conversation',
                threadId,
                address,
                contactName,
                focusMessageId: messageId,
              })
            }
          />
        );
      case 'settings':
        return <SettingsScreen onBack={pop} />;
      default:
        return null;
    }
  })();

  return (
    <>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <View style={styles.fill}>
        {/* La liste des conversations reste montée sous l'écran courant :
            y revenir est instantané, sans rechargement ni perte du
            défilement. Elle ne reçoit ni touches ni lecture vocale quand
            un autre écran la recouvre. */}
        <View
          style={styles.fill}
          pointerEvents={top.name === 'inbox' ? 'auto' : 'none'}
          importantForAccessibility={
            top.name === 'inbox' ? 'auto' : 'no-hide-descendants'
          }
        >
          <InboxScreen
            refreshTick={inboxRefreshTick}
            onOpenConversation={(threadId, address, contactName) =>
              push({ name: 'conversation', threadId, address, contactName })
            }
            onOpenSearch={() => push({ name: 'search' })}
            onOpenSettings={() => push({ name: 'settings' })}
          />
        </View>

        {top.name !== 'inbox' ? (
          <View style={styles.overlay}>
            <ScreenTransition key={routeKey(top)} mode={transition}>
              {screen}
            </ScreenTransition>
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },

  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
