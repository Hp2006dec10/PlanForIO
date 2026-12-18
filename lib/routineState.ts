import { occurrenceDate, occurrenceKey, routineToday, type RoutineAction, type RoutineOccurrence, type RoutineSummary } from './routineSchedule';

export function applyRoutineAction<T extends { routines: RoutineSummary[]; occurrences: RoutineOccurrence[] }>(
  data: T, row: RoutineOccurrence, action: RoutineAction['status'],
): T {
  const routine = data.routines.find(item => item.id === row.routineId);
  if (!routine || (action === 'skipped' && routine.rule.skipBehavior === 'overdue')) return data;
  let delta = 0;
  const occurrences = data.occurrences.map(item => {
    if (occurrenceKey(item) !== occurrenceKey(row)) return item;
    const status = action === 'skipped' && routine.rule.skipBehavior === 'postpone' ? 'postponed'
      : action === 'pending' && occurrenceDate(item, routine.rule.timeZone) < routineToday(routine.rule.timeZone)
        ? routine.rule.skipBehavior === 'overdue' ? 'overdue' : 'missed' : action;
    delta = Number(status === 'completed') - Number(item.status === 'completed');
    return { ...item, status, recorded: action !== 'pending', canUndo: true };
  });
  return { ...data, occurrences, routines: data.routines.map(item => item.id === row.routineId
    ? { ...item, completedCount: item.completedCount + delta } : item) };
}

export function applyRoutineReschedule<T extends { routines: RoutineSummary[]; occurrences: RoutineOccurrence[] }>(data: T, row: RoutineOccurrence, at: string): T {
  const routine = data.routines.find(item => item.id === row.routineId);
  if (!routine) return data;
  const future = routineToday(routine.rule.timeZone, new Date(at)) >= routineToday(routine.rule.timeZone);
  return { ...data, occurrences: data.occurrences.map(item => occurrenceKey(item) === occurrenceKey(row)
    ? { ...item, rescheduledAt: at, status: item.recorded ? item.status : future ? 'pending'
      : routine.rule.skipBehavior === 'overdue' ? 'overdue' : 'missed' } : item) };
}
