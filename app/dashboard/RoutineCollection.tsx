'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Repeat, Undo2 } from 'lucide-react';
import { FilterSelect, ListSearch } from '@/app/components/ListFilters';
import ResponsiveListFilters from '@/app/components/ResponsiveListFilters';
import EditorDialog from '@/app/components/EditorDialog';
import {
  formatRoutineDate, formatRoutineTime, occurrenceDate, occurrenceKey, occurrenceTime, routineOccurrenceOverrideSchema, routineTime24, routineToday, scheduledDays, shiftDate,
  type RoutineAction, type RoutineDetails, type RoutineOccurrence, type RoutineStatus, type RoutineSummary, type RoutineView,
} from '@/lib/routineSchedule';
import RoutineEditor from './RoutineEditor';
import RoutineGuide from './RoutineGuide';
import RoutineCalendarDialog from './RoutineCalendarDialog';
import { useOptimisticResource } from '@/lib/useOptimisticResource';
import { applyRoutineAction, applyRoutineReschedule } from '@/lib/routineState';
import { routineReminderClock } from '@/lib/reminderSchedule';

const views: { id: RoutineView; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'history', label: 'History' },
  { id: 'schedules', label: 'Schedules' },
];

const statusLabels: Record<RoutineStatus, string> = {
  pending: 'Pending', completed: 'Completed', skipped: 'Skipped', missed: 'Missed', overdue: 'Overdue', postponed: 'Postponed',
};

type RoutineList = { routines: RoutineSummary[]; occurrences: RoutineOccurrence[]; nextCursor: string | null };
const defaultFilters = { search: '', status: 'all', sort: 'time', group: 'none' };

async function routineRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? 'Could not load routines. Please try again.');
  }
  return response.json();
}

