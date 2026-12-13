
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { DURATION, EASE, SPRING } from '../utils/motion';
import { useTheme } from '../theme';

export interface SheetAction {
  label: string;
  icon?: ComponentType<{ size?: number; color?: string }>;
  destructive?: boolean;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  title?: string;
  actions: SheetAction[];
  onClose: () => void;
}

/** Menu d'actions minimaliste inspiré des menus natifs iOS. */
export function ActionSheet({
  visible,
  title,
  actions,
  onClose,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();

  const [rendered, setRendered] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setRendered(true);

      if (reduce) {
        progress.setValue(1);
        return;
      }

      Animated.spring(progress, {
        toValue: 1,
        useNativeDriver: true,
        ...SPRING,
      }).start();
    } else {
      if (reduce) {
        progress.setValue(0);
        setRendered(false);
        return;
      }

      Animated.timing(progress, {
        toValue: 0,
        duration: DURATION.fast,
        easing: EASE.inOut,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, reduce, progress]);

  if (!rendered) return null;

  const backdropOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [380, 0],
  });

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        {/* Backdrop */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: c.overlay,
              opacity: backdropOpacity,
            },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fermer le menu"
          />
        </Animated.View>

        {/* Action sheet */}
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              paddingBottom: insets.bottom + 12,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Handle */}
          <View
            style={[
              styles.handle,
              { backgroundColor: c.outline },
            ]}
          />

          {/* Title */}
          {title ? (
            <Text
              style={[styles.title, { color: c.muted }]}
              numberOfLines={1}
            >
              {title}
            </Text>
          ) : null}

          {/* Actions */}
          <View style={styles.actions}>
            {actions.map(action => {
              const Icon = action.icon;
              const color = action.destructive
                ? c.danger
                : c.text;

              return (
                <Pressable
                  key={action.label}
                  onPress={action.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  style={({ pressed }) => [
                    styles.action,
                    {
                      backgroundColor: pressed
                        ? c.surfaceAlt
                        : 'transparent',
                    },
                  ]}
                >
                  {Icon ? (
                    <Icon size={19} color={color} />
                  ) : null}

                  <Text
                    style={[
                      styles.actionText,
                      { color },
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 9,
    paddingHorizontal: 10,
  },

  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
    marginBottom: 12,
  },

  title: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.1,
    paddingHorizontal: 14,
    paddingTop: 5,
    paddingBottom: 12,
  },

  actions: {
    gap: 2,
  },

  action: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 13,
  },

  actionText: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
});
