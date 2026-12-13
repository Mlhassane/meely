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

beforeEach(async () => {
  await AsyncStorageMock.clear();
});
