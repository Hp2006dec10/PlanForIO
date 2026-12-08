import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { planReminderChanges, type Reminder } from '../../lib/reminderSchedule';
import { api, onReminderDataChanged } from './api';
import * as SecureStore from 'expo-secure-store';
import { routineCategory, specialCategory, taskCategory, registerTaskNotificationActions, retryTaskCompletions, onNotificationTaskCompleted } from './taskNotificationActions';

type Notifications = typeof import('expo-notifications');
type Action = 'refresh' | 'enable' | 'exact';
type ReminderStatus = 'checking' | 'enabled' | 'off' | 'blocked';
type ReminderState = {
  status: ReminderStatus;
  exact: 'granted' | 'ask' | 'unavailable';
  hasMore: boolean;
  error: string;
};

const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const channelId = 'planforio-reminders';
const ownerKey = 'planforioReminder';
export async function readRoutineDelays(userId: string): Promise<Record<string, Reminder>> {
  if (Platform.OS === 'web') return {};
  return JSON.parse(await SecureStore.getItemAsync('routine-delays-' + userId) ?? '{}');
}

export async function delayRoutine(userId: string, reminder: Reminder) {
  const key = 'routine-delays-' + userId;
  const saved = JSON.parse(await SecureStore.getItemAsync(key) ?? '{}');
  saved[reminder.id] = reminder;
  await SecureStore.setItemAsync(key, JSON.stringify(saved));
}

export async function clearRoutineDelays(userId: string, routineId: string, occurrenceId?: string) {
  if (Platform.OS === 'web') return;
  const key = 'routine-delays-' + userId;
  const saved = JSON.parse(await SecureStore.getItemAsync(key) ?? '{}');
  for (const id of Object.keys(saved)) if (occurrenceId ? id === occurrenceId : id.startsWith(routineId + '/')) delete saved[id];
  await SecureStore.setItemAsync(key, JSON.stringify(saved));
}

const titles = { task: 'Task due', routine: 'Routine due', special: 'Special date reminder' };
const initialState: ReminderState = { status: 'checking', exact: 'granted', hasMore: false, error: '' };
let queue = Promise.resolve();
let notifications: Promise<Notifications> | undefined;

function serialize(work: () => Promise<void>) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

function getNotifications() {
  notifications ??= import('expo-notifications').then(async native => {
    if (Platform.OS === 'android') {
      await native.setNotificationChannelAsync(channelId, {
        name: 'Planforio reminders', importance: native.AndroidImportance.HIGH,
      });
    }
    await registerTaskNotificationActions();
    native.setNotificationHandler({
      handleNotification: async notification => {
        const reminder = typeof notification.request.content.data?.[ownerKey] === 'string';
        return { shouldShowBanner: reminder, shouldShowList: reminder, shouldPlaySound: reminder, shouldSetBadge: false };
      },
    });
    return native;
  }).catch(error => {
    notifications = undefined;
    throw error;
  });
  return notifications;
}

async function reconcile(native: Notifications, desired: { userId: string; reminders: Reminder[] } | null, signal?: AbortSignal, exact = false) {
  if (desired) {
    const saved = JSON.parse(await SecureStore.getItemAsync('routine-delays-' + desired.userId) ?? '{}') as Record<string, Reminder>;
    const delays = Object.values(saved).filter(row => Date.parse(row.at) > Date.now());
    desired = { ...desired, reminders: [...desired.reminders.filter(row => !saved[row.id]), ...delays] };
  }
  const scheduled = await native.getAllScheduledNotificationsAsync();
  const { cancel, schedule } = planReminderChanges(desired, scheduled.map(notification => ({
    identifier: notification.identifier,
    reminderKey: Platform.OS === 'android' && notification.content.data?.exactAlarm !== exact
      && typeof notification.content.data?.[ownerKey] === 'string'
      || typeof notification.content.data?.[ownerKey] === 'string' && notification.content.categoryIdentifier !== (notification.content.data?.reminderKind === 'routine' ? routineCategory : notification.content.data?.reminderKind === 'special' ? specialCategory : taskCategory)
      ? 'outdated-notification:' + notification.identifier : notification.content.data?.[ownerKey],
  })));
  for (const identifier of cancel) {
    if (signal?.aborted) return;
    await native.cancelScheduledNotificationAsync(identifier);
  }

  for (const [key, reminder] of schedule) {
    if (signal?.aborted) return;
    const date = new Date(reminder.at);
    if (!(date.getTime() > Date.now())) continue;
    await native.scheduleNotificationAsync({
      content: {
        title: reminder.kind === 'task' ? reminder.name : titles[reminder.kind],
        categoryIdentifier: reminder.kind === 'task' ? taskCategory : reminder.kind === 'routine' ? routineCategory : specialCategory,
        ...(reminder.kind === 'task' ? {} : { body: reminder.name }),
        data: { [ownerKey]: key, exactAlarm: exact, reminderKind: reminder.kind }, sound: 'default',
      },
      trigger: {
        type: native.SchedulableTriggerInputTypes.DATE, date,
        ...(Platform.OS === 'android' ? { channelId } : {}),
      },
    });
  }
}

