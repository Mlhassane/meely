
import { createContext, useContext } from 'react';

export const LIGHT = {
  // Backgrounds
  bg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceAlt: '#E5E5EA',

  // Text
  text: '#000000',
  muted: '#8E8E93',
  ink: '#3C3C43',

  // Apple System Blue
  accent: '#007AFF',
  accentInk: '#FFFFFF',
  accentSoft: '#DCEBFF',

  // Status
  danger: '#FF3B30',
  dangerSoft: '#FFE5E3',
  success: '#34C759',
  warning: '#FF9500',

  // Borders
  outline: '#C6C6C8',

  // Message bubbles
  bubbleIn: '#E5E5EA',
  bubbleOut: '#007AFF',
  bubbleInText: '#000000',
  bubbleOutText: '#FFFFFF',

  // Overlay and shadows
  overlay: 'rgba(0, 0, 0, 0.35)',
  shadow: '#000000',
};

export const DARK = {
  // Backgrounds
  bg: '#000000',
  surface: '#1C1C1E',
  surfaceAlt: '#2C2C2E',

  // Text
  text: '#FFFFFF',
  muted: '#8E8E93',
  ink: '#EBEBF5',

  // Apple System Blue
  accent: '#0A84FF',
  accentInk: '#FFFFFF',
  accentSoft: '#172D45',

  // Status
  danger: '#FF453A',
  dangerSoft: '#40201E',
  success: '#30D158',
  warning: '#FF9F0A',

  // Borders
  outline: '#38383A',

  // Message bubbles
  bubbleIn: '#262628',
  bubbleOut: '#0A84FF',
  bubbleInText: '#FFFFFF',
  bubbleOutText: '#FFFFFF',

  // Overlay and shadows
  overlay: 'rgba(0, 0, 0, 0.6)',
  shadow: '#000000',
};

export type Palette = typeof LIGHT;

export const ThemeContext = createContext<Palette>(LIGHT);

export const useTheme = () => useContext(ThemeContext);

// Spacing
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

// Radius
export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
};
