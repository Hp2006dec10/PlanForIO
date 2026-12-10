import { z } from 'zod';

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const firstRoutineDate = '0001-01-01';
export const lastRoutineDate = '9998-12-31';
const millisecondsPerDay = 86_400_000;

export const routineDate = z.iso.date().refine(date => date >= firstRoutineDate && date <= lastRoutineDate, 'Enter a valid date.');
export const routineTime = z.union([z.literal(''), z.iso.time({ precision: -1 })]);
const timeZoneSchema = z.string().max(100).refine(zone => {
  if (!/^[A-Za-z]/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}, 'Choose a valid time zone.');

const slotsSchema = z.array(z.object({
  day: z.number().int().min(0).max(6),
  times: z.array(routineTime).min(1).max(12),
})).min(1, 'Choose at least one day.').max(7);

export const routineRuleSchema = z.object({
  startDate: routineDate,
  endDate: routineDate,
  timeZone: timeZoneSchema,
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  interval: z.number().int().min(1).max(365),
  slots: slotsSchema,
  skipBehavior: z.enum(['missed', 'postpone', 'overdue']).default('missed'),
  totalOccurrences: z.number().int().min(1).max(10000).nullable().default(null),
}).superRefine((rule, ctx) => {
  if (rule.endDate < rule.startDate) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The end date must be on or after the start date.' });
  }
  if (rule.frequency === 'weekly' && rule.interval > 52) {
    ctx.addIssue({ code: 'custom', path: ['interval'], message: 'Choose an interval from 1 to 52 weeks.' });
  }
  if (new Set(rule.slots.map(slot => slot.day)).size !== rule.slots.length ||
    (rule.frequency !== 'weekly' && (rule.slots.length !== 1 || rule.slots[0].day !== 0))) {
    ctx.addIssue({ code: 'custom', path: ['slots'], message: 'Choose one schedule for each repeat day.' });
  }
  if (rule.skipBehavior === 'postpone' && (rule.frequency !== 'daily' || rule.slots.length !== 1 || rule.slots[0].times.length !== 1)) {
    ctx.addIssue({ code: 'custom', path: ['skipBehavior'], message: 'Flexible postponement needs a daily interval and one occurrence per day.' });
  }
  if (rule.slots.some(({ times }) => new Set(times).size !== times.length || (times.includes('') && times.length > 1))) {
    ctx.addIssue({ code: 'custom', path: ['slots'], message: 'Choose distinct times or a single all-day occurrence for each day.' });
  }
});

export const routineDetailsSchema = z.object({
  name: z.string().trim().min(1, 'Enter a routine name.').max(100),
  notes: z.string().trim().max(1000).nullable(),
  rule: routineRuleSchema,
});

export const routineActionSchema = z.object({
  date: routineDate,
  time: routineTime,
  status: z.enum(['completed', 'skipped', 'pending']),
});

export const routineOccurrenceOverrideSchema = z.union([
  z.object({ date: routineDate, time: routineTime, targetDate: routineDate, targetTime: z.iso.time({ precision: -1 }) }),
  z.object({ date: routineDate, time: routineTime, targetAt: z.iso.datetime({ offset: true }) }),
]);

export type RoutineRule = z.infer<typeof routineRuleSchema>;
export type RoutineDetails = z.infer<typeof routineDetailsSchema>;
export type RoutineAction = z.infer<typeof routineActionSchema>;
export type RoutineStatus = RoutineAction['status'] | 'missed' | 'overdue' | 'postponed';
export type RoutineView = 'today' | 'upcoming' | 'history' | 'schedules';

export interface RoutineSummary extends RoutineDetails {
  id: string;
  version: number;
  nextDate: string | null;
  completedCount: number;
}

export interface RoutineOccurrence {
  routineId: string;
  date: string;
  time: string;
  status: RoutineStatus;
  skipBehavior: RoutineRule['skipBehavior'];
  recorded: boolean;
  canUndo: boolean;
  rescheduledAt?: string;
}

function dayNumber(date: string) {
  return Date.parse(date) / millisecondsPerDay;
}

