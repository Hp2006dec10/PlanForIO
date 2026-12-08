import type { CollectionSummary, Task, TaskCounts } from '../../app/dashboard/types';

export type MobileCollection = CollectionSummary & { tasks?: Task[] };
export type CollectionResponse = Omit<MobileCollection, 'taskCounts'> & { taskCounts?: TaskCounts };

export function normalizeCollection({ tasks, taskCounts, ...list }: CollectionResponse): MobileCollection {
  if (taskCounts) return { ...list, taskCounts };

  // Older servers return the full list even when summary=1 is requested.
  const counts = { total: tasks?.length ?? 0, completed: 0, pending: 0, highPriority: 0 };
  for (const task of tasks ?? []) {
    if (task.status === 'completed') counts.completed++;
    else {
      counts.pending++;
      if (task.priority === 'high') counts.highPriority++;
    }
  }
  return { ...list, tasks, taskCounts: counts };
}
