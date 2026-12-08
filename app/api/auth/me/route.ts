import { headers } from 'next/headers';
import { createNativeSession } from '@/lib/session';
import { getSessionUser } from '@/lib/dal';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ message: 'Unauthorized' }, { status: 401 });
  return Response.json({ success: true, user, ...((await headers()).get('x-planforio-client') === 'native' ? { token: await createNativeSession(user.id) } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
}
