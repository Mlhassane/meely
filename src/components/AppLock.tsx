import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Lock } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  authenticateAppLock,
  getAppLock,
  setAppLock,
} from '../services/sms';
import { useTheme } from '../theme';

/**
 * Verrou d'app : si activé, l'interface est démontée dès que l'app passe en
 * arrière-plan et un écran de déverrouillage (code/empreinte du téléphone)
 * la remplace au retour.
 */
export function AppLock({ children }: { children: ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();

  const [checking, setChecking] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Réglage initial.
  useEffect(() => {
    let alive = true;
    getAppLock()
      .then(value => {
        if (!alive) return;
        setEnabled(value);
        setLocked(value);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Verrouille en arrière-plan, resynchronise le réglage au retour
  // (il peut avoir changé dans les Réglages ou par un autre écran).
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        if (enabled) setLocked(true);
        return;
      }
      getAppLock()
        .then(value => {
          setEnabled(value);
          if (!value) setLocked(false);
        })
        .catch(() => {});
    });
    return () => sub.remove();
  }, [enabled]);

  const unlock = useCallback(() => {
    if (busy) return;

    setBusy(true);
    setError(null);

    authenticateAppLock()
      .then(ok => {
        if (ok) setLocked(false);
      })
      .catch((e: unknown) => {
        setError(
          e instanceof Error
            ? e.message
            : 'Déverrouillage impossible.',
        );
      })
      .finally(() => setBusy(false));
  }, [busy]);

  // Propose le déverrouillage une fois par verrouillage.
  const autoPrompted = useRef(false);

  useEffect(() => {
    if (!locked) {
      autoPrompted.current = false;
      return;
    }
    if (autoPrompted.current) return;

    autoPrompted.current = true;
    unlock();
  }, [locked, unlock]);

  const disableLock = () => {
    setAppLock(false)
      .then(() => {
        setEnabled(false);
        setLocked(false);
      })
      .catch(() =>
        setError('Impossible de désactiver le verrou pour le moment.'),
      );
  };

  if (checking) return null;
  if (!locked) return <>{children}</>;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: c.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: c.accentSoft }]}
      >
        <Lock size={30} color={c.accent} />
      </View>

      <Text style={[styles.title, { color: c.text }]}>
        meely est verrouillée
      </Text>
      <Text style={[styles.subtitle, { color: c.muted }]}>
        Déverrouille avec le code ou l’empreinte de ton téléphone.
      </Text>

      <Pressable
        onPress={unlock}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Déverrouiller meely"
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: c.accent,
            opacity: pressed || busy ? 0.8 : 1,
          },
        ]}
      >
        <Text style={[styles.buttonText, { color: c.accentInk }]}>
          {busy ? 'Vérification…' : 'Déverrouiller'}
        </Text>
      </Pressable>

      {error ? (
        <>
          <Text style={[styles.error, { color: c.danger }]}>
            {error}
          </Text>

          <Pressable
            onPress={disableLock}
            accessibilityRole="button"
            accessibilityLabel="Désactiver le verrou de meely"
            hitSlop={8}
          >
            <Text style={[styles.disable, { color: c.muted }]}>
              Désactiver le verrou de meely
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 12,
  },

  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },

  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },

  button: {
    marginTop: 10,
    borderRadius: 999,
    paddingHorizontal: 28,
    paddingVertical: 13,
  },

  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },

  error: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },

  disable: {
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
