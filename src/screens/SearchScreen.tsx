
import { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  MessageSquare,
  SearchX,
} from 'lucide-react-native';

import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { PressableScale } from '../components/PressableScale';
import { SearchBar } from '../components/SearchBar';

import { searchMessages } from '../services/sms';
import { useTheme } from '../theme';
import type { SmsMessage } from '../types';
import { formatListTime } from '../utils/date';
import { displayName } from '../utils/phone';

interface Props {
  onBack: () => void;
  onOpenConversation: (
    threadId: number,
    address: string,
    contactName?: string,
    messageId?: number,
  ) => void;
}

/** Recherche plein texte dans tous les messages. */
export function SearchScreen({
  onBack,
  onOpenConversation,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SmsMessage[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();

    if (!trimmed) {
      setResults([]);
      setSearched(false);
      return;
    }

    let mounted = true;

    const timer = setTimeout(async () => {
      try {
        const found = await searchMessages(trimmed);

        if (mounted) {
          setResults(found);
          setSearched(true);
        }
      } catch {
        if (mounted) {
          setResults([]);
          setSearched(true);
        }
      }
    }, 250);

    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [query]);

  const renderItem = ({ item }: { item: SmsMessage }) => {
    const name = displayName(item.contactName, item.address);

    return (
      <PressableScale
        onPress={() =>
          onOpenConversation(
            item.threadId,
            item.address,
            item.contactName,
            item.id,
          )
        }
        accessibilityLabel={`Ouvrir la conversation avec ${name}`}
        scaleTo={0.99}
        style={styles.row}
      >
        <Avatar
          name={name}
          address={item.address}
          size={42}
        />

        <View style={styles.rowContent}>
          <View style={styles.rowTop}>
            <Text
              style={[styles.rowName, { color: c.text }]}
              numberOfLines={1}
            >
              {name}
            </Text>

            <Text
              style={[styles.rowTime, { color: c.muted }]}
            >
              {formatListTime(item.date)}
            </Text>
          </View>

          <Text
            style={[styles.rowBody, { color: c.muted }]}
            numberOfLines={2}
          >
            {item.body}
          </Text>
        </View>
      </PressableScale>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      {/* En-tête */}
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 6 },
        ]}
      >
        <IconButton label="Retour" onPress={onBack}>
          <ChevronLeft size={27} color={c.accent} />
        </IconButton>

        <View style={styles.searchWrap}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher"
            autoFocus
          />
        </View>
      </View>

      {/* Indication de recherche */}
      {query.trim().length > 0 && searched && results.length > 0 ? (
        <Text style={[styles.resultCount, { color: c.muted }]}>
          {results.length} résultat{results.length > 1 ? 's' : ''}
        </Text>
      ) : null}

      {/* Résultats */}
      <FlatList
        data={results}
        keyExtractor={item => String(item.id)}
        renderItem={renderItem}
        ItemSeparatorComponent={() => (
          <View
            style={[
              styles.separator,
              { backgroundColor: c.outline },
            ]}
          />
        )}
        ListEmptyComponent={
          searched ? (
            <EmptyState
              icon={<SearchX size={36} color={c.muted} />}
              title="Aucun résultat"
              subtitle={`Rien trouvé pour « ${query.trim()} ».`}
            />
          ) : (
            <EmptyState
              icon={<MessageSquare size={36} color={c.muted} />}
              title="Cherche dans tes messages"
              subtitle="Recherche un nom, un numéro ou un contenu de message."
            />
          )
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingBottom: 10,
  },

  searchWrap: {
    flex: 1,
    paddingRight: 8,
  },

  resultCount: {
    fontSize: 12,
    fontWeight: '500',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 5,
  },

  listContent: {
    flexGrow: 1,
    paddingTop: 6,
    paddingBottom: 24,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },

  rowContent: {
    flex: 1,
    gap: 5,
    minHeight: 42,
    justifyContent: 'center',
  },

  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  rowName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },

  rowTime: {
    fontSize: 11,
    fontWeight: '400',
  },

  rowBody: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '400',
  },

  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 74,
  },
});
