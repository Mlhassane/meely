
import { memo, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewInstance,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import Svg, { Path } from 'react-native-svg';

import type { SmsMessage } from '../types';
import { RADIUS, useTheme } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';

import {
  ReactionGlyph,
  ReactionPicker,
  type Anchor,
  type ReactionKey,
} from './ReactionPicker';

interface Props {
  message: SmsMessage;
  first?: boolean;
  last?: boolean;
  statusAnchor?: boolean;
  fresh?: boolean;
  /** Couleur de bulle personnalisée pour ce fil (envoyés uniquement). */
  outColor?: string;
  /** Échelle de texte du fil (page de détail). */
  textScale?: number;
  reaction?: ReactionKey | null;
  onReact?: (reaction: ReactionKey | null) => void;
}

const TIGHT = 4;

function MessageBubbleBase({
  message,
  first = true,
  last = true,
  statusAnchor = false,
  fresh = false,
  outColor,
  textScale = 1,
  reaction,
  onReact,
}: Props) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const effect = message.effect;

  const progress = useSharedValue(
    fresh && !reduce && effect !== 'none' ? 0 : 1,
  );
  const press = useSharedValue(1);
  const badge = useSharedValue(0);

  const bubbleRef = useRef<ViewInstance>(null);

  const [localReaction, setLocalReaction] =
    useState<ReactionKey | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const current =
    reaction !== undefined ? reaction : localReaction;

  const failed = message.type === 'failed';
  const outgoing = message.type === 'sent' || failed;

  // Animation d'entrée
  useEffect(() => {
    if (reduce || !fresh || effect === 'none') {
      progress.value = 1;
      return;
    }

    // Ressort façon iMessage : lancement rapide, léger dépassement,
    // pose en douceur (~0,35 s). Le « slam » est plus rebondissant.
    progress.value = withSpring(1, {
      ...(effect === 'slam'
        ? { damping: 11, stiffness: 170, mass: 0.9 }
        : effect === 'gentle'
          ? { damping: 20, stiffness: 220, mass: 0.8 }
          : { damping: 18, stiffness: 200, mass: 0.8 }),
    });
    // Hors bulle fraîche, pas d'animation d'entrée : pendant le défilement
    // d'un long fil, les bulles entrent dans la fenêtre par centaines —
    // les animer toutes coûtait cher à chaque ouverture.
  }, [progress, reduce, fresh, effect]);

  // Animation des réactions
  useEffect(() => {
    if (!current) {
      badge.value = 0;
      return;
    }

    if (reduce) {
      badge.value = 1;
      return;
    }

    badge.value = 0;
    badge.value = withDelay(
      140,
      withSpring(1, { damping: 9, stiffness: 280, mass: 0.7 }),
    );
  }, [current, badge, reduce]);

  // Animation au toucher
  const pressTo = (to: number) => {
    if (reduce) return;
    press.value = withSpring(to, {
      damping: 18,
      stiffness: 320,
      mass: 0.6,
    });
  };

  // Ouverture du sélecteur de réactions
  const openPicker = () => {
    bubbleRef.current?.measureInWindow(
      (x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setPickerOpen(true);
      },
    );
  };

  // Sélection d'une réaction
  const select = (key: ReactionKey) => {
    const next = current === key ? null : key;

    setLocalReaction(next);
    onReact?.(next);
    setPickerOpen(false);
  };

  // Opacité et transformations d'entrée (thread UI) : l'opacité arrive
  // avant la fin du mouvement, comme sur iMessage (la bulle est lisible
  // pendant qu'elle se pose encore). La bulle fraîche jaillit depuis le
  // composer (départ bas + petite échelle, ancrée au coin du composer via
  // `transformOrigin`) puis se pose dans le fil, sans glissade latérale.
  const rowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [0, effect === 'slam' ? 0.15 : 0.25],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: fresh
      ? [
          {
            translateY: interpolate(
              progress.value,
              [0, 1],
              effect === 'slam'
                ? [10, 0]
                : effect === 'gentle'
                  ? [14, 0]
                  : [36, 0],
            ),
          },
          {
            scale: interpolate(
              progress.value,
              [0, 1],
              effect === 'slam'
                ? [2.2, 1]
                : effect === 'gentle'
                  ? [0.9, 1]
                  : [0.75, 1],
            ),
          },
        ]
      : [],
  }));

  const pressAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: press.value }],
  }));

  const badgeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      badge.value,
      [0, 0.4],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        scale: interpolate(
          badge.value,
          [0, 1],
          [0.2, 1],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  // Arrondis des bulles façon iMessage
  const radius = {
    borderTopLeftRadius:
      !outgoing && !first ? TIGHT : RADIUS.lg,

    borderTopRightRadius:
      outgoing && !first ? TIGHT : RADIUS.lg,

    borderBottomLeftRadius:
      !outgoing ? TIGHT : RADIUS.lg,

    borderBottomRightRadius:
      outgoing ? TIGHT : RADIUS.lg,
  };

  // Couleurs dynamiques du thème iOS (+ couleur de fil éventuelle)
  const bubbleOutColor = outColor ?? c.bubbleOut;
  const bubbleStyle = [
    styles.bubble,
    radius,
    {
      backgroundColor: outgoing ? bubbleOutColor : c.bubbleIn,
    },
  ];

  const bodyStyle = [
    styles.body,
    {
      color: outgoing ? c.bubbleOutText : c.bubbleInText,
      fontSize: 16 * textScale,
      lineHeight: Math.round(21 * textScale),
    },
  ];

  return (
    <Animated.View
      style={[
        styles.row,
        outgoing ? styles.rowOut : styles.rowIn,
        {
          marginTop: (first ? 8 : 2) + (current ? 10 : 0),
          transformOrigin:
            effect === 'slam'
              ? '50% 50%'
              : outgoing
                ? '100% 100%'
                : '0% 100%',
        },
        rowAnimatedStyle,
      ]}
    >
      <View
        style={[
          styles.column,
          outgoing ? styles.colOut : styles.colIn,
        ]}
      >
        <Animated.View style={pressAnimatedStyle}>
          <Pressable
            ref={bubbleRef}
            onLongPress={openPicker}
            delayLongPress={260}
            onPressIn={() => pressTo(0.97)}
            onPressOut={() => pressTo(1)}
            accessibilityRole="button"
            accessibilityHint="Appui long pour réagir"
            style={[
              bubbleStyle,
              failed && styles.failed,
            ]}
          >
            <Text style={bodyStyle}>
              {message.body}
            </Text>

            {/* Queue de bulle */}
            {last ? (
              <Svg
                width={9}
                height={13}
                viewBox="0 0 9 13"
                style={[
                  styles.tail,
                  outgoing ? styles.tailOut : styles.tailIn,
                ]}
              >
                <Path
                  d={
                    outgoing
                      ? 'M0,0 C0,7 2,11 9,13 L0,13 Z'
                      : 'M9,0 C9,7 7,11 0,13 L9,13 Z'
                  }
                  fill={
                    outgoing ? bubbleOutColor : c.bubbleIn
                  }
                />
              </Svg>
            ) : null}

            {/* Badge de réaction */}
            {current ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.badge,
                  outgoing
                    ? styles.badgeOut
                    : styles.badgeIn,
                  {
                    backgroundColor: outgoing
                      ? c.bubbleIn
                      : c.accent,

                    borderColor: c.bg,
                  },
                  badgeAnimatedStyle,
                ]}
              >
                <ReactionGlyph
                  kind={current}
                  size={15}
                  tint={
                    outgoing
                      ? undefined
                      : c.bubbleOutText
                  }
                />
              </Animated.View>
            ) : null}
          </Pressable>
        </Animated.View>

        {/* Heure et statut du message */}
        {last || statusAnchor || failed ? (
          <View style={styles.meta}>
            

            {failed ? (
              <Text
                style={[
                  styles.time,
                  { color: c.danger },
                ]}
              >
                Échec de l’envoi
              </Text>
            ) : null}

            {statusAnchor && outgoing && !failed ? (
              <Text
                style={[
                  styles.time,
                  { color: c.accent },
                ]}
              >
                Envoyé
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Sélecteur de réactions : monté seulement à l'ouverture, pour ne
          pas abonner chaque bulle de l'historique aux dimensions d'écran */}
      {pickerOpen ? (
        <ReactionPicker
          visible={pickerOpen}
          anchor={anchor}
          outgoing={outgoing}
          selected={current}
          onSelect={select}
          onClose={() => setPickerOpen(false)}
        >
          <View style={bubbleStyle}>
            <Text style={bodyStyle}>
              {message.body}
            </Text>
          </View>
        </ReactionPicker>
      ) : null}
    </Animated.View>
  );
}

export const MessageBubble = memo(MessageBubbleBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: 16,
  },

  rowOut: {
    justifyContent: 'flex-end',
  },

  rowIn: {
    justifyContent: 'flex-start',
  },

  column: {
    maxWidth: '88%',
    gap: 3,
  },

  colOut: {
    alignItems: 'flex-end',
  },

  colIn: {
    alignItems: 'flex-start',
  },

  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 9,
  },

  tail: {
    position: 'absolute',
    bottom: 0,
  },

  tailOut: {
    right: -8,
  },

  tailIn: {
    left: -8,
  },

  failed: {
    opacity: 0.55,
  },

  body: {
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
  },

  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
    marginBottom: 2,
  },

  time: {
    fontSize: 11,
  },

  badge: {
    position: 'absolute',
    top: -14,
    minWidth: 28,
    height: 28,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeOut: {
    left: -12,
  },

  badgeIn: {
    right: -12,
  },
});
