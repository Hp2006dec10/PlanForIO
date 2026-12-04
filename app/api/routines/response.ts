import { getSessionUser } from '@/lib/dal';
import { RoutineError } from '@/lib/routines';
import type { z } from 'zod';

export async function routineResponse(operation: (userId: string) => Promise<unknown>) {
  const user = await getSessionUser();
  if (!user) return Response.json({ message: 'Unauthorized' }, { status: 401 });

  try {
    return Response.json(await operation(user.id));
  } catch (error) {
    if (error instanceof RoutineError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    console.error('Routine request failed:', error);
    return Response.json({ message: 'Could not update routines. Please try again.' }, { status: 500 });
  }
}

export async function parseRoutineBody<T>(request: Request, schema: z.ZodType<T>) {
  const body: unknown = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (!result.success) throw new RoutineError(result.error.issues[0].message);
  return result.data;
}
