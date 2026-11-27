import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, Text, View } from 'react-native';

import { useReducedMotion } from '@/motion';
import { FloatingSymbols } from '@/spend-ring';
import { colors, space, themedStyles } from '@/theme';

/**
 * The branded full-screen moments: starting up and the lock screen. Both show
 * the app icon alive rather than a word on a flat colour.
 *
 * With "reduce motion" on, the icon simply sits in place: no ripples, no
 * floating, no dots moving.
 */

const NATIVE = Platform.OS !== 'web';
const RIPPLE = '#7FE3C4';

/** A ring that grows out from behind the icon and fades, over and over. */
function Ripple({ size, delay, still }: { size: number; delay: number; still: boolean }) {
  const [wave] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(wave, {
        toValue: 1,
        duration: 2600,
        delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [wave, delay, still]);

  if (still) return null;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        // Matches the icon's own rounded-square shape.
        borderRadius: size * 0.24,
        borderWidth: 2,
        borderColor: RIPPLE,
        opacity: wave.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.45, 0] }),
        transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.75] }) }],
      }}
    />
  );
}

/**
 * The app icon: it settles into place once, then floats gently while rings
 * ripple out behind it. `badge` sits on its lower-right corner.
 */
export function AnimatedLogo({ size = 128, badge }: { size?: number; badge?: ReactNode }) {
  const reduced = useReducedMotion();
  const [arrive] = useState(() => new Animated.Value(0));
  const [float] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      arrive.setValue(1);
      return;
    }
    const arriving = Animated.spring(arrive, {
      toValue: 1,
      friction: 6,
      tension: 60,
      useNativeDriver: NATIVE,
    });
    const floating = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
        Animated.timing(float, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      ]),
    );
    arriving.start();
    floating.start();
    return () => {
      arriving.stop();
      floating.stop();
    };
  }, [arrive, float, reduced]);

  return (
    <View style={{ width: size * 1.8, height: size * 1.8, alignItems: 'center', justifyContent: 'center' }}>
      <Ripple size={size} delay={0} still={reduced} />
      <Ripple size={size} delay={1300} still={reduced} />
      <Animated.View
        style={{
          opacity: arrive,
          transform: [
            { scale: arrive.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
            { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
          ],
        }}>
        <Image
          source={require('@/assets/images/splash-icon.png')}
          style={{ width: size, height: size }}
          accessibilityIgnoresInvertColors
        />
        {badge ? <View style={styles.badge}>{badge}</View> : null}
      </Animated.View>
    </View>
  );
}

/** Three dots taking turns to brighten: something is happening, nothing is stuck. */
export function LoadingDots() {
  const reduced = useReducedMotion();
  const [beat] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.timing(beat, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: NATIVE }),
    );
    loop.start();
    return () => loop.stop();
  }, [beat, reduced]);

  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.dots}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            {
              opacity: reduced
                ? 0.6
                : beat.interpolate({
                    inputRange: [i, i + 0.5, i + 1],
                    outputRange: [0.25, 1, 0.25],
                    extrapolate: 'clamp',
                  }),
            },
          ]}
        />
      ))}
    </View>
  );
}

/** The green full-screen backdrop with currency signs drifting up it. */
export function BrandBackdrop({ children }: { children: ReactNode }) {
  return (
    <View style={styles.backdrop}>
      <FloatingSymbols />
      {children}
    </View>
  );
}

/** Shown while the app opens its records. */
export function StartingScreen() {
  return (
    <BrandBackdrop>
      <AnimatedLogo />
      <Text accessibilityRole="header" style={styles.name}>
        LifePocket
      </Text>
      <Text style={styles.tagline}>Know what you can afford today</Text>
      <LoadingDots />
    </BrandBackdrop>
  );
}

export const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xxl,
    gap: space.sm,
  },
  name: { color: colors.white, fontSize: 28, fontWeight: '700', marginTop: space.sm },
  tagline: { color: colors.onPrimaryMuted, fontSize: 15, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 8, marginTop: space.xl },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white },
  badge: {
    position: 'absolute',
    right: -8,
    bottom: -8,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.white,
    borderWidth: 3,
    borderColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
