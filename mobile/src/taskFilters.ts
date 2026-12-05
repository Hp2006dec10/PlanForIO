import type { Task } from '../../app/dashboard/types';

export interface Filters { search: string; status: string; priority: string; sort: string; order: 'asc' | 'desc' }
export const defaultFilters: Filters = { search: '', status: 'all', priority: 'all', sort: 'createdAt', order: 'desc' };
export function filterTasks(tasks: Task[], filters: Filters) {
  const query = filters.search.trim().toLowerCase();
  const weights: Record<string, number> = { low: 1, medium: 2, high: 3 };
  return tasks.filter(task => (!query || `${task.name} ${task.description ?? ''}`.toLowerCase().includes(query))
    && (filters.status === 'all' || task.status === filters.status)
    && (filters.priority === 'all' || task.priority === filters.priority))
    .sort((a, b) => {
      if (filters.sort === 'dueDate') {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
      }
      const comparison = filters.sort === 'name' ? a.name.localeCompare(b.name)
        : filters.sort === 'priority' ? weights[a.priority] - weights[b.priority]
          : new Date((filters.sort === 'dueDate' ? a.dueDate : a.createdAt)!).getTime()
            - new Date((filters.sort === 'dueDate' ? b.dueDate : b.createdAt)!).getTime();
      return filters.order === 'asc' ? comparison : -comparison;
    });
}
export function daysUntil(date: string | Date, now = new Date()) {
  const dateValue = new Date(date);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = new Date(today.getFullYear(), dateValue.getMonth(), dateValue.getDate());
  if (next < today) next.setFullYear(next.getFullYear() + 1);
  return Math.ceil((next.getTime() - today.getTime()) / 86400000);
}
