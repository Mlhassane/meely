import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import { DARK, LIGHT, ThemeContext, type Palette } from '../theme';
import {
  loadEffectsEnabled,
  loadSendSoundEnabled,
  loadThemeMode,
  saveEffectsEnabled,
  saveSendSoundEnabled,
  saveThemeMode,
} from '../services/storage';
import type { ThemeMode } from '../types';

interface AppStore {
  palette: Palette;
  dark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  effectsEnabled: boolean;
  setEffectsEnabled: (enabled: boolean) => void;
  sendSoundEnabled: boolean;
  setSendSoundEnabled: (enabled: boolean) => void;
}

const StoreContext = createContext<AppStore>({
  palette: LIGHT,
  dark: false,
  themeMode: 'system',
  setThemeMode: () => {},
  effectsEnabled: true,
  setEffectsEnabled: () => {},
  sendSoundEnabled: true,
  setSendSoundEnabled: () => {},
});

/** Fournit le thème (palette + préférence) à toute l'app. */
export function AppProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let mounted = true;
    loadThemeMode().then(mode => {
      if (mounted) setThemeModeState(mode);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    saveThemeMode(mode);
  }, []);

  const [effectsEnabled, setEffectsEnabledState] = useState(true);
  const [sendSoundEnabled, setSendSoundEnabledState] = useState(true);

  useEffect(() => {
    let mounted = true;
    loadSendSoundEnabled().then(value => {
      if (mounted) setSendSoundEnabledState(value);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setSendSoundEnabled = useCallback((enabled: boolean) => {
    setSendSoundEnabledState(enabled);
    saveSendSoundEnabled(enabled);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadEffectsEnabled().then(enabled => {
      if (mounted) setEffectsEnabledState(enabled);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setEffectsEnabled = useCallback((enabled: boolean) => {
    setEffectsEnabledState(enabled);
    saveEffectsEnabled(enabled);
  }, []);

  const dark =
    themeMode === 'system' ? system === 'dark' : themeMode === 'dark';
  const palette = dark ? DARK : LIGHT;

  const value = useMemo(
    () => ({
      palette,
      dark,
      themeMode,
      setThemeMode,
      effectsEnabled,
      setEffectsEnabled,
      sendSoundEnabled,
      setSendSoundEnabled,
    }),
    [
      palette,
      dark,
      themeMode,
      setThemeMode,
      effectsEnabled,
      setEffectsEnabled,
      sendSoundEnabled,
      setSendSoundEnabled,
    ],
  );

  return (
    <StoreContext.Provider value={value}>
      <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>
    </StoreContext.Provider>
  );
}

export function useThemeMode() {
  const {
    themeMode,
    setThemeMode,
    dark,
    effectsEnabled,
    setEffectsEnabled,
    sendSoundEnabled,
    setSendSoundEnabled,
  } = useContext(StoreContext);
  return {
    themeMode,
    setThemeMode,
    dark,
    effectsEnabled,
    setEffectsEnabled,
    sendSoundEnabled,
    setSendSoundEnabled,
  };
}
