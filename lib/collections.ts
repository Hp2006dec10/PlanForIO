import { prisma } from './db';
import { ensureRoutineList } from './routines';

export async function ensureBuiltInLists(userId: string) {
  const specials = await prisma.list.findFirst({ where: { userId, type: 'anniversary' } });
  if (!specials) await prisma.list.create({ data: { name: 'Specials', type: 'anniversary', userId } });
  await ensureRoutineList(userId);
}
