import { type LocalDate, addDays } from '@lifepocket/financial-engine';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Local reminders exist on phones; the web build uses reminders.web.ts. */
export const remindersSupported = true;

const CHANNEL_ID = 'bills';
/** Hour of the day, device time, at which reminders arrive. */
const REMINDER_HOUR = 9;
/** iOS keeps at most 64 pending notifications; stay well under it. */
const MAX_SCHEDULED = 40;

export interface ReminderBill {
  dueOn: LocalDate;
  open: boolean;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Ask for permission if needed. Returns whether reminders may be shown. */
export async function ensureReminderPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * The words say nothing about which bill or how much: a notification can be
 * read on a locked screen by anyone holding the phone.
 */
function reminderText(daysBefore: number, count: number): string {
  // "Payment" covers bills and loan repayments alike without saying which.
  const what = count === 1 ? 'A payment is' : `${count} payments are`;
  if (daysBefore === 0) return `${what} due today.`;
  if (daysBefore === 1) return `${what} due tomorrow.`;
  return `${what} due in ${daysBefore} days.`;
}

/**
 * Replace every scheduled reminder with a fresh set built from the current
 * bills. Called after each change, so the schedule can never drift from the
 * data. Bills due on the same day share one notification.
 */
export async function syncReminders(input: {
  enabled: boolean;
  daysBefore: number;
  today: LocalDate;
  bills: ReminderBill[];
}): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!input.enabled) return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Bill reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const perDay = new Map<LocalDate, number>();
  for (const bill of input.bills) {
    if (bill.open && bill.dueOn >= input.today) {
      perDay.set(bill.dueOn, (perDay.get(bill.dueOn) ?? 0) + 1);
    }
  }

  const now = Date.now();
  let scheduled = 0;
  for (const dueOn of [...perDay.keys()].sort()) {
    if (scheduled >= MAX_SCHEDULED) break;
    const [y, m, d] = addDays(dueOn, -input.daysBefore).split('-').map(Number) as [number, number, number];
    const when = new Date(y, m - 1, d, REMINDER_HOUR, 0, 0);
    if (when.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: 'LifePocket', body: reminderText(input.daysBefore, perDay.get(dueOn) ?? 1) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL_ID },
    });
    scheduled += 1;
  }
}
