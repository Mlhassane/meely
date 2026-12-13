
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { SPRING } from '../utils/motion';
import { RADIUS, useTheme } from '../theme';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Sélecteur segmenté minimaliste avec pastille animée. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: Props<T>) {
  const c = useTheme();
  const reduce = useReduceMotion();

  const [trackWidth, setTrackWidth] = useState(0);

  const index = Math.max(
    0,
    options.findIndex(option => option.value === value),
  );

  const progress = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(index);
      return;
    }

    Animated.spring(progress, {
      toValue: index,
      useNativeDriver: true,
      ...SPRING,
    }).start();
  }, [index, progress, reduce]);

  const pillWidth =
    trackWidth > 0
      ? (trackWidth - 6) / options.length
      : 0;

  const translateX = progress.interpolate({
    inputRange: [0, Math.max(1, options.length - 1)],
    outputRange: [
      0,
      Math.max(0, options.length - 1) * pillWidth,
    ],
  });

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: c.surfaceAlt },
      ]}
      onLayout={event =>
        setTrackWidth(event.nativeEvent.layout.width)
      }
    >
      {pillWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              width: pillWidth,
              backgroundColor: c.surface,
              shadowColor: c.shadow,
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}

      {options.map(option => {
        const active = option.value === value;

        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            style={({ pressed }) => [
              styles.item,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text
              style={[
                styles.label,
                {
                  color: active ? c.text : c.muted,
                  fontWeight: active ? '600' : '500',
                },
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    padding: 3,
    minHeight: 38,
  },

  pill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: RADIUS.sm,
    shadowOpacity: 0.07,
    shadowRadius: 3,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    elevation: 1,
  },

  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    paddingVertical: 7,
  },

  label: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
});
