import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, AppState, Platform, Pressable, ScrollView, View } from 'react-native';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Plus, SlidersHorizontal, Undo2 } from 'lucide-react-native';
import { formatRoutineDate, formatRoutineTime, occurrenceKey, type RoutineOccurrence, type RoutineSummary, type RoutineView } from '../../lib/routineSchedule';
import { api } from './api';
import { Button, Empty, ErrorMessage, Field, Panel, Select, Sheet, Skeleton, Txt, options, s, useTheme } from './ui';
import { clearRoutineDelays, readRoutineDelays } from './reminderNotifications';
import RoutineCalendar from './RoutineCalendar';
import { SelectableRow, useSelection } from './Selection';

interface RoutineData { routines: RoutineSummary[]; occurrences: RoutineOccurrence[]; nextCursor: string | null }
const initialFilters = { search: '', status: 'all' };
const tabs = ['today', 'upcoming', 'history', 'schedules'] as const;
export default function Routines({ userId, revision, onEditRoutine }: { userId: string; revision: number; onEditRoutine: (routine: RoutineSummary | null) => void }) {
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
      {tabs.map(id => <View key={id} testID={`routine-page-${id}`} style={{ width }} accessibilityElementsHidden={view !== id} importantForAccessibility={view === id ? 'auto' : 'no-hide-descendants'} aria-hidden={view !== id}><RoutinePage userId={userId} revision={revision} view={id} active={view === id} onEditRoutine={onEditRoutine} /></View>)}
    </Animated.ScrollView>}
    {guide && <Sheet title="How routines work" onClose={() => setGuide(false)} footer={<Button primary onPress={() => setGuide(false)}>Got it</Button>}>
      <Txt muted>Choose when a routine repeats and ends. Use All day for one occurrence without a set time, or add specific times.</Txt>
      <Txt muted>Mark each occurrence complete in Today. Choose whether unfinished occurrences are marked missed, postponed, or kept overdue.</Txt>
      <Txt muted>Open Schedules for the calendar and monthly activity.</Txt>
    </Sheet>}
  </View>;
}

