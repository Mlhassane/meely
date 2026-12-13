import { useCallback, useRef } from 'react';
import { Animated } from 'react-native';
import { useReduceMotion } from './useReduceMotion';

/** Rebond d'échelle à l'appui (ressort), désactivé si animations réduites. */
export function usePressScale(to = 0.97) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = useCallback(() => {
    if (reduce) return;
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  }, [scale, to, reduce]);

  const onPressOut = useCallback(() => {
    if (reduce) return;
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6,
    }).start();
  }, [scale, reduce]);

  return { scale, onPressIn, onPressOut };
}
