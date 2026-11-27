import { createContext, useContext, useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Where the top edge of the on-screen keyboard is, in window coordinates, or
 * null while it is hidden.
 *
 * The app asks for the position rather than the height because a screen may
 * end above the bottom of the display (the tab bar sits below it). Comparing
 * the keyboard's top with a screen's own bottom gives the overlap exactly,
 * whatever is underneath.
 */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    // Browsers manage their own keyboard and scroll the page themselves.
    if (Platform.OS === 'web') return;
    // iOS announces the keyboard before it moves, which lets the layout move with it.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => setTop(event.endCoordinates.screenY));
    const hide = Keyboard.addListener(hideEvent, () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return top;
}

/**
 * Lets an input ask its screen to scroll it into view. Fields call this when
 * they gain focus, which covers moving between fields while the keyboard is
 * already open (no keyboard event fires then).
 */
export const RevealContext = createContext<() => void>(() => {});

export function useRevealFocused(): () => void {
  return useContext(RevealContext);
}
