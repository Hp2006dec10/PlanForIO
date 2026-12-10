import { z } from 'zod';
import { deleteRoutine, editRoutine, recordRoutineOutcome, rescheduleRoutineOccurrence } from '@/lib/routines';
import { routineActionSchema, routineDetailsSchema, routineOccurrenceOverrideSchema } from '@/lib/routineSchedule';
import { parseRoutineBody, routineResponse } from '../response';

const editSchema = routineDetailsSchema.extend({ version: z.number().int().positive() });
type Context = { params: Promise<{ id: string }> };

export function DELETE(_request: Request, { params }: Context) {
  return routineResponse(async userId => {
    const { id } = await params;
    await deleteRoutine(userId, id);
    return { success: true };
  });
}

export function PUT(request: Request, { params }: Context) {
  return routineResponse(async userId => {
    const { id } = await params;
    const { version, ...details } = await parseRoutineBody(request, editSchema);
    await editRoutine(userId, id, version, details);
    return { success: true };
  });
}

export function PATCH(request: Request, { params }: Context) {
  return routineResponse(async userId => {
    const { id } = await params;
    const action = await parseRoutineBody(request, routineActionSchema);
    await recordRoutineOutcome(userId, id, action);
    return { success: true };
  });
}

export function POST(request: Request, { params }: Context) {
  return routineResponse(async userId => {
    const { id } = await params;
    const change = await parseRoutineBody(request, routineOccurrenceOverrideSchema);
    await rescheduleRoutineOccurrence(userId, id, change);
    return { success: true };
  });
}
