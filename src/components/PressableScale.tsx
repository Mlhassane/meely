import type { ReactNode } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { usePressScale } from '../hooks/usePressScale';

interface Props {
  onPress?: PressableProps['onPress'];
  onPressIn?: PressableProps['onPressIn'];
  onPressOut?: PressableProps['onPressOut'];
  onLongPress?: PressableProps['onLongPress'];
  accessibilityLabel?: string;
  accessibilityRole?: PressableProps['accessibilityRole'];
  disabled?: boolean;
  hitSlop?: PressableProps['hitSlop'];
  pressRetentionOffset?: PressableProps['pressRetentionOffset'];
  /** Style du conteneur pressable (position absolue, marges…). */
  containerStyle?: StyleProp<ViewStyle>;
  /** Style animé du contenu (le rebond d'appui s'applique ici). */
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  children: ReactNode;
}

/** Pressable avec un léger rebond d'échelle à l'appui. */
export function PressableScale({
  onPress,
  onPressIn: onPressInProp,
  onPressOut: onPressOutProp,
  onLongPress,
  accessibilityLabel,
  accessibilityRole = 'button',
  disabled,
  hitSlop,
  pressRetentionOffset,
  containerStyle,
  style,
  scaleTo,
  children,
}: Props) {
  const { scale, onPressIn: scaleIn, onPressOut: scaleOut } =
    usePressScale(scaleTo);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={event => {
        onPressInProp?.(event);
        scaleIn();
      }}
      onPressOut={event => {
        onPressOutProp?.(event);
        scaleOut();
      }}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      style={containerStyle}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
