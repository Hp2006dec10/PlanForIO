import { getSessionUser } from '@/lib/dal';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { ensureBuiltInLists } from '@/lib/collections';
import DashboardClient from './DashboardClient';
import { List } from './types';

export default async function DashboardPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect('/login');
  }

  await ensureBuiltInLists(user.id);

  // Fetch initial lists, tasks and anniversaries for instantaneous render
  const initialLists = await prisma.list.findMany({
    where: { userId: user.id },
    include: {
      tasks: {
        orderBy: { createdAt: 'desc' },
      },
      anniversaries: {
        orderBy: { date: 'asc' },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return <DashboardClient user={user} initialLists={initialLists as unknown as List[]} />;
}
