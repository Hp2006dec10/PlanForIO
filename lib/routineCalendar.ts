import { z } from 'zod';
import { firstRoutineDate, lastRoutineDate, occurrenceDate, shiftDate, weekdayIndex, type RoutineOccurrence } from './routineSchedule';

export const routineMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine(month => month >= '0001-01' && month <= '9998-12', 'Choose a valid month.');

export function calendarMonth(month: string) {
  const start = routineMonthSchema.parse(month) + '-01';
  const nextDate = new Date(start);
  nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
  const next = nextDate.toISOString().slice(0, 7);
  const previousDate = new Date(start);
  previousDate.setUTCMonth(previousDate.getUTCMonth() - 1);
  const previous = previousDate.toISOString().slice(0, 7);
  const end = shiftDate(next + '-01', -1);
  const dates = Array.from({ length: Number(end.slice(-2)) }, (_, index) => shiftDate(start, index));
  const cells: (string | null)[] = [...Array<null>(weekdayIndex(start)).fill(null), ...dates];
  while (cells.length % 7) cells.push(null);
  return { start, end, cells,
    previous: start > firstRoutineDate ? previous : null,
    next: end < lastRoutineDate ? next : null };
}

export function calendarStats(occurrences: RoutineOccurrence[], today: string, timeZone = 'UTC') {
  const date = (row: RoutineOccurrence) => occurrenceDate(row, timeZone);
  const completed = occurrences.filter(row => row.status === 'completed').length;
  const missed = occurrences.filter(row => row.status === 'missed' || row.status === 'skipped').length;
  const overdue = occurrences.filter(row => row.status === 'overdue').length;
  const postponed = occurrences.filter(row => row.status === 'postponed').length;
  const due = occurrences.filter(row => row.status === 'pending' && date(row) <= today).length;
  const upcoming = occurrences.filter(row => row.status === 'pending' && date(row) > today).length;
  const decided = occurrences.filter(row => date(row) <= today && ['completed', 'missed', 'skipped', 'overdue'].includes(row.status)).length;
  const completedToDate = occurrences.filter(row => date(row) <= today && row.status === 'completed').length;
  return { completed, missed, overdue, postponed, due, upcoming,
    completionRate: decided ? Math.round(completedToDate / decided * 100) : null };
}

export interface RoutineCalendarData {
  today: string;
  occurrences: RoutineOccurrence[];
}
