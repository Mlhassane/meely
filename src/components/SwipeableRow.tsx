import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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
 *
 * Les gestes sont suivis via les événements tactiles passifs (onTouchMove) :
 * ils n'interceptent pas le responder, donc l'appui long et le tap de la
 * ligne continuent de fonctionner normalement.
 */
export function SwipeableRow({ children, onArchive, enabled = true }: Props) {
  const c = useTheme();
  const translateX = useSharedValue(0);
  const startX = useRef<number | null>(null);

  const settle = () => {
    const offset = translateX.value;

    if (enabled && offset < -THRESHOLD) {
      translateX.value = withTiming(-500, { duration: 180 }, finished => {
        if (finished) runOnJS(onArchive)();
      });
    } else {
      translateX.value = withSpring(0, {
        damping: 22,
        stiffness: 300,
        mass: 0.7,
      });
    }
  };

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const actionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      -translateX.value,
      [0, 40, THRESHOLD],
      [0, 0.6, 1],
    ),
  }));

  return (
    <View
      style={styles.host}
      onTouchStart={event => {
        if (!enabled) return;
        startX.current = event.nativeEvent.touches[0]?.pageX ?? null;
      }}
      onTouchMove={event => {
        if (startX.current == null) return;
        const x = event.nativeEvent.touches[0]?.pageX;
        if (x == null) return;
        const dx = x - startX.current;
        // Seulement vers la gauche, et seulement sur un geste horizontal.
        translateX.value = Math.max(-MAX, Math.min(0, dx));
      }}
      onTouchEnd={() => {
        if (startX.current == null) return;
        startX.current = null;
        settle();
      }}
      onTouchCancel={() => {
        if (startX.current == null) return;
        startX.current = null;
        translateX.value = withSpring(0);
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.action,
          actionStyle,
          { backgroundColor: c.accentSoft },
        ]}
      >
        <Archive size={20} color={c.accent} />
      </Animated.View>

      <Animated.View style={rowStyle}>{children}</Animated.View>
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
