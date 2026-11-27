import { Ionicons } from '@expo/vector-icons';
import { type LocalDate, addMonths, isLocalDate, monthOf } from '@lifepocket/financial-engine';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { longDate, monthLabel } from '@/format';
import { colors, radius, space, themedStyles } from '@/theme';
import { Button, Muted, styles as ui } from '@/ui';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** The cells of one month: leading blanks, then each date. */
function monthCells(month: string): (LocalDate | null)[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (LocalDate | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let d = 1; d <= days; d += 1) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * A date input that opens a month calendar. `value` is "" when no date is
 * chosen. Dates outside `min`..`max` are shown but cannot be picked.
 */
export function DateField({
  label,
  value,
  onChange,
  today,
  min,
  max,
  optional,
  hint,
  error,
  placeholder = 'Choose a date',
}: {
  label: string;
  value: LocalDate | '';
  onChange: (value: LocalDate | '') => void;
  today: LocalDate;
  min?: LocalDate;
  max?: LocalDate;
  optional?: boolean;
  hint?: string;
  error?: string | null;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(today));
  const valid = value !== '' && isLocalDate(value);

  function show() {
    // Open on the chosen date's month, or the nearest month that can be picked.
    const anchor = valid ? value : min && min > today ? min : max && max < today ? max : today;
    setMonth(monthOf(anchor));
    setOpen(true);
  }

  const allowed = (date: LocalDate) => (!min || date >= min) && (!max || date <= max);
  const canGoBack = !min || monthOf(min) < month;
  const canGoForward = !max || monthOf(max) > month;

  return (
    <View style={ui.field}>
      <Text style={ui.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valid ? longDate(value) : 'not set'}. Opens a calendar.`}
        onPress={show}
        style={[ui.input, local.trigger, error ? { borderColor: colors.warn } : null]}>
        <Text style={[local.triggerText, !valid && { color: colors.muted }]}>
          {valid ? longDate(value) : placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={20} color={colors.muted} />
      </Pressable>
      {error ? <Text style={ui.error}>{error}</Text> : hint ? <Muted>{hint}</Muted> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close calendar" style={local.backdrop} onPress={() => setOpen(false)}>
          {/* Taps inside the sheet must not close it. */}
          <Pressable style={local.sheet} onPress={() => {}} accessibilityViewIsModal>
            <View style={local.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                disabled={!canGoBack}
                onPress={() => setMonth(monthOf(addMonths(`${month}-01`, -1)))}
                style={[local.nav, !canGoBack && local.dim]}>
                <Ionicons name="chevron-back" size={20} color={colors.ink} />
              </Pressable>
              <Text accessibilityRole="header" style={local.month}>
                {monthLabel(month)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                disabled={!canGoForward}
                onPress={() => setMonth(monthOf(addMonths(`${month}-01`, 1)))}
                style={[local.nav, !canGoForward && local.dim]}>
                <Ionicons name="chevron-forward" size={20} color={colors.ink} />
              </Pressable>
            </View>

            <View style={local.grid}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={local.weekday}>
                  {w}
                </Text>
              ))}
              {monthCells(month).map((date, i) => {
                if (!date) return <View key={`blank-${i}`} style={local.cell} />;
                const selected = date === value;
                const isToday = date === today;
                const ok = allowed(date);
                return (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    accessibilityLabel={`${longDate(date)}${isToday ? ', today' : ''}`}
                    accessibilityState={{ selected, disabled: !ok }}
                    disabled={!ok}
                    onPress={() => {
                      onChange(date);
                      setOpen(false);
                    }}
                    style={local.cell}>
                    <View style={[local.day, isToday && local.dayToday, selected && local.daySelected]}>
                      <Text
                        style={[
                          local.dayText,
                          !ok && { color: colors.inputLine },
                          selected && { color: colors.white, fontWeight: '700' },
                        ]}>
                        {Number(date.slice(8))}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={local.actions}>
              {optional && valid ? (
                <View style={{ flex: 1 }}>
                  <Button
                    label="Clear date"
                    variant="secondary"
                    small
                    onPress={() => {
                      onChange('');
                      setOpen(false);
                    }}
                  />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button label="Cancel" variant="ghost" small onPress={() => setOpen(false)} />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const local = themedStyles(() => ({
  trigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  triggerText: { fontSize: 16, color: colors.ink },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 32, 28, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.3 },
  month: { fontSize: 16, fontWeight: '700', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    paddingVertical: 6,
  },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 1.5, borderColor: colors.link },
  daySelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: space.sm },
}));
