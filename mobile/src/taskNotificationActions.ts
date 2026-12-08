export const taskCategory = 'planforio-task-background';
export const completeAction = 'mark-complete';
export async function registerTaskNotificationActions() {}
export async function retryTaskCompletions() { return false; }
export function onNotificationTaskCompleted(listener: () => void) { return () => { void listener; }; }

export const rescheduleAction = 'reschedule';
export const skipAction = 'skip';
export const routineCategory = 'planforio-routine-v2';
export const specialCategory = 'planforio-special-v2';
