import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BellOff, Pin } from 'lucide-react-native';
import type { Conversation } from '../types';
import { useTheme } from '../theme';
import { displayName } from '../utils/phone';
import { formatListTime } from '../utils/date';
import { Avatar } from './Avatar';
import { PressableScale } from './PressableScale';

interface Props {
  conversation: Conversation;
  onPress: (conversation: Conversation) => void;
  onLongPress?: (conversation: Conversation) => void;
}

/** Ligne épurée d'une conversation dans la boîte de réception. */
function ConversationRowBase({ conversation, onPress, onLongPress }: Props) {
  const c = useTheme();
  const name = displayName(conversation.contactName, conversation.address);

  return (
    <PressableScale
      onPress={() => onPress(conversation)}
      onLongPress={onLongPress ? () => onLongPress(conversation) : undefined}
      accessibilityLabel={
        conversation.unreadCount > 0
          ? `${name}, ${conversation.unreadCount} nouveaux messages`
          : name
      }
      scaleTo={0.99}
      style={styles.pressable}
    >
      <View style={styles.row}>
        <View style={styles.avatarWrap}>
          <Avatar name={name} address={conversation.address} size={48} />
          {conversation.unreadCount > 0 ? (
            <View
              style={[
                styles.unreadBadge,
                { backgroundColor: c.danger, borderColor: c.bg },
              ]}
            >
              <Text style={[styles.unreadCount, { color: c.accentInk }]}>
                {conversation.unreadCount > 99
                  ? '99+'
                  : conversation.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.middle}>
          <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.snippet, { color: c.muted }]} numberOfLines={1}>
            {conversation.snippet}
          </Text>
        </View>

        <View style={styles.right}>
          <View style={styles.timeRow}>
            {conversation.pinned ? <Pin size={11} color={c.muted} /> : null}
            {conversation.muted ? (
              <BellOff size={11} color={c.muted} />
            ) : null}
            <Text style={[styles.time, { color: c.muted }]}>
              {formatListTime(conversation.date)}
            </Text>
          </View>
        </View>
      </View>

      <View style={[styles.separator, { backgroundColor: c.outline }]} />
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
    gap: 13,
    paddingHorizontal: 20,
    paddingVertical: 11,
    minHeight: 72,
  },
  avatarWrap: {
    width: 48,
    height: 48,
    position: 'relative',
  },
  unreadBadge: {
    position: 'absolute',
    top: -3,
    right: -5,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadCount: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  middle: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  snippet: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.1,
  },
  right: {
    alignItems: 'flex-end',
    justifyContent: 'center',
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
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 80,
    marginRight: 20,
  },
});
