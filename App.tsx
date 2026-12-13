import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Navigator } from './src/navigation/Navigator';
import { AppProvider } from './src/store/appStore';
import { ReduceMotionProvider } from './src/hooks/useReduceMotion';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ReduceMotionProvider>
          <Navigator />
        </ReduceMotionProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
