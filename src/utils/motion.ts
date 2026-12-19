import { Easing } from 'react-native-reanimated';

/** Durées partagées (ms) - un seul vocabulaire de mouvement dans l'app. */
export const DURATION = { fast: 160, base: 260, slow: 360 };

/** Courbes partagées. */
export const EASE = {
  /** Sortie douce, "expo-out" : démarre vite, atterrit en douceur (style iOS). */
  out: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.4, 0, 0.2, 1),
};

/** Config des ressorts Reanimated. */
export const SPRING = { damping: 18, stiffness: 220, mass: 0.9 };