export function clearReminderNotifications() {
  if (!supported) return Promise.resolve();
  return serialize(async () => {
    const native = await getNotifications();
    await reconcile(native, null);
    const presented = await native.getPresentedNotificationsAsync();
    await Promise.all(presented.flatMap(({ request }) => typeof request.content.data?.[ownerKey] === 'string'
      ? [native.dismissNotificationAsync(request.identifier)] : []));
  });
}

export function useReminderNotifications(userId: string, onTaskCompleted: () => void) {
  const scope = useRef<AbortController | null>(null);
  const interactive = useRef(false);
  const [state, setState] = useState(initialState);
  const [busy, setBusy] = useState(false);
  useEffect(() => onNotificationTaskCompleted(onTaskCompleted), [onTaskCompleted]);
  const run = useCallback((action: Action = 'refresh') => {
    const signal = scope.current?.signal;
    if (!supported || !signal || signal.aborted) return;
    if (action !== 'refresh') {
      if (interactive.current) return;
      interactive.current = true;
      setBusy(true);
    }
    let stage = 'Initialize device notifications';
    void serialize(async () => {
      if (signal.aborted) return;
      const native = await getNotifications();
      let completionError = '';
      try { await retryTaskCompletions(); }
      catch (error) {
        console.warn('Planforio completion retry failed:', error);
        completionError = 'Reminders refreshed, but pending task completions could not sync. They will retry later.';
      }
      stage = 'Read notification permission';
      const permission = action === 'enable'
        ? await native.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } })
        : await native.getPermissionsAsync();
      if (signal.aborted) return;
      const enabled = permission.granted || permission.ios?.status === native.IosAuthorizationStatus.PROVISIONAL;
      if (!enabled) {
        setState({ ...initialState, status: permission.canAskAgain ? 'off' : 'blocked' });
        await reconcile(native, null, signal);
        return;
      }

      let exact: ReminderState['exact'] = 'granted';
      if (Platform.OS === 'android') {
        stage = 'Read exact-alarm permission';
        const alarm = action === 'exact'
          ? await native.requestExactAlarmPermissionsAsync()
          : await native.getExactAlarmPermissionsAsync();
        exact = alarm.granted ? 'granted' : alarm.canAskAgain ? 'ask' : 'unavailable';
      }
      if (signal.aborted) return;
      setState(previous => ({ ...previous, status: 'enabled', exact, error: '' }));
      stage = 'Load reminders from server';
      const result = await api<{ reminders: Reminder[]; hasMore: boolean }>('/api/reminders', 'GET', undefined, signal);
      stage = 'Schedule reminders on device';
      await reconcile(native, { userId, reminders: result.reminders }, signal, exact === 'granted');
      if (!signal.aborted) setState({ status: 'enabled', exact, hasMore: result.hasMore, error: completionError });
    }).catch(error => {
      console.warn('Planforio reminder refresh failed at ' + stage + ':', error);
      if (!signal.aborted) setState(previous => ({ ...previous, error: `${stage}: ${error instanceof Error ? error.message : 'Unknown error. Please retry.'}` }));
    }).finally(() => {
      if (action !== 'refresh' && !signal.aborted) {
        interactive.current = false;
        setBusy(false);
      }
    });
  }, [userId]);

  useEffect(() => {
    if (!supported) return;
    const controller = new AbortController();
    scope.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => run(), 250);
    };
    refreshSoon();
    const unsubscribe = onReminderDataChanged(refreshSoon);
    return () => {
      controller.abort();
      clearTimeout(timer);
      unsubscribe();
    };
  }, [run]);

  const refresh = useCallback(() => run(), [run]);
  return { supported, busy, ...state, refresh, enable: () => run('enable'), enableExact: () => run('exact') };
}
