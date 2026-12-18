import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, AppState, Platform, Pressable, ScrollView, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Plus, SlidersHorizontal, Undo2 } from 'lucide-react-native';
import { formatRoutineDate, formatRoutineTime, occurrenceDate, occurrenceKey, occurrenceTime, routineOccurrenceOverrideSchema, routineTime24, type RoutineOccurrence, type RoutineSummary, type RoutineView } from '../../lib/routineSchedule';
import { api } from './api';
import { Button, Empty, ErrorMessage, Field, Panel, Select, Sheet, Skeleton, Txt, options, s, useTheme } from './ui';
import { clearRoutineDelays } from './reminderNotifications';
import DateField from './DateField';
import RoutineCalendar from './RoutineCalendar';
import { SelectableRow, useSelection } from './Selection';
import { useOptimisticResource } from '../../lib/useOptimisticResource';
import { applyRoutineAction, applyRoutineReschedule } from '../../lib/routineState';
import { routineReminderClock } from '../../lib/reminderSchedule';

interface RoutineData { routines: RoutineSummary[]; occurrences: RoutineOccurrence[]; nextCursor: string | null }
const initialFilters = { search: '', status: 'all', sort: 'time', group: 'none' };
const tabs = ['today', 'upcoming', 'history', 'schedules'] as const;
export default function Routines({ userId, revision, onEditRoutine, onChanged }: { userId: string; revision: number; onEditRoutine: (routine: RoutineSummary | null) => void; onChanged: () => void }) {
  const { colors } = useTheme();
  const [view, setView] = useState<RoutineView>('today');
  const [width, setWidth] = useState(0);
  const [guide, setGuide] = useState(false);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (width) pager.current?.scrollTo({ x: tabs.indexOf(view) * width, animated: false });
  }, [width]);
  return <View style={s.flex} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
    <View style={{ padding: 16, gap: 12 }}>
      <View style={[s.between, { flexWrap: 'wrap', gap: 8 }]}><Txt size={20} bold style={s.title}>Routine</Txt><View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}><Button icon={CircleHelp} onPress={() => setGuide(true)}>How routines work</Button><Button primary icon={Plus} onPress={() => onEditRoutine(null)}>Add routine</Button></View></View>
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border }}>
        {tabs.map((id, index) => <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: view === id }} aria-selected={view === id}
          onPress={() => { setView(id); pager.current?.scrollTo({ x: index * width, animated: true }); }}
          style={{ flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderColor: 'transparent' }}><Txt size={14} muted={view !== id}>{id.replace(/^./, c => c.toUpperCase())}</Txt></Pressable>)}
        <Animated.View testID="routine-tab-indicator" pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: 0, height: 2, width: '25%', backgroundColor: colors.accent,
          transform: [{ translateX: scrollX.interpolate({ inputRange: [0, (width || 1) * 3], outputRange: [0, Math.max(0, width - 32) * 3 / 4], extrapolate: 'clamp' }) }] }} />
      </View>
    </View>
    {width > 0 && <Animated.ScrollView ref={pager} horizontal pagingEnabled disableIntervalMomentum decelerationRate="fast" snapToInterval={width} snapToAlignment="start" directionalLockEnabled showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: Platform.OS !== 'web',
        listener: (event: { nativeEvent: { contentOffset: { x: number } } }) => setView(tabs[Math.max(0, Math.min(3, Math.round(event.nativeEvent.contentOffset.x / width)))]) })}
      onMomentumScrollEnd={({ nativeEvent }) => setView(tabs[Math.max(0, Math.min(3, Math.round(nativeEvent.contentOffset.x / width)))])}
      style={s.flex} contentContainerStyle={{ alignItems: 'stretch' }}>
      {tabs.map(id => <View key={id} testID={`routine-page-${id}`} style={{ width }} accessibilityElementsHidden={view !== id} importantForAccessibility={view === id ? 'auto' : 'no-hide-descendants'} aria-hidden={view !== id}><RoutinePage userId={userId} revision={revision} view={id} active={view === id} onEditRoutine={onEditRoutine} onChanged={onChanged} /></View>)}
    </Animated.ScrollView>}
    {guide && <Sheet title="How routines work" onClose={() => setGuide(false)} footer={<Button primary onPress={() => setGuide(false)}>Got it</Button>}>
      <Txt muted>Choose when a routine repeats and ends. Use All day for one occurrence without a set time, or add specific times.</Txt>
      <Txt muted>Mark each occurrence complete in Today. Choose whether unfinished occurrences are marked missed, postponed, or kept overdue.</Txt>
      <Txt muted>Open Schedules for the calendar and monthly activity.</Txt>
    </Sheet>}
  </View>;
}

