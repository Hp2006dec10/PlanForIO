import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { ArrowDown, ArrowUp, CalendarDays, Check, ChevronRight, Clock, Ellipsis, Flag, Folder, LogOut, Menu, Pencil, Plus, Repeat, Search, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import type { Anniversary, List, Task, UserInfo } from '../../app/dashboard/types';
import { api } from './api';
import { Brand, Button, Empty, ErrorMessage, Field, IconButton, Panel, Pattern, Select, Sheet, Skeleton, ThemeToggle, Txt, options, s, useTheme } from './ui';
import EntityEditor, { type Editor } from './EntityEditor';
import { defaultFilters, daysUntil, filterTasks, type Filters } from './taskFilters';
import Routines from './Routines';

export default function Dashboard({ user, onSignOut }: { user: UserInfo; onSignOut: () => Promise<void> }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [lists, setLists] = useState<List[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const pending = useRef(false);
  const [collectionMenu, setCollectionMenu] = useState<List | null>(null);
  const active = lists.find(list => list.id === selected) ?? lists[0];
  const dates = active?.type === 'anniversary';
  const routine = active?.type === 'routine';

  const load = useCallback(async () => {
    const result = await api<{ lists: List[] }>('/api/lists');
    setLists(result.lists);
  }, []);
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
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { listener.remove(); clearInterval(timer); };
  }, [refresh]);
  async function mutate(operation: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await operation(); await refresh(); }
    catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setBusy(false); }
  }
  function askDelete(endpoint: string, name: string, noun: string) {
    setConfirmation({ title: `Delete ${noun}?`, description: `“${name}”${noun === 'collection' ? ' and all of its tasks' : ''} will be permanently deleted.`,
      run: async () => { await api(endpoint, 'DELETE'); } });
  }
  async function saveEntity(body: Record<string, unknown>) {
    if (!editor) return;
    const route = editor.kind === 'collection' ? 'lists' : editor.kind === 'anniversary' ? 'anniversaries' : 'tasks';
    const result = await api<{ list?: List }>(`/api/${route}${editor.item ? '/' + editor.item.id : ''}`, editor.item ? 'PUT' : 'POST',
      { ...body, ...(editor.kind === 'collection' ? {} : { listId: active?.id }) });
    if (result.list) setSelected(result.list.id);
    setEditor(null);
    await refresh();
  }
  function chooseList(id: string) { setSelected(id); setFilters(defaultFilters); setDrawer(false); }
  function newItem() { setEditor({ kind: dates ? 'anniversary' : 'task' }); }

  const sidebar = <View style={[s.flex, { backgroundColor: colors.card }]}>
    <View style={[s.between, { padding: 12, borderBottomWidth: 1, borderColor: colors.border }]}><Brand /><View style={s.row}><ThemeToggle />{width < 768 && <IconButton icon={X} label="Close navigation" onPress={() => setDrawer(false)} />}</View></View>
    <ScrollView style={s.flex} contentContainerStyle={{ padding: 12, gap: 4 }}>
      <View style={s.between}><Txt muted size={12} bold style={{ paddingLeft: 10, letterSpacing: 1 }}>COLLECTIONS</Txt>
        <IconButton icon={Plus} label="New collection" onPress={() => { setDrawer(false); setEditor({ kind: 'collection' }); }} /></View>
      {[...lists.filter(l => l.type === 'regular'), ...lists.filter(l => l.type !== 'regular').sort((a, b) => a.type.localeCompare(b.type))].map(list => {
        const Icon = list.type === 'routine' ? Repeat : list.type === 'anniversary' ? CalendarDays : Folder;
        const selected = active?.id === list.id;
        return <View key={list.id} style={[s.row, { gap: 0, borderLeftWidth: 2, borderLeftColor: selected ? colors.accent : 'transparent',
          backgroundColor: selected ? (colors.accent.replace('hsl(', 'hsla(').replace(')', ',0.1)')) : 'transparent', borderRadius: 4 }]}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={list.name} onPress={() => chooseList(list.id)} style={[s.row, { flex: 1, paddingLeft: 10, minHeight: 40 }]}>
            <Icon size={16} color={selected ? colors.accent : colors.secondary} /><Txt numberOfLines={1} muted={!selected} style={s.flex}>{list.name}</Txt>
            {list.type !== 'routine' && <Txt muted mono size={12}>{list.type === 'anniversary' ? list.anniversaries?.length ?? 0 : list.tasks.filter(t => t.status !== 'completed').length}</Txt>}
          </Pressable>
          {list.type === 'regular' ? <IconButton icon={Ellipsis} label={`Options for ${list.name}`} onPress={() => { setDrawer(false); setCollectionMenu(list); }} /> : <View style={{ width: 12 }} />}
        </View>;
      })}
    </ScrollView>
    <View style={[s.row, { padding: 16, borderTopWidth: 1, borderColor: colors.border }]}>
      <View style={[s.brandIcon, { borderColor: colors.border, backgroundColor: colors.muted }]}><Txt bold>{user.name.charAt(0).toUpperCase()}</Txt></View>
      <View style={s.flex}><Txt numberOfLines={1} bold>{user.name}</Txt><Txt numberOfLines={1} muted size={12}>{user.email}</Txt></View>
      <IconButton icon={LogOut} label="Sign out" onPress={() => { setDrawer(false); void onSignOut().catch(e => setError(e.message)); }} />
    </View>
  </View>;

  const visibleTasks = filterTasks(active?.tasks ?? [], filters);
  const visibleDates = [...(active?.anniversaries ?? [])].filter(item => `${item.name} ${item.description ?? ''}`.toLowerCase().includes(filters.search.trim().toLowerCase()))
    .sort((a, b) => {
      const compare = filters.sort === 'name' ? a.name.localeCompare(b.name)
        : filters.sort === 'date' ? (new Date(a.date).getMonth() * 100 + new Date(a.date).getDate()) - (new Date(b.date).getMonth() * 100 + new Date(b.date).getDate())
          : daysUntil(a.date) - daysUntil(b.date);
      return filters.order === 'asc' ? compare : -compare;
    });
  const completed = active?.tasks.filter(task => task.status === 'completed').length ?? 0;
  const total = active?.tasks.length ?? 0;
  const progress = total ? Math.round(completed / total * 100) : 0;
  const hasFilters = Boolean(filters.search || filters.status !== 'all' || filters.priority !== 'all');
  const actionRow = (item: Task | Anniversary, kind: 'task' | 'anniversary') => <View style={{ flexDirection: 'row' }}>
    <IconButton compact icon={Pencil} label={`Edit ${kind === 'task' ? 'task' : 'date'} ${item.name}`} onPress={() => setEditor(kind === 'task' ? { kind, item: item as Task } : { kind, item: item as Anniversary })} />
    <IconButton compact icon={Trash2} label={`Delete ${item.name}`} disabled={busy} onPress={() => askDelete(`/api/${kind === 'task' ? 'tasks' : 'anniversaries'}/${item.id}`, item.name, kind === 'task' ? 'task' : 'special date')} />
  </View>;

  return <View style={[s.flex, { flexDirection: 'row', backgroundColor: colors.background }]}>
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
      </View>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.secondary} />}
        contentContainerStyle={{ width: '100%', maxWidth: 1024, alignSelf: 'center', padding: width >= 640 ? 32 : 16, gap: 12 }}>
        <ErrorMessage message={error} retry={() => void refresh()} />
        {loading ? <Skeleton /> : !active ? <Empty title="No collection selected" description="Choose a collection or create one to start organizing your tasks." action="New collection" onPress={() => setEditor({ kind: 'collection' })} />
          : routine ? <Routines /> : <>
            <View style={s.between}><View style={{ flexShrink: 1 }}><Txt accessibilityRole="header" size={20} bold style={s.title}>{active.name}</Txt>
              <Txt muted>{dates ? `Tracking ${active.anniversaries?.length ?? 0} recurring dates` : `${total} ${total === 1 ? 'task' : 'tasks'} · ${completed} done`}</Txt></View>
              <Button primary icon={Plus} onPress={newItem}>{dates ? 'Add date' : 'New task'}</Button></View>
            <View style={{ alignSelf: 'flex-start' }}><Button icon={SlidersHorizontal} onPress={() => setDraft(filters)}>Search & filters{hasFilters ? ' (' + [!!filters.search, filters.status !== 'all', filters.priority !== 'all'].filter(Boolean).length + ')' : ''}</Button></View>
            {(dates ? visibleDates.length : visibleTasks.length) === 0 ? <Empty title={hasFilters ? `No matching ${dates ? 'dates' : 'tasks'}` : dates ? 'No special dates yet' : 'No tasks yet'}
              description={hasFilters ? 'Clear the filters to see all items in this collection.' : dates ? 'Add a birthday, anniversary, or other date that repeats each year.' : 'Add a task to start planning what needs to get done.'}
              action={hasFilters ? 'Clear filters' : dates ? 'Add a date' : 'Add a task'} onPress={hasFilters ? () => setFilters(defaultFilters) : newItem} />
              : <Panel>{dates ? visibleDates.map((date, i) => <View key={date.id} style={[s.row, { alignItems: 'flex-start', padding: 12, gap: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.border }]}>
                <View style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.muted }}>
                  <Txt mono muted size={12}>{new Date(date.date).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</Txt><Txt mono size={16}>{new Date(date.date).getDate()}</Txt>
                </View><View style={[s.flex, { gap: 4, paddingTop: 2 }]}><Txt medium>{date.name}</Txt>{date.description && <Txt muted>{date.description}</Txt>}
                  <Txt mono size={12} muted style={{ marginTop: 4 }}>{daysUntil(date.date) === 0 ? 'Today' : daysUntil(date.date) === 1 ? 'Tomorrow' : `in ${daysUntil(date.date)} days`}</Txt></View>{actionRow(date, 'anniversary')}</View>)
                : visibleTasks.map((task, i) => <View key={task.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 8, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
                  <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark ${task.name} ${task.status === 'completed' ? 'incomplete' : 'complete'}`} accessibilityState={{ checked: task.status === 'completed', disabled: busy }} disabled={busy}
                    onPress={() => void mutate(() => api('/api/tasks/' + task.id, 'PUT', { status: task.status === 'completed' ? 'pending' : 'completed' }))} style={s.iconButton}>
                    <View style={{ width: 18, height: 18, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center', borderColor: task.status === 'pending' ? colors.secondary : colors.accent, backgroundColor: task.status === 'completed' ? colors.accent : 'transparent' }}>
                      {task.status === 'completed' && <Check size={14} color={colors.background} />}{task.status === 'in_progress' && <Clock size={12} color={colors.accent} />}
                    </View></Pressable>
                  <View style={[s.flex, { paddingTop: 6, gap: 4 }]}><Txt medium style={task.status === 'completed' ? { color: colors.secondary, textDecorationLine: 'line-through' } : undefined}>{task.name}</Txt>
                    {task.description && <Txt muted numberOfLines={2}>{task.description}</Txt>}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 }}><View style={[s.row, { gap: 4 }]}><Flag size={14} color={task.priority === 'high' && task.status !== 'completed' ? colors.warning : colors.secondary} /><Txt muted size={12}>{task.priority.replace(/^./, c => c.toUpperCase())}</Txt></View>
                      {task.status === 'in_progress' && <Txt size={12}>In progress</Txt>}
                      {task.dueDate && <Txt mono size={12} muted style={new Date(task.dueDate).getTime() < now && task.status !== 'completed' ? { color: colors.destructive } : undefined}>{new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {new Date(task.dueDate).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</Txt>}
                    </View></View>{actionRow(task, 'task')}</View>)}</Panel>}
            {!dates && <Panel style={{ padding: 12, gap: 12 }}><View style={s.between}><Txt bold>Completion</Txt><Txt mono muted size={12}>{progress}%</Txt></View>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={{ height: 6, borderRadius: 4, backgroundColor: colors.muted, overflow: 'hidden' }}><View style={{ width: `${progress}%`, height: 6, backgroundColor: colors.accent }} /></View>
              <View style={[s.row, { borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 }]}>{[
                ['Done', completed], ['Remaining', total - completed], ['High priority', active.tasks.filter(t => t.priority === 'high' && t.status !== 'completed').length],
              ].map(([label, value]) => <View key={label} style={s.flex}><Txt muted size={12}>{label}</Txt><Txt mono>{value}</Txt></View>)}</View></Panel>}
          </>}
      </ScrollView>
    </View>
    {drawer && width < 768 && <Sheet drawer title="Workspace" onClose={() => setDrawer(false)}>{sidebar}</Sheet>}
    {editor && <EntityEditor editor={editor} onClose={() => setEditor(null)} onSave={saveEntity} />}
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
    {collectionMenu && <Sheet title={collectionMenu.name} onClose={() => setCollectionMenu(null)}><Button icon={Pencil} onPress={() => { setEditor({ kind: 'collection', item: collectionMenu }); setCollectionMenu(null); }}>Rename</Button>
      <Button icon={Trash2} destructive onPress={() => { askDelete('/api/lists/' + collectionMenu.id, collectionMenu.name, 'collection'); setCollectionMenu(null); }}>Delete collection</Button></Sheet>}
    {confirmation && <Sheet title={confirmation.title} onClose={() => { if (!busy) setConfirmation(null); }} footer={<><Button disabled={busy} onPress={() => setConfirmation(null)}>Cancel</Button><Button destructive disabled={busy} onPress={() => void mutate(async () => { await confirmation.run(); setConfirmation(null); })}>{busy ? 'Deleting…' : 'Delete'}</Button></>}><Txt>{confirmation.description}</Txt><ErrorMessage message={error} /></Sheet>}
  </View>;
}
