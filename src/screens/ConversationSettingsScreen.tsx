import { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Ban,
  Check,
  ChevronLeft,
  Copy,
  Archive,
  Phone,
  Trash2,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '../components/Avatar';
import { BUBBLE_COLORS } from '../components/Composer';
import { IconButton } from '../components/IconButton';
import { Segmented } from '../components/Segmented';
import {
  copyTextToClipboard,
  deleteThread,
  setArchived,
  setBlocked,
} from '../services/sms';
import {
  loadThreadBgs,
  loadThreadColors,
  loadThreadTextSizes,
  saveThreadBg,
  saveThreadColor,
  saveThreadTextSize,
  threadStorageKey,
} from '../services/storage';
import { useTheme } from '../theme';
import type { ThreadTextSize } from '../types';
import { displayName, formatPhone } from '../utils/phone';

const TEXT_SIZE_OPTIONS: { value: ThreadTextSize; label: string }[] = [
  { value: 's', label: 'Petit' },
  { value: 'm', label: 'Moyen' },
  { value: 'l', label: 'Grand' },
];

/** Fonds de conversation proposés (en plus du fond du thème). */
const BG_COLORS = ['#101418', '#0E1F17', '#1B1030', '#2A1408'];

interface Props {
  threadId: number;
  address: string;
  contactName?: string;
  onBack: () => void;
  /** Quitte le fil jusqu'à la liste après blocage. */
  onDone: () => void;
}

/** Page de détail d'un contact : identité, actions et apparence du fil. */
export function ConversationSettingsScreen({
  threadId,
  address,
  contactName,
  onBack,
  onDone,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const name = displayName(contactName, address);
  const key = threadStorageKey(threadId, address);

  const [bubbleColor, setBubbleColor] = useState<string | null>(null);
  const [textSize, setTextSize] = useState<ThreadTextSize>('m');
  const [bgColor, setBgColor] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      loadThreadColors(),
      loadThreadTextSizes(),
      loadThreadBgs(),
    ]).then(([colors, sizes, bgs]) => {
      if (!alive) return;
      setBubbleColor(colors[key] ?? null);
      const size = sizes[key];
      if (size === 's' || size === 'm' || size === 'l') setTextSize(size);
      setBgColor(bgs[key] ?? null);
    });
    return () => {
      alive = false;
    };
  }, [key]);

  const call = () => {
    const number = address.replace(/[^\d+]/g, '');
    if (number) Linking.openURL(`tel:${number}`).catch(() => {});
  };

  const copyNumber = () => {
    copyTextToClipboard(address)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };

  const pickColor = (color: string | null) => {
    setBubbleColor(color);
    saveThreadColor(key, color ?? '').catch(() => {});
  };

  const pickSize = (size: ThreadTextSize) => {
    setTextSize(size);
    saveThreadTextSize(key, size === 'm' ? '' : size).catch(() => {});
  };

  const pickBg = (bg: string | null) => {
    setBgColor(bg);
    saveThreadBg(key, bg ?? '').catch(() => {});
  };

  const block = async () => {
    try {
      await setBlocked(address, true);
      onDone();
    } catch {
      setError("Le contact n'a pas pu être bloqué.");
    }
  };

  const archive = async () => {
    try {
      await setArchived(threadId, true);
      onDone();
    } catch {
      setError('La conversation n’a pas pu être archivée.');
    }
  };

  const remove = () => {
    Alert.alert(
      'Supprimer la conversation ?',
      `Tous les messages avec ${name} seront définitivement supprimés.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteThread(threadId);
              onDone();
            } catch {
              setError('La conversation n’a pas pu être supprimée.');
            }
          },
        },
      ],
    );
  };

  const dangerActions = [
    {
      label: 'Bloquer le contact',
      icon: <Ban size={19} color={c.danger} />,
      color: c.danger,
      onPress: block,
    },
    {
      label: 'Supprimer la conversation',
      icon: <Trash2 size={19} color={c.danger} />,
      color: c.danger,
      onPress: remove,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + 6, borderBottomColor: c.outline },
        ]}
      >
        <IconButton label="Retour" onPress={onBack}>
          <ChevronLeft size={27} color={c.accent} />
        </IconButton>
        <Text style={[styles.headerTitle, { color: c.text }]}>Contact</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Identité */}
        <View style={styles.identity}>
          <Avatar name={name} address={address} size={76} />
          <Text style={[styles.name, { color: c.text }]}>{name}</Text>
          <Text style={[styles.number, { color: c.muted }]}>
            {formatPhone(address)}
          </Text>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={call}
              accessibilityLabel={`Appeler ${name}`}
              style={styles.actionItem}
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: c.surfaceAlt },
                ]}
              >
                <Phone size={22} color={c.accent} />
              </View>
              <Text style={[styles.actionLabel, { color: c.text }]}>
                Appeler
              </Text>
            </Pressable>

            <Pressable
              onPress={copyNumber}
              accessibilityLabel="Copier le numéro"
              style={styles.actionItem}
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: c.surfaceAlt },
                ]}
              >
                {copied ? (
                  <Check size={22} color={c.accent} />
                ) : (
                  <Copy size={22} color={c.accent} />
                )}
              </View>
              <Text style={[styles.actionLabel, { color: c.text }]}>
                {copied ? 'Copié' : 'Copier'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Apparence du fil */}
        <Text style={[styles.sectionTitle, { color: c.muted }]}>
          Apparence
        </Text>
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <Text style={[styles.fieldLabel, { color: c.text }]}>
            Couleur des bulles
          </Text>
          <View style={styles.colorRow}>
            {BUBBLE_COLORS.map(color => (
              <Pressable
                key={color}
                onPress={() => pickColor(color)}
                accessibilityLabel={`Couleur de bulle ${color}`}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: color,
                    borderColor:
                      bubbleColor === color ? c.text : 'transparent',
                  },
                ]}
              />
            ))}
            <Pressable
              onPress={() => pickColor(null)}
              accessibilityLabel="Couleur par défaut"
              style={[
                styles.colorDotAuto,
                {
                  backgroundColor: c.surfaceAlt,
                  borderColor:
                    bubbleColor == null ? c.text : 'transparent',
                },
              ]}
            >
              <Text style={[styles.colorAutoText, { color: c.text }]}>
                Auto
              </Text>
            </Pressable>
          </View>

          <View
            style={[styles.divider, { backgroundColor: c.outline }]}
          />

          <Text style={[styles.fieldLabel, { color: c.text }]}>
            Taille du texte
          </Text>
          <Segmented
            options={TEXT_SIZE_OPTIONS}
            value={textSize}
            onChange={pickSize}
          />

          <View
            style={[styles.divider, { backgroundColor: c.outline }]}
          />

          <Text style={[styles.fieldLabel, { color: c.text }]}>
            Fond de la conversation
          </Text>
          <View style={styles.colorRow}>
            {BG_COLORS.map(color => (
              <Pressable
                key={color}
                onPress={() => pickBg(color)}
                accessibilityLabel={`Fond ${color}`}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: color,
                    borderColor: bgColor === color ? c.text : 'transparent',
                  },
                ]}
              />
            ))}
            <Pressable
              onPress={() => pickBg(null)}
              accessibilityLabel="Fond par défaut"
              style={[
                styles.colorDotAuto,
                {
                  backgroundColor: c.surfaceAlt,
                  borderColor: bgColor == null ? c.text : 'transparent',
                },
              ]}
            >
              <Text style={[styles.colorAutoText, { color: c.text }]}>
                Auto
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Actions sur le fil et le contact */}
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <Pressable
            onPress={archive}
            accessibilityRole="button"
            accessibilityLabel="Archiver la conversation"
            style={styles.dangerRow}
          >
            <Archive size={19} color={c.text} />
            <Text style={[styles.dangerLabel, { color: c.text }]}>
              Archiver la conversation
            </Text>
          </Pressable>
          <View style={[styles.divider, { backgroundColor: c.outline }]} />
          {dangerActions.map((action, i) => (
            <View key={action.label}>
              {i > 0 ? (
                <View
                  style={[styles.divider, { backgroundColor: c.outline }]}
                />
              ) : null}
              <Pressable
                onPress={action.onPress}
                accessibilityLabel={action.label}
                style={styles.dangerRow}
              >
                {action.icon}
                <Text style={[styles.dangerLabel, { color: action.color }]}>
                  {action.label}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>

        {error ? (
          <Text style={[styles.error, { color: c.danger }]}>{error}</Text>
        ) : null}
      </ScrollView>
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
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },

  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
  },

  headerSpacer: {
    width: 44,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 32,
  },

  identity: {
    alignItems: 'center',
  },

  name: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 12,
  },

  number: {
    fontSize: 14,
    marginTop: 4,
  },

  actionsRow: {
    flexDirection: 'row',
    gap: 36,
    marginTop: 20,
  },

  actionItem: {
    alignItems: 'center',
  },

  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },

  actionLabel: {
    fontSize: 12,
    fontWeight: '500',
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 28,
    marginBottom: 10,
    marginLeft: 4,
  },

  card: {
    borderRadius: 16,
    padding: 16,
  },

  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },

  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },

  colorDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
  },

  colorDotAuto: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  colorAutoText: {
    fontSize: 13,
    fontWeight: '600',
  },

  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 16,
  },

  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },

  dangerLabel: {
    fontSize: 15,
    fontWeight: '500',
  },

  error: {
    textAlign: 'center',
    fontSize: 13,
    marginTop: 16,
  },
});
