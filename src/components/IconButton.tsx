import type { ReactNode } from 'react';
import { useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { usePressScale } from '../hooks/usePressScale';

interface Props {
  onPress: () => void;
  label: string;
  children: ReactNode;
}

/** Bouton icône avec zone tactile confortable et rebond à l'appui. */
export function IconButton({ onPress, label, children }: Props) {
  const { animatedStyle, onPressIn: scaleIn, onPressOut: scaleOut } =
    usePressScale(0.88);
  const lastFire = useRef(0);

  // Déclenche dès l'appui (bas) : les appuis rapides peuvent voir le
  // relâchement annulé (multitouche/glissade) et perdre le `press`.
  // Fenêtre anti-doublon pour ignorer le `press` du même appui.
  const fire = () => {
    const now = Date.now();
    if (now - lastFire.current < 600) return;
    lastFire.current = now;
    onPress();
  };

  return (
    <Pressable
      onPress={fire}
      onPressIn={() => {
        scaleIn();
        fire();
      }}
      onPressOut={() => scaleOut()}
      pressRetentionOffset={24}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.base, pressed && styles.pressed]}>
      <Animated.View style={animatedStyle}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    padding: 6,
    borderRadius: 999,
  },
  pressed: {
    opacity: 0.6,
  },
});
