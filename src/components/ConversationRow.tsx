
import { memo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Pin } from 'lucide-react-native';
import type { Conversation } from '../types';
import { useTheme } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { displayName } from '../utils/phone';
import { formatListTime } from '../utils/date';
import { Avatar } from './Avatar';
import { PressableScale } from './PressableScale';

interface Props {
  conversation: Conversation;
  onPress: (conversation: Conversation) => void;
  onLongPress?: (conversation: Conversation) => void;
}

/** Ligne d'une conversation dans la boîte de réception. */
function ConversationRowBase({ conversation, onPress, onLongPress }: Props) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const name = displayName(conversation.contactName, conversation.address);
  const unread = conversation.unreadCount > 0;
  const badgeScale = useRef(new Animated.Value(unread ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      badgeScale.setValue(unread ? 1 : 0);
      return;
    }

    Animated.spring(badgeScale, {
      toValue: unread ? 1 : 0,
      useNativeDriver: true,
      speed: 20,
      bounciness: 9,
    }).start();
  }, [unread, badgeScale, reduce]);

  return (
    <PressableScale
      onPress={() => onPress(conversation)}
      onLongPress={
        onLongPress ? () => onLongPress(conversation) : undefined
      }
      accessibilityLabel={name}
      scaleTo={0.985}
      style={styles.pressable}>
      <View style={styles.row}>
        <Avatar name={name} address={conversation.address} size={48} />

        <View style={styles.middle}>
          <Text
            style={[
              styles.name,
              {
                color: c.text,
                fontWeight: unread ? '700' : '600',
              },
            ]}
            numberOfLines={1}>
            {name}
          </Text>

          <Text
            style={[
              styles.snippet,
              {
                color: unread ? c.text : c.muted,
                fontWeight: unread ? '500' : '400',
              },
            ]}
            numberOfLines={2}>
            {conversation.snippet}
          </Text>
        </View>

        <View style={styles.right}>
          <View style={styles.timeRow}>
            {conversation.pinned ? (
              <Pin size={11} color={c.muted} />
            ) : null}
            <Text
              style={[
                styles.time,
                { color: unread ? c.accent : c.muted },
              ]}>
              {formatListTime(conversation.date)}
            </Text>
          </View>

          {unread ? (
            <Animated.View
              style={[
                styles.badge,
                {
                  backgroundColor: c.accent,
                  transform: [{ scale: badgeScale }],
                },
              ]}>
              <Text style={[styles.badgeText, { color: c.accentInk }]}>
                {conversation.unreadCount}
              </Text>
            </Animated.View>
          ) : (
            <View style={styles.badgeSpace} />
          )}
        </View>
      </View>

      <View
        style={[
          styles.separator,
          { backgroundColor: c.outline },
        ]}
      />
    </PressableScale>
  );
}

export const ConversationRow = memo(ConversationRowBase);

const styles = StyleSheet.create({
  pressable: {
    backgroundColor: 'transparent',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 76,
  },

  middle: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
    minWidth: 0,
  },

  name: {
    fontSize: 16,
    letterSpacing: -0.25,
  },

  snippet: {
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.1,
  },

  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 7,
    minWidth: 48,
  },

  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },

  time: {
    fontSize: 12,
    fontWeight: '500',
  },

  badge: {
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  badgeSpace: {
    height: 19,
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 76,
    marginRight: 16,
    opacity: 0.65,
  },
});