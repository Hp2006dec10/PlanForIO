import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { Task, TaskCounts } from '@/app/dashboard/types';
import { prisma } from './db';

const date = z.iso.datetime();
const sort = z.enum(['createdAt', 'dueDate', 'priority', 'name']);
const order = z.enum(['asc', 'desc']);
const priorityWeights: Record<string, number> = { low: 1, medium: 2, high: 3 };
const cursorSchema = z.discriminatedUnion('sort', [
  z.object({ sort: z.literal('createdAt'), id: z.string(), createdAt: date }),
  z.object({ sort: z.literal('dueDate'), id: z.string(), createdAt: date, value: date.nullable() }),
  z.object({ sort: z.literal('priority'), id: z.string(), createdAt: date, value: z.number().int().min(0).max(3) }),
  z.object({ sort: z.literal('name'), id: z.string(), createdAt: date, value: z.string() }),
]);
type Cursor = z.infer<typeof cursorSchema>;

const querySchema = z.object({
  listId: z.string().min(1).max(200),
  search: z.string().trim().max(1200).default(''),
  status: z.enum(['all', 'pending', 'in_progress', 'completed']).default('all'),
  priority: z.enum(['all', 'low', 'medium', 'high']).default('all'),
  sort: sort.default('createdAt'),
  order: order.default('desc'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(8192).optional(),
});

export function parseTaskQuery(params: URLSearchParams) {
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return null;
  const { cursor, ...query } = parsed.data;
  if (!cursor) return { ...query, cursor: undefined };
  try {
    const result = cursorSchema.safeParse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    return result.success && result.data.sort === query.sort ? { ...query, cursor: result.data } : null;
  } catch {
    return null;
  }
}

type TaskQuery = NonNullable<ReturnType<typeof parseTaskQuery>>;

export async function getTaskPage(userId: string, query: TaskQuery) {
  const { listId, search, status, priority, sort, order, cursor, limit } = query;
  const direction = order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const comparison = order === 'asc' ? Prisma.sql`>` : Prisma.sql`<`;
  const undated = order === 'asc' ? Prisma.sql`'infinity'::timestamp` : Prisma.sql`'-infinity'::timestamp`;
  const values = {
    createdAt: Prisma.sql`t."createdAt"`,
    dueDate: Prisma.sql`COALESCE(t."dueDate", ${undated})`,
    priority: Prisma.sql`CASE t.priority WHEN 'low' THEN 1 WHEN 'medium' THEN 2 WHEN 'high' THEN 3 ELSE 0 END`,
    name: Prisma.sql`lower(t.name)`,
  };
  const sortValue = values[sort];
  const where = [Prisma.sql`t."userId" = ${userId}`, Prisma.sql`t."listId" = ${listId}`];
  if (status !== 'all') where.push(Prisma.sql`t.status = ${status}`);
  if (priority !== 'all') where.push(Prisma.sql`t.priority = ${priority}`);
  if (search) where.push(Prisma.sql`(strpos(lower(t.name), lower(${search})) > 0 OR strpos(lower(t.description), lower(${search})) > 0)`);

  let orderBy = Prisma.sql`t."createdAt" ${direction}, t.id ${direction}`;
  if (sort !== 'createdAt') orderBy = Prisma.sql`${sortValue} ${direction}, ${orderBy}`;
  if (cursor) {
    const createdAt = Prisma.sql`${cursor.createdAt}::timestamptz AT TIME ZONE 'UTC'`;
    if (cursor.sort === 'createdAt') {
      where.push(Prisma.sql`(t."createdAt", t.id) ${comparison} (${createdAt}, ${cursor.id})`);
    } else {
      const value = cursor.sort === 'dueDate'
        ? Prisma.sql`COALESCE(${cursor.value}::timestamptz AT TIME ZONE 'UTC', ${undated})`
        : cursor.sort === 'name' ? Prisma.sql`lower(${cursor.value})` : Prisma.sql`${cursor.value}`;
      where.push(Prisma.sql`(${sortValue}, t."createdAt", t.id) ${comparison} (${value}, ${createdAt}, ${cursor.id})`);
    }
  }

  const rows = await prisma.$queryRaw<Task[]>(Prisma.sql`
    SELECT t.* FROM "Task" t
    WHERE ${Prisma.join(where, ' AND ')}
    ORDER BY ${orderBy}
    LIMIT ${limit + 1}
  `);
  const tasks = rows.slice(0, limit);
  const last = rows[limit - 1];
  if (rows.length <= limit) return { tasks, nextCursor: null };

  const position = { id: last.id, createdAt: new Date(last.createdAt).toISOString() };
  const next: Cursor = sort === 'dueDate' ? { ...position, sort, value: last.dueDate ? new Date(last.dueDate).toISOString() : null }
    : sort === 'name' ? { ...position, sort, value: last.name }
      : sort === 'priority' ? { ...position, sort, value: priorityWeights[last.priority] ?? 0 }
        : { ...position, sort };
  return { tasks, nextCursor: Buffer.from(JSON.stringify(next)).toString('base64url') };
}

export async function getCollectionSummaries(userId: string) {
  const [lists, groups] = await Promise.all([
    prisma.list.findMany({
      where: { userId },
      include: { anniversaries: { orderBy: { date: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.task.groupBy({ by: ['listId', 'status', 'priority'], where: { userId }, _count: { _all: true } }),
  ]);
  const counts = new Map<string, TaskCounts>();
  for (const { listId, status, priority, _count } of groups) {
    const count = counts.get(listId) ?? { total: 0, completed: 0, pending: 0, highPriority: 0 };
    count.total += _count._all;
    if (status === 'completed') count.completed += _count._all;
    else {
      count.pending += _count._all;
      if (priority === 'high') count.highPriority += _count._all;
    }
    counts.set(listId, count);
  }
  return lists.map(list => ({ ...list, taskCounts: counts.get(list.id) ?? { total: 0, completed: 0, pending: 0, highPriority: 0 } }));
}
