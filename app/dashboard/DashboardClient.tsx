'use client';

import { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  AlertCircle, CalendarDays, ChevronRight, Folder, ListChecks, Menu, Plus, Search, X, type LucideIcon,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useAppMessage, type ConfirmOptions } from '@/app/components/AppMessageProvider';
import Brand from '@/app/components/Brand';
import Sidebar from '../components/Sidebar';
import TaskCard from '../components/TaskCard';
import TaskFilters from '../components/TaskFilters';
import TaskModal from '../components/TaskModal';
import AnniversaryCard from '../components/AnniversaryCard';
import AnniversaryFilters from '../components/AnniversaryFilters';
import AnniversaryModal from '../components/AnniversaryModal';
import { Task, CollectionSummary, TaskPage, UserInfo, Anniversary } from './types';
import RoutineCollection from './RoutineCollection';
import { applyTaskCountChange, createTaskDraft, emptyTaskCounts, useTaskPages } from '@/lib/useTaskPages';
import { useOptimisticResource } from '@/lib/useOptimisticResource';

interface DashboardClientProps {
  user: UserInfo;
  initialLists: CollectionSummary[];
}

const emptySubscribe = () => () => {};

async function requestTaskPage(path: string, signal: AbortSignal): Promise<TaskPage> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Could not load tasks.');
  return response.json();
}

