import { useCallback, useEffect, useRef, useState } from 'react';
import type { CollectionSummary, Task, TaskPage } from '../app/dashboard/types';

type RequestPage = (path: string, signal: AbortSignal) => Promise<TaskPage>;
type PageState = TaskPage & { key: string; listId: string; status: string; error: string; loading: boolean };

export const emptyTaskCounts = { total: 0, completed: 0, pending: 0, highPriority: 0 };

export function applyTaskCountChange(lists: CollectionSummary[], before?: Task, after?: Task) {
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
  const [state, setState] = useState<PageState>();
  const request = useRef<AbortController | null>(null);
  const appended = useRef<{ key: string; cursor: string } | null>(null);
  const page = state?.key === key ? state : undefined;

  const load = useCallback(async (cursor: string | null = null) => {
    if (!listId || request.current || (cursor && appended.current?.key === key && appended.current.cursor === cursor)) return;
    const controller = new AbortController();
    request.current = controller;
    setState(previous => ({
      key, listId, status, tasks: cursor && previous?.key === key ? previous.tasks : [],
      nextCursor: cursor, error: '', loading: true,
    }));

    try {
      const result = await requestPage(path + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), controller.signal);
      if (controller.signal.aborted) return;
      if (cursor) appended.current = { key, cursor };
      setState(previous => {
        if (previous?.key !== key) return previous;
        const loaded = new Set(previous.tasks.map(task => task.id));
        return { ...previous, loading: false, error: '', nextCursor: result.nextCursor,
          tasks: [...previous.tasks, ...result.tasks.filter(task => !loaded.has(task.id))] };
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setState(previous => previous?.key === key ? { ...previous, loading: false,
          error: error instanceof Error ? error.message : 'Could not load tasks.' } : previous);
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [key, listId, path, requestPage, status]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 120);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
      request.current = null;
      appended.current = null;
    };
  }, [load]);

  const refresh = useCallback((id = listId) => {
    if (id) setRevisions(previous => ({ ...previous, [id]: (previous[id] ?? 0) + 1 }));
  }, [listId]);

  function updateTask(before: Task, after?: Task) {
    setState(previous => {
      if (!previous || before.listId !== previous.listId) return previous;
      return { ...previous, tasks: previous.tasks.flatMap(task => {
        if (task.id !== before.id) return [task];
        return after && (previous.status === 'all' || after.status === previous.status) ? [after] : [];
      }) };
    });
  }

  function saveTask(after: Task, before?: Task) {
    const sortField = filters.sort as 'createdAt' | 'dueDate' | 'priority' | 'name';
    if (!before || before.listId !== after.listId || before[sortField] !== after[sortField]
      || (filters.priority !== 'all' && before.priority !== after.priority)
      || (filters.search.trim() && (before.name !== after.name || before.description !== after.description))) {
      if (before && before.listId !== after.listId) refresh(before.listId);
      refresh(after.listId);
      return;
    }
    updateTask(before, after);
  }

  const nextCursor = page?.nextCursor;
  const loadMore = useCallback(() => {
    if (nextCursor && !page?.loading && !page?.error) void load(nextCursor);
  }, [load, nextCursor, page?.error, page?.loading]);

  return {
    tasks: page?.tasks ?? [], error: page?.error ?? '',
    loading: !!key && (!page || (page.loading && !nextCursor)),
    loadingMore: !!nextCursor && !!page?.loading,
    hasMore: !!nextCursor,
    loadMore, refresh, updateTask, saveTask,
    retry: () => void load(nextCursor),
  };
}
