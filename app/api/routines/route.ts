import { z } from 'zod';
import { createRoutine, getRoutineView, RoutineError } from '@/lib/routines';
import { routineDate, routineDetailsSchema } from '@/lib/routineSchedule';
import { parseRoutineBody, routineResponse } from './response';

const viewSchema = z.enum(['today', 'upcoming', 'history', 'schedules']);

export function GET(request: Request) {
  return routineResponse(async userId => {
    const query = new URL(request.url).searchParams;
    const view = viewSchema.safeParse(query.get('view') ?? 'today');
    const cursor = routineDate.optional().safeParse(query.get('cursor') ?? undefined);
    const days = query.has('days') ? z.coerce.number().int().min(1).max(14).safeParse(query.get('days')) : null;
    if (!view.success || !cursor.success || days && !days.success) throw new RoutineError('Invalid routine view or date.');
    return getRoutineView(userId, view.data, cursor.data, days?.data);
  });
}

export function POST(request: Request) {
  return routineResponse(async userId => {
    const details = await parseRoutineBody(request, routineDetailsSchema);
    return createRoutine(userId, details);
  });
}
