import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';
import { api, ApiError, restoreSession } from './api';
import { acknowledgeNativeNotificationActions, readNativeNotificationActions } from './nativeNotificationQueue';

export const taskCategory = 'planforio-task-background';
export const completeAction = 'mark-complete';
export const rescheduleAction = 'reschedule';
export const skipAction = 'skip';
export const routineCategory = 'planforio-routine-v2';
export const specialCategory = 'planforio-special-v2';
const actionTask = 'planforio-notification-action';
const retryTask = 'planforio-completion-retry';
const actionKey = z.tuple([z.string(), z.literal('task'), z.string().uuid(), z.string(), z.string()]);
let database: SQLite.SQLiteDatabase | undefined;
let flushing: Promise<boolean> | undefined;
const completedListeners = new Set<() => void>();

export function onNotificationTaskCompleted(listener: () => void) {
  completedListeners.add(listener);
  return () => { completedListeners.delete(listener); };
}

function db() {
  if (!database) {
    database = SQLite.openDatabaseSync('notification-actions.db');
    database.execSync(`CREATE TABLE IF NOT EXISTS completions (
      response_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, task_id TEXT NOT NULL,
      notification_id TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending'
    ); CREATE TABLE IF NOT EXISTS routine_actions (
      response_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, routine_id TEXT NOT NULL,
      date TEXT NOT NULL, time TEXT NOT NULL, status TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending'
    )`);
  }
  return database;
}

type Completion = { response_id: string; user_id: string; task_id: string; notification_id: string };
type RoutineAction = { response_id: string; user_id: string; routine_id: string; date: string; time: string; status: string };

async function cancelScheduledItem(userId: string, kind: 'task' | 'routine', id: string) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const notification of scheduled) {
    const key = notification.content.data?.planforioReminder;
    if (typeof key !== 'string') continue;
    let values: unknown;
    try { values = JSON.parse(key); } catch { continue; }
    if (Array.isArray(values) && values.length === 5 && values[0] === userId && values[1] === kind && values[2] === id) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }
}

async function flush() {
  // Native storage survives a process death between the tap, JavaScript startup, and SQLite import.
  const nativeActions = await readNativeNotificationActions();
  const imported: string[] = [];
  for (const action of nativeActions) {
    if (persistAction(action.notificationId, action.actionIdentifier, action.reminderKey)) imported.push(action.id);
    else console.warn('Planforio retained an unrecognized native notification action for recovery.');
  }
  // Do not remove native entries until their SQLite INSERT has succeeded.
  try { await acknowledgeNativeNotificationActions(imported); }
  catch (error) {
    // SQLite is already durable. A failed native cleanup must not delay backend synchronization.
    console.warn('Planforio native action cleanup will retry:', error);
  }
  if (!db().getFirstSync('SELECT 1 FROM completions WHERE state = ?', 'pending')
    && !db().getFirstSync('SELECT 1 FROM routine_actions WHERE state = ?', 'pending')) return false;
  if (!await restoreSession()) return false;
  const user = await api<{ user: { id: string } }>('/api/auth/me');
  const pending = db().getAllSync<Completion>(
    'SELECT * FROM completions WHERE state = ? AND user_id = ?', 'pending', user.user.id,
  );
  for (const item of pending) {
    try {
      await api('/api/tasks/' + item.task_id, 'PUT', { status: 'completed' });
    } catch (error) {
      if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error;
    }
    await Notifications.dismissNotificationAsync(item.notification_id);
    await cancelScheduledItem(item.user_id, 'task', item.task_id);
    db().runSync('UPDATE completions SET state = ? WHERE response_id = ?', 'done', item.response_id);
    completedListeners.forEach(listener => listener());
  }
  const routineActions = db().getAllSync<RoutineAction>(
    'SELECT * FROM routine_actions WHERE state = ? AND user_id = ?', 'pending', user.user.id,
  );
  for (const item of routineActions) {
    try {
      await api('/api/routines/' + item.routine_id, 'PATCH', { date: item.date, time: item.time, status: item.status });
    } catch (error) {
      if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error;
    }
    const key = 'routine-delays-' + item.user_id;
    const saved = JSON.parse(await SecureStore.getItemAsync(key) ?? '{}');
    delete saved[[item.routine_id, item.date, item.time].join('/')];
    await SecureStore.setItemAsync(key, JSON.stringify(saved));
    await cancelScheduledItem(item.user_id, 'routine', [item.routine_id, item.date, item.time].join('/'));
    db().runSync('UPDATE routine_actions SET state = ? WHERE response_id = ?', 'done', item.response_id);
    completedListeners.forEach(listener => listener());
  }
  return pending.length > 0 || routineActions.length > 0;
}