function RoutinePage({ userId, revision, view, active, onEditRoutine, onChanged }: { userId: string; revision: number; view: RoutineView; active: boolean; onEditRoutine: (routine: RoutineSummary | null) => void; onChanged: () => void }) {
  const { colors } = useTheme();
  const [iteration, setIteration] = useState<{ row: RoutineOccurrence; routine: RoutineSummary } | null>(null);
  const [targetDate, setTargetDate] = useState('');
  const [targetTime, setTargetTime] = useState('09:00');
  const [editingTime, setEditingTime] = useState(false);
  const [iterationError, setIterationError] = useState('');
  const [savingIteration, setSavingIteration] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  const { data, setData, mutate, capture } = useOptimisticResource<RoutineData | null>(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState<typeof filters | null>(null);
  const [calendar, setCalendar] = useState<RoutineSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const actionPending = useRef(false);
  const selection = useSelection(async ids => {
    for (const id of ids) await clearRoutineDelays(userId, id);
    setReload(v => v + 1);
  }, 'Deleting a routine removes its entire schedule and completion history.', items => {
    const remove = (previous: RoutineData | null, ids: string[]) => previous ? { ...previous,
      routines: previous.routines.filter(item => !ids.includes(item.id)),
      occurrences: previous.occurrences.filter(item => !ids.includes(item.routineId)),
    } : previous;
    const edit = mutate(previous => remove(previous, items.map(item => item.id)));
    return { commit: ids => edit.commit(previous => remove(previous, ids)) };
  });
  const selectionItem = (routine: RoutineSummary) => ({ id: routine.id, name: routine.name, endpoint: '/api/routines/' + routine.id });
  const cursor = pages.at(-1);
  const loadedKey = useRef('');
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      const current = capture();
      try {
        const next = await api<RoutineData>(`/api/routines?view=${view}${view === 'upcoming' || view === 'history' ? '&days=3' : ''}${cursor ? '&cursor=' + cursor : ''}`, 'GET', undefined, controller.signal);
        if (view === 'upcoming' || view === 'history') {
          const zones = new Map(next.routines.map(routine => [routine.id, routine.rule.timeZone]));
          const dates = [...new Set(next.occurrences.map(row => occurrenceDate(row, zones.get(row.routineId)!)))].sort();
          if (view === 'history') dates.reverse();
          const visible = new Set(dates.slice(0, 3));
          next.occurrences = next.occurrences.filter(row => visible.has(occurrenceDate(row, zones.get(row.routineId)!)));
          next.nextCursor = dates[3] ?? next.nextCursor;
        }
        if (!controller.signal.aborted && current()) { setData(next); setError(''); }
      } catch (e) { if (!controller.signal.aborted && current()) setError((e as Error).message); }
      finally { fetching = false; }
    }
    // A different view or page must not display the previous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const key = `${userId}/${view}/${cursor ?? ''}`;
    if (loadedKey.current !== key) { setData(null); setActionError(''); }
    loadedKey.current = key;
    setError(''); void load();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 60_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => { controller.abort(); clearInterval(timer); listener.remove(); };
  }, [view, cursor, reload, userId, revision, active, capture, setData]);
  async function changeStatus(row: RoutineOccurrence, status: 'completed' | 'skipped' | 'pending') {
    if (actionPending.current) return;
    actionPending.current = true; setBusy(true); setActionError('');
    const edit = mutate(previous => previous ? applyRoutineAction(previous, row, status) : previous);
    try {
      await api('/api/routines/' + row.routineId, 'PATCH', { date: row.date, time: row.time, status });
      edit.commit();
      await clearRoutineDelays(userId, row.routineId, occurrenceKey(row));
    }
    catch (e) { edit.rollback(); setActionError((e as Error).message); }
    finally { setReload(v => v + 1); actionPending.current = false; setBusy(false); }
  }
  function openIteration(row: RoutineOccurrence, routine: RoutineSummary) {
    setTargetDate(occurrenceDate(row, routine.rule.timeZone));
    setTargetTime(row.rescheduledAt ? routineTime24(row.rescheduledAt, routine.rule.timeZone) : row.time || '09:00');
    setIterationError('');
    setIteration({ row, routine });
  }
  async function saveIteration() {
    if (!iteration || savingIteration) return;
    if (!routineOccurrenceOverrideSchema.safeParse({ date: iteration.row.date, time: iteration.row.time, targetDate, targetTime }).success) {
      setIterationError('Choose a valid date and time.'); return;
    }
    setSavingIteration(true); setIterationError('');
    const saved = iteration;
    const at = routineReminderClock(saved.routine.rule.timeZone)(targetDate, targetTime).toISOString();
    const edit = mutate(previous => previous ? applyRoutineReschedule(previous, saved.row, at) : previous);
    setIteration(null);
    try {
      const { row } = saved;
      await api('/api/routines/' + row.routineId, 'POST', { date: row.date, time: row.time, targetDate, targetTime });
      edit.commit();
      await clearRoutineDelays(userId, row.routineId, occurrenceKey(row));
      onChanged();
    } catch (error) { edit.rollback(); setIteration(saved); setIterationError((error as Error).message); }
    finally { setReload(value => value + 1); setSavingIteration(false); }
  }
  const timeDate = new Date();
  timeDate.setHours(Number(targetTime.slice(0, 2)), Number(targetTime.slice(3, 5)), 0, 0);
  const matches = (routine: RoutineSummary) => routine.name.toLowerCase().includes(filters.search.trim().toLowerCase());
  const summaries = data?.routines.filter(matches) ?? [];
  const byId = new Map(data?.routines.map(routine => [routine.id, routine]));
  const displayDate = (row: RoutineOccurrence) => {
    const routine = byId.get(row.routineId);
    return routine ? occurrenceDate(row, routine.rule.timeZone) : row.date;
  };
  const rows = data?.occurrences.filter(row => {
    const routine = byId.get(row.routineId);
    return routine && matches(routine) && (filters.status === 'all' || row.status === filters.status);
  }) ?? [];
  const displayTime = (row: RoutineOccurrence) => {
    const routine = byId.get(row.routineId);
    return row.rescheduledAt && routine ? new Intl.DateTimeFormat('en-GB', { timeZone: routine.rule.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(row.rescheduledAt)) : row.time;
  };
  const sortedRows = [...rows].sort((a, b) => {
    const left = byId.get(a.routineId)!;
    const right = byId.get(b.routineId)!;
    const order = filters.sort === 'name' ? left.name.localeCompare(right.name)
      : filters.sort === 'status' ? a.status.localeCompare(b.status) : displayTime(a).localeCompare(displayTime(b));
    return order || left.name.localeCompare(right.name) || displayTime(a).localeCompare(displayTime(b));
  });
  const groups = [...new Set(rows.map(displayDate))].sort((a, b) => view === 'history' ? b.localeCompare(a) : a.localeCompare(b));
  const collapsible = view === 'upcoming' || view === 'history';
  const sortedSummaries = [...summaries].sort((a, b) => filters.sort === 'name' ? a.name.localeCompare(b.name)
    : (a.nextDate ?? '9999').localeCompare(b.nextDate ?? '9999') || a.name.localeCompare(b.name));
  function renderOccurrence(row: RoutineOccurrence, i: number) {
    const routine = byId.get(row.routineId);
    // The pending guard is accessed only inside the press handler.
    // eslint-disable-next-line react-hooks/refs
    const undo = row.recorded && <Button disabled={busy || !row.canUndo} onPress={() => void changeStatus(row, 'pending')}>Undo</Button>;
    if (!routine) return null;
    return <View key={occurrenceKey(row)} style={{ borderTopWidth: i ? 1 : 0, borderColor: colors.border }}><SelectableRow item={selectionItem(routine)} selection={selection} onEdit={() => openIteration(row, routine)} accessibilityHint="Tap to view this iteration. Long press to select."
      trailingAction={row.recorded ? undo : view === 'today' ? <Button disabled={busy} onPress={() => void changeStatus(row, 'skipped')}>Skip</Button> : undefined}
      ><View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 8, paddingVertical: 12 }}>
        {view === 'today' && !selection.items.length && <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${routine.name} ${row.status === 'completed' ? 'incomplete' : 'complete'}`} accessibilityState={{ checked: row.status === 'completed', disabled: busy || row.recorded && !row.canUndo }} disabled={busy || row.recorded && !row.canUndo}
          onPress={event => { event.stopPropagation(); void changeStatus(row, row.status === 'completed' ? 'pending' : 'completed'); }} style={s.iconButton}>
          <View style={{ width: 18, height: 18, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderColor: row.status === 'completed' ? colors.accent : colors.secondary, backgroundColor: row.status === 'completed' ? colors.accent : 'transparent' }}>
            {row.status === 'completed' && <Check size={14} color={colors.background} />}
          </View></Pressable>}
        <View style={[s.flex, { paddingTop: 6, gap: 4 }]}>
          <Txt medium style={row.status === 'completed' ? { color: colors.secondary, textDecorationLine: 'line-through' } : undefined}>{routine.name}</Txt>
          <Txt mono size={12} muted>{occurrenceTime(row, routine.rule.timeZone)}{row.rescheduledAt && row.status !== 'completed' ? ' · rescheduled' : ''}{row.status !== 'pending' ? ' · ' + row.status : ''}</Txt>
        </View>
      </View></SelectableRow></View>;
  }
  function renderSchedule(routine: RoutineSummary, i: number) {
    return <SelectableRow key={routine.id} item={selectionItem(routine)} selection={selection} onEdit={() => onEditRoutine(routine)}
      actions={<View style={s.row}><Button icon={CalendarDays} onPress={() => setCalendar(routine)}>Calendar</Button></View>}><View style={{ padding: 12, gap: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
      <Txt bold>{routine.name}</Txt>
      <Txt mono size={12} muted>{routine.nextDate ? 'Next scheduled · ' + formatRoutineDate(routine.nextDate) : 'Schedule ended'}</Txt>
      <Txt size={12} muted>{routine.rule.timeZone} · Every {routine.rule.interval} {routine.rule.frequency === 'daily' ? 'day(s)' : routine.rule.frequency === 'weekly' ? 'week(s)' : 'month(s)'}</Txt>
      {routine.rule.totalOccurrences !== null && <Txt mono size={12} muted>{routine.completedCount} / {routine.rule.totalOccurrences} completed</Txt>}
    </View></SelectableRow>;
  }
  return <View style={s.flex}><ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
    <View style={{ alignSelf: 'flex-start' }}><Button icon={SlidersHorizontal} onPress={() => setDraft(filters)}>Search & filters</Button></View>
    <ErrorMessage message={actionError || error} retry={() => { setActionError(''); setReload(v => v + 1); }} />
    {!data && !error && <Skeleton />}
    {data && (view === 'schedules' ? summaries.length === 0 : rows.length === 0) && <Empty title={!data.routines.length ? 'No routines yet' : view === 'today' ? 'No routines scheduled today' : view === 'history' ? 'No routine history yet' : 'No matching routines on this page'} description={!data.routines.length ? 'Add a routine to see each scheduled occurrence here.' : 'Open Schedules to view and edit your repeat rules.'} />}
    {view === 'schedules' && sortedSummaries.length > 0 && (filters.group === 'none'
      ? <Panel>{sortedSummaries.map(renderSchedule)}</Panel>
      : [...new Set(sortedSummaries.map(routine => routine.rule.frequency))].map(group => {
        const key = `schedule/${group}`;
        return <View key={key} style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${group} routines`} accessibilityState={{ expanded: !collapsedGroups[key] }} aria-expanded={!collapsedGroups[key]}
            onPress={() => setCollapsedGroups(previous => ({ ...previous, [key]: !previous[key] }))}
            style={({ pressed }) => [s.row, { minHeight: 36, gap: 6, opacity: pressed ? 0.7 : 1 }]}>
            <ChevronDown size={14} color={colors.secondary} style={{ transform: [{ rotate: collapsedGroups[key] ? '-90deg' : '0deg' }] }} />
            <Txt muted size={12}>{group.replace(/^./, c => c.toUpperCase())}</Txt>
          </Pressable>
          {!collapsedGroups[key] && <Panel>{sortedSummaries.filter(routine => routine.rule.frequency === group).map(renderSchedule)}</Panel>}
        </View>;
      }))}
    {view !== 'schedules' && groups.map(date => <View key={date} style={{ gap: 6 }}>
      {collapsible ? <Pressable accessibilityRole="button" accessibilityLabel={`Activities for ${formatRoutineDate(date)}`} accessibilityState={{ expanded: !collapsedDates[date] }} aria-expanded={!collapsedDates[date]}
        onPress={() => setCollapsedDates(previous => ({ ...previous, [date]: !previous[date] }))}
        style={({ pressed }) => [s.row, { minHeight: 36, gap: 6, opacity: pressed ? 0.7 : 1 }]}>
        <ChevronDown size={14} color={colors.secondary} style={{ transform: [{ rotate: collapsedDates[date] ? '-90deg' : '0deg' }] }} />
        <Txt mono muted size={12}>{formatRoutineDate(date)}</Txt>
      </Pressable> : <Txt mono muted size={12}>{formatRoutineDate(date)}</Txt>}
      {!(collapsible && collapsedDates[date]) && (filters.group === 'none'
        ? <Panel>{sortedRows.filter(row => displayDate(row) === date).map(renderOccurrence)}</Panel>
        : [...new Set(sortedRows.filter(row => displayDate(row) === date).map(row => filters.group === 'routine' ? row.routineId : row.status))].map(group => {
          const key = `${date}/${filters.group}/${group}`;
          const label = filters.group === 'routine' ? byId.get(group)?.name ?? group : group.replace(/^./, c => c.toUpperCase());
          return <View key={key} style={{ paddingLeft: 12, gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Activities for ${label} on ${formatRoutineDate(date)}`}
              accessibilityState={{ expanded: !collapsedGroups[key] }} aria-expanded={!collapsedGroups[key]}
              onPress={() => setCollapsedGroups(previous => ({ ...previous, [key]: !previous[key] }))}
              style={({ pressed }) => [s.row, { minHeight: 36, gap: 6, opacity: pressed ? 0.7 : 1 }]}>
              <ChevronDown size={14} color={colors.secondary} style={{ transform: [{ rotate: collapsedGroups[key] ? '-90deg' : '0deg' }] }} />
              <Txt muted size={12}>{label}</Txt>
            </Pressable>
            {!collapsedGroups[key] && <Panel>{sortedRows.filter(row => displayDate(row) === date && (filters.group === 'routine' ? row.routineId : row.status) === group).map(renderOccurrence)}</Panel>}
          </View>;
        }))}
    </View>)}
    {(pages.length > 0 || data?.nextCursor) && <View style={s.between}>
      <Button icon={ChevronLeft} disabled={!pages.length} onPress={() => { selection.clear(); setPages(v => v.slice(0, -1)); }}>Previous page</Button>
      <Button icon={ChevronRight} disabled={!data?.nextCursor} onPress={() => { selection.clear(); if (data?.nextCursor) setPages(v => [...v, data.nextCursor!]); }}>Next page</Button>
    </View>}
    </ScrollView>
    {selection.bar}
    {calendar && <Sheet fixedHeight title={calendar.name} onClose={() => setCalendar(null)} footer={<Button primary onPress={() => setCalendar(null)}>Done</Button>}><RoutineCalendar routine={calendar} /></Sheet>}
    {draft && <Sheet title="Search & filters" onClose={() => setDraft(null)} footer={<><Button onPress={() => setDraft(null)}>Cancel</Button><Button primary onPress={() => { setFilters(draft); setDraft(null); }}>Apply</Button></>}>
      <Field label="Search routines" value={draft.search} onChangeText={search => setDraft({ ...draft, search })} />
      {view !== 'schedules' && <Select label="Occurrence status" value={draft.status} onChange={status => setDraft({ ...draft, status })} options={[{ value: 'all', label: 'All statuses' }, ...options('pending', 'completed', 'missed', 'overdue', 'postponed')]} />}
      <Select label="Sort by" value={draft.sort} onChange={sort => setDraft({ ...draft, sort })}
        options={view === 'schedules' ? [{ value: 'time', label: 'Next scheduled' }, { value: 'name', label: 'Name' }]
          : [{ value: 'time', label: 'Time' }, { value: 'name', label: 'Routine' }, { value: 'status', label: 'Status' }]} />
      <Select label="Group by" value={draft.group} onChange={group => setDraft({ ...draft, group })}
        options={view === 'schedules' ? [{ value: 'none', label: 'None' }, { value: 'frequency', label: 'Frequency' }]
          : [{ value: 'none', label: 'None' }, { value: 'routine', label: 'Routine' }, { value: 'status', label: 'Status' }]} />
    </Sheet>}
    {iteration && <Sheet title="Routine iteration" onClose={() => { if (!savingIteration) setIteration(null); }}
      footer={<><Button disabled={savingIteration} onPress={() => { const routine = iteration.routine; setIteration(null); onEditRoutine(routine); }}>Edit routine</Button>
        <Button primary disabled={savingIteration} onPress={() => void saveIteration()}>{savingIteration ? 'Saving…' : 'Save date and time'}</Button></>}>
      <Txt bold>{iteration.routine.name}</Txt>
      {iteration.routine.notes && <Txt muted>{iteration.routine.notes}</Txt>}
      <Txt muted>Status: {iteration.row.status}</Txt>
      <Txt mono size={12} muted>Scheduled: {formatRoutineDate(iteration.row.date)} · {formatRoutineTime(iteration.row.time)}</Txt>
      {iteration.row.rescheduledAt && <Txt mono size={12} muted>Now: {formatRoutineDate(occurrenceDate(iteration.row, iteration.routine.rule.timeZone))} · {occurrenceTime(iteration.row, iteration.routine.rule.timeZone)}</Txt>}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <View style={{ flex: 1, minWidth: 0 }}><DateField label="Date" dateOnly value={targetDate} onChange={setTargetDate} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}><Txt medium>Time</Txt>
        {Platform.OS === 'web' ? <input aria-label="Iteration time" type="time" value={targetTime} onChange={event => setTargetTime(event.target.value)}
          style={{ color: colors.foreground, background: colors.background, border: `1px solid ${colors.border}`, borderRadius: 4, padding: 10, minHeight: 40, font: 'inherit' }} />
          : <Button onPress={() => setEditingTime(true)}>{timeDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Button>}
        {editingTime && Platform.OS !== 'web' && <DateTimePicker mode="time" value={timeDate} display={Platform.OS === 'ios' ? 'spinner' : 'clock'}
          onValueChange={(_, date) => { if (date) setTargetTime(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`); if (Platform.OS !== 'ios') setEditingTime(false); }} onDismiss={() => setEditingTime(false)} />}
        {editingTime && Platform.OS === 'ios' && <Button onPress={() => setEditingTime(false)}>Done choosing time</Button>}
      </View>
      </View>
      <Txt size={12} muted>Time zone: {iteration.routine.rule.timeZone}. A missed iteration moved into the future becomes pending; a completed one stays completed.</Txt>
      <ErrorMessage message={iterationError} />
    </Sheet>}
    {selection.dialog}
  </View>;
}
