
import { useEffect, type ReactNode } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { DURATION } from '../utils/motion';
import { useTheme } from '../theme';

export type TransitionMode = 'push' | 'pop' | 'fade';

const WIDTH = Dimensions.get('window').width;

/**
 * Transition d'écran minimaliste inspirée d'iOS.
 *
 * push : entrée douce depuis la droite.
 * pop  : retour subtil depuis la gauche.
 * fade : fondu simple entre deux écrans.
 */
export function ScreenTransition({
  mode,
  children,
}: {
  mode: TransitionMode;
  children: ReactNode;
}) {
  const c = useTheme();
  const reduce = useReduceMotion();

  const progress = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      progress.value = 1;
      return;
    }

    progress.value = 0;
    progress.value = withTiming(1, {
      duration: mode === 'fade' ? DURATION.base : DURATION.slow,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [progress, reduce, mode]);

  const animatedStyle = useAnimatedStyle(() => {
    const distance =
      mode === 'push' ? WIDTH * 0.18 : mode === 'pop' ? -WIDTH * 0.07 : 0;
    return {
      opacity: mode === 'fade' ? progress.value : 0.7 + 0.3 * progress.value,
      transform: [{ translateX: distance * (1 - progress.value) }],
    };
  });

  return (
    <Animated.View
      style={[styles.fill, { backgroundColor: c.bg }, animatedStyle]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
