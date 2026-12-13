
import { StyleSheet, Text, View } from 'react-native';
import { colorFor, initialsFor } from '../utils/phone';

interface Props {
  name: string;
  address: string;
  size?: number;
}

/** Avatar circulaire minimaliste avec les initiales du contact. */
export function Avatar({ name, address, size = 46 }: Props) {
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colorFor(address || name),
        },
      ]}
    >
      <Text
        style={[
          styles.initials,
          {
            fontSize: size * 0.36,
          },
        ]}
        numberOfLines={1}
      >
        {initialsFor(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    color: '#20180D',
    fontWeight: '600',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
});
