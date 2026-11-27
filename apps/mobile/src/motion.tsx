import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

/**
 * Small, quiet animations. Everything here does nothing when the phone's
 * "reduce motion" setting is on: content simply appears in its final state.
 */

// The native driver runs opacity and movement off the JS thread; browsers have no such driver.
const NATIVE = Platform.OS !== 'web';

/** True when the user has asked the system for less motion. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (alive) setReduced(value);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/**
 * Fades its content in while it rises a few pixels. `delay` staggers a group
 * so cards arrive one after another instead of all at once.
 */
export function Appear({
  children,
  delay = 0,
  style,
  ...rest
}: Animated.AnimatedProps<{ style?: StyleProp<ViewStyle> }> & {
  children?: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 260,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, delay, reduced]);

  return (
    <Animated.View
      {...rest}
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

/**
 * A bar that grows to `ratio` (0..1) of its track, and glides to the new
 * length whenever the ratio changes.
 */
export function GrowingBar({ ratio, style }: { ratio: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(1, ratio));
  const [width] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      width.setValue(target);
      return;
    }
    const animation = Animated.timing(width, {
      toValue: target,
      duration: 520,
      delay: 120,
      easing: Easing.out(Easing.cubic),
      // Width is a layout property, which only the JS driver can animate.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [width, target, reduced]);

  return (
    <Animated.View
      style={[style, { width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
    />
  );
}

/**
 * A number that counts from its previous value to the new one. `format` turns
 * each in-between value into the text shown, so currency formatting is kept.
 * Screen readers are given the final value only, never the in-between ones.
 */
export function CountUp({
  value,
  format,
  style,
}: {
  value: number;
  format: (value: number) => string;
  style?: StyleProp<TextStyle>;
}) {
  const reduced = useReducedMotion();
  const [animated] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduced) {
      animated.setValue(value);
      setShown(value);
      return;
    }
    const id = animated.addListener(({ value: current }) => setShown(Math.round(current)));
    const animation = Animated.timing(animated, {
      toValue: value,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished) setShown(value);
    });
    return () => {
      animation.stop();
      animated.removeListener(id);
    };
  }, [animated, value, reduced]);

  return (
    <Animated.Text style={style} accessibilityLabel={format(value)}>
      {format(shown)}
    </Animated.Text>
  );
}
