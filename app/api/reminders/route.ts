import { prisma } from '@/lib/db';
import { getRequestSession } from '@/lib/session';
import { reminderDeliveryGraceMs, reminderLimit, type Reminder } from '@/lib/reminderSchedule';
import { getRoutineReminders } from '@/lib/routines';

export async function GET() {
  try {
    const session = await getRequestSession();
    if (!session?.userId) return Response.json({ message: 'Unauthorized' }, { status: 401 });

    const userId = session.userId;
    const now = new Date();
    const earliest = new Date(now.getTime() - reminderDeliveryGraceMs);
    const take = reminderLimit + 1;
    const [tasks, specialDates, routines] = await Promise.all([
      prisma.task.findMany({
        where: { userId, status: { not: 'completed' }, dueDate: { gt: earliest } },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, dueDate: true, listId: true },
        take,
      }),
      prisma.anniversary.findMany({
        where: { userId, reminderAt: { gt: earliest } },
        orderBy: [{ reminderAt: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, reminderAt: true },
        take,
      }),
      getRoutineReminders(userId, earliest, take),
    ]);
    const reminders: Reminder[] = [
      ...tasks.flatMap(({ id, name, dueDate, listId }) => dueDate ? [{ id, name, kind: 'task' as const, at: dueDate.toISOString(), listId }] : []),
      ...specialDates.flatMap(({ id, name, reminderAt }) => reminderAt ? [{ id, name, kind: 'special' as const, at: reminderAt.toISOString() }] : []),
      ...routines,
    ];
    reminders.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    return Response.json({ reminders: reminders.slice(0, reminderLimit), hasMore: reminders.length > reminderLimit });
  } catch (error) {
    console.error('GET reminders error:', error);
    return Response.json({ message: 'Could not load reminders.' }, { status: 500 });
  }
}
