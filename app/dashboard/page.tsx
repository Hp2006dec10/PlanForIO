import { getSessionUser } from '@/lib/dal';
import { redirect } from 'next/navigation';
import { ensureBuiltInLists } from '@/lib/collections';
import { getCollectionSummaries } from '@/lib/taskQueries';
import DashboardClient from './DashboardClient';

export default async function DashboardPage() {
  const user = await getSessionUser();

  if (!user) {
    redirect('/login');
  }

  await ensureBuiltInLists(user.id);

  const initialLists = await getCollectionSummaries(user.id);
  return <DashboardClient user={user} initialLists={initialLists} />;
}
