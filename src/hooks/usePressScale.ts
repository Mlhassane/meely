import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useReduceMotion } from './useReduceMotion';

/** Rebond d'échelle à l'appui (ressort sur le thread UI), désactivé si animations réduites. */
export function usePressScale(to = 0.97) {
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);

  const onPressIn = useCallback(() => {
    if (reduce) return;
    scale.value = withSpring(to, { damping: 20, stiffness: 400, mass: 0.6 });
  }, [scale, to, reduce]);

  const onPressOut = useCallback(() => {
    if (reduce) return;
    scale.value = withSpring(1, { damping: 20, stiffness: 400, mass: 0.6 });
  }, [scale, reduce]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return { animatedStyle, onPressIn, onPressOut };
}
