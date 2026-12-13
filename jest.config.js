module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // lucide-react-native est publié en ESM (.mjs) : Jest ne transforme pas ce
  // format, on utilise le build CommonJS pour les tests.
  moduleNameMapper: {
    '^lucide-react-native$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|react-native-reanimated|react-native-worklets|@react-native(-community)?|lucide-react-native|react-native-svg)/)',
  ],
};
