module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Reanimated 4 : le plugin Worklets doit être le dernier de la liste.
  plugins: ['react-native-worklets/plugin'],
};
