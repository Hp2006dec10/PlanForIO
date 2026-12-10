'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Check, ChevronLeft, ChevronRight, CircleDashed, Minus, X } from 'lucide-react';
import { calendarMonth, calendarStats, type RoutineCalendarData } from '@/lib/routineCalendar';
import { routineOccurrences } from '@/lib/routineOccurrences';
import { firstRoutineDate, formatRoutineDate, occurrenceDate, occurrenceKey, occurrenceTime, routineToday, weekdays,
  type RoutineOccurrence, type RoutineRule, type RoutineStatus } from '@/lib/routineSchedule';

const labels: Record<RoutineStatus | 'mixed' | 'rest' | 'due', string> = {
  completed: 'Completed', missed: 'Missed', skipped: 'Missed', overdue: 'Overdue', postponed: 'Postponed',
  pending: 'Scheduled', mixed: 'Mixed results', rest: 'Not scheduled', due: 'Pending today',
};
const shortLabels = { completed: 'Done', missed: 'Missed', skipped: 'Missed', overdue: 'Late', postponed: 'Moved', pending: 'Plan', mixed: 'Mixed', rest: 'Rest', due: 'Due' };
const monthFormat = new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'long', year: 'numeric' });

function dayStatus(rows: RoutineOccurrence[], date: string, today: string): keyof typeof labels {
  const statuses = new Set(rows.map(row => row.status));
  const status = statuses.size > 1 ? 'mixed' : rows[0]?.status ?? 'rest';
  return status === 'pending' && date === today ? 'due' : status;
}

function statusTone(status: keyof typeof labels) {
  return status === 'completed' ? 'text-foreground dark:text-[hsl(var(--success))]'
    : status === 'missed' || status === 'skipped' ? 'text-destructive'
      : status === 'due' || status === 'overdue' || status === 'mixed' ? 'text-foreground dark:text-warning'
        : 'text-muted-foreground';
}

function statusSurface(status: keyof typeof labels) {
  return status === 'completed' ? 'border-[hsl(var(--success)/0.4)] bg-[hsl(var(--success)/0.1)]'
    : status === 'missed' || status === 'skipped' ? 'border-destructive/40 bg-destructive/10'
      : status === 'due' || status === 'overdue' || status === 'mixed' ? 'border-warning/50 bg-warning/10'
        : status === 'rest' ? 'border-transparent' : 'border-border bg-muted/40';
}

function StatusIcon({ status }: { status: ReturnType<typeof dayStatus> }) {
  const Icon = status === 'completed' ? Check : status === 'missed' || status === 'skipped' ? X
    : status === 'overdue' || status === 'due' ? AlertCircle : status === 'postponed' ? ArrowRight : status === 'rest' ? Minus : CircleDashed;
  return <Icon aria-hidden="true" className="size-3.5" />;
}

