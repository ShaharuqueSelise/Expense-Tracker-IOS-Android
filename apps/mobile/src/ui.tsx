import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/theme';

/** Full-screen container: safe area, ground colour, optional scroll and footer. */
export function Screen({
  children,
  footer,
  scroll = true,
  edges = ['top', 'bottom'],
}: PropsWithChildren<{ footer?: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[] }>) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.scrollBody}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={styles.scrollBody}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.flex}>{body}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Go back, or to Today when the screen was opened directly (deep link, web reload). */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

/** Header for pushed screens: back button plus title. */
export function BackHeader({ title, right }: { title: string; right?: ReactNode }) {
  const goBack = useGoBack();
  return (
    <View style={styles.backHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        onPress={goBack}
        style={styles.backButton}>
        <Ionicons name="chevron-back" size={24} color={colors.ink} />
      </Pressable>
      <Text accessibilityRole="header" style={[styles.h2, styles.flex]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

export function Title({ style, ...rest }: TextProps) {
  return <Text accessibilityRole="header" style={[styles.h1, style]} {...rest} />;
}

export function SectionTitle({ style, ...rest }: TextProps) {
  return <Text accessibilityRole="header" style={[styles.sectionTitle, style]} {...rest} />;
}

export function Body({ style, ...rest }: TextProps) {
  return <Text style={[styles.body, style]} {...rest} />;
}

export function Muted({ style, ...rest }: TextProps) {
  return <Text style={[styles.muted, style]} {...rest} />;
}

/** Amounts use tabular figures so columns of money line up. */
export function Amount({ style, ...rest }: TextProps) {
  return <Text style={[styles.amount, style]} {...rest} />;
}

export function Card({ style, ...rest }: ViewProps) {
  return <View style={[styles.card, style]} {...rest} />;
}

export function Note({ children }: PropsWithChildren) {
  return (
    <View style={styles.note}>
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  small,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'danger' && styles.buttonSecondary,
        (pressed || disabled) && styles.dim,
      ]}>
      <Text
        style={[
          styles.buttonLabel,
          small && styles.buttonLabelSmall,
          variant === 'primary' && { color: colors.white },
          variant === 'secondary' && { color: colors.primaryDark },
          variant === 'ghost' && { color: colors.primary },
          variant === 'danger' && { color: colors.warnInk },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, error ? { borderColor: colors.warn } : null]}
        {...input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Muted>{hint}</Muted> : null}
    </View>
  );
}

/** Single-choice chips; the selected chip differs by border, fill and weight. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A tappable list row inside a Card. */
export function Row({
  title,
  subtitle,
  right,
  onPress,
  last,
  subtitleWarn,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
  subtitleWarn?: boolean;
}) {
  const content = (
    <>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.muted, subtitleWarn && styles.warnText]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
    </>
  );
  const rowStyle = [styles.row, !last && styles.rowBorder];
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={rowStyle}>
      {content}
    </Pressable>
  ) : (
    <View style={rowStyle}>{content}</View>
  );
}

export function ProgressBar({ ratio, over }: { ratio: number; over?: boolean }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={styles.track}>
      <View
        style={[styles.fill, { width: `${pct}%`, backgroundColor: over ? colors.warn : colors.primary }]}
      />
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.ground },
  scrollBody: { padding: space.xl, gap: space.lg, flexGrow: 1 },
  footer: { paddingHorizontal: space.xl, paddingBottom: space.lg, paddingTop: space.sm, gap: space.sm },
  backHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  backButton: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 28, fontWeight: '700', color: colors.ink },
  h2: { fontSize: 20, fontWeight: '700', color: colors.ink },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, lineHeight: 21, color: colors.ink },
  muted: { fontSize: 13, lineHeight: 18, color: colors.muted },
  warnText: { color: colors.warnInk, fontWeight: '600' },
  amount: { fontSize: 16, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  note: { backgroundColor: colors.primaryTint, borderRadius: radius.md, padding: space.md },
  noteText: { fontSize: 13, lineHeight: 19, color: colors.tintInk },
  button: {
    minHeight: 54,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  buttonSmall: { minHeight: 44, borderRadius: radius.sm, paddingHorizontal: 14 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surface },
  buttonLabel: { fontSize: 16, fontWeight: '700' },
  buttonLabelSmall: { fontSize: 14 },
  dim: { opacity: 0.55 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputLine,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.ink,
  },
  error: { fontSize: 13, color: colors.warnInk, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.inputLine,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipOn: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.primaryTint },
  chipLabel: { fontSize: 14, fontWeight: '500', color: colors.ink },
  chipLabelOn: { fontWeight: '700', color: colors.primaryDark },
  row: {
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
