import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleHelp, Plus, SlidersHorizontal, Undo2 } from 'lucide-react-native';
import { formatRoutineDate, formatRoutineTime, occurrenceKey, type RoutineDetails, type RoutineOccurrence, type RoutineSummary, type RoutineView } from '../../lib/routineSchedule';
import { api } from './api';
import { Button, Empty, ErrorMessage, Field, Panel, Select, Sheet, Skeleton, Txt, options, s, useTheme } from './ui';
import RoutineEditor from './RoutineEditor';
import RoutineCalendar from './RoutineCalendar';
import { SelectableRow, useSelection } from './Selection';

interface RoutineData { routines: RoutineSummary[]; occurrences: RoutineOccurrence[]; nextCursor: string | null }
const initialFilters = { search: '', status: 'all' };
export default function Routines() {
  const { colors } = useTheme();
  const [view, setView] = useState<RoutineView>('today');
  const [pages, setPages] = useState<string[]>([]);
  const [data, setData] = useState<RoutineData | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState<typeof filters | null>(null);
  const [editor, setEditor] = useState<{ routine: RoutineSummary | null } | null>(null);
  const [calendar, setCalendar] = useState<RoutineSummary | null>(null);
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const selection = useSelection(async ids => {
    if (editor?.routine && ids.includes(editor.routine.id)) setEditor(null);
    setData(null); setReload(v => v + 1);
  }, 'Deleting a routine removes its entire schedule and completion history.');
  const selectionItem = (routine: RoutineSummary) => ({ id: routine.id, name: routine.name, endpoint: '/api/routines/' + routine.id });
  const cursor = pages.at(-1);
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      try {
        const next = await api<RoutineData>(`/api/routines?view=${view}${cursor ? '&cursor=' + cursor : ''}`, 'GET', undefined, controller.signal);
        if (!controller.signal.aborted) { setData(next); setError(''); }
      } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
      finally { fetching = false; }
    }
    // A different view or page must not display the previous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null); setError(''); void load();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 60_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => { controller.abort(); clearInterval(timer); listener.remove(); };
  }, [view, cursor, reload]);
  async function save(details: RoutineDetails) {
    const routine = editor?.routine;
    await api('/api/routines' + (routine ? '/' + routine.id : ''), routine ? 'PUT' : 'POST', { ...details, ...(routine ? { version: routine.version } : {}) });
    setEditor(null); setReload(v => v + 1);
  }
  async function changeStatus(row: RoutineOccurrence, status: 'completed' | 'skipped' | 'pending') {
    if (actionPending.current) return;
    actionPending.current = true; setBusy(true); setError('');
    try { await api('/api/routines/' + row.routineId, 'PATCH', { date: row.date, time: row.time, status }); setReload(v => v + 1); }
    catch (e) { setError((e as Error).message); }
    finally { actionPending.current = false; setBusy(false); }
  }
  const matches = (routine: RoutineSummary) => `${routine.name} ${routine.notes ?? ''}`.toLowerCase().includes(filters.search.trim().toLowerCase());
  const summaries = data?.routines.filter(matches) ?? [];
  const byId = new Map(data?.routines.map(routine => [routine.id, routine]));
  const rows = data?.occurrences.filter(row => {
    const routine = byId.get(row.routineId);
    return routine && matches(routine) && (filters.status === 'all' || row.status === filters.status);
  }) ?? [];
  const groups = [...new Set(rows.map(row => row.date))];
  return <View style={s.flex}><ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
    <View style={s.between}><Txt size={20} bold style={s.title}>Routine</Txt><View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}><Button icon={CircleHelp} onPress={() => setGuide(true)}>How routines work</Button><Button primary icon={Plus} onPress={() => setEditor({ routine: null })}>Add routine</Button></View></View>
    <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border }}>
      {(['today', 'upcoming', 'history', 'schedules'] as const).map(id => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: view === id }} onPress={() => { selection.clear(); setView(id); setPages([]); setFilters(initialFilters); }}
        style={{ paddingHorizontal: 10, paddingVertical: 12, borderBottomWidth: 2, borderColor: view === id ? colors.accent : 'transparent' }}><Txt size={14} muted={view !== id}>{id.replace(/^./, c => c.toUpperCase())}</Txt></Pressable>)}
    </View>
    <View style={{ alignSelf: 'flex-start' }}><Button icon={SlidersHorizontal} onPress={() => setDraft(filters)}>Search & filters</Button></View>
    <ErrorMessage message={error} retry={() => setReload(v => v + 1)} />
    {!data && !error && <Skeleton />}
    {data && (view === 'schedules' ? summaries.length === 0 : rows.length === 0) && <Empty title={!data.routines.length ? 'No routines yet' : view === 'today' ? 'No routines scheduled today' : view === 'history' ? 'No routine history yet' : 'No matching routines on this page'} description={!data.routines.length ? 'Add a routine to see each scheduled occurrence here.' : 'Open Schedules to view and edit your repeat rules.'} />}
    {view === 'schedules' && summaries.length > 0 && <Panel>{summaries.map((routine, i) => <SelectableRow key={routine.id} item={selectionItem(routine)} selection={selection} onEdit={() => setEditor({ routine })}
      actions={<View style={s.row}><Button icon={CalendarDays} onPress={() => setCalendar(routine)}>Calendar</Button></View>}><View style={{ padding: 12, gap: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
      <Txt bold>{routine.name}</Txt>{routine.notes && <Txt muted>{routine.notes}</Txt>}
      <Txt mono size={12} muted>{routine.nextDate ? 'Next scheduled · ' + formatRoutineDate(routine.nextDate) : 'Schedule ended'}</Txt>
      <Txt size={12} muted>{routine.rule.timeZone} · Every {routine.rule.interval} {routine.rule.frequency === 'daily' ? 'day(s)' : routine.rule.frequency === 'weekly' ? 'week(s)' : 'month(s)'}</Txt>
      {routine.rule.totalOccurrences !== null && <Txt mono size={12} muted>{routine.completedCount} / {routine.rule.totalOccurrences} completed</Txt>}
    </View></SelectableRow>)}</Panel>}
    {view !== 'schedules' && groups.map(date => <View key={date} style={{ gap: 6 }}><Txt mono muted size={12}>{formatRoutineDate(date)}</Txt>
      <Panel>{rows.filter(row => row.date === date).map((row, i) => {
        const routine = byId.get(row.routineId);
        const inlineUndo = view === 'history' && row.recorded;
        // The pending guard is accessed only inside the press handler.
        // eslint-disable-next-line react-hooks/refs
        const undo = row.recorded && <Button icon={Undo2} disabled={busy || !row.canUndo} onPress={() => void changeStatus(row, 'pending')}>Undo</Button>;
        if (!routine) return null;
        return <SelectableRow key={occurrenceKey(row)} item={selectionItem(routine)} selection={selection} onEdit={() => setEditor({ routine })}
          trailingAction={inlineUndo ? undo : undefined}
          actions={!inlineUndo && (row.recorded || view !== 'upcoming') ? <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 6 }}>
            {row.recorded ? undo : <>
              {row.skipBehavior !== 'overdue' && <Button disabled={busy} onPress={() => void changeStatus(row, 'skipped')}>{row.skipBehavior === 'postpone' ? 'Postpone to tomorrow' : 'Mark missed'}</Button>}
              <Button icon={Check} disabled={busy} onPress={() => void changeStatus(row, 'completed')}>Complete</Button>
            </>}
          </View> : undefined}><View style={{ padding: 12, gap: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
          <View style={[s.row, { alignItems: 'flex-start' }]}>
            <View style={[s.flex, { gap: 8 }]}>
              <Txt bold>{routine?.name}</Txt>
              {routine?.notes ? <Txt muted>{routine.notes}</Txt> : null}
              <Txt mono size={12} muted>{formatRoutineTime(row.time)}{row.status !== 'pending' ? ' · ' + row.status : ''}</Txt>
            </View>
          </View>
        </View></SelectableRow>;
      })}</Panel>
    </View>)}
    {(pages.length > 0 || data?.nextCursor) && <View style={s.between}>
      <Button icon={ChevronLeft} disabled={!pages.length} onPress={() => { selection.clear(); setPages(v => v.slice(0, -1)); }}>Previous page</Button>
      <Button icon={ChevronRight} disabled={!data?.nextCursor} onPress={() => { selection.clear(); if (data?.nextCursor) setPages(v => [...v, data.nextCursor!]); }}>Next page</Button>
    </View>}
    </ScrollView>
    {selection.bar}
    {editor && <RoutineEditor routine={editor.routine} onSave={save} onClose={() => setEditor(null)} onDelete={editor.routine ? () => selection.requestDelete([selectionItem(editor.routine!)]) : undefined} />}
    {calendar && <Sheet fixedHeight title={calendar.name} onClose={() => setCalendar(null)} footer={<Button primary onPress={() => setCalendar(null)}>Done</Button>}><RoutineCalendar routine={calendar} /></Sheet>}
    {guide && <Sheet title="How routines work" onClose={() => setGuide(false)} footer={<Button primary onPress={() => setGuide(false)}>Got it</Button>}>
      <Txt muted>Choose when a routine repeats and ends. Use All day for one occurrence without a set time, or add specific times.</Txt>
      <Txt muted>Mark each occurrence complete in Today. Choose whether unfinished occurrences are marked missed, postponed, or kept overdue.</Txt>
      <Txt muted>Open Schedules for the calendar and monthly activity.</Txt>
    </Sheet>}
    {draft && <Sheet title="Search & filters" onClose={() => setDraft(null)} footer={<><Button onPress={() => setDraft(null)}>Cancel</Button><Button primary onPress={() => { setFilters(draft); setDraft(null); }}>Apply</Button></>}>
      <Field label="Search routines" value={draft.search} onChangeText={search => setDraft({ ...draft, search })} />
      {view !== 'schedules' && <Select label="Occurrence status" value={draft.status} onChange={status => setDraft({ ...draft, status })} options={[{ value: 'all', label: 'All statuses' }, ...options('pending', 'completed', 'missed', 'overdue', 'postponed')]} />}
    </Sheet>}
    {selection.dialog}
  </View>;
}
