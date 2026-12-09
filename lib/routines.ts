import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from './db';
import {
  firstRoutineDate, lastRoutineDate, occurrenceKey, routineRuleSchema, routineToday, scheduledDays, shiftDate,
  type RoutineAction, type RoutineDetails, type RoutineOccurrence, type RoutineRule, type RoutineSummary, type RoutineView,
} from './routineSchedule';
import { routineOccurrences, ruleForDate } from './routineOccurrences';
import { calendarMonth } from './routineCalendar';
import { routineReminderClock, type Reminder } from './reminderSchedule';

export class RoutineError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export async function ensureRoutineList(userId: string) {
  const where = { userId_systemKey: { userId, systemKey: 'routine' } };
  const list = await prisma.list.findUnique({ where });
  if (list) return list;
  try {
    return await prisma.list.create({ data: { userId, name: 'Routine', type: 'routine', systemKey: 'routine' } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    return prisma.list.findUniqueOrThrow({ where });
  }
}

const withSchedules = { schedules: { orderBy: { effectiveFrom: 'asc' } }, outcomes: true } satisfies Prisma.RoutineInclude;
type SavedRoutine = Prisma.RoutineGetPayload<{ include: typeof withSchedules }>;
type Schedule = SavedRoutine['schedules'][number];

function readRule(timeZone: string, { startDate, endDate, frequency, interval, slots, skipBehavior, totalOccurrences }: Schedule) {
  return routineRuleSchema.parse({ timeZone, startDate, endDate, frequency, interval, slots, skipBehavior, totalOccurrences });
}

function scheduleData(rule: RoutineRule) {
  return {
    startDate: rule.startDate, endDate: rule.endDate, frequency: rule.frequency, interval: rule.interval,
    skipBehavior: rule.skipBehavior, totalOccurrences: rule.totalOccurrences,
    slots: rule.slots.map(({ day, times }) => ({ day, times: [...times].sort() })).sort((a, b) => a.day - b.day),
  };
}

function revisions(routine: SavedRoutine) {
  return routine.schedules.map(schedule => ({ effectiveFrom: schedule.effectiveFrom, rule: readRule(routine.timeZone, schedule) }));
}

function occurrences(routine: SavedRoutine, from: string, through: string, limit: number, reverse = false, outstandingOnly = false) {
  return routineOccurrences(routine.id, revisions(routine), routine.outcomes, from, through, routineToday(routine.timeZone), limit, reverse, outstandingOnly);
}

const pageDays = 14;

export async function getRoutineReminders(userId: string, now: Date, limit: number): Promise<Reminder[]> {
  const saved = await prisma.routine.findMany({ where: { list: { userId, type: 'routine' } }, include: withSchedules });
  return saved.flatMap(routine => {
    const today = routineToday(routine.timeZone, now);
    const clock = routineReminderClock(routine.timeZone);
    const rows = routineOccurrences(routine.id, revisions(routine), routine.outcomes, today, lastRoutineDate, today,
      limit + 1, false, true, { forecastFlexible: false, timedOnly: true });
    return rows.flatMap(row => {
      if (!row.time) return [];
      const at = clock(row.date, row.time);
      return at > now ? [{ id: occurrenceKey(row), kind: 'routine' as const, name: routine.name, at: at.toISOString() }] : [];
    });
  });
}

export async function getRoutineCalendar(userId: string, id: string, month: string, draft?: RoutineRule) {
  const { start, end } = calendarMonth(month);
  const routine = await prisma.routine.findFirst({
    where: { id, list: { userId, type: 'routine' } }, include: withSchedules,
  });
  if (!routine) throw new RoutineError('Routine not found.', 404);
  const today = routineToday(routine.timeZone);
  let rules = revisions(routine);
  if (draft) {
    checkSchedule(draft);
    if (draft.timeZone !== routine.timeZone) throw new RoutineError('The time zone is set when a routine is created.');
    const effectiveFrom = shiftDate(today, 1);
    rules = [...rules.filter(revision => revision.effectiveFrom < effectiveFrom), { effectiveFrom, rule: draft }];
  }
  return { today, occurrences: routineOccurrences(id, rules, routine.outcomes, start, end, today, 31) };
}

export async function getRoutineView(userId: string, view: RoutineView, cursor?: string, pageSize = pageDays) {
  const saved = await prisma.routine.findMany({
    where: { list: { userId, type: 'routine' } },
    include: withSchedules,
    orderBy: { name: 'asc' },
  });
  const routines: RoutineSummary[] = [];
  const rows: RoutineOccurrence[] = [];
  const history = view === 'history';

  for (const routine of saved) {
    const today = routineToday(routine.timeZone);
    const rule = readRule(routine.timeZone, routine.schedules[routine.schedules.length - 1]);
    const completedCount = routine.outcomes.filter(outcome => outcome.status === 'completed').length;
    const outstanding = occurrences(routine, firstRoutineDate, lastRoutineDate, 1, false, true);
    routines.push({
      id: routine.id, name: routine.name, notes: routine.notes, version: routine.version,
      rule, completedCount,
      nextDate: outstanding[0]?.date ?? null,
    });
    if (view === 'schedules') continue;

    let from = today;
    let through = today;
    if (view === 'upcoming') {
      const tomorrow = shiftDate(today, 1);
      from = cursor && cursor > tomorrow ? cursor : tomorrow;
      through = lastRoutineDate;
    } else if (history) {
      const yesterday = shiftDate(today, -1);
      from = firstRoutineDate;
      through = cursor && cursor < yesterday ? cursor : yesterday;
    }
    if (view === 'today') {
      const lower = cursor ?? firstRoutineDate;
      rows.push(...occurrences(routine, lower, today, pageSize + 1, false, true));
      rows.push(...occurrences(routine, today, today, pageSize + 1).filter(row => row.status !== 'pending' && row.status !== 'overdue' && row.date >= lower));
    } else rows.push(...occurrences(routine, from, through, pageSize + 1, history));
  }

  const dates = Array.from(new Set(rows.map(row => row.date))).sort();
  if (history) dates.reverse();
  const visibleDates = new Set(dates.slice(0, pageSize));
  const visible = rows.filter(row => visibleDates.has(row.date)).sort((a, b) => (
    (history ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.time.localeCompare(b.time)
  ));
  const nextCursor = dates[pageSize] ?? null;

  return { routines, occurrences: visible, nextCursor };
}

function checkSchedule(rule: RoutineRule) {
  if (!scheduledDays(rule, rule.startDate, rule.endDate, 1).length) {
    throw new RoutineError('Choose a date range that includes at least one scheduled occurrence.');
  }
}

function withOwnedRoutine<T>(
  userId: string,
  id: string,
  operation: (tx: Prisma.TransactionClient, routine: SavedRoutine) => Promise<T>,
) {
  return prisma.$transaction(async tx => {
    // Serialize schedule edits and outcome changes for the same routine.
    const [owned] = await tx.$queryRaw<{ id: string }[]>`
      SELECT r.id FROM "Routine" r JOIN "List" l ON l.id = r."listId"
      WHERE r.id = ${id} AND l."userId" = ${userId} AND l.type = 'routine'
      FOR UPDATE OF r
    `;
    if (!owned) throw new RoutineError('Routine not found.', 404);
    const routine = await tx.routine.findUniqueOrThrow({ where: { id }, include: withSchedules });
    return operation(tx, routine);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

export async function createRoutine(userId: string, { name, notes, rule }: RoutineDetails) {
  checkSchedule(rule);
  const { id: listId } = await ensureRoutineList(userId);
  return prisma.routine.create({
    data: {
      name, notes, listId, timeZone: rule.timeZone,
      schedules: { create: { ...scheduleData(rule), effectiveFrom: firstRoutineDate } },
    },
    select: { id: true },
  });
}

export async function editRoutine(userId: string, id: string, version: number, { name, notes, rule }: RoutineDetails) {
  checkSchedule(rule);
  return withOwnedRoutine(userId, id, async (tx, routine) => {
    if (routine.version !== version) throw new RoutineError('This routine changed in another session. Reopen the editor and try again.', 409);
    if (routine.timeZone !== rule.timeZone) throw new RoutineError('The time zone is set when a routine is created.');

    const previous = scheduleData(readRule(routine.timeZone, routine.schedules[routine.schedules.length - 1]));
    const next = scheduleData(rule);
    if (JSON.stringify(previous) !== JSON.stringify(next)) {
      const effectiveFrom = shiftDate(routineToday(routine.timeZone), 1);
      await tx.routineSchedule.upsert({
        where: { routineId_effectiveFrom: { routineId: id, effectiveFrom } },
        create: { ...next, routineId: id, effectiveFrom },
        update: next,
      });
    }
    await tx.routine.update({ where: { id }, data: { name, notes, version: { increment: 1 } } });
  });
}

export async function deleteRoutine(userId: string, id: string) {
  return withOwnedRoutine(userId, id, tx => tx.routine.delete({ where: { id } }));
}

export async function recordRoutineOutcome(userId: string, routineId: string, { date, time, status }: RoutineAction) {
  return withOwnedRoutine(userId, routineId, async (tx, routine) => {
    const existing = routine.outcomes.find(row => row.date === date && row.time === time);
    const row = occurrences(routine, date, date, 1).find(row => row.time === time);
    if (!row && !existing) {
      throw new RoutineError('This occurrence is no longer on the schedule. Refresh the list and try again.', 409);
    }
    const today = routineToday(routine.timeZone);
    const rule = ruleForDate(revisions(routine), date)!;
    if (date > today && !(status === 'pending' && existing)) {
      throw new RoutineError('You can update an occurrence on or after its scheduled day.');
    }
    if (status === 'completed' && existing?.status !== 'completed' && rule.totalOccurrences !== null &&
      routine.outcomes.filter(row => row.status === 'completed').length >= rule.totalOccurrences) {
      throw new RoutineError('This routine has reached its completion target.');
    }
    if (status === 'skipped' && rule.skipBehavior === 'overdue') {
      return; // Missing an overdue occurrence leaves it outstanding.
    }
    if (rule.skipBehavior === 'postpone') {
      if (existing && status !== existing.status && routine.outcomes.some(outcome => outcome.date > date)) {
        throw new RoutineError('Undo later occurrences first; their dates depend on this outcome.', 409);
      }
      if (!existing && row?.status !== 'pending' && row?.status !== 'overdue') {
        throw new RoutineError('Refresh this routine before updating it.', 409);
      }
    }

    const key = { routineId, date, time };
    if (status === 'pending') {
      await tx.routineOutcome.deleteMany({ where: key });
    } else {
      await tx.routineOutcome.upsert({
        where: { routineId_date_time: key },
        create: { ...key, status, completedOn: today },
        update: { status, completedOn: existing?.status === status ? existing.completedOn : today },
      });
    }
  });
}
