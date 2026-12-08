import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultFilters, daysUntil, filterTasks } from '../src/taskFilters.ts';
import { normalizeCollection } from '../src/collectionData.ts';
import type { Task } from '../../app/dashboard/types';

const tasks = [
  { id: 'a', name: 'Read', description: 'Design notes', priority: 'high', status: 'pending', dueDate: null, createdAt: '2026-12-01' },
  { id: 'b', name: 'Write', description: null, priority: 'low', status: 'completed', dueDate: '2026-12-02', createdAt: '2026-12-02' },
  { id: 'c', name: 'Design', description: null, priority: 'medium', status: 'in_progress', dueDate: '2026-12-03', createdAt: '2026-12-03' },
] as Task[];

test('collection data supports legacy tasks and paginated summaries', () => {
  const list = { id: 'list', name: 'Personal', type: 'regular', userId: 'owner', createdAt: '2026-12-01', updatedAt: '2026-12-01' };
  const summary = normalizeCollection({ ...list, tasks });
  assert.deepEqual(summary.taskCounts, { total: 3, pending: 2, completed: 1, highPriority: 1 });
  assert.equal(summary.tasks, tasks);
  const counts = { total: 1000, pending: 800, completed: 200, highPriority: 30 };
  const paginated = normalizeCollection({ ...list, taskCounts: counts });
  assert.equal(paginated.taskCounts, counts);
  assert.equal(paginated.tasks, undefined);
});
test('task filters combine search, status and priority without mutating server data', () => {
  const result = filterTasks(tasks, { ...defaultFilters, search: ' DESIGN ', status: 'pending', priority: 'high' });
  assert.deepEqual(result.map(t => t.id), ['a']);
  assert.deepEqual(tasks.map(t => t.id), ['a', 'b', 'c']);
});
test('task sorting keeps missing due dates last in either direction', () => {
  assert.deepEqual(filterTasks(tasks, { ...defaultFilters, sort: 'dueDate', order: 'asc' }).map(t => t.id), ['b', 'c', 'a']);
  assert.deepEqual(filterTasks(tasks, { ...defaultFilters, sort: 'dueDate', order: 'desc' }).map(t => t.id), ['c', 'b', 'a']);
  assert.deepEqual(filterTasks(tasks, { ...defaultFilters, sort: 'priority' }).map(t => t.id), ['a', 'c', 'b']);
});
test('special dates count today and roll past dates into the following year', () => {
  const now = new Date(2026, 11, 4, 12);
  assert.equal(daysUntil(new Date(1990, 11, 4), now), 0);
  assert.equal(daysUntil(new Date(1990, 11, 5), now), 1);
  assert.equal(daysUntil(new Date(1990, 11, 3), now), 364);
});