function RoutinePage({ userId, revision, view, active, onEditRoutine }: { userId: string; revision: number; view: RoutineView; active: boolean; onEditRoutine: (routine: RoutineSummary | null) => void }) {
  const { colors } = useTheme();
  const [delays, setDelays] = useState<Record<string, { at: string }>>({});
  const [pages, setPages] = useState<string[]>([]);
  const [data, setData] = useState<RoutineData | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState<typeof filters | null>(null);
  const [calendar, setCalendar] = useState<RoutineSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const actionPending = useRef(false);
  const selection = useSelection(async ids => {
    for (const id of ids) await clearRoutineDelays(userId, id);
    setData(null); setReload(v => v + 1);
  }, 'Deleting a routine removes its entire schedule and completion history.');
  const selectionItem = (routine: RoutineSummary) => ({ id: routine.id, name: routine.name, endpoint: '/api/routines/' + routine.id });
  const cursor = pages.at(-1);
  const loadedKey = useRef('');
  useEffect(() => {
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      try {
        const next = await api<RoutineData>(`/api/routines?view=${view}${view === 'upcoming' || view === 'history' ? '&days=3' : ''}${cursor ? '&cursor=' + cursor : ''}`, 'GET', undefined, controller.signal);
        if (view === 'upcoming' || view === 'history') {
          const dates = [...new Set(next.occurrences.map(row => row.date))].sort();
          if (view === 'history') dates.reverse();
          const visible = new Set(dates.slice(0, 3));
          next.occurrences = next.occurrences.filter(row => visible.has(row.date));
          next.nextCursor = dates[3] ?? next.nextCursor;
        }
        const delayed = await readRoutineDelays(userId);
        if (!controller.signal.aborted) { setDelays(delayed); setData(next); setError(''); }
      } catch (e) { if (!controller.signal.aborted) setError((e as Error).message); }
      finally { fetching = false; }
    }
    // A different view or page must not display the previous response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const key = `${view}/${cursor ?? ''}/${revision}/${reload}`;
    if (loadedKey.current !== key) setData(null);
    loadedKey.current = key;
    setError(''); void load();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 60_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void load(); });
    return () => { controller.abort(); clearInterval(timer); listener.remove(); };
  }, [view, cursor, reload, userId, revision, active]);
  async function changeStatus(row: RoutineOccurrence, status: 'completed' | 'skipped' | 'pending') {
    if (actionPending.current) return;
    actionPending.current = true; setBusy(true); setError('');
    try { await api('/api/routines/' + row.routineId, 'PATCH', { date: row.date, time: row.time, status }); await clearRoutineDelays(userId, row.routineId, occurrenceKey(row)); setReload(v => v + 1); }
    catch (e) { setError((e as Error).message); }
    finally { actionPending.current = false; setBusy(false); }
  }
  const matches = (routine: RoutineSummary) => routine.name.toLowerCase().includes(filters.search.trim().toLowerCase());
  const summaries = data?.routines.filter(matches) ?? [];
  const byId = new Map(data?.routines.map(routine => [routine.id, routine]));
  const rows = data?.occurrences.filter(row => {
    const routine = byId.get(row.routineId);
    return routine && matches(routine) && (filters.status === 'all' || row.status === filters.status);
  }) ?? [];
  const groups = [...new Set(rows.map(row => row.date))];
  const collapsible = view === 'upcoming' || view === 'history';
  return <View style={s.flex}><ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
    <View style={{ alignSelf: 'flex-start' }}><Button icon={SlidersHorizontal} onPress={() => setDraft(filters)}>Search & filters</Button></View>
    <ErrorMessage message={error} retry={() => setReload(v => v + 1)} />
    {!data && !error && <Skeleton />}
    {data && (view === 'schedules' ? summaries.length === 0 : rows.length === 0) && <Empty title={!data.routines.length ? 'No routines yet' : view === 'today' ? 'No routines scheduled today' : view === 'history' ? 'No routine history yet' : 'No matching routines on this page'} description={!data.routines.length ? 'Add a routine to see each scheduled occurrence here.' : 'Open Schedules to view and edit your repeat rules.'} />}
    {view === 'schedules' && summaries.length > 0 && <Panel>{summaries.map((routine, i) => <SelectableRow key={routine.id} item={selectionItem(routine)} selection={selection} onEdit={() => onEditRoutine(routine)}
      actions={<View style={s.row}><Button icon={CalendarDays} onPress={() => setCalendar(routine)}>Calendar</Button></View>}><View style={{ padding: 12, gap: 8, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
      <Txt bold>{routine.name}</Txt>
      <Txt mono size={12} muted>{routine.nextDate ? 'Next scheduled · ' + formatRoutineDate(routine.nextDate) : 'Schedule ended'}</Txt>
      <Txt size={12} muted>{routine.rule.timeZone} · Every {routine.rule.interval} {routine.rule.frequency === 'daily' ? 'day(s)' : routine.rule.frequency === 'weekly' ? 'week(s)' : 'month(s)'}</Txt>
      {routine.rule.totalOccurrences !== null && <Txt mono size={12} muted>{routine.completedCount} / {routine.rule.totalOccurrences} completed</Txt>}
    </View></SelectableRow>)}</Panel>}
    {view !== 'schedules' && groups.map(date => <View key={date} style={{ gap: 6 }}>
      {collapsible ? <Pressable accessibilityRole="button" accessibilityLabel={`Activities for ${formatRoutineDate(date)}`} accessibilityState={{ expanded: !collapsedDates[date] }} aria-expanded={!collapsedDates[date]}
        onPress={() => setCollapsedDates(previous => ({ ...previous, [date]: !previous[date] }))}
        style={({ pressed }) => [s.row, { minHeight: 36, gap: 6, opacity: pressed ? 0.7 : 1 }]}>
        <ChevronDown size={14} color={colors.secondary} style={{ transform: [{ rotate: collapsedDates[date] ? '-90deg' : '0deg' }] }} />
        <Txt mono muted size={12}>{formatRoutineDate(date)}</Txt>
      </Pressable> : <Txt mono muted size={12}>{formatRoutineDate(date)}</Txt>}
      {!(collapsible && collapsedDates[date]) && <Panel>{rows.filter(row => row.date === date).map((row, i) => {
        const routine = byId.get(row.routineId);
        // The pending guard is accessed only inside the press handler.
        // eslint-disable-next-line react-hooks/refs
        const undo = row.recorded && <Button disabled={busy || !row.canUndo} onPress={() => void changeStatus(row, 'pending')}>Undo</Button>;
        if (!routine) return null;
        return <View key={occurrenceKey(row)} style={{ borderTopWidth: i ? 1 : 0, borderColor: colors.border }}><SelectableRow item={selectionItem(routine)} selection={selection} onEdit={() => onEditRoutine(routine)}
          trailingAction={row.recorded ? undo : view === 'today' ? <Button disabled={busy} onPress={() => void changeStatus(row, 'skipped')}>Skip</Button> : undefined}
          ><View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 8, paddingVertical: 12 }}>
            {view === 'today' && !selection.items.length && <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${routine.name} ${row.status === 'completed' ? 'incomplete' : 'complete'}`} accessibilityState={{ checked: row.status === 'completed', disabled: busy || row.recorded && !row.canUndo }} disabled={busy || row.recorded && !row.canUndo}
              onPress={event => { event.stopPropagation(); void changeStatus(row, row.status === 'completed' ? 'pending' : 'completed'); }} style={s.iconButton}>
              <View style={{ width: 18, height: 18, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderColor: row.status === 'completed' ? colors.accent : colors.secondary, backgroundColor: row.status === 'completed' ? colors.accent : 'transparent' }}>
                {row.status === 'completed' && <Check size={14} color={colors.background} />}
              </View></Pressable>}
            <View style={[s.flex, { paddingTop: 6, gap: 4 }]}>
              <Txt medium style={row.status === 'completed' ? { color: colors.secondary, textDecorationLine: 'line-through' } : undefined}>{routine.name}</Txt>
              <Txt mono size={12} muted>{delays[occurrenceKey(row)] ? new Date(delays[occurrenceKey(row)].at).toLocaleString() + ' · Rescheduled' : formatRoutineTime(row.time)}{row.status !== 'pending' ? ' · ' + row.status : ''}</Txt>
            </View>
        </View></SelectableRow></View>;
      })}</Panel>}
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
    </Sheet>}
    {selection.dialog}
  </View>;
}
