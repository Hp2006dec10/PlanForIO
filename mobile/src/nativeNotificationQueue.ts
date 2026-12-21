import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type NativeNotificationAction = {
  id: string; notificationId: string; actionIdentifier: string; reminderKey: string;
};
type QueueBridge = {
  getPendingPlanforioActions?: () => Promise<NativeNotificationAction[]>;
  acknowledgePlanforioActions?: (ids: string[]) => Promise<boolean>;
};
const native = Platform.OS === 'android' ? requireOptionalNativeModule<QueueBridge>('ExpoNotificationsEmitter') : null;

export async function readNativeNotificationActions(): Promise<NativeNotificationAction[]> {
  // JavaScript updates remain compatible with APKs built before the native queue was added.
  if (!native?.getPendingPlanforioActions || !native.acknowledgePlanforioActions) return [];
  return native.getPendingPlanforioActions();
}

export async function acknowledgeNativeNotificationActions(ids: string[]) {
  if (ids.length && native?.acknowledgePlanforioActions && !await native.acknowledgePlanforioActions(ids)) {
    throw new Error('Could not acknowledge the native notification queue. Saved actions will retry.');
  }
}
