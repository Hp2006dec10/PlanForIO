import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import RoutineEditor from './RoutineEditor';
import type { RoutineSummary, RoutineDetails } from '../../lib/routineSchedule';
import { AppState, FlatList, Linking, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, Platform } from 'react-native';
import { ArrowDown, ArrowUp, Bell, CalendarDays, Check, ChevronRight, Clock, Ellipsis, Flag, Folder, LogOut, Menu, Pencil, Plus, Repeat, Search, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import type { Anniversary, CollectionSummary, Task, TaskPage, UserInfo } from '../../app/dashboard/types';
import { applyTaskCountChange, createTaskDraft, emptyTaskCounts, useTaskPages } from '../../lib/useTaskPages';
import { useOptimisticResource } from '../../lib/useOptimisticResource';
import { reminderLimit } from '../../lib/reminderSchedule';
import { api } from './api';
import { Brand, Button, Empty, ErrorMessage, Field, IconButton, Panel, Pattern, Select, Sheet, Skeleton, ThemeToggle, Txt, options, s, useTheme } from './ui';
import EntityEditor, { type Editor } from './EntityEditor';
import { defaultFilters, daysUntil, filterTasks, type Filters } from './taskFilters';
import { normalizeCollection, type CollectionResponse, type MobileCollection } from './collectionData';
import Routines from './Routines';
import { SelectableRow, useSelection, type SelectionItem } from './Selection';
import Reschedule, { type ScheduleTarget } from './Reschedule';
import { completeAction, handleNotificationAction, rescheduleAction, skipAction } from './taskNotificationActions';
import { clearRoutineDelays, migrateRoutineDelays, useReminderNotifications } from './reminderNotifications';

type Screens = { Workspace: undefined; EntityEditor: undefined; RoutineEditor: undefined };
const Stack = createNativeStackNavigator<Screens>();

const requestTaskPage = (path: string, signal: AbortSignal) => api<TaskPage>(path, 'GET', undefined, signal);

function applyLocalTask(lists: MobileCollection[], before?: Task, after?: Task) {
  return applyTaskCountChange(lists, before, after).map(list => !list.tasks ? list : {
    ...list, tasks: [...list.tasks.filter(task => task.id !== before?.id && task.id !== after?.id),
      ...(after?.listId === list.id ? [after] : [])],
  });
}

export default function Dashboard({ user, onSignOut }: { user: UserInfo; onSignOut: () => Promise<void> }) {
  const { colors, dark } = useTheme();
  const navigation = useNavigationContainerRef<Screens>();
  const [routineEditor, setRoutineEditor] = useState<{ routine: RoutineSummary | null } | null>(null);
  const { width } = useWindowDimensions();
  const [showNotifications, setShowNotifications] = useState(false);
  const { data: lists, setData: setLists, mutate: mutateLists, capture: captureLists } = useOptimisticResource<MobileCollection[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState<ScheduleTarget | null>(null);
  const [notificationTarget, setNotificationTarget] = useState<string | null>(null);
  const [routineReload, setRoutineReload] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingEntities, setPendingEntities] = useState(new Set<string>());
  const [now, setNow] = useState(() => Date.now());
  const pending = useRef(false);
  const [collectionMenu, setCollectionMenu] = useState<CollectionSummary | null>(null);
  const active = lists.find(list => list.id === selected) ?? lists[0];
  useEffect(() => {
    if (!notificationTarget) return;
    const list = lists.find(item => item.id === notificationTarget || item.type === notificationTarget)
      ?? (notificationTarget !== 'routine' && notificationTarget !== 'anniversary' ? lists.find(item => item.type === 'regular') : undefined);
    if (list) {
      setSelected(list.id);
      setNotificationTarget(null);
    }
  }, [lists, notificationTarget]);
  const dates = active?.type === 'anniversary';
  const routine = active?.type === 'routine';
  const legacyTasks = active?.tasks;
  const taskPages = useTaskPages(dates || routine || legacyTasks || active?.id.startsWith('local-') ? undefined : active?.id, filters, requestTaskPage);
  const filteredLegacyTasks = useMemo(() => legacyTasks && filterTasks(legacyTasks, filters), [legacyTasks, filters]);
  const visibleTasks = filteredLegacyTasks ?? taskPages.tasks;
  const refreshTasks = taskPages.refresh;
  const load = useCallback(async () => {
    const current = captureLists();
    const result = await api<{ lists: CollectionResponse[] }>('/api/lists?summary=1');
    if (current()) setLists(result.lists.map(normalizeCollection));
  }, [captureLists, setLists]);
  const onNotificationTaskCompleted = useCallback(() => {
    refreshTasks();
    setRoutineReload(value => value + 1);
    void load().catch(() => setError('Could not refresh tasks.'));
  }, [refreshTasks, load]);
  const notifications = useReminderNotifications(user.id, onNotificationTaskCompleted);
  const refreshReminders = notifications.refresh;
  useEffect(() => {
    let disposed = false;
    void migrateRoutineDelays(user.id).then(({ moved, failed }) => {
      if (disposed) return;
      if (moved) { setRoutineReload(value => value + 1); refreshReminders(); }
      if (failed) setError('Some previous routine reschedules could not be restored. Please retry when connected.');
    }).catch(error => { if (!disposed) setError((error as Error).message); });
    return () => { disposed = true; };
  }, [user.id, refreshReminders]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let disposed = false;
    let subscription: { remove: () => void } | undefined;
    void import('expo-notifications').then(async native => {
      const handle = async (response: import('expo-notifications').NotificationResponse) => {
        if (disposed) return;
        const key = response.notification.request.content.data?.planforioReminder;
        if (typeof key !== 'string') return;
        let values: unknown;
        try { values = JSON.parse(key); } catch { return; }
        if (!Array.isArray(values) || values.length !== 5 || values[0] !== user.id || !values.every(value => typeof value === 'string')) return;
        const [, kind, id, , name] = values;
        if (kind !== 'task' && kind !== 'routine' && kind !== 'special') return;
        const target = kind === 'task' ? response.notification.request.content.data?.listId : kind === 'routine' ? 'routine' : 'anniversary';
        const action = response.actionIdentifier;
        if (action === rescheduleAction) {
          await native.dismissNotificationAsync(response.notification.request.identifier);
          if (!disposed) {
            setNotificationTarget(typeof target === 'string' ? target : 'regular');
            setSchedule({ id, name, kind });
          }
        }
        else if (action === 'expo.modules.notifications.actions.DEFAULT') {
          await native.dismissNotificationAsync(response.notification.request.identifier);
          setNotificationTarget(typeof target === 'string' ? target : 'regular');
        }
        else if (action === completeAction || action === skipAction) {
          await handleNotificationAction(response);
        }
        await native.clearLastNotificationResponseAsync();
      };
      const receive = (response: import('expo-notifications').NotificationResponse) => { void handle(response).catch(e => setError(e.message)); };
      subscription = native.addNotificationResponseReceivedListener(receive);
      const last = await native.getLastNotificationResponseAsync();
      if (last) receive(last);
      if (disposed) subscription.remove();
    }).catch(e => setError(e.message));
    return () => { disposed = true; subscription?.remove(); };
  }, [user.id]);
  async function saveSchedule(at: string) {
    if (!schedule) return;
    if (schedule.kind === 'routine') {
      const [routineId, date, time] = schedule.id.split('/');
      await api('/api/routines/' + routineId, 'POST', { date, time, targetAt: at });
      await clearRoutineDelays(user.id, routineId, schedule.id);
      setRoutineReload(value => value + 1);
    }
    else await api('/api/' + (schedule.kind === 'special' ? 'anniversaries' : 'tasks') + '/' + schedule.id, 'PUT', schedule.kind === 'special' ? { reminderAt: at } : { dueDate: at });
    refreshReminders(); refreshTasks(); await load();
  }

  const entries = useSelection(async ids => {
    if (editor?.item && ids.includes(editor.item.id)) closeEditor();
    if (!dates) refreshTasks();
    await load();
  }, '', items => {
    const removed = visibleTasks.filter(task => items.some(item => item.id === task.id));
    const taskEdits = removed.map(task => ({ task, edit: taskPages.optimisticTask(task) }));
    const remove = (previous: MobileCollection[], ids: string[]) => dates
      ? previous.map(list => ({ ...list, anniversaries: list.anniversaries?.filter(item => !ids.includes(item.id)) }))
      : removed.filter(task => ids.includes(task.id)).reduce((lists, task) => applyLocalTask(lists, task), previous);
    const edit = mutateLists(previous => remove(previous, items.map(item => item.id)));
    return { commit: ids => {
      taskEdits.forEach(({ task, edit }) => ids.includes(task.id) ? edit.commit() : edit.rollback());
      edit.commit(previous => remove(previous, ids));
    } };
  });
  const collections = useSelection(async ids => {
    if (editor?.kind === 'collection' && editor.item && ids.includes(editor.item.id)) setEditor(null);
    await load();
  }, 'All tasks in these collections will also be deleted.', items => {
    const edit = mutateLists(previous => previous.filter(list => !items.some(item => item.id === list.id)));
    return { commit: ids => edit.commit(previous => previous.filter(list => !ids.includes(list.id))) };
  });
  const entryItem = (item: Task | Anniversary): SelectionItem => ({ id: item.id, name: item.name, endpoint: '/api/' + (dates ? 'anniversaries' : 'tasks') + '/' + item.id });
  const collectionItem = (list: { id: string; name: string }): SelectionItem => ({ id: list.id, name: list.name, endpoint: '/api/lists/' + list.id });
  function closeEditor() {
    if (navigation.canGoBack()) navigation.goBack();
    setEditor(null);
  }
  function openEditor(next: Editor) {
    setEditor(next);
    if (next.kind !== 'collection') navigation.navigate('EntityEditor');
  }
  function closeRoutineEditor() {
    if (navigation.canGoBack()) navigation.goBack();
    setRoutineEditor(null);
  }
  function openRoutineEditor(routine: RoutineSummary | null) {
    setRoutineEditor({ routine });
    navigation.navigate('RoutineEditor');
  }
  const routineSelection = useSelection(async ids => {
    for (const id of ids) await clearRoutineDelays(user.id, id);
    closeRoutineEditor(); setRoutineReload(value => value + 1);
  }, 'Deleting a routine removes its entire schedule and completion history.');
  async function saveRoutine(details: RoutineDetails) {
    const routine = routineEditor?.routine;
    await api('/api/routines' + (routine ? '/' + routine.id : ''), routine ? 'PUT' : 'POST', { ...details, ...(routine ? { version: routine.version } : {}) });
    if (routine) await clearRoutineDelays(user.id, routine.id);
    setRoutineReload(value => value + 1); closeRoutineEditor();
  }


  const refresh = useCallback(async () => {
    setRefreshing(true);
    try { await load(); setError(''); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); setRefreshing(false); }
  }, [load]);
  useEffect(() => {
    // Initial fetch populates server-owned collections, then foreground events refresh them.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const refreshActive = useCallback(() => {
    refreshTasks();
    refreshReminders();
    void refresh();
  }, [refresh, refreshTasks, refreshReminders]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refreshActive(); });
    return () => listener.remove();
  }, [refreshActive]);

  async function toggleTask(task: Task) {
    if (pending.current || taskPages.pendingTaskIds.has(task.id)) return;
    pending.current = true; setBusy(true); setError('');
    const draft = { ...task, status: task.status === 'completed' ? 'pending' : 'completed' };
    const taskEdit = taskPages.optimisticTask(task, draft);
    const countEdit = mutateLists(previous => applyLocalTask(previous, task, draft));
    try {
      const { task: updated } = await api<{ task: Task }>('/api/tasks/' + task.id, 'PUT', {
        status: draft.status,
      });
      taskEdit.commit(updated);
      countEdit.commit(previous => applyLocalTask(previous, task, updated));
    }
    catch (e) { taskEdit.rollback(); countEdit.rollback(); setError((e as Error).message); }
    finally { pending.current = false; setBusy(false); }
  }
  async function saveEntity(body: Record<string, unknown>) {
    if (!editor) return;
    setError('');
    if (editor.kind === 'task') {
      const saved = editor;
      const before = saved.item;
      const draft = createTaskDraft(user.id, active!.id, body as Partial<Task>, before);
      const taskEdit = taskPages.optimisticTask(before, draft);
      const countEdit = mutateLists(previous => applyLocalTask(previous, before, draft));
      closeEditor();
      try {
        const result = await api<{ task: Task }>('/api/tasks' + (before ? '/' + before.id : ''), before ? 'PUT' : 'POST', { ...body, listId: draft.listId });
        taskEdit.commit(result.task);
        countEdit.commit(previous => applyLocalTask(previous, before, result.task));
        taskPages.refresh();
      } catch (error) {
        taskEdit.rollback(); countEdit.rollback();
        setError((error as Error).message);
      }
      return;
    }
    const saved = editor;
    const now = new Date().toISOString();
    const id = saved.item?.id ?? `local-${Date.now()}`;
    const draftList: MobileCollection = { id, name: String(body.name), userId: user.id, type: 'regular',
      createdAt: now, updatedAt: now, taskCounts: emptyTaskCounts };
    const draftDate = { id, userId: user.id, listId: active?.id ?? '', createdAt: now, updatedAt: now,
      ...saved.item, ...body } as Anniversary;
    const replaceList = (previous: MobileCollection[], after: MobileCollection) => saved.item
      ? previous.map(list => list.id === id ? { ...list, name: after.name } : list) : [...previous, after];
    const replaceDate = (previous: MobileCollection[], after: Anniversary) => previous.map(list => list.id === draftDate.listId
      ? { ...list, anniversaries: [after, ...(list.anniversaries ?? []).filter(item => item.id !== id && item.id !== after.id)] } : list);
    const edit = mutateLists(previous => saved.kind === 'collection' ? replaceList(previous, draftList) : replaceDate(previous, draftDate));
    const entityKey = `${saved.kind}/${id}`;
    setPendingEntities(previous => new Set(previous).add(entityKey));
    closeEditor();
    try {
      const result = await api<{ list?: CollectionResponse; anniversary?: Anniversary }>(`/api/${saved.kind === 'collection' ? 'lists' : 'anniversaries'}${saved.item ? '/' + id : ''}`, saved.item ? 'PUT' : 'POST',
        { ...body, ...(saved.kind === 'collection' ? {} : { listId: draftDate.listId }) });
      edit.commit(previous => result.list ? replaceList(previous, normalizeCollection(result.list)) : replaceDate(previous, result.anniversary!));
      if (result.list) setSelected(result.list.id);
    } catch (error) { edit.rollback(); setError((error as Error).message); }
    finally { setPendingEntities(previous => new Set([...previous].filter(key => key !== entityKey))); }
  }
  function chooseList(id: string) { if (id.startsWith('local-')) return; entries.clear(); collections.clear(); setSelected(id); setFilters(defaultFilters); setDrawer(false); }
  function newItem() { openEditor({ kind: dates ? 'anniversary' : 'task' }); }

  const sidebar = <View style={[s.flex, { backgroundColor: colors.card }]}>
    <View style={[s.between, { padding: 12, borderBottomWidth: 1, borderColor: colors.border }]}><Brand /><View style={s.row}><ThemeToggle />{width < 768 && <IconButton icon={X} label="Close navigation" onPress={() => setDrawer(false)} />}</View></View>
    <ScrollView style={s.flex} contentContainerStyle={{ padding: 12, gap: 4 }}>
      <View style={s.between}><Txt muted size={12} bold style={{ paddingLeft: 10, letterSpacing: 1 }}>COLLECTIONS</Txt>
        <IconButton icon={Plus} label="New collection" onPress={() => { setDrawer(false); openEditor({ kind: 'collection' }); }} /></View>
      {[...lists.filter(l => l.type === 'regular'), ...lists.filter(l => l.type !== 'regular').sort((a, b) => a.type.localeCompare(b.type))].map(list => {
        const Icon = list.type === 'routine' ? Repeat : list.type === 'anniversary' ? CalendarDays : Folder;
        const selected = active?.id === list.id;
        return <View key={list.id} style={[s.row, { gap: 0, borderLeftWidth: 2, borderLeftColor: selected ? colors.accent : 'transparent',
          backgroundColor: selected ? (colors.accent.replace('hsl(', 'hsla(').replace(')', ',0.1)')) : 'transparent', borderRadius: 4 }]}>
          <Pressable disabled={pendingEntities.has(`collection/${list.id}`)} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={list.name}
            aria-pressed={collections.items.length && list.type === 'regular' ? collections.items.some(item => item.id === list.id) : undefined}
            accessibilityHint={list.type === 'regular' ? 'Tap to open. Long press to select collections.' : 'Tap to open'}
            accessibilityActions={list.type === 'regular' ? [{ name: 'select', label: 'Select collection' }, { name: 'edit', label: 'Rename collection' }] : undefined}
            onAccessibilityAction={({ nativeEvent }) => {
              if (list.type !== 'regular') return;
              if (nativeEvent.actionName === 'select') collections.toggle(collectionItem(list));
              if (nativeEvent.actionName === 'edit') { setDrawer(false); openEditor({ kind: 'collection', item: list }); }
            }} onLongPress={list.type === 'regular' ? () => collections.toggle(collectionItem(list)) : undefined}
            onPress={() => collections.items.length && list.type === 'regular' ? collections.toggle(collectionItem(list)) : chooseList(list.id)} style={[s.row, { flex: 1, paddingLeft: 10, minHeight: 40 }]}>
            {collections.items.length > 0 && list.type === 'regular' && <View style={{ width: 18, height: 18, borderWidth: 1, borderColor: colors.accent, borderRadius: 4 }}>{collections.items.some(item => item.id === list.id) && <Check size={16} color={colors.accent} />}</View>}
            <Icon size={16} color={selected ? colors.accent : colors.secondary} /><Txt numberOfLines={1} muted={!selected} style={s.flex}>{list.name}</Txt>
            {list.type !== 'routine' && <Txt muted mono size={12}>{list.type === 'anniversary' ? list.anniversaries?.length ?? 0 : list.taskCounts.pending}</Txt>}
          </Pressable>
          {list.type === 'regular' && !collections.items.length ? <IconButton disabled={pendingEntities.has(`collection/${list.id}`)} icon={Ellipsis} label={`Options for ${list.name}`} onPress={() => { setDrawer(false); setCollectionMenu(list); }} /> : <View style={{ width: 12 }} />}
        </View>;
      })}
    </ScrollView>
    {collections.bar}
    <View style={[s.row, { padding: 16, borderTopWidth: 1, borderColor: colors.border }]}>
      <View style={[s.brandIcon, { borderColor: colors.border, backgroundColor: colors.muted }]}><Txt bold>{user.name.charAt(0).toUpperCase()}</Txt></View>
      <View style={s.flex}><Txt numberOfLines={1} bold>{user.name}</Txt><Txt numberOfLines={1} muted size={12}>{user.email}</Txt></View>
      <IconButton icon={LogOut} label="Sign out" onPress={() => { setDrawer(false); void onSignOut().catch(e => setError(e.message)); }} />
    </View>
  </View>;

  const visibleDates = [...(active?.anniversaries ?? [])].filter(item => `${item.name} ${item.description ?? ''}`.toLowerCase().includes(filters.search.trim().toLowerCase()))
    .sort((a, b) => {
      const compare = filters.sort === 'name' ? a.name.localeCompare(b.name)
        : filters.sort === 'date' ? (new Date(a.date).getMonth() * 100 + new Date(a.date).getDate()) - (new Date(b.date).getMonth() * 100 + new Date(b.date).getDate())
          : daysUntil(a.date) - daysUntil(b.date);
      return filters.order === 'asc' ? compare : -compare;
    });
  const { completed, total, pending: remaining, highPriority } = active?.taskCounts ?? emptyTaskCounts;
  const progress = total ? Math.round(completed / total * 100) : 0;
  const hasFilters = Boolean(filters.search.trim() || filters.status !== 'all' || filters.priority !== 'all');

  const contentStyle = { width: '100%' as const, maxWidth: 1024, alignSelf: 'center' as const, padding: width >= 640 ? 32 : 16 };
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={refreshActive} tintColor={colors.secondary} />;
  const collectionHeader = <View style={{ gap: 12, marginBottom: active && !loading ? 12 : 0 }}>
    <ErrorMessage message={error} retry={refreshActive} />
    {loading ? <Skeleton /> : !active ? <Empty title="No collection selected" description="Choose a collection or create one to start organizing your tasks." action="New collection" onPress={() => openEditor({ kind: 'collection' })} />
      : <>
        <View style={s.between}><View style={{ flexShrink: 1 }}><Txt accessibilityRole="header" size={20} bold style={s.title}>{active.name}</Txt>
          <Txt muted>{dates ? `Tracking ${active.anniversaries?.length ?? 0} recurring dates` : `${total} ${total === 1 ? 'task' : 'tasks'} · ${completed} done`}</Txt></View>
          <Button primary icon={Plus} onPress={newItem}>{dates ? 'Add date' : 'New task'}</Button></View>
        <View style={{ alignSelf: 'flex-start' }}><Button icon={SlidersHorizontal} onPress={() => setDraft(filters)}>Search & filters{hasFilters ? ' (' + [!!filters.search, filters.status !== 'all', filters.priority !== 'all'].filter(Boolean).length + ')' : ''}</Button></View>
      </>}
  </View>;
  const emptyCollection = <Empty title={hasFilters ? `No matching ${dates ? 'dates' : 'tasks'}` : dates ? 'No special dates yet' : 'No tasks yet'}
              description={hasFilters ? 'Clear the filters to see all items in this collection.' : dates ? 'Add a birthday, anniversary, or other date that repeats each year.' : 'Add a task to start planning what needs to get done.'}
              action={hasFilters ? 'Clear filters' : dates ? 'Add a date' : 'Add a task'} onPress={hasFilters ? () => setFilters(defaultFilters) : newItem} />;
  const completion = <Panel style={{ padding: 12, gap: 12 }}><View style={s.between}><Txt bold>Completion</Txt><Txt mono muted size={12}>{progress}%</Txt></View>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={{ height: 6, borderRadius: 4, backgroundColor: colors.muted, overflow: 'hidden' }}><View style={{ width: `${progress}%`, height: 6, backgroundColor: colors.accent }} /></View>
              <View style={[s.row, { borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 }]}>{[
                ['Done', completed], ['Remaining', remaining], ['High priority', highPriority],
              ].map(([label, value]) => <View key={label} style={s.flex}><Txt muted size={12}>{label}</Txt><Txt mono>{value}</Txt></View>)}</View></Panel>;

  function renderTask({ item: task, index }: { item: Task; index: number }) {
    const first = index === 0;
    const last = index === visibleTasks.length - 1;
    return <Panel style={{
      borderTopLeftRadius: first ? 6 : 0, borderTopRightRadius: first ? 6 : 0,
      borderBottomLeftRadius: last ? 6 : 0, borderBottomRightRadius: last ? 6 : 0,
      borderTopWidth: first ? 1 : 0,
    }}>
      <SelectableRow disabled={taskPages.pendingTaskIds.has(task.id)} item={entryItem(task)} selection={entries} onEdit={() => openEditor({ kind: 'task', item: task })}><View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 8, paddingVertical: 12, borderColor: colors.border }}>
        {!entries.items.length && <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${task.name} ${task.status === 'completed' ? 'incomplete' : 'complete'}`} accessibilityState={{ checked: task.status === 'completed', disabled: busy || taskPages.pendingTaskIds.has(task.id) }} disabled={busy || taskPages.pendingTaskIds.has(task.id)}
          onPress={event => { event.stopPropagation(); void toggleTask(task); }} style={s.iconButton}>
          <View style={{ width: 18, height: 18, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderColor: task.status === 'pending' ? colors.secondary : colors.accent, backgroundColor: task.status === 'completed' ? colors.accent : 'transparent' }}>
            {task.status === 'completed' && <Check size={14} color={colors.background} />}{task.status === 'in_progress' && <Clock size={12} color={colors.accent} />}
          </View></Pressable>}
        <View style={[s.flex, { paddingTop: 6, gap: 4 }]}><Txt medium style={task.status === 'completed' ? { color: colors.secondary, textDecorationLine: 'line-through' } : undefined}>{task.name}</Txt>
          {task.description && <Txt muted numberOfLines={2}>{task.description}</Txt>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 }}><View style={[s.row, { gap: 4 }]}><Flag size={14} color={task.priority === 'high' && task.status !== 'completed' ? colors.warning : colors.secondary} /><Txt muted size={12}>{task.priority.replace(/^./, c => c.toUpperCase())}</Txt></View>
            {task.status === 'in_progress' && <Txt size={12}>In progress</Txt>}
            {task.dueDate && <Txt mono size={12} muted style={new Date(task.dueDate).getTime() < now && task.status !== 'completed' ? { color: colors.destructive } : undefined}>{new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {new Date(task.dueDate).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</Txt>}
          </View></View></View></SelectableRow>
    </Panel>;
  }

  const entityForm = editor ? (<EntityEditor editor={editor} remindersEnabled={notifications.supported ? notifications.status === 'enabled' : undefined}
      onClose={closeEditor} onSave={saveEntity} onDelete={editor.item ? () => {
      if (!editor.item) return;
      if (editor.kind === 'collection') collections.requestDelete([collectionItem(editor.item)]);
      else entries.requestDelete([entryItem(editor.item as Task | Anniversary)]);
    } : undefined} />) : null;

  const workspace = <View style={[s.flex, { flexDirection: 'row', backgroundColor: colors.background }]}>
    <Pattern />
    {width >= 768 && <View style={{ width: 240, borderRightWidth: 1, borderColor: colors.border }}>{sidebar}</View>}
    <View style={s.flex}>
      <View style={[s.row, { minHeight: width >= 768 ? 64 : 48, paddingHorizontal: width >= 640 ? 32 : 16, gap: 4, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.card }]}>
        {width < 768 && <><Brand iconOnly /><IconButton icon={Menu} label="Open navigation" onPress={() => setDrawer(true)} /></>}
        <View style={[s.row, { flex: 1, gap: 6 }]}>{width >= 640 && <Txt muted>Workspace</Txt>}
          {active && <>{width >= 640 && <ChevronRight size={14} color={colors.secondary} />}
            {!dates && !routine && <><Txt muted>Collections</Txt><ChevronRight size={14} color={colors.secondary} /></>}
            <Txt numberOfLines={1} style={s.flex}>{active.name}</Txt></>}
        </View>
        {notifications.supported && <IconButton icon={Bell} label="Notifications" onPress={() => setShowNotifications(true)} />}
      </View>
      {routine ? <Routines userId={user.id} revision={routineReload} onEditRoutine={openRoutineEditor} onChanged={refreshReminders} /> : dates ? (
        <ScrollView style={s.flex} refreshControl={refreshControl} contentContainerStyle={contentStyle}>
          {collectionHeader}
          {visibleDates.length ? <Panel>{visibleDates.map((date, i) => <SelectableRow disabled={pendingEntities.has(`anniversary/${date.id}`)} key={date.id} item={entryItem(date)} selection={entries} onEdit={() => openEditor({ kind: 'anniversary', item: date })}><View style={[s.row, { alignItems: 'flex-start', padding: 12, gap: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.border }]}>
                <View style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.muted }}>
                  <Txt mono muted size={12}>{new Date(date.date).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</Txt><Txt mono size={16}>{new Date(date.date).getDate()}</Txt>
                </View><View style={[s.flex, { gap: 4, paddingTop: 2 }]}><Txt medium>{date.name}</Txt>{date.description && <Txt muted>{date.description}</Txt>}
                  <Txt mono size={12} muted style={{ marginTop: 4 }}>{daysUntil(date.date) === 0 ? 'Today' : daysUntil(date.date) === 1 ? 'Tomorrow' : `in ${daysUntil(date.date)} days`}</Txt>
                  {date.reminderAt && new Date(date.reminderAt).getTime() > now && <View style={[s.row, { gap: 4 }]}>
                    <Bell size={12} color={colors.secondary} />
                    <Txt muted size={12}>{new Date(date.reminderAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Txt>
                  </View>}</View></View></SelectableRow>)}</Panel> : emptyCollection}
        </ScrollView>
      ) : (
        <FlatList key={active?.id} style={s.flex} contentContainerStyle={contentStyle}
          data={visibleTasks} keyExtractor={task => task.id} renderItem={renderTask}
          refreshControl={refreshControl} onEndReached={taskPages.loadMore} onEndReachedThreshold={0.4}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            // A fast scroll can reach the end before FlatList renders its last cell.
            if (contentSize.height - contentOffset.y <= layoutMeasurement.height * 1.4) taskPages.loadMore();
          }}
          scrollEventThrottle={64}
          ListHeaderComponent={collectionHeader}
          ListEmptyComponent={taskPages.loading ? <Skeleton /> : active && !loading && !taskPages.error ? emptyCollection : undefined}
          ListFooterComponent={active && !loading ? <View style={{ gap: 12, marginTop: 12 }}>
            {taskPages.loadingMore && <Skeleton />}
            <ErrorMessage message={taskPages.error} retry={taskPages.retry} />
            {completion}
          </View> : undefined}
        />
      )}
      {entries.bar}
    </View>
    {drawer && width < 768 && <Sheet drawer title="Workspace" onClose={() => setDrawer(false)}>{sidebar}</Sheet>}
    {showNotifications && <Sheet title="Notifications" onClose={() => setShowNotifications(false)}>
      <Txt muted>Tasks notify at their deadline, routines at their scheduled time, and special dates at the reminder time you choose.</Txt>
      <ErrorMessage message={notifications.error} retry={notifications.refresh} />
      {notifications.status === 'checking' && !notifications.error && <Skeleton />}
      {notifications.status === 'off' && <Button primary disabled={notifications.busy} onPress={notifications.enable}>Enable notifications</Button>}
      {notifications.status === 'enabled' && <Txt>Notifications are on for this device.</Txt>}
      {notifications.status === 'blocked' && <Txt>Allow notifications in your device settings to receive reminders.</Txt>}
      {(notifications.status === 'enabled' || notifications.status === 'blocked') && (
        <Button onPress={() => void Linking.openSettings().catch(() => setError('Could not open device settings.'))}>Open device settings</Button>
      )}
      {notifications.status === 'enabled' && notifications.exact !== 'granted' && (
        <Txt muted>Android may delay reminders unless you allow exact alarms.</Txt>
      )}
      {notifications.status === 'enabled' && notifications.exact === 'ask' && (
        <Button disabled={notifications.busy} onPress={notifications.enableExact}>Allow exact alarms</Button>
      )}
      {notifications.hasMore && <Txt muted>The next {reminderLimit} reminders are scheduled. Open Planforio regularly to keep the queue up to date.</Txt>}
    </Sheet>}
    {schedule && <Reschedule target={schedule} onClose={() => setSchedule(null)} onSave={saveSchedule} />}
    {editor?.kind === 'collection' && entityForm}
    {draft && <Sheet title="Search & filters" onClose={() => setDraft(null)} footer={<><Button onPress={() => setDraft(null)}>Cancel</Button><Button primary onPress={() => { setFilters(draft); setDraft(null); }}>Apply</Button></>}>
      {!dates && <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border }}>{[{ value: 'all', label: 'All tasks' }, ...options('pending', 'in_progress', 'completed')].map(option => <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: draft.status === option.value }} onPress={() => setDraft({ ...draft, status: option.value })}
        style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: draft.status === option.value ? colors.accent : 'transparent' }}><Txt medium muted={draft.status !== option.value} size={13}>{option.label}</Txt></Pressable>)}</View>}
      <Field hideLabel icon={Search} label={dates ? 'Search dates' : 'Search tasks'} value={draft.search} onChangeText={search => setDraft({ ...draft, search })} placeholder={dates ? 'Search dates…' : 'Search tasks…'} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {!dates && <View style={s.flex}><Select hideLabel label="Priority" value={draft.priority} onChange={priority => setDraft({ ...draft, priority })} options={[{ value: 'all', label: 'Priority' }, ...options('high', 'medium', 'low')]} /></View>}
        <View style={s.flex}><Select hideLabel label="Sort by" value={draft.sort} onChange={sort => setDraft({ ...draft, sort })} options={dates ? [{ value: 'createdAt', label: 'Next occurrence' }, { value: 'date', label: 'Date' }, ...options('name')] : [{ value: 'createdAt', label: 'Added' }, { value: 'dueDate', label: 'Due date' }, ...options('priority', 'name')]} /></View>
        <IconButton icon={draft.order === 'asc' ? ArrowUp : ArrowDown} label={draft.order === 'asc' ? 'Sort descending' : 'Sort ascending'} onPress={() => setDraft({ ...draft, order: draft.order === 'asc' ? 'desc' : 'asc' })} />
      </View>
    </Sheet>}
    {collectionMenu && <Sheet title={collectionMenu.name} onClose={() => setCollectionMenu(null)}><Button icon={Pencil} onPress={() => { openEditor({ kind: 'collection', item: collectionMenu }); setCollectionMenu(null); }}>Rename</Button>
      <Button icon={Trash2} destructive onPress={() => { collections.requestDelete([collectionItem(collectionMenu)]); setCollectionMenu(null); }}>Delete collection</Button></Sheet>}
  </View>;
  return <NavigationContainer ref={navigation} theme={{ ...(dark ? DarkTheme : DefaultTheme), colors: { ...(dark ? DarkTheme : DefaultTheme).colors, background: colors.background, card: colors.card, text: colors.foreground, border: colors.border, primary: colors.accent } }}>
    <View style={s.flex}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none', gestureEnabled: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Workspace">{() => workspace}</Stack.Screen>
        <Stack.Screen name="EntityEditor">{() => entityForm}</Stack.Screen>
        <Stack.Screen name="RoutineEditor">{() => routineEditor ? <RoutineEditor routine={routineEditor.routine} onClose={closeRoutineEditor} onSave={saveRoutine}
          onDelete={routineEditor.routine ? () => routineSelection.requestDelete([{ id: routineEditor.routine!.id, name: routineEditor.routine!.name, endpoint: '/api/routines/' + routineEditor.routine!.id }]) : undefined} /> : null}</Stack.Screen>
      </Stack.Navigator>
      {entries.dialog}{collections.dialog}{routineSelection.dialog}
    </View>
  </NavigationContainer>;
}
