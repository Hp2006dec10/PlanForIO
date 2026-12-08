import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { z } from 'zod';
import { api, ApiError, restoreSession } from './api';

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
    )`);
  }
  return database;
}

type Completion = { response_id: string; user_id: string; task_id: string; notification_id: string };

async function flush() {
  if (!db().getFirstSync('SELECT 1 FROM completions WHERE state = ?', 'pending')) return false;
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
    db().runSync('UPDATE completions SET state = ? WHERE response_id = ?', 'done', item.response_id);
    completedListeners.forEach(listener => listener());
    await Notifications.dismissNotificationAsync(item.notification_id);
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      const key = notification.content.data?.planforioReminder;
      if (typeof key !== 'string') continue;
      let parsed: ReturnType<typeof actionKey.safeParse>;
      try { parsed = actionKey.safeParse(JSON.parse(key)); } catch { continue; }
      if (parsed.success && parsed.data[0] === item.user_id && parsed.data[2] === item.task_id) {
        await Notifications.cancelScheduledNotificationAsync(notification.identifier);
      }
    }
  }
  return pending.length > 0;
}

export function retryTaskCompletions(): Promise<boolean> {
  flushing ??= flush().finally(() => { flushing = undefined; });
  return flushing;
}

async function handle(response: Notifications.NotificationResponse) {
  if (response.actionIdentifier !== completeAction) return;
  const { request } = response.notification;
  const key = request.content.data?.planforioReminder;
  if (typeof key !== 'string') return;
  let parsed: ReturnType<typeof actionKey.safeParse>;
  try { parsed = actionKey.safeParse(JSON.parse(key)); } catch { return; }
  if (!parsed.success) return;
  db().runSync('INSERT OR IGNORE INTO completions (response_id, user_id, task_id, notification_id) VALUES (?, ?, ?, ?)',
    request.identifier, parsed.data[0], parsed.data[2], request.identifier);
  try { await BackgroundTask.registerTaskAsync(retryTask, { minimumInterval: 15 }); }
  finally { await retryTaskCompletions(); }
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(actionTask, async ({ data, error }) => {
  if (error) return Notifications.BackgroundNotificationTaskResult.Failed;
  if ('actionIdentifier' in data) {
    try { await handle(data); } catch { return Notifications.BackgroundNotificationTaskResult.Failed; }
  }
  return Notifications.BackgroundNotificationTaskResult.NewData;
});
TaskManager.defineTask(retryTask, async () => {
  try {
    await retryTaskCompletions();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerTaskNotificationActions() {
  const reschedule = { identifier: rescheduleAction, buttonTitle: 'Reschedule', options: { opensAppToForeground: true } };
  await Notifications.setNotificationCategoryAsync(taskCategory, [{ identifier: completeAction, buttonTitle: 'Mark completed', options: { opensAppToForeground: Platform.OS !== 'android' } }, reschedule]);
  await Notifications.setNotificationCategoryAsync(routineCategory, [{ identifier: completeAction, buttonTitle: 'Mark completed', options: { opensAppToForeground: true } }, { identifier: skipAction, buttonTitle: 'Skip', options: { opensAppToForeground: true } }, reschedule]);
  await Notifications.setNotificationCategoryAsync(specialCategory, [{ ...reschedule, buttonTitle: 'Remind later' }]);
  await Notifications.registerTaskAsync(actionTask);
}

// The listener also covers action taps while the app is already running.
Notifications.addNotificationResponseReceivedListener(response => {
  void handle(response).catch(() => {});
});
