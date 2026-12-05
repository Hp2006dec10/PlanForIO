import { getSessionUser } from '@/lib/dal';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ message: 'Unauthorized' }, { status: 401 });
  return Response.json({ success: true, user }, { headers: { 'Cache-Control': 'no-store' } });
}