export default function DashboardClient({ user, initialLists }: DashboardClientProps) {
  const { showConfirm } = useAppMessage();
  const pendingDeletions = useRef(new Set<string>());
  const pendingToggles = useRef(new Set<string>());
  const main = useRef<HTMLElement>(null);
  const taskSentinel = useRef<HTMLDivElement>(null);
  const { data: lists, mutate: mutateLists } = useOptimisticResource<CollectionSummary[]>(initialLists);
  const [selectedListId, setSelectedListId] = useState<string | null>(
    initialLists.length > 0 ? initialLists[0].id : null
  );

  // App settings & state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Filter/Sort States for Tasks
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all, pending, in_progress, completed
  const [priorityFilter, setPriorityFilter] = useState('all'); // all, low, medium, high
  const [sortBy, setSortBy] = useState('createdAt'); // createdAt, dueDate, priority, name
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Filter/Sort States for Anniversaries
  const [anniversarySearchQuery, setAnniversarySearchQuery] = useState('');
  const [anniversarySortBy, setAnniversarySortBy] = useState('nextOccurrence'); // nextOccurrence, date, name
  const [anniversarySortOrder, setAnniversarySortOrder] = useState<'asc' | 'desc'>('asc');

  // List Inline state (shared with Sidebar)
  const [isCreatingList, setIsCreatingList] = useState(false);

  // Modals States
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [anniversaryModalOpen, setAnniversaryModalOpen] = useState(false);
  const [editingAnniversary, setEditingAnniversary] = useState<Anniversary | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  // Find currently active list
  const activeList = useMemo(() => {
    return lists.find(list => list.id === selectedListId) ?? lists[0] ?? null;
  }, [lists, selectedListId]);
  const activeListId = activeList?.id ?? null;
  const isAnniversaryActive = activeList?.type === 'anniversary';
  const isRoutineActive = activeList?.type === 'routine';
  const taskPages = useTaskPages(isAnniversaryActive || isRoutineActive || activeList?.id.startsWith('local-') ? undefined : activeList?.id, {
    search: searchQuery, status: statusFilter, priority: priorityFilter, sort: sortBy, order: sortOrder,
  }, requestTaskPage);
  const { hasMore, loadMore } = taskPages;

  useEffect(() => {
    const target = taskSentinel.current;
    if (!hasMore || !target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) loadMore();
    }, { root: main.current, rootMargin: '0px 0px 240px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const deleteAfterConfirmation = async (endpoint: string, options: ConfirmOptions, failureMessage: string,
    optimistic?: () => { commit: () => void; rollback: () => void }) => {
    if (pendingDeletions.current.has(endpoint)) return false;
    pendingDeletions.current.add(endpoint);
    const opener = document.activeElement;
    let edit: ReturnType<NonNullable<typeof optimistic>> | undefined;

    try {
      if (!await showConfirm(options)) return false;
      edit = optimistic?.();

      setErrorMessage('');
      const res = await fetch(endpoint, { method: 'DELETE' });
      const data = await res.json();

      if (!res.ok || !data.success) {
        edit?.rollback();
        setErrorMessage(data.message || failureMessage);
        return false;
      }
      edit?.commit();

      if (opener && document.activeElement === opener) {
        const fallback = opener.closest('[role="dialog"]')?.querySelector<HTMLElement>('[data-message-focus-fallback]')
          ?? document.querySelector<HTMLElement>('main [data-message-focus-fallback]');
        fallback?.focus({ preventScroll: true });
      }

      return true;
    } catch {
      edit?.rollback();
      setErrorMessage(failureMessage);
      return false;
    } finally {
      pendingDeletions.current.delete(endpoint);
    }
  };

  // List Operations
  const handleCreateList = async (name: string) => {
    setIsLoading(true);
    setErrorMessage('');
    const now = new Date().toISOString();
    const draft: CollectionSummary = { id: `local-${Date.now()}`, name: name.trim(), userId: user.id,
      type: 'regular', createdAt: now, updatedAt: now, taskCounts: emptyTaskCounts };
    const edit = mutateLists(previous => [...previous, draft]);
    try {
      const res = await fetch('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        edit.commit(previous => [...previous, { ...data.list, taskCounts: emptyTaskCounts }]);
        setSelectedListId(data.list.id);
        return true;
      } else {
        edit.rollback();
        setErrorMessage(data.message || 'Failed to create list');
        return false;
      }
    } catch {
      edit.rollback();
      setErrorMessage('Network error, please try again.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleRenameList = async (listId: string, name: string) => {
    setIsLoading(true);
    setErrorMessage('');
    const edit = mutateLists(previous => previous.map(list => list.id === listId ? { ...list, name: name.trim() } : list));
    try {
      const res = await fetch(`/api/lists/${listId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        edit.commit(previous => previous.map(list => list.id === listId ? { ...list, name: data.list.name } : list));
        return true;
      } else {
        edit.rollback();
        setErrorMessage(data.message || 'Failed to rename list');
        return false;
      }
    } catch {
      edit.rollback();
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteList = async (listId: string) => {
    const list = lists.find(item => item.id === listId);
    if (!list) return false;

    const deleted = await deleteAfterConfirmation(`/api/lists/${list.id}`, {
      title: 'Delete collection?',
      message: `“${list.name}” and all of its tasks will be permanently deleted.`,
      confirmLabel: 'Delete collection',
      destructive: true,
    }, 'Could not delete the collection. Please try again.', () => mutateLists(previous => previous.filter(item => item.id !== list.id)));

    return deleted;
  };

  // Task Operations
  const handleOpenCreateTask = () => {
    setErrorMessage('');
    setEditingTask(null);
    setTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: Task) => {
    setErrorMessage('');
    setEditingTask(task);
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (payload: {
    name: string;
    description: string | null;
    dueDate: string | null;
    priority: 'low' | 'medium' | 'high';
    status: 'pending' | 'in_progress' | 'completed';
  }) => {
    setIsLoading(true);
    setErrorMessage('');

    const before = editingTask ?? undefined;
    const draft = createTaskDraft(user.id, activeListId!, payload, before);
    const taskEdit = taskPages.optimisticTask(before, draft);
    const countEdit = mutateLists(previous => applyTaskCountChange(previous, before, draft));
    setTaskModalOpen(false);
    try {
      let res;
      if (editingTask) {
        res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      } else {
        res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      }

      const data = await res.json();

      if (res.ok && data.success) {
        taskEdit.commit(data.task);
        countEdit.commit(previous => applyTaskCountChange(previous, before, data.task));
        taskPages.refresh();
        return true;
      } else {
        taskEdit.rollback(); countEdit.rollback(); setTaskModalOpen(true);
        setErrorMessage(data.message || 'Failed to save task');
        return false;
      }
    } catch {
      taskEdit.rollback(); countEdit.rollback(); setTaskModalOpen(true);
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const task = taskPages.tasks.find(item => item.id === taskId);
    if (!task) return;

    await deleteAfterConfirmation(`/api/tasks/${task.id}`, {
      title: 'Delete task?',
      message: `“${task.name}” will be permanently deleted.`,
      confirmLabel: 'Delete task',
      destructive: true,
    }, 'Could not delete the task. Please try again.', () => {
      const taskEdit = taskPages.optimisticTask(task);
      const countEdit = mutateLists(previous => applyTaskCountChange(previous, task));
      return { commit: () => { taskEdit.commit(); countEdit.commit(); },
        rollback: () => { taskEdit.rollback(); countEdit.rollback(); } };
    });
  };

  const handleToggleTaskStatus = async (task: Task) => {
    if (pendingToggles.current.has(task.id)) return;
    pendingToggles.current.add(task.id);
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    setErrorMessage('');
    const draft = { ...task, status: nextStatus };
    const taskEdit = taskPages.optimisticTask(task, draft);
    const countEdit = mutateLists(previous => applyTaskCountChange(previous, task, draft));

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) throw new Error(data.message || 'Could not update the task.');
      taskEdit.commit(data.task);
      countEdit.commit(previous => applyTaskCountChange(previous, task, data.task));
    } catch {
      taskEdit.rollback(); countEdit.rollback();
      setErrorMessage('Could not update the task. Please try again.');
    } finally {
      pendingToggles.current.delete(task.id);
    }
  };

  // Anniversary Operations
  const handleOpenCreateAnniversary = () => {
    setErrorMessage('');
    setEditingAnniversary(null);
    setAnniversaryModalOpen(true);
  };

  const handleOpenEditAnniversary = (anniversary: Anniversary) => {
    setErrorMessage('');
    setEditingAnniversary(anniversary);
    setAnniversaryModalOpen(true);
  };

  const handleSaveAnniversary = async (payload: {
    name: string;
    description: string | null;
    date: string;
  }) => {
    setIsLoading(true);
    setErrorMessage('');
    const before = editingAnniversary ?? undefined;
    const now = new Date().toISOString();
    const draft: Anniversary = { id: `local-${Date.now()}`, userId: user.id, listId: activeListId!, createdAt: now,
      updatedAt: now, ...before, ...payload };
    const replace = (previous: CollectionSummary[], after: Anniversary) => previous.map(list => list.id === draft.listId
      ? { ...list, anniversaries: [after, ...(list.anniversaries ?? []).filter(item => item.id !== before?.id && item.id !== after.id)] } : list);
    const edit = mutateLists(previous => replace(previous, draft));
    setAnniversaryModalOpen(false);

    try {
      let res;
      if (editingAnniversary) {
        res = await fetch(`/api/anniversaries/${editingAnniversary.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      } else {
        res = await fetch('/api/anniversaries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, listId: activeListId }),
        });
      }

      const data = await res.json();

      if (res.ok && data.success) {
        edit.commit(previous => replace(previous, data.anniversary));
        return true;
      } else {
        edit.rollback(); setAnniversaryModalOpen(true);
        setErrorMessage(data.message || 'Failed to save special date');
        return false;
      }
    } catch {
      edit.rollback(); setAnniversaryModalOpen(true);
      setErrorMessage('Network error');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAnniversary = async (anniversaryId: string) => {
    const anniversary = activeList?.anniversaries?.find(item => item.id === anniversaryId);
    if (!anniversary) return;

    await deleteAfterConfirmation(`/api/anniversaries/${anniversary.id}`, {
      title: 'Delete special date?',
      message: `“${anniversary.name}” will be permanently deleted.`,
      confirmLabel: 'Delete special date',
      destructive: true,
    }, 'Could not delete the special date. Please try again.', () => mutateLists(previous => previous.map(list => list.id === anniversary.listId
        ? { ...list, anniversaries: list.anniversaries?.filter(item => item.id !== anniversary.id) }
        : list)));
  };

  // Filter and Sort active anniversaries
  const filteredAndSortedAnniversaries = useMemo(() => {
    if (!activeList || activeList.type !== 'anniversary' || !activeList.anniversaries) return [];

    let result = [...activeList.anniversaries];

    // 1. Search Query Filter
    if (anniversarySearchQuery.trim()) {
      const q = anniversarySearchQuery.trim().toLowerCase();
      result = result.filter(a =>
        a.name.toLowerCase().includes(q) ||
        (a.description && a.description.toLowerCase().includes(q))
      );
    }

    // Helper to calculate days remaining
    const getDaysRemaining = (dateStr: string | Date) => {
      const date = new Date(dateStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const nextOccurrence = new Date(today.getFullYear(), date.getMonth(), date.getDate());
      if (nextOccurrence < today) {
        nextOccurrence.setFullYear(today.getFullYear() + 1);
      }
      return Math.ceil((nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    };

    // 2. Sort
    result.sort((a, b) => {
      if (anniversarySortBy === 'nextOccurrence') {
        const daysA = getDaysRemaining(a.date);
        const daysB = getDaysRemaining(b.date);
        return anniversarySortOrder === 'asc' ? daysA - daysB : daysB - daysA;
      }

      if (anniversarySortBy === 'date') {
        const dateA = new Date(a.date);
        const dateB = new Date(b.date);
        const valA = dateA.getMonth() * 100 + dateA.getDate();
        const valB = dateB.getMonth() * 100 + dateB.getDate();
        return anniversarySortOrder === 'asc' ? valA - valB : valB - valA;
      }

      // Name sort
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      if (nameA < nameB) return anniversarySortOrder === 'asc' ? -1 : 1;
      if (nameA > nameB) return anniversarySortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [activeList, anniversarySearchQuery, anniversarySortBy, anniversarySortOrder]);

  const activeTasksCount = activeList?.taskCounts ?? emptyTaskCounts;
  const completionPercentage = activeTasksCount.total
    ? Math.round(activeTasksCount.completed / activeTasksCount.total * 100)
    : 0;
  const dateCount = activeList?.anniversaries?.length ?? 0;
  const hasTaskFilters = Boolean(searchQuery.trim() || statusFilter !== 'all' || priorityFilter !== 'all');
  const hasDateSearch = Boolean(anniversarySearchQuery.trim());
  const ListIcon = isAnniversaryActive ? CalendarDays : Folder;

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-background bg-dot-matrix text-foreground">
      <Sidebar
        user={user}
        lists={lists}
        activeListId={activeListId}
        setActiveListId={id => { if (!id || !id.startsWith('local-')) setSelectedListId(id); }}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        onCreateList={handleCreateList}
        onRenameList={handleRenameList}
        onDeleteList={handleDeleteList}
        isLoading={isLoading}
        isCreatingList={isCreatingList}
        setIsCreatingList={setIsCreatingList}
        mobileError={sidebarOpen ? errorMessage : ''}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-8 md:h-16">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
            <div className="flex md:hidden"><Brand iconOnly /></div>
            <button
              id="workspace-navigation-button"
              type="button"
              aria-label="Open navigation"
              aria-haspopup="dialog"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
              className="icon-button md:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>

            <nav aria-label="Workspace location" className="flex min-w-0 items-center gap-1.5 text-sm sm:gap-2.5">
              <span className={`shrink-0 text-muted-foreground ${activeList ? 'hidden sm:inline' : ''}`}>Workspace</span>
              {activeList && (
                <>
                  <ChevronRight aria-hidden="true" className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
                  {!isAnniversaryActive && !isRoutineActive && (
                    <>
                      <span className="shrink-0 text-muted-foreground">Collections</span>
                      <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                    </>
                  )}
                  <span aria-current="location" title={activeList.name} className="truncate font-medium">{activeList.name}</span>
                </>
              )}
            </nav>
          </div>
          <span className="hidden shrink-0 items-center gap-2 text-xs font-mono text-muted-foreground tabular-nums sm:flex">
            <CalendarDays aria-hidden="true" className="size-4" />
            {mounted && new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}
          </span>
        </header>

        <main ref={main} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:px-8 lg:py-9">
            {errorMessage && !taskModalOpen && !anniversaryModalOpen && !sidebarOpen && (
              <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-destructive/40 bg-card py-1 pl-3 pr-1 text-sm text-destructive">
                <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
                <span className="flex-1">{errorMessage}</span>
                <button type="button" onClick={() => setErrorMessage('')} aria-label="Dismiss error" className="icon-button">
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
            )}

            {!activeList ? (
              <>
                <h1 tabIndex={-1} data-message-focus-fallback className="mb-5 text-xl font-semibold tracking-tight">Workspace</h1>
                <WorkspaceEmpty
                  icon={Folder}
                  title="No collection selected"
                  description="Choose a collection or create one to start organizing your tasks."
                  actionLabel="New collection"
                  onAction={() => {
                    setIsCreatingList(true);
                    if (window.matchMedia('(width < 48rem)').matches) setSidebarOpen(true);
                  }}
                />
              </>
            ) : isRoutineActive ? (
              <RoutineCollection userId={user.id} />
            ) : (
              <div className="grid gap-3 lg:gap-5">
                <div className="flex items-center justify-between gap-3 md:items-start">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="hidden size-10 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground sm:grid">
                      <ListIcon aria-hidden="true" className="size-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <h1 tabIndex={-1} data-message-focus-fallback className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{activeList.name}</h1>
                      <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                        {isAnniversaryActive
                          ? `Tracking ${dateCount} recurring ${dateCount === 1 ? 'date' : 'dates'}`
                          : <>
                              {activeTasksCount.total} {activeTasksCount.total === 1 ? 'task' : 'tasks'}
                              <span className="lg:hidden"> · {activeTasksCount.completed} done</span>
                              <span className="hidden lg:inline"> in this collection</span>
                            </>}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={isAnniversaryActive ? handleOpenCreateAnniversary : handleOpenCreateTask}
                    className="button-primary min-h-10"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {isAnniversaryActive ? 'Add date' : 'New task'}
                  </button>
                </div>

                {isAnniversaryActive ? (
                  <>
                    <AnniversaryFilters
                      searchQuery={anniversarySearchQuery}
                      setSearchQuery={setAnniversarySearchQuery}
                      sortBy={anniversarySortBy}
                      setSortBy={setAnniversarySortBy}
                      sortOrder={anniversarySortOrder}
                      setSortOrder={setAnniversarySortOrder}
                    />

                    {filteredAndSortedAnniversaries.length === 0 ? (
                      <WorkspaceEmpty
                        icon={hasDateSearch ? Search : CalendarDays}
                        title={hasDateSearch ? 'No matching dates' : 'No special dates yet'}
                        description={hasDateSearch ? 'Try a different search or clear the current one.' : 'Add a birthday, anniversary, or other date that repeats each year.'}
                        actionLabel={hasDateSearch ? 'Clear search' : 'Add a date'}
                        onAction={hasDateSearch ? () => setAnniversarySearchQuery('') : handleOpenCreateAnniversary}
                      />
                    ) : (
                      <div role="list" aria-label="Special dates" key="dates" className="relative divide-y divide-border rounded-md border border-border bg-card">
                        <AnimatePresence initial={false}>
                          {filteredAndSortedAnniversaries.map(anniversary => (
                            <AnniversaryCard
                              key={anniversary.id}
                              anniversary={anniversary}
                              pending={isLoading}
                              onEdit={handleOpenEditAnniversary}
                              onDelete={handleDeleteAnniversary}
                              mounted={mounted}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3 lg:order-2 lg:space-y-5">
                    <TaskFilters
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      statusFilter={statusFilter}
                      setStatusFilter={setStatusFilter}
                      priorityFilter={priorityFilter}
                      setPriorityFilter={setPriorityFilter}
                      sortBy={sortBy}
                      setSortBy={setSortBy}
                      sortOrder={sortOrder}
                      setSortOrder={setSortOrder}
                    />

                    {taskPages.loading ? (
                      <div role="status">
                        <span className="sr-only">Loading tasks</span>
                        <div aria-hidden="true" className="h-16 animate-pulse rounded-md border border-border bg-muted" />
                      </div>
                    ) : null}
                    {!taskPages.loading && !taskPages.error && taskPages.tasks.length === 0 ? (
                      <WorkspaceEmpty
                        icon={hasTaskFilters ? Search : ListChecks}
                        title={hasTaskFilters ? 'No matching tasks' : 'No tasks yet'}
                        description={hasTaskFilters ? 'Clear the filters to see all tasks in this collection.' : 'Add a task to start planning what needs to get done.'}
                        actionLabel={hasTaskFilters ? 'Clear filters' : 'Add a task'}
                        onAction={hasTaskFilters ? () => {
                          setSearchQuery('');
                          setStatusFilter('all');
                          setPriorityFilter('all');
                        } : handleOpenCreateTask}
                      />
                    ) : taskPages.tasks.length > 0 ? (
                      <div role="list" aria-label="Tasks" key="tasks" className="relative divide-y divide-border rounded-md border border-border bg-card">
                        <AnimatePresence initial={false}>
                          {taskPages.tasks.map(task => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              pending={taskPages.pendingTaskIds.has(task.id)}
                              onToggleStatus={handleToggleTaskStatus}
                              onEdit={handleOpenEditTask}
                              onDelete={handleDeleteTask}
                              mounted={mounted}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    ) : null}
                    {taskPages.error && (
                      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{taskPages.error}</span>
                        <button type="button" className="button-secondary" onClick={taskPages.retry}>Retry</button>
                      </div>
                    )}
                    {taskPages.loadingMore && (
                      <div role="status">
                        <span className="sr-only">Loading more tasks</span>
                        <div aria-hidden="true" className="h-12 animate-pulse rounded-md border border-border bg-muted" />
                      </div>
                    )}
                    {hasMore && <div ref={taskSentinel} aria-hidden="true" className="h-px" />}
                  </div>
                )}

                {!isAnniversaryActive && (
                  <section aria-label="Collection progress" className="grid gap-3 rounded-md border border-border bg-card p-3 shadow-md lg:order-1 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-4 lg:p-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h2 className="text-sm font-medium">Completion</h2>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">{completionPercentage}%</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Collection completion"
                        aria-valuenow={completionPercentage}
                        className="h-1.5 overflow-hidden rounded bg-muted"
                      >
                        <div className="h-full origin-left rounded bg-accent" style={{ transform: `scaleX(${completionPercentage / 100})` }} />
                      </div>
                    </div>
                    <dl className="grid grid-cols-3 gap-3 border-t border-border pt-3 lg:gap-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                      {[
                        { label: 'Done', value: activeTasksCount.completed },
                        { label: 'Remaining', value: activeTasksCount.pending },
                        { label: 'High priority', value: activeTasksCount.highPriority },
                      ].map(({ label, value }) => (
                        <div key={label}>
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => { setTaskModalOpen(false); setErrorMessage(''); }}
        editingTask={editingTask}
        onSave={handleSaveTask}
        isLoading={isLoading}
        error={errorMessage}
      />

      <AnniversaryModal
        isOpen={anniversaryModalOpen}
        onClose={() => { setAnniversaryModalOpen(false); setErrorMessage(''); }}
        editingAnniversary={editingAnniversary}
        onSave={handleSaveAnniversary}
        isLoading={isLoading}
        error={errorMessage}
      />
    </div>
  );
}

function WorkspaceEmpty({ icon: Icon, title, description, actionLabel, onAction }: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-dashed border-border bg-card p-4 sm:gap-4 sm:p-6">
      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
        <button type="button" onClick={onAction} className="button-secondary mt-3">{actionLabel}</button>
      </div>
    </div>
  );
}
