
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ArrowUp, Plus, X } from 'lucide-react-native';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { getContacts } from '../services/sms';
import { DURATION, EASE, SPRING } from '../utils/motion';
import { formatPhone, sameAddress } from '../utils/phone';
import { RADIUS, useTheme } from '../theme';
import type { Contact } from '../types';
import { Avatar } from './Avatar';

interface Recipient {
  number: string;
  name?: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Destinataires retenus et texte à envoyer. */
  onSubmit: (addresses: string[], body: string) => void;
}

/** Nombre minimal de chiffres pour considérer un numéro plausible. */
const MIN_DIGITS = 6;

/** Page de composition : contacts, numéro manuel et envoi multiple. */
export function ComposeModal({
  visible,
  onClose,
  onSubmit,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const keyboard = useKeyboardHeight();

  const [rendered, setRendered] = useState(false);
  const [query, setQuery] = useState('');
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [body, setBody] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);

  const addressInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setQuery('');
      setRecipients([]);
      setBody('');
      setRendered(true);

      getContacts()
        .then(setContacts)
        .catch(() => setContacts([]));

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

  const pageStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      {
        translateY: interpolate(progress.value, [0, 1], [42, 0]),
      },
    ],
  }));

  // Android edge-to-edge : la fenêtre ne se redimensionne plus avec le
  // clavier, on compense nous-mêmes (même approche que la conversation).
  const keyboardStyle = useAnimatedStyle(() => ({
    paddingBottom: keyboard.height.value,
  }));

  const digits = query.replace(/\D/g, '');

  // Le numéro saisi correspond-il à un contact connu ?
  const knownContact = useMemo(
    () =>
      digits.length >= MIN_DIGITS
        ? contacts.find(contact => sameAddress(contact.number, query))
        : undefined,
    [contacts, digits, query],
  );

  const canAddNumber =
    digits.length >= MIN_DIGITS &&
    !recipients.some(recipient => sameAddress(recipient.number, query));

  const filteredContacts = useMemo(() => {
    const text = query.trim().toLowerCase();

    return contacts
      .filter(contact => {
        if (
          recipients.some(recipient =>
            sameAddress(recipient.number, contact.number),
          )
        ) {
          return false;
        }
        if (!text) return true;

        return (
          contact.name.toLowerCase().includes(text) ||
          (digits.length > 0 &&
            contact.number.replace(/\D/g, '').includes(digits))
        );
      });
  }, [contacts, query, digits, recipients]);

  const addRecipient = (number: string, name?: string) => {
    const trimmed = number.trim();
    if (!trimmed) return;

    if (!recipients.some(recipient => sameAddress(recipient.number, trimmed))) {
      setRecipients(prev => [...prev, { number: trimmed, name }]);
    }
    setQuery('');
    addressInputRef.current?.focus();
  };

  const removeRecipient = (number: string) => {
    setRecipients(prev =>
      prev.filter(recipient => !sameAddress(recipient.number, number)),
    );
  };

  const canSend = recipients.length > 0 && body.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    onSubmit(recipients.map(recipient => recipient.number), body.trim());
  };

  if (!rendered) return null;

  return (
    <Modal
      visible={rendered}
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.page, { backgroundColor: c.bg }]}
      >
        <Animated.View
          style={[
            styles.pageInner,
            pageStyle,
            keyboardStyle,
            { paddingTop: insets.top + 6 },
          ]}
        >
          {/* En-tête */}
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Annuler"
              hitSlop={10}
            >
              <Text style={[styles.cancel, { color: c.accent }]}>
                Annuler
              </Text>
            </Pressable>

            <Text style={[styles.title, { color: c.text }]}>
              Nouveau message
            </Text>

            {/* Espace symétrique pour centrer le titre */}
            <View style={styles.headerSpacer} />
          </View>

          {/* Destinataires */}
          <View
            style={[
              styles.recipientsArea,
              { borderBottomColor: c.outline },
            ]}
          >
            <Text style={[styles.toLabel, { color: c.muted }]}>À :</Text>

            <View style={styles.recipientsContent}>
              <View style={styles.chipRow}>
                {recipients.map(recipient => (
                  <Pressable
                    key={recipient.number}
                    onPress={() => removeRecipient(recipient.number)}
                    accessibilityRole="button"
                    accessibilityLabel={`Retirer ${
                      recipient.name ?? recipient.number
                    }`}
                    style={[
                      styles.chip,
                      { backgroundColor: c.accentSoft },
                    ]}
                  >
                    <Text
                      style={[styles.chipText, { color: c.text }]}
                      numberOfLines={1}
                    >
                      {recipient.name ?? formatPhone(recipient.number)}
                    </Text>
                    <X size={13} color={c.text} />
                  </Pressable>
                ))}
              </View>

              <TextInput
                ref={addressInputRef}
                value={query}
                onChangeText={setQuery}
                placeholder="Contact ou numéro…"
                placeholderTextColor={c.muted}
                autoFocus
                style={[styles.addressInput, { color: c.text }]}
                accessibilityLabel="Destinataire"
                onSubmitEditing={() => {
                  if (canAddNumber) addRecipient(query, knownContact?.name);
                }}
                returnKeyType="done"
              />
            </View>
          </View>

          {/* Contacts (virtualisés : le carnet peut être très gros) */}
          <FlatList
            style={styles.contactList}
            data={filteredContacts}
            keyExtractor={contact => `${contact.name}-${contact.number}`}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              canAddNumber ? (
                <Pressable
                  onPress={() => addRecipient(query, knownContact?.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ajouter ${formatPhone(query)}`}
                  style={({ pressed }) => [
                    styles.contactRow,
                    pressed && { backgroundColor: c.surfaceAlt },
                  ]}
                >
                  <View
                    style={[
                      styles.addIcon,
                      { backgroundColor: c.accentSoft },
                    ]}
                  >
                    <Plus size={17} color={c.accent} />
                  </View>

                  <View style={styles.contactInfo}>
                    <Text
                      style={[styles.contactName, { color: c.text }]}
                      numberOfLines={1}
                    >
                      {formatPhone(query)}
                    </Text>
                    <Text
                      style={[styles.contactNumber, { color: c.muted }]}
                      numberOfLines={1}
                    >
                      {knownContact
                        ? knownContact.name
                        : 'Numéro saisi (non trouvé dans les contacts)'}
                    </Text>
                  </View>
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={
              !canAddNumber ? (
                <Text style={[styles.empty, { color: c.muted }]}>
                  Aucun contact trouvé. Saisis un numéro pour l’ajouter.
                </Text>
              ) : undefined
            }
            renderItem={({ item: contact }) => (
              <Pressable
                onPress={() => addRecipient(contact.number, contact.name)}
                accessibilityRole="button"
                accessibilityLabel={`Ajouter ${contact.name}`}
                style={({ pressed }) => [
                  styles.contactRow,
                  pressed && { backgroundColor: c.surfaceAlt },
                ]}
              >
                <Avatar
                  name={contact.name}
                  address={contact.number}
                  size={38}
                />

                <View style={styles.contactInfo}>
                  <Text
                    style={[styles.contactName, { color: c.text }]}
                    numberOfLines={1}
                  >
                    {contact.name}
                  </Text>
                  <Text
                    style={[styles.contactNumber, { color: c.muted }]}
                    numberOfLines={1}
                  >
                    {formatPhone(contact.number)}
                  </Text>
                </View>

                <Plus size={17} color={c.muted} />
              </Pressable>
            )}
          />

          {/* Message + envoi */}
          <View
            style={[
              styles.footer,
              {
                paddingBottom: keyboard.visible ? 8 : insets.bottom + 8,
                borderTopColor: c.outline,
                backgroundColor: c.bg,
              },
            ]}
          >
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Message"
              placeholderTextColor={c.muted}
              multiline
              style={[
                styles.bodyInput,
                {
                  backgroundColor: c.surface,
                  color: c.text,
                  borderColor: c.outline,
                },
              ]}
              accessibilityLabel="Message"
            />

            <Pressable
              onPress={submit}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel="Envoyer"
              style={({ pressed }) => [
                styles.sendButton,
                {
                  backgroundColor: canSend ? c.accent : c.surfaceAlt,
                  opacity: pressed && canSend ? 0.8 : 1,
                },
              ]}
            >
              <ArrowUp
                size={19}
                color={canSend ? c.accentInk : c.muted}
              />
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },

  pageInner: {
    flex: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },

  cancel: {
    fontSize: 15,
    fontWeight: '500',
  },

  title: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },

  headerSpacer: {
    width: 58,
  },

  recipientsArea: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },

  toLabel: {
    fontSize: 15,
    fontWeight: '500',
    paddingTop: 8,
  },

  recipientsContent: {
    flex: 1,
    gap: 6,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '100%',
  },

  chipText: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },

  addressInput: {
    fontSize: 15,
    paddingHorizontal: 0,
    paddingVertical: 6,
  },

  contactList: {
    flex: 1,
    paddingHorizontal: 10,
  },

  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },

  addIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },

  contactInfo: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },

  contactName: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },

  contactNumber: {
    fontSize: 12,
    fontWeight: '400',
  },

  empty: {
    fontSize: 13,
    paddingHorizontal: 8,
    paddingVertical: 14,
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 9,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  bodyInput: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 42,
    maxHeight: 120,
  },

  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
});
