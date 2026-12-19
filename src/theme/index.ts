
import { createContext, useContext } from 'react';

export const LIGHT = {
  // Backgrounds
  bg: '#F5F0EB',
  surface: '#FFFCFA',
  surfaceAlt: '#EEE5DE',

  // Text
  text: '#29231F',
  muted: '#81766F',
  ink: '#51453F',

  // Apple System Blue
  accent: '#80634F',
  accentInk: '#FFFFFF',
  accentSoft: '#E9DDD3',

  // Status
  danger: '#B94D42',
  dangerSoft: '#F6E2DC',
  success: '#6D7965',
  warning: '#B77A43',

  // Borders
  outline: '#E6DCD4',

  // Message bubbles
  bubbleIn: '#EEE9E4',
  bubbleOut: '#80634F',
  bubbleInText: '#29231F',
  bubbleOutText: '#FFFFFF',

  // Overlay and shadows
  overlay: 'rgba(0, 0, 0, 0.35)',
  shadow: '#000000',
};

export const DARK = {
  // Backgrounds
  bg: '#171411',
  surface: '#211B17',
  surfaceAlt: '#302720',

  // Text
  text: '#F5EFE9',
  muted: '#B4A69B',
  ink: '#E6D9CF',

  // Apple System Blue
  accent: '#D1B49E',
  accentInk: '#2A211B',
  accentSoft: '#3D2E24',

  // Status
  danger: '#FF8D7C',
  dangerSoft: '#45251F',
  success: '#A6B193',
  warning: '#E6AC70',

  // Borders
  outline: '#3D332D',

  // Message bubbles
  bubbleIn: '#302720',
  bubbleOut: '#8E6D56',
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
