import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

/**
 * `endCoordinates.height` exclut parfois la barre de navigation (gestes) sur
 * Android edge-to-edge. Sans marge, le bas du composeur passe sous la fenêtre
 * du clavier et un tap sur Envoyer est capté par l'IME au lieu de l'app.
 */
const KEYBOARD_CLEARANCE = 16;

/**
 * Hauteur du clavier (animée) et visibilité.
 * Avec l'edge-to-edge d'Android 15+, la fenêtre ne se redimensionne plus :
 * on compense nous-mêmes la hauteur du clavier.
 */
export function useKeyboardHeight() {
  const height = useSharedValue(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const show = Keyboard.addListener(showEvent, event => {
      setVisible(true);
      // Application immédiate (pas d'animation JS) : sur Android,
      // `keyboardDidShow` arrive quand le clavier système est DÉJÀ levé.
      // Animer ensuite le padding en JS faisait courir le composer après
      // le clavier pendant 180 ms — d'où l'impression de retard.
      height.value = event.endCoordinates.height + KEYBOARD_CLEARANCE;
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      setVisible(false);
      height.value = 0;
    });

    return () => {
      show.remove();
      hide.remove();
    };
  }, [height]);

  return { height, visible };
}
