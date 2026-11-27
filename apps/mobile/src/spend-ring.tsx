import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, type StyleProp, View, type ViewStyle } from 'react-native';

import { useReducedMotion } from '@/motion';
import { colors } from '@/theme';

/**
 * The moving parts of the Safe to Spend card: a ring that fills, a knob that
 * pulses at its tip, currency symbols drifting up behind it, and a bar of days.
 *
 * Everything is drawn from plain views so it needs no drawing library, which
 * would mean a new native build. With "reduce motion" on, the ring and bar
 * show their final state and nothing drifts or pulses.
 */

const NATIVE = Platform.OS !== 'web';

const RING_FILL = '#7FE3C4';
const RING_TRACK = 'rgba(255, 255, 255, 0.14)';

// ---------- ring ----------

/** A full circle outline of the given colour. */
function Circle({ size, stroke, color }: { size: number; stroke: number; color: string }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: color }}
    />
  );
}

/**
 * Circular progress, starting at 12 o'clock and running clockwise.
 *
 * How it is drawn: the ring is two half-circles, each hidden behind a window
 * that shows only one side. Turning a half-circle swings it into view. The
 * right window reveals the first 50%, the left window the rest.
 */
export function Ring({
  ratio,
  size = 196,
  stroke = 14,
  children,
}: {
  /** 0..1 */
  ratio: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(1, ratio));
  const [progress] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(target);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: target,
      duration: 1100,
      delay: 150,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, target, reduced]);

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  const half = size / 2;
  const firstHalf = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '180deg', '180deg'] });
  const secondHalf = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '0deg', '180deg'] });
  const knobTurn = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const knob = stroke + 8;
  const spin: ViewStyle = { position: 'absolute', top: 0, width: size, height: size };

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute' }}>
        <Circle size={size} stroke={stroke} color={RING_TRACK} />
      </View>

      {/* Right window: shows 0% to 50%. */}
      <View style={{ position: 'absolute', left: half, top: 0, width: half, height: size, overflow: 'hidden' }}>
        <Animated.View style={[spin, { left: -half, transform: [{ rotate: firstHalf }] }]}>
          <View style={{ width: half, height: size, overflow: 'hidden' }}>
            <Circle size={size} stroke={stroke} color={RING_FILL} />
          </View>
        </Animated.View>
      </View>

      {/* Left window: shows 50% to 100%. */}
      <View style={{ position: 'absolute', left: 0, top: 0, width: half, height: size, overflow: 'hidden' }}>
        <Animated.View style={[spin, { left: 0, transform: [{ rotate: secondHalf }] }]}>
          <View style={{ position: 'absolute', left: half, width: half, height: size, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: -half }}>
              <Circle size={size} stroke={stroke} color={RING_FILL} />
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Knob riding the tip of the ring, gently pulsing. */}
      <Animated.View style={[spin, { left: 0, alignItems: 'center', transform: [{ rotate: knobTurn }] }]}>
        <Animated.View
          style={{
            marginTop: (stroke - knob) / 2,
            width: knob,
            height: knob,
            borderRadius: knob / 2,
            backgroundColor: colors.primaryDark,
            borderWidth: 3,
            borderColor: RING_FILL,
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] }) }],
          }}
        />
      </Animated.View>

      {children}
    </View>
  );
}

// ---------- floating currency symbols ----------

/**
 * Fixed layout so the pattern is the same on every render:
 * [symbol, left %, font size, seconds to cross, delay in seconds, tilt in degrees].
 */
const SYMBOLS: [string, number, number, number, number, number][] = [
  ['$', 6, 26, 12, 0, -12],
  ['£', 20, 16, 9, 2.6, 10],
  ['$', 36, 34, 15, 1.2, 8],
  ['£', 52, 18, 10, 4.4, -8],
  ['£', 66, 28, 13, 0.7, 14],
  ['$', 80, 20, 11, 3.5, -10],
  ['$', 91, 14, 8, 5.8, 6],
];

function FloatingSymbol({
  symbol,
  left,
  size,
  seconds,
  delay,
  tilt,
  height,
  still,
}: {
  symbol: string;
  left: number;
  size: number;
  seconds: number;
  delay: number;
  tilt: number;
  height: number;
  still: boolean;
}) {
  const [travel] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(travel, {
        toValue: 1,
        duration: seconds * 1000,
        delay: delay * 1000,
        easing: Easing.linear,
        useNativeDriver: NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [travel, seconds, delay, still]);

  return (
    <Animated.Text
      style={{
        position: 'absolute',
        left: `${left}%`,
        bottom: -size * 1.4,
        fontSize: size,
        fontWeight: '700',
        color: '#FFFFFF',
        // Fades in as it leaves the bottom and out before it reaches the top.
        opacity: still ? 0.06 : travel.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 0.16, 0.1, 0] }),
        transform: [
          {
            translateY: still
              ? -height * (left / 100)
              : travel.interpolate({ inputRange: [0, 1], outputRange: [0, -(height + size * 3)] }),
          },
          // Each symbol leans one way and slowly rocks to the other as it rises.
          {
            rotate: still
              ? `${tilt}deg`
              : travel.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${tilt}deg`, `${-tilt}deg`, `${tilt}deg`] }),
          },
        ],
      }}>
      {symbol}
    </Animated.Text>
  );
}

/** Faint $ and £ signs drifting up behind a card's content. Purely decoration. */
export function FloatingSymbols({ style }: { style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [height, setHeight] = useState(0);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }, style]}>
      {height > 0
        ? SYMBOLS.map(([symbol, left, size, seconds, delay, tilt]) => (
            <FloatingSymbol
              key={left}
              symbol={symbol}
              left={left}
              size={size}
              seconds={seconds}
              delay={delay}
              tilt={tilt}
              height={height}
              still={reduced}
            />
          ))
        : null}
    </View>
  );
}

// ---------- days bar ----------

/** Most pills that fit comfortably across a phone; longer waits are summarised. */
const MAX_PILLS = 14;

/**
 * One pill per day until payday, lighting up one after another. The first
 * pill is today. Beyond two weeks the pills each stand for several days.
 */
export function DaysBar({ days }: { days: number }) {
  const reduced = useReducedMotion();
  const count = Math.max(1, Math.min(MAX_PILLS, days));
  const [reveal] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      reveal.setValue(1);
      return;
    }
    const animation = Animated.timing(reveal, {
      toValue: 1,
      duration: 900,
      delay: 500,
      easing: Easing.out(Easing.quad),
      useNativeDriver: NATIVE,
    });
    animation.start();
    return () => animation.stop();
  }, [reveal, reduced]);

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${days} ${days === 1 ? 'day' : 'days'} until payday`}
      style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
      {Array.from({ length: count }, (_, i) => {
        const start = i / count;
        const opacity = reveal.interpolate({
          inputRange: [Math.max(0, start - 0.001), Math.min(1, start + 1 / count)],
          outputRange: [0.15, 1],
          extrapolate: 'clamp',
        });
        return (
          <Animated.View
            key={i}
            style={{
              flex: 1,
              height: i === 0 ? 12 : 8,
              borderRadius: 6,
              backgroundColor: i === 0 ? RING_FILL : 'rgba(255, 255, 255, 0.32)',
              opacity,
            }}
          />
        );
      })}
    </View>
  );
}
