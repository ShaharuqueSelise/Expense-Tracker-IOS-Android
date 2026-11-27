import type { LocalDate } from '@lifepocket/financial-engine';

/** Browsers get no local reminders; the phone build uses reminders.ts. */
export const remindersSupported = false;

export interface ReminderBill {
  dueOn: LocalDate;
  open: boolean;
}

export async function ensureReminderPermission(): Promise<boolean> {
  return false;
}

export async function syncReminders(_input: {
  enabled: boolean;
  daysBefore: number;
  today: LocalDate;
  bills: ReminderBill[];
}): Promise<void> {}
