import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  Smartphone,
  X,
  Check,
  MessageSquare,
  ShieldCheck,
  Palette,
  Sparkles,
  Info,
  ArchiveRestore,
  BellOff,
  Lock,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '../components/IconButton';
import { Segmented } from '../components/Segmented';

import {
  getAppLock,
  getBlockedAddresses,
  getNotificationPrivate,
  hasSmsPermissions,
  isDefaultSmsApp,
  loadConversations,
  requestDefaultSmsRole,
  requestSmsPermissions,
  setAppLock,
  setArchived,
  setBlocked,
  setNotificationPrivate,
  smsSupported,
} from '../services/sms';

import { useThemeMode } from '../store/appStore';
import { loadAiApiKey, saveAiApiKey } from '../services/storage';
import { hasEnvAiKey } from '../services/ai';
import { useTheme } from '../theme';
import type { ThemeMode } from '../types';
import type { Conversation } from '../types';
import { formatPhone } from '../utils/phone';

const THEMES = [
  { value: 'system' as const, label: 'Automatique' },
  { value: 'light' as const, label: 'Clair' },
  { value: 'dark' as const, label: 'Sombre' },
];

interface Props {
  onBack: () => void;
}

export function SettingsScreen({ onBack }: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const {
    themeMode,
    setThemeMode,
    effectsEnabled,
    setEffectsEnabled,
    sendSoundEnabled,
    setSendSoundEnabled,
  } = useThemeMode();

  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiKeySaved, setAiKeySaved] = useState('');
  const [aiKeySaving, setAiKeySaving] = useState(false);
  const [aiKeyFeedback, setAiKeyFeedback] = useState<string | null>(null);
  const [aiKeyFeedbackError, setAiKeyFeedbackError] = useState(false);
  const [notifPrivate, setNotifPrivate] = useState(false);
  const [appLock, setAppLockState] = useState(false);

  useEffect(() => {
    let alive = true;
    getNotificationPrivate().then(value => {
      if (alive) setNotifPrivate(value);
    });
    getAppLock().then(value => {
      if (alive) setAppLockState(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleNotifPrivate = (value: boolean) => {
    setNotifPrivate(value);
    setNotificationPrivate(value).catch(() =>
      setNotifPrivate(!value),
    );
  };

  const toggleAppLock = (value: boolean) => {
    setAppLockState(value);
    setAppLock(value).catch(() => setAppLockState(!value));
  };

  useEffect(() => {
    let alive = true;
    loadAiApiKey().then(k => {
      if (alive) {
        setAiKeySaved(k);
        setAiKeyInput(k);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const saveAiKey = async () => {
    const key = aiKeyInput.trim();
    setAiKeySaving(true);
    setAiKeyFeedback(null);
    try {
      await saveAiApiKey(key);
      setAiKeySaved(key);
      setAiKeyInput(key);
      setAiKeyFeedback('Clé enregistrée sur ce téléphone.');
      setAiKeyFeedbackError(false);
    } catch {
      setAiKeyFeedback('Impossible d’enregistrer la clé. Réessaie.');
      setAiKeyFeedbackError(true);
    } finally {
      setAiKeySaving(false);
    }
  };

  const clearAiKey = async () => {
    setAiKeySaving(true);
    setAiKeyFeedback(null);
    try {
      await saveAiApiKey('');
      setAiKeySaved('');
      setAiKeyInput('');
      setAiKeyFeedback('Clé retirée de ce téléphone.');
      setAiKeyFeedbackError(false);
    } catch {
      setAiKeyFeedback('Impossible de retirer la clé. Réessaie.');
      setAiKeyFeedbackError(true);
    } finally {
      setAiKeySaving(false);
    }
  };

  const [defaultApp, setDefaultApp] = useState(true);
  const [permissions, setPermissions] = useState(true);
  const [blocked, setBlockedList] = useState<string[]>([]);
  const [archivedConversations, setArchivedConversations] = useState<Conversation[]>([]);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [isDefault, hasPermissions, blockedAddresses, conversations] = await Promise.all([
        isDefaultSmsApp(),
        hasSmsPermissions(),
        getBlockedAddresses(),
        loadConversations(),
      ]);

      setDefaultApp(isDefault);
      setPermissions(hasPermissions);
      setBlockedList(blockedAddresses);
      setArchivedConversations(conversations.filter(conversation => conversation.archived));
    } catch {
      // Garde les dernières valeurs connues.
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const unblock = async (address: string) => {
    try {
      await setBlocked(address, false);
    } finally {
      await refresh();
    }
  };

  const restoreConversation = async (threadId: number) => {
    try {
      await setArchived(threadId, false);
      const conversations = await loadConversations();
      setArchivedConversations(conversations.filter(conversation => conversation.archived));
      setArchiveError(null);
    } catch {
      setArchiveError('La conversation n’a pas pu être restaurée.');
    }
  };

  const SectionTitle = ({ children }: { children: string }) => (
    <Text style={[styles.sectionTitle, { color: c.muted }]}>{children}</Text>
  );

  const StatusRow = ({
    label,
    description,
    ok,
    action,
  }: {
    label: string;
    description: string;
    ok: boolean;
    action?: {
      label: string;
      onPress: () => void;
    };
  }) => (
    <View style={styles.statusRow}>
      <View style={styles.statusInfo}>
        <Text style={[styles.rowTitle, { color: c.text }]}>{label}</Text>

        <Text style={[styles.rowDescription, { color: c.muted }]}>
          {description}
        </Text>
      </View>

      {ok ? (
        <View style={styles.statusValue}>
          <Check size={16} color={c.success} />
          <Text style={[styles.statusText, { color: c.success }]}>Actif</Text>
        </View>
      ) : action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={({ pressed }) => [
            styles.actionButton,
            {
              backgroundColor: c.accentSoft,
              opacity: pressed ? 0.65 : 1,
            },
          ]}
        >
          <Text style={[styles.actionText, { color: c.accent }]}>
            {action.label}
          </Text>
        </Pressable>
      ) : (
        <Text style={[styles.statusText, { color: c.danger }]}>Inactif</Text>
      )}
    </View>
  );

  const SettingRow = ({
    icon,
    title,
    value,
  }: {
    icon: React.ReactNode;
    title: string;
    value: string;
  }) => (
    <View style={styles.settingRow}>
      <View style={styles.settingLeft}>
        {icon}
        <Text style={[styles.rowTitle, { color: c.text }]}>{title}</Text>
      </View>

      <View style={styles.settingRight}>
        <Text style={[styles.settingValue, { color: c.muted }]}>{value}</Text>
        <ChevronRight size={16} color={c.muted} />
      </View>
    </View>
  );

  const divider = (
    <View style={[styles.divider, { backgroundColor: c.outline }]} />
  );

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      {/* En-tête */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <IconButton label="Retour" onPress={onBack}>
          <ChevronLeft size={27} color={c.accent} />
        </IconButton>

        <Text style={[styles.headerTitle, { color: c.text }]}>Réglages</Text>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        {/* Apparence */}
        <SectionTitle>APPARENCE</SectionTitle>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <View style={styles.cardHeading}>
            <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
              <Palette size={19} color={c.accent} />
            </View>

            <View style={styles.headingText}>
              <Text style={[styles.rowTitle, { color: c.text }]}>
                Thème de l'application
              </Text>

              <Text style={[styles.rowDescription, { color: c.muted }]}>
                Personnalise l'apparence de Meely.
              </Text>
            </View>
          </View>

          <View style={styles.segmentedContainer}>
            <Segmented
              options={THEMES}
              value={themeMode}
              onChange={(mode: ThemeMode) => setThemeMode(mode)}
            />
          </View>
        </View>

        {/* SMS */}
        <SectionTitle>MESSAGERIE</SectionTitle>

        {smsSupported ? (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.cardHeading}>
              <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
                <MessageSquare size={19} color={c.accent} />
              </View>

              <View style={styles.headingText}>
                <Text style={[styles.rowTitle, { color: c.text }]}>
                  Configuration SMS
                </Text>

                <Text style={[styles.rowDescription, { color: c.muted }]}>
                  État de fonctionnement de Meely.
                </Text>
              </View>
            </View>

            {divider}

            <StatusRow
              label="Application par défaut"
              description="Meely gère les SMS du téléphone."
              ok={defaultApp}
              action={{
                label: 'Définir',
                onPress: () => requestDefaultSmsRole().then(refresh),
              }}
            />

            {divider}

            <StatusRow
              label="Autorisations SMS"
              description="Accès aux messages et conversations."
              ok={permissions}
              action={{
                label: 'Autoriser',
                onPress: () => requestSmsPermissions().then(refresh),
              }}
            />
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.cardHeading}>
              <View style={[styles.iconBox, { backgroundColor: c.surfaceAlt }]}>
                <Smartphone size={19} color={c.muted} />
              </View>

              <View style={styles.headingText}>
                <Text style={[styles.rowTitle, { color: c.text }]}>
                  Mode démonstration
                </Text>

                <Text style={[styles.rowDescription, { color: c.muted }]}>
                  Les vrais SMS nécessitent un appareil Android compatible.
                </Text>
              </View>
            </View>
          </View>
        )}

        <SectionTitle>ARCHIVES</SectionTitle>
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <View style={styles.cardHeading}>
            <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
              <ArchiveRestore size={19} color={c.accent} />
            </View>
            <View style={styles.headingText}>
              <Text style={[styles.rowTitle, { color: c.text }]}>
                Conversations archivées
              </Text>
              <Text style={[styles.rowDescription, { color: c.muted }]}>
                {archivedConversations.length === 0
                  ? 'Aucune conversation archivée'
                  : `${archivedConversations.length} conversation${archivedConversations.length > 1 ? 's' : ''}`}
              </Text>
            </View>
          </View>
          {archivedConversations.map((conversation, index) => (
            <View key={conversation.threadId}>
              {index > 0 ? divider : null}
              <View style={styles.archivedRow}>
                <Text
                  numberOfLines={1}
                  style={[styles.rowTitle, styles.archivedName, { color: c.text }]}
                >
                  {conversation.contactName || formatPhone(conversation.address)}
                </Text>
                <Pressable
                  onPress={() => restoreConversation(conversation.threadId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Désarchiver ${conversation.contactName || conversation.address}`}
                  style={({ pressed }) => [
                    styles.actionButton,
                    { backgroundColor: c.accentSoft, opacity: pressed ? 0.7 : 1 },
                  ]}
                >
                  <Text style={[styles.actionText, { color: c.accent }]}>Restaurer</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {archiveError ? (
            <Text style={[styles.archiveError, { color: c.danger }]}>{archiveError}</Text>
          ) : null}
        </View>

        {/* Numéros bloqués */}
        <SectionTitle>CONFIDENTIALITÉ</SectionTitle>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <View style={styles.cardHeading}>
            <View style={[styles.iconBox, { backgroundColor: c.accentSoft }]}>
              <ShieldCheck size={19} color={c.accent} />
            </View>

            <View style={styles.headingText}>
              <Text style={[styles.rowTitle, { color: c.text }]}>
                Numéros bloqués
              </Text>

              <Text style={[styles.rowDescription, { color: c.muted }]}>
                {blocked.length === 0
                  ? 'Aucun numéro bloqué'
                  : `${blocked.length} numéro${
                      blocked.length > 1 ? 's' : ''
                    } bloqué${blocked.length > 1 ? 's' : ''}`}
              </Text>
            </View>
          </View>

          {blocked.length > 0 ? (
            <>
              {divider}

              {blocked.map((address, index) => (
                <View key={address}>
                  {index > 0 ? divider : null}

                  <View style={styles.blockedRow}>
                    <Text style={[styles.rowTitle, { color: c.text }]}>
                      {formatPhone(address)}
                    </Text>

                    <Pressable
                      onPress={() => unblock(address)}
                      accessibilityRole="button"
                      accessibilityLabel={`Débloquer ${address}`}
                      hitSlop={10}
                      style={({ pressed }) => ({
                        opacity: pressed ? 0.5 : 1,
                        padding: 5,
                      })}
                    >
                      <X size={19} color={c.danger} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </>
          ) : null}
        </View>

        {/* À propos */}
        <SectionTitle>ANIMATIONS</SectionTitle>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Sparkles size={18} color={c.muted} />
              <Text style={[styles.rowTitle, { color: c.text }]}>
                Effets plein écran
              </Text>
            </View>
            <Switch
              value={effectsEnabled}
              onValueChange={setEffectsEnabled}
              trackColor={{ false: c.outline, true: c.accent }}
              accessibilityLabel="Effets plein écran automatiques"
            />
          </View>
          <Text style={[styles.settingHint, { color: c.muted }]}>
            Confettis, ballons et feux d’artifice sur les mots-clés festifs («
            joyeux anniversaire », « bonne année »…).
          </Text>
        </View>

        {Platform.OS === 'android' ? (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <MessageSquare size={18} color={c.muted} />
                <Text style={[styles.rowTitle, { color: c.text }]}>
                Son des messages
                </Text>
              </View>
              <Switch
                value={sendSoundEnabled}
                onValueChange={setSendSoundEnabled}
                trackColor={{ false: c.outline, true: c.accent }}
              accessibilityLabel="Son des messages quand une discussion est ouverte"
              />
            </View>
            <Text style={[styles.settingHint, { color: c.muted }]}>
            Dans une discussion ouverte, le son accompagne l’envoi et la
            réception. Le volume et le mode silencieux du téléphone s’appliquent.
            </Text>
          </View>
        ) : null}

        {Platform.OS === 'android' ? (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <BellOff size={18} color={c.muted} />
                <Text style={[styles.rowTitle, { color: c.text }]}>
                  Masquer le contenu des notifications
                </Text>
              </View>
              <Switch
                value={notifPrivate}
                onValueChange={toggleNotifPrivate}
                trackColor={{ false: c.outline, true: c.accent }}
                accessibilityLabel="Masquer le contenu des notifications sur l’écran verrouillé"
              />
            </View>
            <Text style={[styles.settingHint, { color: c.muted }]}>
              Sur l’écran verrouillé, la notification affiche seulement
              « Nouveau message » au lieu du texte reçu.
            </Text>
          </View>
        ) : null}

        {Platform.OS === 'android' ? (
          <View style={[styles.card, { backgroundColor: c.surface }]}>
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <Lock size={18} color={c.muted} />
                <Text style={[styles.rowTitle, { color: c.text }]}>
                  Verrouiller meely
                </Text>
              </View>
              <Switch
                value={appLock}
                onValueChange={toggleAppLock}
                trackColor={{ false: c.outline, true: c.accent }}
                accessibilityLabel="Verrouiller meely avec le code du téléphone"
              />
            </View>
            <Text style={[styles.settingHint, { color: c.muted }]}>
              L’app se verrouille quand tu la quittes : code, schéma ou
              empreinte du téléphone pour revenir.
            </Text>
          </View>
        ) : null}

        <SectionTitle>INTELLIGENCE ARTIFICIELLE</SectionTitle>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <Text style={[styles.rowTitle, { color: c.text }]}>
            Clé API de suggestions
          </Text>
          <Text
            style={[
              styles.settingHint,
              { color: c.muted, paddingHorizontal: 0 },
            ]}
          >
            Optionnel : une clé OpenAI (sk-…) ou Groq (gsk_…) active les
            réponses IA (les messages récents sont envoyés au fournisseur).
            Sur Android, la clé enregistrée ici est chiffrée avec le Keystore.
            Sans clé, les suggestions restent locales et hors-ligne.
            {hasEnvAiKey && !aiKeySaved
              ? '\nLa clé Groq de développement est active.'
              : ''}
          </Text>
          <TextInput
            value={aiKeyInput}
            onChangeText={setAiKeyInput}
            placeholder="sk-… ou gsk_…"
            placeholderTextColor={c.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.aiInput,
              {
                borderColor: c.outline,
                color: c.text,
                backgroundColor: c.bg,
              },
            ]}
            accessibilityLabel="Clé API"
          />
          <View style={styles.aiButtons}>
            <Pressable
              onPress={saveAiKey}
              disabled={aiKeySaving}
              accessibilityLabel="Enregistrer la clé API"
              style={[
                styles.aiSaveBtn,
                {
                  backgroundColor: c.accent,
                  opacity: aiKeySaving ? 0.65 : 1,
                },
              ]}
            >
              <Text style={[styles.aiSaveText, { color: c.accentInk }]}>
                {aiKeySaving ? 'Enregistrement…' : 'Enregistrer'}
              </Text>
            </Pressable>
            {aiKeySaved ? (
              <Pressable
                onPress={clearAiKey}
                disabled={aiKeySaving}
                accessibilityLabel="Retirer la clé API"
                hitSlop={8}
              >
                <Text style={[styles.aiRemoveText, { color: c.danger }]}>
                  Retirer la clé
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text
            style={[
              styles.aiStatus,
              { color: aiKeyFeedbackError ? c.danger : c.muted },
            ]}
          >
            {aiKeyFeedback ?? (aiKeySaved
              ? 'Clé active : suggestions générées par l’IA.'
              : hasEnvAiKey
                ? 'Clé Groq de développement active.'
                : 'Aucune clé : suggestions locales hors-ligne.')}
          </Text>
        </View>

        <SectionTitle>À PROPOS</SectionTitle>

        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <SettingRow
            icon={<Info size={18} color={c.muted} />}
            title="Version"
            value="0.0.1"
          />

          {divider}

          <SettingRow
            icon={<Smartphone size={18} color={c.muted} />}
            title="Technologie"
            value="React Native"
          />
        </View>

        <Text style={[styles.footer, { color: c.muted }]}>
          Meely · Simplement vos messages.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },

  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginRight: 34,
  },

  headerSpacer: {
    width: 0,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },

  sectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
    marginTop: 22,
    marginBottom: 3,
    marginLeft: 4,
  },

  card: {
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },

  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 3,
    marginBottom: 12,
  },

  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headingText: {
    flex: 1,
    gap: 3,
  },

  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
  },

  rowDescription: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '400',
  },

  segmentedContainer: {
    marginTop: 4,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 11,
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 5,
  },

  statusInfo: {
    flex: 1,
    gap: 4,
  },

  statusValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },

  actionButton: {
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  actionText: {
    fontSize: 12,
    fontWeight: '600',
  },

  blockedRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  archivedRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  archivedName: {
    flex: 1,
  },

  archiveError: {
    fontSize: 12,
    marginTop: 8,
  },

  settingHint: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },

  aiInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginTop: 4,
  },

  aiButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginTop: 12,
  },

  aiSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },

  aiSaveText: {
    fontSize: 13,
    fontWeight: '600',
  },

  aiRemoveText: {
    fontSize: 13,
    fontWeight: '500',
  },

  aiStatus: {
    fontSize: 12,
    marginTop: 12,
  },

  settingRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  settingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  settingValue: {
    fontSize: 12,
  },

  footer: {
    textAlign: 'center',
    fontSize: 11,
    marginTop: 22,
    letterSpacing: 0.2,
  },
});