function dateFromDay(day: number) {
  return new Date(day * millisecondsPerDay).toISOString().slice(0, 10);
}

export function shiftDate(date: string, days: number) {
  return dateFromDay(dayNumber(date) + days);
}

export function weekdayIndex(date: string) {
  return (new Date(date).getUTCDay() + 6) % 7;
}

export function routineToday(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

const dateFormat = new Intl.DateTimeFormat('en', {
  timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('en', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });

export function formatRoutineDate(date: string) {
  return dateFormat.format(new Date(date));
}

export function formatRoutineTime(time: string) {
  return time ? timeFormat.format(new Date('2000-01-01T' + time + ':00Z')) : 'All day';
}

export function formatRoutineDelay(at: string, timeZone: string) {
  const date = new Date(at);
  return {
    date: routineToday(timeZone, date),
    time: new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true }).format(date),
  };
}

export function scheduledDays(rule: RoutineRule, from: string, through: string, limit: number, reverse = false) {
  const lower = dayNumber(from > rule.startDate ? from : rule.startDate);
  const upper = dayNumber(through < rule.endDate ? through : rule.endDate);
  if (lower > upper) return [];

  if (rule.frequency === 'monthly') {
    const start = new Date(rule.startDate);
    const anchor = start.getUTCFullYear() * 12 + start.getUTCMonth();
    const bound = new Date((reverse ? upper : lower) * millisecondsPerDay);
    const month = bound.getUTCFullYear() * 12 + bound.getUTCMonth();
    let index = reverse ? Math.floor((month - anchor) / rule.interval) : Math.max(0, Math.floor((month - anchor) / rule.interval));
    const result: { date: string; times: string[] }[] = [];
    while (index >= 0 && result.length < limit) {
      const value = anchor + index * rule.interval;
      const year = Math.floor(value / 12);
      if (year < 1 || year > 9998) break;
      const monthIndex = value % 12;
      // Construct from ISO strings so years 1–99 are not interpreted as 1901–1999.
      const first = new Date(`${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-01T00:00:00Z`);
      first.setUTCMonth(monthIndex + 1, 0);
      first.setUTCDate(Math.min(start.getUTCDate(), first.getUTCDate()));
      const date = first.toISOString().slice(0, 10);
      const number = dayNumber(date);
      if (reverse ? number < lower : number > upper) break;
      if (number >= lower && number <= upper) result.push({ date, times: [...rule.slots[0].times].sort() });
      index += reverse ? -1 : 1;
    }
    return result;
  }

  const weekly = rule.frequency === 'weekly';
  const anchor = dayNumber(rule.startDate) - (weekly ? weekdayIndex(rule.startDate) : 0);
  const step = rule.interval * (weekly ? 7 : 1);
  const streams = rule.slots.map(slot => {
    const start = anchor + slot.day;
    const day = reverse
      ? start + Math.floor((upper - start) / step) * step
      : start + Math.ceil((lower - start) / step) * step;
    return { day, times: slot.times };
  });

  const result: { date: string; times: string[] }[] = [];
  while (result.length < limit) {
    const next = streams.reduce((best, stream) => (reverse ? stream.day > best.day : stream.day < best.day) ? stream : best);
    if (next.day < lower || next.day > upper) break;
    result.push({ date: dateFromDay(next.day), times: [...next.times].sort() });
    next.day += reverse ? -step : step;
  }
  return result;
}

export function occurrenceKey({ routineId, date, time }: Pick<RoutineOccurrence, 'routineId' | 'date' | 'time'>) {
  return [routineId, date, time].join('/');
}

export function occurrenceDate(row: RoutineOccurrence, timeZone: string) {
  return row.rescheduledAt ? formatRoutineDelay(row.rescheduledAt, timeZone).date : row.date;
}

export function occurrenceTime(row: RoutineOccurrence, timeZone: string) {
  return row.rescheduledAt ? formatRoutineDelay(row.rescheduledAt, timeZone).time : formatRoutineTime(row.time);
}

export function routineTime24(at: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));
}
