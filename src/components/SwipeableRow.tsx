import { useMemo, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Archive } from 'lucide-react-native';
import { useTheme } from '../theme';

interface Props {
  children: ReactNode;
  /** Appelé quand le balayage dépasse le seuil. */
  onArchive: () => void;
  enabled?: boolean;
}

/** Distance de balayage qui déclenche l'action. */
const THRESHOLD = 90;
/** Course maximale de la ligne. */
const MAX = 130;

/**
 * Ligne de conversation balayable vers la gauche : révèle « Archiver » et
 * déclenche l'action au relâchement au-delà du seuil.
 */
export function SwipeableRow({ children, onArchive, enabled = true }: Props) {
  const c = useTheme();
  const translateX = useSharedValue(0);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Ne prend la main que sur un vrai geste horizontal : le défilement
        // vertical de la liste reste intact.
        onMoveShouldSetPanResponder: (_, gesture) =>
          enabled &&
          Math.abs(gesture.dx) > 14 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.6,
        onPanResponderMove: (_, gesture) => {
          translateX.value = Math.max(-MAX, Math.min(0, gesture.dx));
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -THRESHOLD) {
            translateX.value = withTiming(
              -500,
              { duration: 180 },
              finished => {
                if (finished) runOnJS(onArchive)();
              },
            );
          } else {
            translateX.value = withSpring(0, {
              damping: 22,
              stiffness: 300,
              mass: 0.7,
            });
          }
        },
        onPanResponderTerminate: () => {
          translateX.value = withSpring(0);
        },
      }),
    [enabled, onArchive, translateX],
  );

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const actionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.value,
      [0, -40, -THRESHOLD],
      [0, 0.6, 1],
    ),
  }));

  return (
    <View style={styles.host}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.action,
          actionStyle,
          { backgroundColor: c.accent },
        ]}
      >
        <Archive size={20} color={c.accentInk} />
      </Animated.View>

      <Animated.View style={rowStyle} {...panResponder.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'relative',
    overflow: 'hidden',
  },

  action: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: MAX,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
