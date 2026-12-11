export type Reminder = {
  id: string;
  kind: 'task' | 'routine' | 'special';
  name: string;
  at: string;
  listId?: string;
};

export const reminderLimit = 60;
export const reminderDeliveryGraceMs = 5 * 60_000;

export function reminderIdentifier(userId: string, reminder: Reminder) {
  return ['planforio', userId, reminder.kind, reminder.id, reminder.at].join(':');
}

export function planReminderChanges(
  desired: { userId: string; reminders: Reminder[] } | null,
  scheduled: { identifier: string; reminderKey: unknown }[],
  now = Date.now(),
) {
  const schedule = new Map<string, Reminder>();
  for (const reminder of desired?.reminders ?? []) {
    if (Date.parse(reminder.at) > now - reminderDeliveryGraceMs) {
      schedule.set(JSON.stringify([desired?.userId, reminder.kind, reminder.id, reminder.at, reminder.name]), reminder);
    }
  }
  const cancel = scheduled.flatMap(({ identifier, reminderKey }) =>
    typeof reminderKey === 'string' && !schedule.delete(reminderKey) ? [identifier] : []);
  for (const [key, reminder] of schedule) {
    if (Date.parse(reminder.at) <= now) schedule.delete(key);
  }
  return { cancel, schedule };
}

export function routineReminderClock(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone, calendar: 'iso8601', numberingSystem: 'latn', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const localTimeAsUtc = (millis: number) => {
    const { year, month, day, hour, minute, second } = Object.fromEntries(
      formatter.formatToParts(millis).map(({ type, value }) => [type, value]),
    );
    return Date.parse(`${year.padStart(4, '0')}-${month}-${day}T${hour}:${minute}:${second}Z`);
  };

  return (date: string, time: string) => {
    const nominal = Date.parse(`${date}T${time}:00Z`);
    const samples = [nominal - 86_400_000, nominal + 86_400_000];
    const candidates = samples.map(sample => nominal - (localTimeAsUtc(sample) - sample)).sort((a, b) => a - b);
    // A repeated hour uses its first occurrence. A skipped hour moves forward by the clock change.
    return new Date(candidates.find(candidate => localTimeAsUtc(candidate) === nominal) ?? candidates[1]);
  };
}
