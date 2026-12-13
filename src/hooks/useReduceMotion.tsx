import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Suit la préférence système « réduire les animations ».
 * Un seul écouteur pour toute l'app, exposé via contexte.
 */
const ReduceMotionContext = createContext(false);

export function ReduceMotionProvider({ children }: { children: ReactNode }) {
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduce(value);
    });
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      value => setReduce(value),
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return (
    <ReduceMotionContext.Provider value={reduce}>
      {children}
    </ReduceMotionContext.Provider>
  );
}

export const useReduceMotion = () => useContext(ReduceMotionContext);
