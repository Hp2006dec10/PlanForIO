import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getRequestSession } from './session';
import { prisma } from './db';

export const verifySession = cache(async () => {
  const session = await getRequestSession();

  if (!session?.userId) {
    redirect('/login');
  }

  return { isAuth: true, userId: session.userId };
});

export const getSessionUser = cache(async () => {
  const session = await getRequestSession();
  if (!session?.userId) return null;

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        isVerified: true,
      },
    });

    return user;
  } catch (error) {
    console.error('Failed to fetch user:', error);
    return null;
  }
});
