
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { DURATION, EASE, SPRING } from '../utils/motion';
import { RADIUS, useTheme } from '../theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (address: string) => void;
}

/** Fenêtre minimaliste pour démarrer une nouvelle conversation. */
export function ComposeModal({
  visible,
  onClose,
  onSubmit,
}: Props) {
  const c = useTheme();
  const reduce = useReduceMotion();

  const [rendered, setRendered] = useState(false);
  const [address, setAddress] = useState('');
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setAddress('');
      setRendered(true);

      if (reduce) {
        progress.value = 1;
        return;
      }

      progress.value = withSpring(1, SPRING);
    } else {
      if (reduce) {
        progress.value = 0;
        setRendered(false);
        return;
      }

      progress.value = withTiming(
        0,
        { duration: DURATION.fast, easing: EASE.inOut },
        finished => {
          if (finished) runOnJS(setRendered)(false);
        },
      );
    }
  }, [visible, reduce, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      {
        scale: interpolate(progress.value, [0, 1], [0.96, 1]),
      },
    ],
  }));

  if (!rendered) return null;

  const valid = address.replace(/\D/g, '').length >= 3;

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        {/* Fond */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            backdropStyle,
            { backgroundColor: c.overlay },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
          />
        </Animated.View>

        {/* Fenêtre */}
        <Animated.View
          style={[
            styles.card,
            cardStyle,
            { backgroundColor: c.surface },
          ]}
        >
          <View style={styles.heading}>
            <Text style={[styles.title, { color: c.text }]}>
              Nouveau message
            </Text>

            <Text style={[styles.subtitle, { color: c.muted }]}>
              Saisis un numéro pour commencer une conversation.
            </Text>
          </View>

          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="Numéro de téléphone"
            placeholderTextColor={c.muted}
            keyboardType="phone-pad"
            autoFocus
            style={[
              styles.input,
              {
                backgroundColor: c.surfaceAlt,
                color: c.text,
                borderColor: c.outline,
              },
            ]}
            accessibilityLabel="Numéro de téléphone"
          />

          <View style={styles.row}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Annuler"
              style={({ pressed }) => [
                styles.button,
                styles.cancelButton,
                {
                  backgroundColor: c.surfaceAlt,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.cancelText, { color: c.text }]}>
                Annuler
              </Text>
            </Pressable>

            <Pressable
              onPress={() => valid && onSubmit(address.trim())}
              disabled={!valid}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir la conversation"
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: valid ? c.accent : c.surfaceAlt,
                  opacity: pressed && valid ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.openText,
                  {
                    color: valid ? c.accentInk : c.muted,
                  },
                ]}
              >
                Ouvrir
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },

  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    padding: 22,
    gap: 20,
  },

  heading: {
    gap: 6,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.6,
  },

  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '400',
  },

  input: {
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
  },

  row: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 9,
  },

  button: {
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },

  cancelButton: {
    minWidth: 94,
  },

  cancelText: {
    fontSize: 14,
    fontWeight: '600',
  },

  openText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
