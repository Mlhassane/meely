
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowUp, Copy, Phone, Plus, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

interface Props {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  sending?: boolean;
  keyboardOpen?: boolean;
  attachOpen?: boolean;
  onToggleAttach?: () => void;
  onCall?: () => void;
  onCopyNumber?: () => void;
  onQuickReply?: (text: string) => void;
  bubbleColor?: string | null;
  onPickBubbleColor?: (color: string | null) => void;
  onLongPressSend?: () => void;
  onFocus?: () => void;
}

/** Réponses rapides proposées dans le panneau « + ». */
const QUICK_REPLIES = ['J’arrive', 'Merci !', 'Je te rappelle'];

/** Nuancier de couleur de bulle par conversation. */
export const BUBBLE_COLORS = [
  '#0A84FF',
  '#30D158',
  '#BF5AF2',
  '#FF9F0A',
  '#FF375F',
  '#64D2FF',
];

/** Barre de saisie minimaliste inspirée de Messages sur iOS. */
export function Composer({
  value,
  onChangeText,
  onSend,
  sending,
  keyboardOpen,
  attachOpen,
  onToggleAttach,
  onCall,
  onCopyNumber,
  onQuickReply,
  bubbleColor,
  onPickBubbleColor,
  onLongPressSend,
  onFocus,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const canSend = value.trim().length > 0 && !sending;

  // Envoi déclenché au relâchement (`press` ou `pressOut`, le premier des
  // deux) : sur appuis rapides le `press` peut être annulé alors que
  // `pressOut` part toujours — l'envoi reste fiable. L'appui long ouvre
  // le sélecteur d'effets à la place (garde temporelle anti-relâchement).
  const sentRef = useRef(false);
  const longPressUntilRef = useRef(0);

  useEffect(() => {
    if (value.trim()) sentRef.current = false;
  }, [value]);

  const fireSend = () => {
    if (sentRef.current || !canSend) return;
    if (Date.now() < longPressUntilRef.current) return;
    sentRef.current = true;
    onSend();
  };

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: c.bg,
          paddingBottom: keyboardOpen ? 8 : insets.bottom + 8,
          borderTopColor: c.outline,
        },
      ]}
    >
      {/* Panneau d'actions du bouton + : appeler / copier / réponses rapides / couleur */}
      {attachOpen ? (
        <View style={styles.attachPanel}>
          <View style={styles.attachActionsRow}>
            <PressableScale
              onPress={onCall}
              accessibilityLabel="Appeler"
              style={styles.attachItem}
            >
              <View
                style={[
                  styles.attachIcon,
                  { backgroundColor: c.surfaceAlt },
                ]}
              >
                <Phone size={20} color={c.accent} />
              </View>
              <Text style={[styles.attachLabel, { color: c.text }]}>
                Appeler
              </Text>
            </PressableScale>

            <PressableScale
              onPress={onCopyNumber}
              accessibilityLabel="Copier le numéro"
              style={styles.attachItem}
            >
              <View
                style={[
                  styles.attachIcon,
                  { backgroundColor: c.surfaceAlt },
                ]}
              >
                <Copy size={20} color={c.accent} />
              </View>
              <Text style={[styles.attachLabel, { color: c.text }]}>
                Copier le numéro
              </Text>
            </PressableScale>
          </View>

          <Text style={[styles.panelLabel, { color: c.muted }]}>
            Réponses rapides
          </Text>
          <View style={styles.quickRow}>
            {QUICK_REPLIES.map(text => (
              <Pressable
                key={text}
                onPress={() => onQuickReply?.(text)}
                accessibilityLabel={`Envoyer « ${text} »`}
                style={[
                  styles.quickChip,
                  { backgroundColor: c.surfaceAlt },
                ]}
              >
                <Text style={[styles.quickText, { color: c.text }]}>
                  {text}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.panelLabel, { color: c.muted }]}>
            Couleur des bulles
          </Text>
          <View style={styles.colorRow}>
            {BUBBLE_COLORS.map(color => (
              <Pressable
                key={color}
                onPress={() => onPickBubbleColor?.(color)}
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
              onPress={() => onPickBubbleColor?.(null)}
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
        </View>
      ) : null}

      <View style={styles.row}>
        <PressableScale
          onPress={onToggleAttach}
          accessibilityLabel={
            attachOpen ? 'Fermer les actions' : "Plus d'actions"
          }
          scaleTo={0.9}
          style={[
            styles.plus,
            {
              backgroundColor: c.surfaceAlt,
            },
          ]}
        >
          {attachOpen ? (
            <X size={19} color={c.text} />
          ) : (
            <Plus size={19} color={c.text} />
          )}
        </PressableScale>

        <View
          style={[
            styles.pill,
            {
              backgroundColor: c.surface,
              borderColor: c.outline,
            },
          ]}
        >
          <TextInput
            value={value}
            onChangeText={onChangeText}
            onFocus={onFocus}
            placeholder="Message"
            placeholderTextColor={c.muted}
            multiline
            style={[
              styles.input,
              { color: c.text },
            ]}
            accessibilityLabel="Écrire un message"
          />

          <PressableScale
            onLongPress={() => {
              longPressUntilRef.current = Date.now() + 800;
              onLongPressSend?.();
            }}
            onPressOut={() => fireSend()}
            onPress={() => fireSend()}
            disabled={!canSend}
            accessibilityLabel="Envoyer"
            scaleTo={0.9}
            // Cible tactile élargie + tolérance au glissement du pouce : sans
            // ça, un appui près du clavier est annulé ou capté par l'IME.
            hitSlop={12}
            pressRetentionOffset={{
              top: 24,
              bottom: 24,
              left: 24,
              right: 24,
            }}
            style={[
              styles.send,
              {
                backgroundColor: canSend
                  ? (bubbleColor ?? c.bubbleOut)
                  : c.surfaceAlt,
                opacity: canSend ? 1 : 0.8,
              },
            ]}
          >
            <ArrowUp
              size={20}
              strokeWidth={2.5}
              color={canSend ? c.bubbleOutText : c.muted}
            />
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 9,
  },

  plus: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },

  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 4,
    minHeight: 42,
  },

  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    paddingTop: 7,
    paddingBottom: 7,
    maxHeight: 110,
  },

  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },

  attachPanel: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 12,
  },

  attachActionsRow: {
    flexDirection: 'row',
    gap: 28,
  },

  attachItem: {
    alignItems: 'center',
  },

  attachIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },

  attachLabel: {
    fontSize: 12,
    fontWeight: '500',
  },

  panelLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },

  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },

  quickText: {
    fontSize: 13,
    fontWeight: '500',
  },

  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
  },

  colorDotAuto: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  colorAutoText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
