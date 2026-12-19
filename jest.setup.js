/* Mocks des modules natifs pour Jest. */
/* eslint-env jest */

jest.mock('@react-native-async-storage/async-storage', () => {
  let store = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async key => store[key] ?? null),
      setItem: jest.fn(async (key, value) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async key => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }) => children,
  SafeAreaView: ({ children }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
}));

const AsyncStorageMock =
  require('@react-native-async-storage/async-storage').default;

/* Animations immédiates en test : le pilote natif Animated est absent de
   l'environnement Jest et un timing réel plantait le process. */
const { Animated } = require('react-native');
const instantAnim = () => ({
  start: callback => {
    if (callback) callback({ finished: true });
  },
  stop: () => {},
});
Animated.timing = instantAnim;
Animated.spring = instantAnim;
Animated.delay = instantAnim;
Animated.parallel = animations => ({
  start: callback => {
    animations.forEach(a => a.start());
    if (callback) callback({ finished: true });
  },
  stop: () => {},
});
Animated.sequence = Animated.parallel;

/* Reanimated : mock synchrone minimal (le mock officiel tire l'init native
   Worklets, absente sous Jest). Les shared values démarrent à leur valeur
   initiale et les animations se résolvent immédiatement à leur cible. */
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { Text, View, FlatList } = require('react-native');

  const identity = x => x;
  const Easing = {
    linear: identity,
    quad: identity,
    cubic: identity,
    exp: identity,
    circle: identity,
    sin: identity,
    bezier: () => identity,
    in: f => f,
    out: f => f,
    inOut: f => f,
    step0: identity,
    step1: identity,
  };

  const interpolate = (value, input, output) => {
    if (value <= input[0]) return output[0];
    const last = input.length - 1;
    if (value >= input[last]) return output[last];
    let i = 0;
    while (value > input[i + 1]) i++;
    const t =
      (value - input[i]) / (input[i + 1] - input[i] || 1);
    const a = output[i];
    const b = output[i + 1];
    if (typeof a === 'string' || typeof b === 'string') {
      const num = s => parseFloat(String(s).replace(/[^0-9.-]/g, ''));
      const unit = String(b).replace(/[-0-9.]/g, '');
      return `${num(a) + (num(b) - num(a)) * t}${unit}`;
    }
    return a + (b - a) * t;
  };

  /* Couleur de l'étape la plus proche : suffisant pour les tests. */
  const interpolateColor = (value, input, output) => {
    if (value <= input[0]) return output[0];
    const last = input.length - 1;
    if (value >= input[last]) return output[last];
    let i = 0;
    while (value > input[i + 1]) i++;
    const t =
      (value - input[i]) / (input[i + 1] - input[i] || 1);
    return t < 0.5 ? output[i] : output[i + 1];
  };

  return {
    __esModule: true,
    default: {
      View,
      Text,
      FlatList,
      createAnimatedComponent: component => component,
    },
    View,
    Text,
    Easing,
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    FadeInDown: {},
    interpolate,
    interpolateColor,
    useSharedValue: initial => React.useRef({ value: initial }).current,
    useAnimatedStyle: fn => fn(),
    useAnimatedScrollHandler: handler => handler,
    useAnimatedProps: fn => fn(),
    useDerivedValue: fn => {
      const ref = React.useRef(null);
      if (ref.current == null) ref.current = { value: fn() };
      return ref.current;
    },
    withSpring: value => value,
    withTiming: value => value,
    withDelay: (_delay, animation) => animation,
    withRepeat: value => value,
    withSequence: (...animations) => animations[animations.length - 1],
    cancelAnimation: () => {},
    runOnJS: fn => fn,
    runOnUI: fn => fn,
    createAnimatedComponent: component => component,
  };
});

beforeEach(async () => {
  await AsyncStorageMock.clear();
});