export default function RoutineCalendar({ routineId, rule, timeZone }: {
  routineId?: string;
  rule?: RoutineRule;
  timeZone: string;
}) {
  const today = routineToday(timeZone);
  const [month, setMonth] = useState(() => (rule && rule.startDate > today ? rule.startDate : today).slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const draft = rule ? JSON.stringify(rule) : undefined;
  const requestKey = JSON.stringify([routineId, month, draft]);
  const [result, setResult] = useState<{ key: string; data?: RoutineCalendarData; error?: string } | null>(null);
  const bounds = calendarMonth(month);
  const cells = [...bounds.cells, ...Array<null>(42 - bounds.cells.length).fill(null)];

  useEffect(() => {
    if (!routineId) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/routines/${routineId}/preview`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', signal: controller.signal,
          body: JSON.stringify({ month, ...(draft ? { rule: JSON.parse(draft) } : {}) }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? 'Could not load the calendar.');
        if (!controller.signal.aborted) setResult({ key: requestKey, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key: requestKey, error: (error as Error).message });
      }
    }
    void load();
    return () => controller.abort();
  }, [routineId, month, draft, requestKey, retry]);

  const data = routineId ? result?.key === requestKey ? result.data : undefined : {
    today,
    occurrences: rule ? routineOccurrences('preview', [{ effectiveFrom: firstRoutineDate, rule }], [],
      bounds.start, bounds.end, rule.startDate, 31) : [],
  };
  const error = result?.key === requestKey ? result.error : undefined;
  const rows = data?.occurrences ?? [];
  const calendarToday = data?.today ?? today;
  const stats = calendarStats(rows, data?.today ?? today, timeZone);
  const dateOf = (row: RoutineOccurrence) => occurrenceDate(row, timeZone);
  const selectedDate = selected?.startsWith(month) ? selected : today.startsWith(month) ? today : rows[0] ? dateOf(rows[0]) : bounds.start;
  const selectedRows = rows.filter(row => dateOf(row) === selectedDate);
  const monthsLabel = monthFormat.format(new Date(bounds.start));

  return (
    <section aria-label="Routine calendar" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 aria-live="polite" className="text-sm font-medium">{monthsLabel}</h3>
        <div className="flex items-center gap-1">
          <button type="button" className="icon-button" aria-label="Previous month" disabled={!bounds.previous}
            onClick={() => { if (bounds.previous) setMonth(bounds.previous); }}><ChevronLeft aria-hidden="true" className="size-4" /></button>
          <button type="button" className="icon-button" aria-label="Next month" disabled={!bounds.next}
            onClick={() => { if (bounds.next) setMonth(bounds.next); }}><ChevronRight aria-hidden="true" className="size-4" /></button>
        </div>
      </div>
      {error ? (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{error}</p><button type="button" className="button-secondary" onClick={() => setRetry(value => value + 1)}>Retry calendar</button>
        </div>
      ) : !data ? (
        <div role="status" aria-label="Loading calendar" className="space-y-3">
          <span className="sr-only">Loading calendar</span>
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 p-1">
            {weekdays.map(day => <span key={day} className="pb-1 text-center font-mono text-xs text-muted-foreground">{day}</span>)}
            {cells.map((_, index) => <span key={index} className="h-16 rounded bg-muted motion-safe:animate-pulse" />)}
          </div>
          <div aria-hidden="true" className="flex flex-wrap gap-2">
            {Array.from({ length: 3 }, (_, index) => <span key={index} className="h-4 w-20 rounded bg-muted motion-safe:animate-pulse" />)}
          </div>
          <div aria-hidden="true" className="space-y-2 border-t border-border pt-3">
            <span className="block h-4 w-36 rounded bg-muted motion-safe:animate-pulse" />
            <span className="block h-5 w-28 rounded bg-muted motion-safe:animate-pulse" />
          </div>
          <div aria-hidden="true" className="space-y-3 border-t border-border pt-3">
            <span className="block h-4 w-24 rounded bg-muted motion-safe:animate-pulse" />
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }, (_, index) => <div key={index} className="space-y-2">
                <span className="block h-3 w-20 rounded bg-muted motion-safe:animate-pulse" />
                <span className="block h-4 w-10 rounded bg-muted motion-safe:animate-pulse" />
              </div>)}
            </div>
            <span className="block h-10 w-full rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
      ) : (
        <>
          <table aria-label={`${monthsLabel} routine activity`} className="w-full table-fixed border-separate border-spacing-1">
            <thead><tr>{weekdays.map(day => <th key={day} scope="col" className="pb-1 font-mono text-xs font-normal text-muted-foreground">{day}</th>)}</tr></thead>
            <tbody>{Array.from({ length: 6 }, (_, week) => (
              <tr key={week} className="h-16">{cells.slice(week * 7, week * 7 + 7).map((date, index) => {
                if (!date) return <td key={index} />;
                const occurrences = rows.filter(row => dateOf(row) === date);
                const status = dayStatus(occurrences, date, calendarToday);
                const completed = occurrences.filter(row => row.status === 'completed').length;
                const description = occurrences.length ? occurrences.map(row => `${occurrenceTime(row, timeZone)}: ${labels[dayStatus([row], date, calendarToday)]}`).join(', ') : 'Not scheduled';
                return <td key={date} className="p-0">
                  <button type="button" aria-label={`${formatRoutineDate(date)}: ${description}`} aria-pressed={date === selectedDate}
                    aria-current={date === today ? 'date' : undefined} title={description} onClick={() => setSelected(date)}
                    className={`flex h-16 w-full flex-col items-center justify-center gap-0.5 rounded border font-mono text-xs tabular-nums transition-colors ${statusSurface(status)} ${statusTone(status)} ${date === selectedDate ? 'ring-2 ring-accent ring-offset-1 ring-offset-card' : 'hover:bg-muted'}`}>
                    <span className={date === today ? 'font-bold underline underline-offset-2' : ''}>{Number(date.slice(-2))}</span>
                    {occurrences.length > 1 ? <span className="text-[10px]">{completed}/{occurrences.length}</span> : <StatusIcon status={status} />}
                    {occurrences.length > 0 && date <= calendarToday && <span className="text-[9px] leading-3">{shortLabels[status]}</span>}
                  </button>
                </td>;
              })}</tr>
            ))}</tbody>
          </table>
          <div aria-label="Calendar legend" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {(['completed', 'missed', 'due', 'pending', 'rest'] as const).map(status => <span key={status} className={`flex items-center gap-1 ${statusTone(status)}`}>
              <StatusIcon status={status} /> {labels[status]}
            </span>)}
            {(['overdue', 'postponed', 'mixed'] as const).filter(status => status === 'mixed'
              ? bounds.cells.some(date => date && dayStatus(rows.filter(row => dateOf(row) === date), date, calendarToday) === 'mixed')
              : rows.some(row => row.status === status)).map(status => <span key={status} className={`flex items-center gap-1 ${statusTone(status)}`}><StatusIcon status={status} /> {labels[status]}</span>)}
          </div>
          <div aria-live="polite" className="space-y-1 border-t border-border pt-3 text-xs">
            <h4 className="font-medium">{formatRoutineDate(selectedDate)}</h4>
            {selectedRows.length ? <ul className="space-y-1 text-muted-foreground">{selectedRows.map(row => <li key={occurrenceKey(row)} className="flex flex-wrap items-center gap-2">
              <span>{occurrenceTime(row, timeZone)}</span>
              <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${statusSurface(dayStatus([row], selectedDate, calendarToday))} ${statusTone(dayStatus([row], selectedDate, calendarToday))}`}>
                <StatusIcon status={dayStatus([row], selectedDate, calendarToday)} /> {labels[dayStatus([row], selectedDate, calendarToday)]}
              </span>
            </li>)}</ul> : <p className="text-muted-foreground">Not scheduled. This day does not count as missed.</p>}
          </div>
          <div className="space-y-2 border-t border-border pt-3">
            <h4 className="text-sm font-medium">This month</h4>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              {[['Completed', stats.completed], ['Missed', stats.missed], ['Upcoming', stats.upcoming],
                ['Completion rate', stats.completionRate === null ? '—' : stats.completionRate + '%']].map(([label, value]) => (
                <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 font-mono text-sm font-medium tabular-nums">{value}</dd></div>
              ))}
            </dl>
            {(stats.due > 0 || stats.overdue > 0 || stats.postponed > 0) && <p className="text-xs text-muted-foreground">{stats.due} due · {stats.overdue} overdue · {stats.postponed} postponed</p>}
            <p className="text-xs leading-relaxed text-muted-foreground">{routineId
              ? 'Counts are occurrences in this month. Completion rate = completed ÷ (completed + missed + overdue). Today’s pending sessions and future dates are excluded.'
              : 'Preview only. Save the routine to start tracking completions and misses.'}</p>
            {!rows.length && <p className="text-xs text-muted-foreground">No occurrences scheduled this month.</p>}
          </div>
        </>
      )}
    </section>
  );
}