export function retryTaskCompletions(): Promise<boolean> {
  // Each request gets a pass, including actions queued after an active pass took its snapshot.
  const next = (flushing ?? Promise.resolve(false)).catch(() => false).then(flush);
  flushing = next;
  const clear = () => { if (flushing === next) flushing = undefined; };
  void next.then(clear, clear);
  return next;
}

function persistAction(notificationId: string, action: string, key: string) {
  if (action === completeAction || action === skipAction) {
    let values: unknown;
    try { values = JSON.parse(key); } catch { return; }
    if (Array.isArray(values) && values.length === 5 && values[1] === 'routine' && values.every(value => typeof value === 'string')) {
      const [routineId, date, time] = values[2].split('/');
      if (!routineId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || time === undefined) return;
      db().runSync('INSERT OR IGNORE INTO routine_actions (response_id, user_id, routine_id, date, time, status) VALUES (?, ?, ?, ?, ?, ?)',
        notificationId, values[0], routineId, date, time, action === skipAction ? 'skipped' : 'completed');
      return { userId: values[0] as string, kind: 'routine' as const, id: values[2] as string };
    }
  }
  if (action !== completeAction) return;
  let parsed: ReturnType<typeof actionKey.safeParse>;
  try { parsed = actionKey.safeParse(JSON.parse(key)); } catch { return; }
  if (!parsed.success) return;
  db().runSync('INSERT OR IGNORE INTO completions (response_id, user_id, task_id, notification_id) VALUES (?, ?, ?, ?)',
    notificationId, parsed.data[0], parsed.data[2], notificationId);
  return { userId: parsed.data[0], kind: 'task' as const, id: parsed.data[2] };
}

export async function handleNotificationAction(response: Notifications.NotificationResponse) {
  const { request } = response.notification;
  // Android background tasks receive the native payload; live listeners parse dataString for us.
  const content = request.content as Notifications.NotificationContent & { dataString?: string };
  let data: unknown = content.data;
  if (typeof content.dataString === 'string') {
    try { data = JSON.parse(content.dataString); } catch { return; }
  }
  const key = data && typeof data === 'object' && 'planforioReminder' in data ? data.planforioReminder : undefined;
  if (typeof key !== 'string') return;
  const saved = persistAction(request.identifier, response.actionIdentifier, key);
  if (!saved) return;
  await Notifications.dismissNotificationAsync(request.identifier);
  await cancelScheduledItem(saved.userId, saved.kind, saved.id);
  try { await BackgroundTask.registerTaskAsync(retryTask, { minimumInterval: 15 }); }
  finally { await retryTaskCompletions(); }
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(actionTask, async ({ data, error }) => {
  if (error) return Notifications.BackgroundNotificationTaskResult.Failed;
  try {
    if ('actionIdentifier' in data) await handleNotificationAction(data);
    // The native queue also recovers a tap if Expo's event payload could not be parsed above.
    await retryTaskCompletions();
  } catch (error) {
    console.warn('Planforio notification action failed:', error);
    return Notifications.BackgroundNotificationTaskResult.Failed;
  }
  return Notifications.BackgroundNotificationTaskResult.NewData;
});
TaskManager.defineTask(retryTask, async () => {
  try {
    await retryTaskCompletions();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.warn('Planforio completion retry failed:', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerTaskNotificationActions() {
  const reschedule = { identifier: rescheduleAction, buttonTitle: 'Reschedule', options: { opensAppToForeground: true } };
  await Notifications.setNotificationCategoryAsync(taskCategory, [{ identifier: completeAction, buttonTitle: 'Mark completed', options: { opensAppToForeground: false } }, reschedule]);
  await Notifications.setNotificationCategoryAsync(routineCategory, [{ identifier: completeAction, buttonTitle: 'Done', options: { opensAppToForeground: false } }, { identifier: skipAction, buttonTitle: 'Skip', options: { opensAppToForeground: false } }, reschedule]);
  await Notifications.setNotificationCategoryAsync(specialCategory, [{ ...reschedule, buttonTitle: 'Remind later' }]);
  await Notifications.registerTaskAsync(actionTask);
  // A retry must already be scheduled if a future tap cannot start JavaScript at all.
  try { await BackgroundTask.registerTaskAsync(retryTask, { minimumInterval: 15 }); }
  catch (error) { console.warn('Planforio could not register notification action retries:', error); }
  const last = Notifications.getLastNotificationResponse();
  try {
    if (last && (last.actionIdentifier === completeAction || last.actionIdentifier === skipAction)) await handleNotificationAction(last);
    else await retryTaskCompletions();
  } catch (error) { console.warn('Planforio saved notification actions will retry:', error); }
}

// The listener also covers action taps while the app is already running.
Notifications.addNotificationResponseReceivedListener(response => {
  void handleNotificationAction(response).catch(error => console.warn('Planforio notification action failed:', error));
});
