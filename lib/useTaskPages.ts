import { useCallback, useEffect, useRef, useState } from 'react';
import type { CollectionSummary, Task, TaskPage } from '../app/dashboard/types';
import { useOptimisticResource } from './useOptimisticResource';

type RequestPage = (path: string, signal: AbortSignal) => Promise<TaskPage>;
type PageState = TaskPage & {
  key: string; path: string; listId: string; status: string; error: string;
  loading: boolean; loadingMore: boolean; loaded: boolean; cursor: string | null;
};

function changeTask(page: PageState | undefined, before?: Task, after?: Task) {
  if (!page || (page.listId !== before?.listId && page.listId !== after?.listId)) return page;
  const filters = new URLSearchParams(page.path.split('?')[1]);
  const search = (filters.get('search') ?? '').toLowerCase();
  const matches = after?.listId === page.listId
    && (filters.get('status') === 'all' || after.status === filters.get('status'))
    && (filters.get('priority') === 'all' || after.priority === filters.get('priority'))
    && (after.name.toLowerCase().includes(search) || (after.description ?? '').toLowerCase().includes(search));
  const tasks = page.tasks.filter(task => task.id !== before?.id && task.id !== after?.id);
  if (after && matches) tasks.push(after);
  const field = filters.get('sort') as 'name' | 'priority' | 'createdAt' | 'dueDate';
  const priorities: Record<string, number> = { low: 1, medium: 2, high: 3 };
  tasks.sort((left, right) => {
    if (field === 'dueDate' && (!left.dueDate || !right.dueDate)) return !left.dueDate ? !right.dueDate ? 0 : 1 : -1;
    const order = field === 'name' ? left.name.localeCompare(right.name)
      : field === 'priority' ? priorities[left.priority] - priorities[right.priority]
        : new Date(left[field]!).getTime() - new Date(right[field]!).getTime();
    const tie = new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime() || left.id.localeCompare(right.id);
    return (filters.get('order') === 'asc' ? 1 : -1) * (order || tie);
  });
  return { ...page, tasks };
}

export const emptyTaskCounts = { total: 0, completed: 0, pending: 0, highPriority: 0 };

export function createTaskDraft(userId: string, listId: string, fields: Partial<Task>, before?: Task): Task {
  const now = new Date().toISOString();
  return { id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', description: null,
    dueDate: null, priority: 'medium', status: 'pending', userId, listId, createdAt: now,
    ...before, ...fields, updatedAt: now };
}

export function applyTaskCountChange<T extends CollectionSummary>(lists: T[], before?: Task, after?: Task): T[] {
  return lists.map(list => {
    if (list.id !== before?.listId && list.id !== after?.listId) return list;
    const taskCounts = { ...list.taskCounts };
    for (const [task, change] of [[before, -1], [after, 1]] as const) {
      if (task?.listId !== list.id) continue;
      taskCounts.total += change;
      if (task.status === 'completed') taskCounts.completed += change;
      else {
        taskCounts.pending += change;
        if (task.priority === 'high') taskCounts.highPriority += change;
      }
    }
    return { ...list, taskCounts };
  });
}

export function useTaskPages(listId: string | undefined, filters: {
  search: string; status: string; priority: string; sort: string; order: string;
}, requestPage: RequestPage) {
  const path = listId ? '/api/tasks?' + new URLSearchParams({ ...filters, search: filters.search.trim(), listId }) : '';
  const { status } = filters;
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const key = listId ? `${path}#${revisions[listId] ?? 0}` : '';
  const { data: state, setData: setState, mutate, capture } = useOptimisticResource<PageState | undefined>(undefined);
  const [pendingTaskIds, setPendingTaskIds] = useState(new Set<string>());
  const [settledRevision, setSettledRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const appended = useRef<{ key: string; cursor: string } | null>(null);
  const page = state?.path === path ? state : undefined;

  const load = useCallback(async (cursor: string | null = null) => {
    if (!listId || request.current || (cursor && appended.current?.key === key && appended.current.cursor === cursor)) return;
    const controller = new AbortController();
    const current = capture();
    request.current = controller;
    setState(previous => ({
      key, path, listId, status, tasks: previous?.path === path ? previous.tasks : [],
      nextCursor: previous?.path === path ? previous.nextCursor : null,
      error: '', loading: true, loadingMore: !!cursor, cursor,
      loaded: previous?.path === path && previous.loaded,
    }));

    try {
      const result = await requestPage(path + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), controller.signal);
      if (controller.signal.aborted || !current()) return;
      if (cursor) appended.current = { key, cursor };
      setState(previous => {
        if (previous?.key !== key) return previous;
        const loaded = new Set(previous.tasks.map(task => task.id));
        return { ...previous, loading: false, loadingMore: false, loaded: true, error: '', nextCursor: result.nextCursor,
          tasks: cursor ? [...previous.tasks, ...result.tasks.filter(task => !loaded.has(task.id))] : result.tasks };
      });
    } catch (error) {
      if (!controller.signal.aborted && current()) {
        setState(previous => previous?.key === key ? { ...previous, loading: false, loadingMore: false,
          error: error instanceof Error ? error.message : 'Could not load tasks.' } : previous);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setState(previous => previous?.key === key ? { ...previous, loading: false, loadingMore: false } : previous);
      }
    }
  }, [capture, key, listId, path, requestPage, setState, status]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 120);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
      request.current = null;
      appended.current = null;
    };
  }, [load, settledRevision]);

  const refresh = useCallback((id = listId) => {
    if (id) setRevisions(previous => ({ ...previous, [id]: (previous[id] ?? 0) + 1 }));
  }, [listId]);

  function updateTask(before: Task, after?: Task) {
    setState(previous => changeTask(previous, before, after));
  }

  function optimisticTask(before?: Task, after?: Task) {
    const edit = mutate(previous => changeTask(previous, before, after));
    const ids = [before?.id, after?.id].filter((id): id is string => !!id);
    setPendingTaskIds(previous => new Set([...previous, ...ids]));
    const clear = () => {
      setPendingTaskIds(previous => new Set([...previous].filter(id => !ids.includes(id))));
      setSettledRevision(previous => previous + 1);
    };
    return { rollback: () => { edit.rollback(); clear(); },
      commit: (confirmed = after) => { edit.commit(previous => changeTask(previous, before, confirmed)); clear(); },
    };
  }

  function saveTask(after: Task, before?: Task) {
    setState(previous => changeTask(previous, before, after));
    const sortField = filters.sort as 'createdAt' | 'dueDate' | 'priority' | 'name';
    if (!before || before.listId !== after.listId || before[sortField] !== after[sortField]
      || (filters.priority !== 'all' && before.priority !== after.priority)
      || (filters.search.trim() && (before.name !== after.name || before.description !== after.description))) {
      if (before && before.listId !== after.listId) refresh(before.listId);
      refresh(after.listId);
      return;
    }
  }

  const nextCursor = page?.nextCursor;
  const loadMore = useCallback(() => {
    if (nextCursor && page?.key === key && !page.loading && !page.error) void load(nextCursor);
  }, [key, load, nextCursor, page?.key, page?.error, page?.loading]);

  return {
    tasks: page?.tasks ?? [], error: page?.error ?? '',
    loading: !!key && (!page || (!page.loaded && !page.error)),
    loadingMore: !!page?.loadingMore,
    hasMore: !!nextCursor && page?.key === key,
    loadMore, refresh, updateTask, saveTask, optimisticTask, pendingTaskIds,
    retry: () => void load(page?.cursor ?? null),
  };
}
