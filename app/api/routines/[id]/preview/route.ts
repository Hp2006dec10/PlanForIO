import { z } from 'zod';
import { getRoutineCalendar } from '@/lib/routines';
import { routineRuleSchema } from '@/lib/routineSchedule';
import { routineMonthSchema } from '@/lib/routineCalendar';
import { parseRoutineBody, routineResponse } from '../../response';

const previewSchema = z.object({ month: routineMonthSchema, rule: routineRuleSchema.optional() });

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return routineResponse(async userId => {
    const { id } = await params;
    const { month, rule } = await parseRoutineBody(request, previewSchema);
    return getRoutineCalendar(userId, id, month, rule);
  });
}
