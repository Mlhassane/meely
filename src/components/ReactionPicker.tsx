
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { RADIUS, useTheme } from '../theme';

export type ReactionKey =
  | 'thumbsUp'
  | 'heart'
  | 'laugh'
  | 'wow'
  | 'sad'
  | 'angry';

export interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ReactionDef {
  key: ReactionKey;
  label: string;
}

const REACTIONS: ReactionDef[] = [
  { key: 'thumbsUp', label: 'Pouce levé' },
  { key: 'heart', label: 'Cœur' },
  { key: 'laugh', label: 'Rire' },
  { key: 'wow', label: 'Surprise' },
  { key: 'sad', label: 'Triste' },
  { key: 'angry', label: 'En colère' },
];

const EMOJI: Record<ReactionKey, string> = {
  thumbsUp: '👍',
  heart: '❤️',
  laugh: '😂',
  wow: '😮',
  sad: '😢',
  angry: '😠',
};

export function ReactionGlyph({
  kind,
  size = 18,
  tint,
}: {
  kind: ReactionKey;
  size?: number;
  tint?: string;
}) {
  return (
    <Text
      allowFontScaling={false}
      style={[
        styles.glyph,
        {
          fontSize: size,
          lineHeight: size * 1.3,
          color: tint,
        },
      ]}
    >
      {EMOJI[kind]}
    </Text>
  );
}

interface Props {
  visible: boolean;
  anchor: Anchor | null;
  outgoing?: boolean;
  selected?: ReactionKey | null;
  onSelect: (key: ReactionKey) => void;
  onCopy?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  /** Citer ce message dans le composer. */
  onReply?: () => void;
  /** Entre en mode sélection multiple depuis cette bulle. */
  onSelectMode?: () => void;
  onClose: () => void;
  children?: ReactNode;
}

const BUTTON = 36;
const GAP = 4;
const BAR_PADDING = 6;
const BAR_HEIGHT = BUTTON + BAR_PADDING * 2;
const BAR_WIDTH =
  REACTIONS.length * BUTTON + (REACTIONS.length - 1) * GAP + BAR_PADDING * 2;
const MARGIN = 12;
const GAP_ABOVE = 8;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

export function ReactionPicker({
  visible,
  anchor,
  outgoing = false,
  selected = null,
  onSelect,
  onCopy,
  onShare,
  onDelete,
  onReply,
  onSelectMode,
  onClose,
  children,
}: Props) {
  const c = useTheme();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  if (!visible) return null;

  const actionCount = [
    onCopy,
    onShare,
    onDelete,
    onReply,
    onSelectMode,
  ].filter(Boolean).length;

  const hasActions = actionCount > 0;
  // Deux boutons par ligne.
  const actionRows = Math.ceil(actionCount / 2);
  const actionsHeight = hasActions
    ? actionRows * 34 + (actionRows - 1) * 6
    : 0;

  const preferredLeft = anchor
    ? outgoing
      ? anchor.x + anchor.width - BAR_WIDTH
      : anchor.x
    : (screenWidth - BAR_WIDTH) / 2;

  const barLeft = clamp(
    preferredLeft,
    MARGIN,
    screenWidth - BAR_WIDTH - MARGIN,
  );

  let barTop = anchor
    ? anchor.y - BAR_HEIGHT - GAP_ABOVE
    : screenHeight / 2 - BAR_HEIGHT - GAP_ABOVE;

  if (barTop < MARGIN) {
    barTop = anchor
      ? anchor.y + anchor.height + GAP_ABOVE
      : screenHeight / 2 + GAP_ABOVE;
  }

  barTop = clamp(
    barTop,
    MARGIN,
    screenHeight - BAR_HEIGHT - actionsHeight - MARGIN,
  );

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: c.overlay },
          ]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer les réactions"
        />

        {anchor ? (
          <View
            pointerEvents="none"
            style={[
              styles.bubbleCopy,
              {
                left: anchor.x,
                top: anchor.y,
                width: anchor.width,
              },
            ]}
          >
            {children}
          </View>
        ) : null}

        <View
          style={[
            styles.bar,
            {
              left: barLeft,
              top: barTop,
              backgroundColor: c.surface,
              borderColor: c.outline,
            },
          ]}
        >
          {REACTIONS.map(reaction => {
            const isSelected = selected === reaction.key;

            return (
              <Pressable
                key={reaction.key}
                onPress={() => onSelect(reaction.key)}
                accessibilityRole="button"
                accessibilityLabel={reaction.label}
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.reaction,
                  isSelected && {
                    backgroundColor: c.accentSoft,
                  },
                  pressed && {
                    backgroundColor: c.surfaceAlt,
                  },
                ]}
              >
                <ReactionGlyph kind={reaction.key} size={24} />
              </Pressable>
            );
          })}
        </View>

        {hasActions ? (
          <View
            style={[
              styles.actions,
              {
                left: barLeft,
                top: barTop + BAR_HEIGHT + 6,
                width: BAR_WIDTH,
              },
            ]}
          >
            {onCopy ? (
              <Pressable
                onPress={onCopy}
                accessibilityRole="button"
                accessibilityLabel="Copier le message"
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                    borderColor: c.outline,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: c.text }]}>
                  Copier
                </Text>
              </Pressable>
            ) : null}

            {onShare ? (
              <Pressable
                onPress={onShare}
                accessibilityRole="button"
                accessibilityLabel="Partager le message"
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                    borderColor: c.outline,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: c.text }]}>
                  Partager
                </Text>
              </Pressable>
            ) : null}

            {onDelete ? (
              <Pressable
                onPress={onDelete}
                accessibilityRole="button"
                accessibilityLabel="Supprimer le message"
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                    borderColor: c.outline,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: c.danger }]}>
                  Supprimer
                </Text>
              </Pressable>
            ) : null}

            {onSelectMode ? (
              <Pressable
                onPress={onSelectMode}
                accessibilityRole="button"
                accessibilityLabel="Sélectionner des messages"
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                    borderColor: c.outline,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: c.text }]}>
                  Sélectionner
                </Text>
              </Pressable>
            ) : null}

            {onReply ? (
              <Pressable
                onPress={onReply}
                accessibilityRole="button"
                accessibilityLabel="Répondre au message"
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: pressed ? c.surfaceAlt : c.surface,
                    borderColor: c.outline,
                  },
                ]}
              >
                <Text style={[styles.actionText, { color: c.text }]}>
                  Répondre
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  bar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    padding: BAR_PADDING,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.10,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 3,
    },
    elevation: 5,
  },

  reaction: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  actions: {
    position: 'absolute',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  action: {
    flexGrow: 1,
    flexBasis: '45%',
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    elevation: 4,
  },

  actionText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },

  glyph: {
    textAlign: 'center',
  },

  bubbleCopy: {
    position: 'absolute',
  },
});
