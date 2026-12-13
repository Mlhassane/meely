
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  StyleSheet,
} from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { DURATION, EASE } from '../utils/motion';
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

  const progress = useRef(
    new Animated.Value(reduce ? 1 : 0),
  ).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return;
    }

    progress.setValue(0);

    Animated.timing(progress, {
      toValue: 1,
      duration: mode === 'fade' ? DURATION.base : DURATION.slow,
      easing: EASE.out,
      useNativeDriver: true,
    }).start();

  }, [progress, reduce, mode]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange:
      mode === 'push'
        ? [WIDTH * 0.18, 0]
        : mode === 'pop'
          ? [-WIDTH * 0.07, 0]
          : [0, 0],
  });

  const opacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: mode === 'fade' ? [0, 1] : [0.7, 1],
  });

  return (
    <Animated.View
      style={[
        styles.fill,
        {
          backgroundColor: c.bg,
          opacity,
          transform: [{ translateX }],
        },
      ]}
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
