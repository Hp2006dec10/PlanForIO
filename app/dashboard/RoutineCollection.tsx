'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Pencil, Plus, Repeat, Undo2 } from 'lucide-react';
import { FilterSelect, ListSearch } from '@/app/components/ListFilters';
import ResponsiveListFilters from '@/app/components/ResponsiveListFilters';
import {
  formatRoutineDate, formatRoutineTime, occurrenceKey, routineToday, scheduledDays, shiftDate,
  type RoutineAction, type RoutineDetails, type RoutineOccurrence, type RoutineStatus, type RoutineSummary, type RoutineView,
} from '@/lib/routineSchedule';
import RoutineEditor from './RoutineEditor';
import RoutineGuide from './RoutineGuide';
import RoutineCalendarDialog from './RoutineCalendarDialog';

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
const defaultFilters = { search: '', status: 'all' };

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

export default function RoutineCollection() {
  const [view, setView] = useState<RoutineView>('today');
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages[pages.length - 1];
  const query = new URLSearchParams({ view, ...(cursor ? { cursor } : {}) }).toString();
  const [result, setResult] = useState<{ query: string; data: RoutineList | null; error: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(defaultFilters);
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
    ...(view === 'history' ? ['missed', 'overdue', 'completed', 'postponed'] as const
      : view === 'today' ? ['pending', 'overdue', 'completed', 'missed', 'postponed'] as const : ['pending'] as const)
      .map(value => ({ value, label: statusLabels[value] })),
  ];

  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching || controller.signal.aborted) return;
      fetching = true;
      try {
        const data = await routineRequest<RoutineList>('/api/routines?' + query, { signal: controller.signal, cache: 'no-store' });
        if (!controller.signal.aborted) setResult({ query, data, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) {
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
  }, [query, reload]);

  function changeView(next: RoutineView) {
    setView(next);
    setPages([]);
    setFilters(previous => ({ ...previous, status: 'all' }));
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
    try {
      await writeRoutine('/api/routines/' + row.routineId, 'PATCH', { date: row.date, time: row.time, status });
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setReload(previous => previous + 1);
      pendingAction.current = null;
      setBusy(null);
    }
  }

  const search = filters.search.trim().toLowerCase();
  const hasFilters = Boolean(search || filters.status !== 'all');
  const routineById = new Map(data?.routines.map(routine => [routine.id, routine]));
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const matches = (routine: RoutineSummary) => routine.name.toLowerCase().includes(search) || routine.notes?.toLowerCase().includes(search);
  const visibleSchedules = data?.routines.filter(matches) ?? [];
  const visibleRows = data?.occurrences.filter(row => {
    const routine = routineById.get(row.routineId);
    return routine && matches(routine) && (filters.status === 'all' || filters.status === row.status);
  }) ?? [];
  const dateGroups = new Map<string, RoutineOccurrence[]>();
  for (const row of visibleRows) {
    const group = dateGroups.get(row.date);
    if (group) group.push(row);
    else dateGroups.set(row.date, [row]);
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

      <ResponsiveListFilters title="Search & filters" value={filters} activeFilters={Number(Boolean(search)) + Number(filters.status !== 'all')} onChange={setFilters}>
        {(current, change) => (
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
            <ListSearch label="Search routines" value={current.search} onChange={search => change({ ...current, search })} />
            {view !== 'schedules' && (
              <FilterSelect label="Occurrence status" value={current.status}
                onChange={status => change({ ...current, status })} options={statusOptions} />
            )}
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
        <ul aria-label="Routine schedules" className="divide-y divide-border rounded-md border border-border bg-card">
          {visibleSchedules.map(routine => (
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
        </ul>
      )}

      <div className="grid gap-3">
        {Array.from(dateGroups.entries()).map(([date, rows]) => (
          <section key={date} aria-label={formatRoutineDate(date)}>
            <h2 className="mb-1.5 font-mono text-xs text-muted-foreground tabular-nums">
              <time dateTime={date}>{formatRoutineDate(date)}</time>
            </h2>
            <ul className="divide-y divide-border rounded-md border border-border bg-card">
              {rows.map(row => {
                const routine = routineById.get(row.routineId)!;
                const key = occurrenceKey(row);
                const logged = row.recorded;
                const label = routine.name + ', ' + formatRoutineTime(row.time) + ', ' + formatRoutineDate(row.date);
                return (
                  <li key={key} aria-busy={busy === key} className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:flex-nowrap sm:px-4">
                    <div className="min-w-0 basis-full space-y-1 sm:basis-auto sm:flex-1">
                      <h3 className="text-sm font-medium [overflow-wrap:anywhere]">{routine.name}</h3>
                      {routine.notes && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{routine.notes}</p>}
                      <p className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatRoutineTime(row.time)}
                        {row.status !== 'pending' && <span className={row.status === 'missed' || row.status === 'overdue' ? 'text-destructive' : undefined}> · {statusLabels[row.status]}</span>}
                      </p>
                      {routine.rule.timeZone !== localZone && (
                        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{routine.rule.timeZone}</p>
                      )}
                    </div>
                    <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
                      {logged ? (
                        <button type="button" className="button-secondary" disabled={busy !== null || !row.canUndo} aria-label={'Undo ' + label}
                          title={!row.canUndo ? 'Undo later occurrences first' : undefined}
                          onClick={() => void changeStatus(row, 'pending')}>
                          <Undo2 aria-hidden="true" className="size-3.5" /> Undo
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
            </ul>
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
    </div>
  );
}