function writeRoutine(url: string, method: 'POST' | 'PUT' | 'PATCH', body: object) {
  return routineRequest(url, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

export default function RoutineCollection({ userId }: { userId: string }) {
  const [view, setView] = useState<RoutineView>('today');
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages[pages.length - 1];
  const query = new URLSearchParams({ view, ...(view === 'upcoming' || view === 'history' ? { days: '3' } : {}), ...(cursor ? { cursor } : {}) }).toString();
  const { data: result, setData: setResult, mutate, capture } = useOptimisticResource<{ query: string; data: RoutineList | null; error: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(defaultFilters);
  const [reschedule, setReschedule] = useState<{ row: RoutineOccurrence; routine: RoutineSummary } | null>(null);
  const [targetDate, setTargetDate] = useState('');
  const [targetTime, setTargetTime] = useState('09:00');
  const [rescheduleError, setRescheduleError] = useState('');
  const [savingIteration, setSavingIteration] = useState(false);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [editor, setEditor] = useState<{ routine: RoutineSummary | null } | null>(null);
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const pendingAction = useRef<string | null>(null);
  const data = result?.query === query ? result.data : null;
  const loadError = result?.query === query ? result.error : '';
  const statusOptions = [
    { value: 'all', label: 'All statuses' },
    ...(['pending', 'overdue', 'completed', 'missed', 'postponed'] as const)
      .map(value => ({ value, label: statusLabels[value] })),
  ];

  useEffect(() => {
    let disposed = false;
    async function migrate() {
      const key = 'routine-delays-' + userId;
      const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, { at: string }>;
      let moved = 0;
      let failed = 0;
      for (const [id, reminder] of Object.entries(saved)) {
        const [routineId, date, time] = id.split('/');
        if (!routineId || !date || time === undefined || !reminder?.at) { delete saved[id]; continue; }
        try {
          await writeRoutine('/api/routines/' + routineId, 'POST', { date, time, targetAt: reminder.at });
          delete saved[id]; moved++;
        } catch { failed++; }
      }
      localStorage.setItem(key, JSON.stringify(saved));
      if (!disposed && moved) setReload(value => value + 1);
      if (!disposed && failed) setActionError('Some previous routine reschedules could not be restored. Please retry when connected.');
    }
    void migrate().catch(error => { if (!disposed) setActionError((error as Error).message); });
    return () => { disposed = true; };
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching || controller.signal.aborted) return;
      fetching = true;
      const current = capture();
      try {
        const data = await routineRequest<RoutineList>('/api/routines?' + query, { signal: controller.signal, cache: 'no-store' });
        if (!controller.signal.aborted && current()) setResult({ query, data, error: '' });
      } catch (error) {
        if (!controller.signal.aborted && current()) {
          setResult(previous => ({
            query, data: previous?.query === query ? previous.data : null,
            error: (error as Error).message,
          }));
        }
      } finally {
        fetching = false;
      }
    }
    void load();
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void load(); };
    const interval = window.setInterval(refreshWhenVisible, 60_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [query, reload, capture, setResult]);

  function changeView(next: RoutineView) {
    setView(next);
    setPages([]);
    setFilters(previous => ({ ...previous, status: 'all', sort: 'time', group: 'none' }));
    setActionError('');
  }

  function openEditor(routine: RoutineSummary | null = null) {
    setEditorError('');
    setEditor({ routine });
  }

  async function saveRoutine(details: RoutineDetails) {
    if (savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setEditorError('');
    const routine = editor?.routine;
    try {
      if (routine) {
        await writeRoutine('/api/routines/' + routine.id, 'PUT', { ...details, version: routine.version });
      } else {
        await writeRoutine('/api/routines', 'POST', details);
        const today = routineToday(details.rule.timeZone);
        const hasToday = scheduledDays(details.rule, today, today, 1).length > 0;
        const hasUpcoming = scheduledDays(details.rule, shiftDate(today, 1), details.rule.endDate, 1).length > 0;
        changeView(hasToday ? 'today' : hasUpcoming ? 'upcoming' : 'history');
        setFilters(defaultFilters);
      }
      setEditor(null);
    } catch (error) {
      setEditorError((error as Error).message);
    } finally {
      setReload(previous => previous + 1);
      savePending.current = false;
      setSaving(false);
    }
  }

  async function changeStatus(row: RoutineOccurrence, status: RoutineAction['status']) {
    if (pendingAction.current) return;
    const key = occurrenceKey(row);
    pendingAction.current = key;
    setBusy(key);
    setActionError('');
    const edit = mutate(previous => previous?.query === query && previous.data
      ? { ...previous, data: applyRoutineAction(previous.data, row, status) } : previous);
    try {
      await writeRoutine('/api/routines/' + row.routineId, 'PATCH', { date: row.date, time: row.time, status });
      edit.commit();
    } catch (error) {
      edit.rollback();
      setActionError((error as Error).message);
    } finally {
      setReload(previous => previous + 1);
      pendingAction.current = null;
      setBusy(null);
    }
  }

  function openReschedule(row: RoutineOccurrence, routine: RoutineSummary) {
    setTargetDate(occurrenceDate(row, routine.rule.timeZone));
    setTargetTime(row.rescheduledAt ? routineTime24(row.rescheduledAt, routine.rule.timeZone) : row.time || '09:00');
    setRescheduleError('');
    setReschedule({ row, routine });
  }

  async function saveReschedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reschedule) return;
    if (!routineOccurrenceOverrideSchema.safeParse({ date: reschedule.row.date, time: reschedule.row.time, targetDate, targetTime }).success) {
      setRescheduleError('Choose a valid date and time.'); return;
    }
    setSavingIteration(true); setRescheduleError('');
    const saved = reschedule;
    const at = routineReminderClock(saved.routine.rule.timeZone)(targetDate, targetTime).toISOString();
    const edit = mutate(previous => previous?.query === query && previous.data
      ? { ...previous, data: applyRoutineReschedule(previous.data, saved.row, at) } : previous);
    setReschedule(null);
    try {
      await writeRoutine('/api/routines/' + saved.row.routineId, 'POST', {
        date: saved.row.date, time: saved.row.time, targetDate, targetTime,
      });
      edit.commit();
    } catch (error) { edit.rollback(); setReschedule(saved); setRescheduleError((error as Error).message); }
    finally { setReload(previous => previous + 1); setSavingIteration(false); }
  }

  const search = filters.search.trim().toLowerCase();
  const hasFilters = Boolean(search || filters.status !== 'all');
  const routineById = new Map(data?.routines.map(routine => [routine.id, routine]));
  const displayDate = (row: RoutineOccurrence) => {
    const routine = routineById.get(row.routineId);
    return routine ? occurrenceDate(row, routine.rule.timeZone) : row.date;
  };
  const displayTime = (row: RoutineOccurrence) => {
    const routine = routineById.get(row.routineId);
    return routine && row.rescheduledAt ? new Intl.DateTimeFormat('en-GB', { timeZone: routine.rule.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(row.rescheduledAt)) : row.time;
  };
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const matches = (routine: RoutineSummary) => routine.name.toLowerCase().includes(search) || routine.notes?.toLowerCase().includes(search);
  const visibleSchedules = (data?.routines.filter(matches) ?? []).sort((a, b) => filters.sort === 'name' ? a.name.localeCompare(b.name)
    : (a.nextDate ?? '9999').localeCompare(b.nextDate ?? '9999') || a.name.localeCompare(b.name));
  const visibleRows = data?.occurrences.filter(row => {
    const routine = routineById.get(row.routineId);
    return routine && matches(routine) && (filters.status === 'all' || filters.status === row.status);
  }) ?? [];
  const sortedRows = [...visibleRows].sort((a, b) => {
    const left = routineById.get(a.routineId)!;
    const right = routineById.get(b.routineId)!;
    const order = filters.sort === 'name' ? left.name.localeCompare(right.name)
      : filters.sort === 'status' ? a.status.localeCompare(b.status) : displayTime(a).localeCompare(displayTime(b));
    return order || left.name.localeCompare(right.name) || displayTime(a).localeCompare(displayTime(b));
  });
  const dateGroups = new Map<string, RoutineOccurrence[]>();
  for (const row of sortedRows) {
    const date = displayDate(row);
    const group = dateGroups.get(date);
    if (group) group.push(row);
    else dateGroups.set(date, [row]);
  }
  const datedRows = Array.from(dateGroups.entries()).sort(([a], [b]) => view === 'history' ? b.localeCompare(a) : a.localeCompare(b));

  function scheduleList(routines: RoutineSummary[]) {
    return <ul aria-label="Routine schedules" className="divide-y divide-border rounded-md border border-border bg-card">
      {routines.map(routine => (
        <li key={routine.id} className="flex items-start justify-between gap-3 p-3 sm:p-4">
          <div className="min-w-0 space-y-1 text-sm [overflow-wrap:anywhere]">
            <h2 className="font-medium">{routine.name}</h2>
            {routine.notes && <p className="text-muted-foreground">{routine.notes}</p>}
            <p className="font-mono text-xs text-muted-foreground">
              {routine.nextDate ? 'Next scheduled · ' + formatRoutineDate(routine.nextDate) : 'Schedule ended'}
            </p>
            <p className="text-xs text-muted-foreground">{routine.rule.timeZone}</p>
            <p className="text-xs text-muted-foreground">
              {routine.rule.frequency === 'monthly' ? 'Monthly' : routine.rule.frequency === 'weekly' ? 'Weekly' : `Every ${routine.rule.interval} day${routine.rule.interval === 1 ? '' : 's'}`}
              {' · '}{routine.rule.skipBehavior === 'postpone' ? 'Flexible dates' : routine.rule.skipBehavior === 'overdue' ? 'Keeps overdue' : 'Missed when skipped'}
            </p>
            {routine.rule.totalOccurrences !== null && <p className="font-mono text-xs text-muted-foreground">{routine.completedCount} / {routine.rule.totalOccurrences} completed</p>}
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <RoutineCalendarDialog routine={routine} />
            <button type="button" className="button-secondary" aria-label={'Edit ' + routine.name} onClick={() => openEditor(routine)}>
              <Pencil aria-hidden="true" className="size-3.5" /> Edit
            </button>
          </div>
        </li>
      ))}
    </ul>;
  }

  function occurrenceList(rows: RoutineOccurrence[]) {
    return <ul className="divide-y divide-border rounded-md border border-border bg-card">
      {rows.map(row => {
        const routine = routineById.get(row.routineId)!;
        const key = occurrenceKey(row);
        const logged = row.recorded;
        const label = routine.name + ', ' + occurrenceTime(row, routine.rule.timeZone) + ', ' + formatRoutineDate(displayDate(row));
        return (
          <li key={key} aria-busy={busy === key} className="relative flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:flex-nowrap sm:px-4">
            <button type="button" className="absolute inset-0 z-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              aria-label={'Open iteration ' + label} onClick={() => openReschedule(row, routine)} />
            <div className="pointer-events-none relative z-10 min-w-0 basis-full space-y-1 sm:basis-auto sm:flex-1">
              <h3 className="text-sm font-medium [overflow-wrap:anywhere]">{routine.name}</h3>
              {routine.notes && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{routine.notes}</p>}
              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                {occurrenceTime(row, routine.rule.timeZone)}{row.rescheduledAt && row.status !== 'completed' && ' · rescheduled'}
                {row.status !== 'pending' && <span className={row.status === 'missed' || row.status === 'overdue' ? 'text-destructive' : undefined}> · {statusLabels[row.status]}</span>}
              </p>
              {routine.rule.timeZone !== localZone && (
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{routine.rule.timeZone}</p>
              )}
            </div>
            <div className="pointer-events-auto relative z-10 ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
              {logged ? (
                <button type="button" className="button-secondary" disabled={busy !== null || !row.canUndo} aria-label={'Undo ' + label}
                  title={!row.canUndo ? 'Undo later occurrences first' : undefined}
                  onClick={() => void changeStatus(row, 'pending')}>
                  Undo
                </button>
              ) : (
                <>
                  {view !== 'upcoming' && row.skipBehavior !== 'overdue' && <button type="button" className="button-secondary" disabled={busy !== null}
                    aria-label={(row.skipBehavior === 'postpone' ? 'Postpone ' : 'Mark missed ') + label}
                    onClick={() => void changeStatus(row, 'skipped')}>{row.skipBehavior === 'postpone' ? 'Postpone to tomorrow' : 'Mark missed'}</button>}
                  {view !== 'upcoming' && (
                    <button type="button" className="button-secondary" disabled={busy !== null} aria-label={'Complete ' + label}
                      onClick={() => void changeStatus(row, 'completed')}>
                      <Check aria-hidden="true" className="size-3.5" /> Complete
                    </button>
                  )}
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>;
  }

  return (
    <div className="grid gap-3 lg:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden size-10 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground sm:grid">
            <Repeat aria-hidden="true" className="size-[18px]" />
          </span>
          <h1 tabIndex={-1} data-message-focus-fallback className="text-xl font-semibold tracking-tight">Routine</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RoutineGuide />
          <button type="button" className="button-primary min-h-10" onClick={() => openEditor()}>
            <Plus aria-hidden="true" className="size-4" /> Add routine
          </button>
        </div>
      </div>

      <nav aria-label="Routine views" className="flex gap-0.5 overflow-x-auto border-b border-border">
        {views.map(({ id, label }) => (
          <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => changeView(id)}
            className={'min-h-10 shrink-0 border-b-2 px-2 text-sm transition-colors sm:px-3 ' + (view === id
              ? 'border-accent font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {label}
          </button>
        ))}
      </nav>

      <ResponsiveListFilters title="Search & filters" value={filters} activeFilters={Number(Boolean(search)) + Number(filters.status !== 'all') + Number(filters.sort !== 'time') + Number(filters.group !== 'none')} onChange={setFilters}>
        {(current, change) => (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
            <ListSearch label="Search routines" value={current.search} onChange={search => change({ ...current, search })} />
            {view !== 'schedules' && (
              <FilterSelect label="Occurrence status" value={current.status}
                onChange={status => change({ ...current, status })} options={statusOptions} />
            )}
            <FilterSelect label="Sort by" value={current.sort} onChange={sort => change({ ...current, sort })}
              options={view === 'schedules' ? [{ value: 'time', label: 'Next scheduled' }, { value: 'name', label: 'Name' }]
                : [{ value: 'time', label: 'Time' }, { value: 'name', label: 'Routine' }, { value: 'status', label: 'Status' }]} />
            <FilterSelect label="Group by" value={current.group} onChange={group => change({ ...current, group })}
              options={view === 'schedules' ? [{ value: 'none', label: 'None' }, { value: 'frequency', label: 'Frequency' }]
                : [{ value: 'none', label: 'None' }, { value: 'routine', label: 'Routine' }, { value: 'status', label: 'Status' }]} />
          </div>
        )}
      </ResponsiveListFilters>

      {(loadError || actionError) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-destructive/40 bg-card p-2 text-sm text-destructive">
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{actionError || loadError}</span>
          <button type="button" className="button-secondary" onClick={() => { setActionError(''); setReload(previous => previous + 1); }}>Refresh</button>
        </div>
      )}

      {!data && !loadError && (
        <div role="status" className="grid gap-3 rounded-md border border-border bg-card p-4">
          <span className="sr-only">Loading routines</span>
          <span aria-hidden="true" className="h-4 w-36 rounded bg-muted motion-safe:animate-pulse" />
          <span aria-hidden="true" className="h-3 w-52 max-w-full rounded bg-muted motion-safe:animate-pulse" />
        </div>
      )}

      {data && (view === 'schedules' ? visibleSchedules.length === 0 : visibleRows.length === 0) && (
        <div className="rounded-md border border-dashed border-border bg-card p-4 sm:p-6">
          <h2 className="text-sm font-semibold">
            {hasFilters ? 'No matching routines on this page' : !data.routines.length ? 'No routines yet'
              : view === 'history' ? 'No routine history yet' : view === 'upcoming' ? 'No upcoming routines' : 'No routines scheduled today'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasFilters ? 'Try another search or clear the filters.' : !data.routines.length
              ? 'Add a routine to see each scheduled occurrence here.' : 'Open Schedules to view and edit your repeat rules.'}
          </p>
          {hasFilters && <button className="button-secondary mt-3" type="button" onClick={() => setFilters(defaultFilters)}>Clear filters</button>}
        </div>
      )}

      {view === 'schedules' && visibleSchedules.length > 0 && (
        filters.group === 'none' ? scheduleList(visibleSchedules)
          : <div className="grid gap-3">
              {[...new Set(visibleSchedules.map(routine => routine.rule.frequency))].map(group => {
                const key = `schedule/${group}`;
                const label = group.replace(/^./, letter => letter.toUpperCase());
                return <section key={key}>
                  <button type="button" aria-expanded={!collapsedGroups[key]} aria-label={`${label} routines`}
                    onClick={() => setCollapsedGroups(previous => ({ ...previous, [key]: !previous[key] }))}
                    className="mb-1.5 flex min-h-9 items-center gap-1.5 text-xs text-muted-foreground">
                    <ChevronDown aria-hidden="true" className={'size-3.5 transition-transform duration-150 ' + (collapsedGroups[key] ? '-rotate-90' : '')} />
                    {label}
                  </button>
                  {!collapsedGroups[key] && scheduleList(visibleSchedules.filter(routine => routine.rule.frequency === group))}
                </section>;
              })}
            </div>
      )}

      <div className="grid gap-3">
        {datedRows.map(([date, rows]) => (
          <section key={date} aria-label={formatRoutineDate(date)}>
            {view === 'upcoming' || view === 'history' ? (
              <button type="button" aria-expanded={!collapsedDates[date]} aria-label={`Activities for ${formatRoutineDate(date)}`}
                onClick={() => setCollapsedDates(previous => ({ ...previous, [date]: !previous[date] }))}
                className="mb-1.5 flex min-h-9 items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
                <ChevronDown aria-hidden="true" className={'size-3.5 transition-transform duration-150 ' + (collapsedDates[date] ? '-rotate-90' : '')} />
                <time dateTime={date}>{formatRoutineDate(date)}</time>
              </button>
            ) : <h2 className="mb-1.5 font-mono text-xs text-muted-foreground tabular-nums"><time dateTime={date}>{formatRoutineDate(date)}</time></h2>}
            {!collapsedDates[date] && (filters.group === 'none' ? occurrenceList(rows)
              : <div className="grid gap-2 pl-3">
                  {[...new Set(rows.map(row => filters.group === 'routine' ? row.routineId : row.status))].map(group => {
                    const key = `${date}/${filters.group}/${group}`;
                    const label = filters.group === 'routine' ? routineById.get(group)?.name ?? group : statusLabels[group as RoutineStatus];
                    return <div key={key}>
                      <button type="button" aria-expanded={!collapsedGroups[key]} aria-label={`Activities for ${label} on ${formatRoutineDate(date)}`}
                        onClick={() => setCollapsedGroups(previous => ({ ...previous, [key]: !previous[key] }))}
                        className="mb-1.5 flex min-h-9 items-center gap-1.5 text-xs text-muted-foreground">
                        <ChevronDown aria-hidden="true" className={'size-3.5 transition-transform duration-150 ' + (collapsedGroups[key] ? '-rotate-90' : '')} />
                        {label}
                      </button>
                      {!collapsedGroups[key] && occurrenceList(rows.filter(row => (filters.group === 'routine' ? row.routineId : row.status) === group))}
                    </div>;
                  })}
                </div>)}
          </section>
        ))}
      </div>

      {(pages.length > 0 || data?.nextCursor) && (
        <div className="flex justify-between gap-2">
          <button type="button" disabled={!pages.length} className="button-secondary"
            onClick={() => setPages(previous => previous.slice(0, -1))}><ChevronLeft aria-hidden="true" className="size-4" /> Previous page</button>
          <button type="button" disabled={!data?.nextCursor} className="button-secondary"
            onClick={() => { if (data?.nextCursor) setPages(previous => [...previous, data.nextCursor!]); }}>
            Next page <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {editor && (
        <RoutineEditor routine={editor.routine} saving={saving} error={editorError} onSave={saveRoutine} onClose={() => setEditor(null)} />
      )}
      {reschedule && <EditorDialog open title="Routine iteration" error={rescheduleError} saving={savingIteration} submitLabel="Save date and time"
        onClose={() => setReschedule(null)} onSubmit={saveReschedule}>
        <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium">{reschedule.routine.name}</p>
          <button type="button" className="button-secondary" onClick={() => { const routine = reschedule.routine; setReschedule(null); openEditor(routine); }}>
            <Pencil aria-hidden="true" className="size-3.5" /> Edit routine
          </button></div>
        {reschedule.routine.notes && <p className="text-sm text-muted-foreground">{reschedule.routine.notes}</p>}
        <p className="text-sm text-muted-foreground">Status: {statusLabels[reschedule.row.status]}</p>
        <p className="font-mono text-xs text-muted-foreground">Scheduled: {formatRoutineDate(reschedule.row.date)} · {formatRoutineTime(reschedule.row.time)}</p>
        {reschedule.row.rescheduledAt && <p className="font-mono text-xs text-muted-foreground">Now: {formatRoutineDate(occurrenceDate(reschedule.row, reschedule.routine.rule.timeZone))} · {occurrenceTime(reschedule.row, reschedule.routine.rule.timeZone)}</p>}
        <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 space-y-2">
          <label htmlFor="routine-iteration-date" className="field-label">Date</label>
          <input id="routine-iteration-date" data-initial-focus required type="date" className="field-control" value={targetDate}
            onChange={event => setTargetDate(event.target.value)} />
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="routine-iteration-time" className="field-label">Time</label>
          <input id="routine-iteration-time" required type="time" className="field-control" value={targetTime}
            onChange={event => setTargetTime(event.target.value)} />
        </div>
        </div>
        <p className="text-xs text-muted-foreground">Time zone: {reschedule.routine.rule.timeZone}. A missed iteration moved into the future becomes pending; a completed one stays completed.</p>
      </EditorDialog>}
    </div>
  );
}
