import {
  lastRoutineDate, occurrenceKey, scheduledDays, shiftDate,
  type RoutineOccurrence, type RoutineRule,
} from './routineSchedule';

export interface RoutineRevision {
  effectiveFrom: string;
  rule: RoutineRule;
}

export interface SavedOutcome {
  date: string;
  time: string;
  status: 'completed' | 'skipped';
  completedOn: string | null;
}

// Revisions and outcomes are ordered here so callers use the same replay for reads and writes.
export function routineOccurrences(
  routineId: string, revisions: RoutineRevision[], outcomes: SavedOutcome[],
  from: string, through: string, today: string, limit: number, reverse = false, outstandingOnly = false,
  options: { forecastFlexible?: boolean; timedOnly?: boolean } = {},
) {
  const rows: RoutineOccurrence[] = [];
  const ordered = [...revisions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const saved = new Map(outcomes.map(row => [occurrenceKey({ ...row, routineId }), row]));
  const completed = outcomes.filter(row => row.status === 'completed');
  const count = completed.length;
  const flexibleStarts: string[] = [];
  const flexibleEnds: string[] = [];
  for (const [index, revision] of ordered.entries()) {
    const start = [revision.rule.startDate, revision.effectiveFrom].sort().at(-1)!;
    let next = start;
    const previous = ordered[index - 1];
    if (previous?.rule.skipBehavior === 'postpone' && flexibleEnds[index - 1] <= previous.rule.endDate) {
      const carried = flexibleEnds[index - 1];
      const last = [...outcomes].filter(row => row.date < start).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
      const following = last ? shiftDate(last.completedOn ?? last.date, last.status === 'completed' ? revision.rule.interval : 1) : carried;
      // Keep an older outstanding occurrence; the revised schedule forecasts what follows it.
      next = carried < start ? [start, shiftDate(today, revision.rule.interval)].sort().at(-1)! : [start, following].sort().at(-1)!;
    }
    flexibleStarts.push(next);
    const end = ordered[index + 1] ? shiftDate(ordered[index + 1].effectiveFrom, -1) : lastRoutineDate;
    const logged = outcomes.filter(row => row.date >= start && row.date <= end).sort((a, b) => a.date.localeCompare(b.date));
    const last = logged.at(-1);
    flexibleEnds.push(last ? shiftDate(last.completedOn ?? last.date, last.status === 'completed' ? revision.rule.interval : 1) : next);
  }

  for (const [index, { effectiveFrom, rule }] of ordered.entries()) {
    const start = rule.startDate > effectiveFrom ? rule.startDate : effectiveFrom;
    const end = ordered[index + 1] ? shiftDate(ordered[index + 1].effectiveFrom, -1) : lastRoutineDate;
    let lower = from > start ? from : start;
    if (outstandingOnly && rule.skipBehavior === 'missed' && today > lower) lower = today;
    const upper = [through, end, rule.endDate].sort()[0];
    if (lower > upper) continue;
    let remaining = rule.totalOccurrences === null ? Infinity : Math.max(0, rule.totalOccurrences - count);

    // Pagination must not restart a finite forecast's completion allowance.
    if (rule.totalOccurrences !== null && rule.skipBehavior !== 'postpone') {
      for (const [priorIndex, revision] of ordered.entries()) {
        if (revision.effectiveFrom >= lower) break;
        const priorRule = revision.rule;
        if (priorRule.skipBehavior === 'postpone') continue;
        const priorStart = [priorRule.startDate, revision.effectiveFrom, priorRule.skipBehavior === 'overdue' ? '0001-01-01' : today].sort().at(-1)!;
        const priorEnd = [shiftDate(lower, -1), priorRule.endDate,
          ordered[priorIndex + 1] ? shiftDate(ordered[priorIndex + 1].effectiveFrom, -1) : lastRoutineDate].sort()[0];
        const earlier = scheduledDays(priorRule, priorStart, priorEnd, rule.totalOccurrences + outcomes.length);
        remaining -= earlier.flatMap(day => day.times.map(time => ({ date: day.date, time })))
          .filter(row => !saved.has(occurrenceKey({ routineId, ...row }))).length;
      }
      remaining = Math.max(0, remaining);
    }

    if (rule.skipBehavior === 'postpone') {
      const time = rule.slots[0].times[0];
      if (options.timedOnly && !time) continue;
      const logged = outcomes.filter(row => row.date >= start && row.date <= end).sort((a, b) => a.date.localeCompare(b.date));
      let next = flexibleStarts[index];
      for (const outcome of logged) {
        if (outcome.date >= lower && outcome.date <= upper) {
          rows.push({ routineId, date: outcome.date, time: outcome.time, status: outcome.status === 'skipped' ? 'postponed' : 'completed',
            skipBehavior: rule.skipBehavior, recorded: true, canUndo: !outcomes.some(row => row.date > outcome.date) });
        }
        next = outcome.status === 'completed'
          ? shiftDate(outcome.completedOn ?? outcome.date, rule.interval)
          : shiftDate(outcome.completedOn ?? outcome.date, 1);
      }
      if (options.forecastFlexible === false) {
        if (remaining > 0 && next >= lower && next <= upper) {
          rows.push({ routineId, date: next, time, status: next < today ? 'overdue' : 'pending',
            skipBehavior: rule.skipBehavior, recorded: false, canUndo: false });
        }
        continue;
      }
      let projected = 0;
      // Only one lesson/watering is outstanding. Forecasts assume it is completed today or on its due date.
      let emitted = 0;
      if (next < lower && next >= today) {
        const steps = Math.ceil((Date.parse(lower) - Date.parse(next)) / 86_400_000 / rule.interval);
        next = shiftDate(next, steps * rule.interval);
        projected += steps;
      }
      while (next <= upper && projected < remaining && emitted < limit) {
        if (next >= lower) rows.push({ routineId, date: next, time, status: next < today ? 'overdue' : 'pending',
          skipBehavior: rule.skipBehavior, recorded: false, canUndo: false });
        if (next >= lower) emitted++;
        next = shiftDate(next < today ? today : next, rule.interval);
        projected++;
        if (next < lower) {
          const steps = Math.ceil((Date.parse(lower) - Date.parse(next)) / 86_400_000 / rule.interval);
          next = shiftDate(next, steps * rule.interval);
          projected += steps;
        }
      }
      continue;
    }

    const finishedOn = rule.totalOccurrences !== null && count >= rule.totalOccurrences
      ? [...completed].sort((a, b) => a.date.localeCompare(b.date))[rule.totalOccurrences - 1]?.date
      : undefined;
    const bound = finishedOn && finishedOn < upper ? finishedOn : upper;
    const dayLimit = options.timedOnly ? limit * 7 : limit;
    const days = scheduledDays(rule, lower, bound, dayLimit + outcomes.length, reverse);
    let projected = 0;
    for (const { date, times } of days) {
      for (const time of times) {
        const outcome = saved.get(occurrenceKey({ routineId, date, time }));
        const consumesTarget = !outcome && (date >= today || rule.skipBehavior === 'overdue');
        if (consumesTarget && projected >= remaining) continue;
        if (consumesTarget) projected++;
        if (options.timedOnly && !time) continue;
        rows.push({
          routineId, date, time,
          skipBehavior: rule.skipBehavior, recorded: Boolean(outcome), canUndo: Boolean(outcome),
          status: outcome ? (outcome.status === 'skipped' ? 'missed' : 'completed')
            : date < today ? (rule.skipBehavior === 'overdue' ? 'overdue' : 'missed') : 'pending',
        });
      }
    }
  }
  rows.sort((a, b) => (reverse ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.time.localeCompare(b.time));
  const dates = new Set<string>();
  return rows.filter(row => {
    if (outstandingOnly && row.status !== 'pending' && row.status !== 'overdue') return false;
    dates.add(row.date);
    return dates.size <= limit;
  });
}

export function ruleForDate(revisions: RoutineRevision[], date: string) {
  return [...revisions].reverse().find(revision => revision.effectiveFrom <= date)?.rule;
}

