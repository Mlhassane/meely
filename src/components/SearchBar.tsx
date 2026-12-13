import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { RADIUS, useTheme } from '../theme';

interface Props {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
}

/** Champ de recherche avec icône et bouton d'effacement. */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Rechercher',
  autoFocus,
  onSubmitEditing,
}: Props) {
  const c = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: c.surfaceAlt }]}>
      <Search size={18} color={c.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        autoFocus={autoFocus}
        onSubmitEditing={onSubmitEditing}
        style={[styles.input, { color: c.text }]}
        accessibilityLabel={placeholder}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche">
          <X size={18} color={c.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 42,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
});
