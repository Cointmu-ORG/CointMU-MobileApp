import {
  AndroidImportance,
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  getExpoPushTokenAsync,
  getLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  type NotificationResponse,
} from 'expo-notifications';

import { i18n } from '@/shared/i18n';

/**
 * The only module that touches expo-notifications (D-102). Expo Push delivers announcements on
 * Android through FCM; the bot sends `data.announcementId` with each one.
 */

/** Matches the config plugin's defaultChannel in app.json. */
const CHANNEL_ID = 'announcements';

async function createChannel(): Promise<void> {
  // Android 13+ shows the OS prompt only once a channel exists; elsewhere this is a no-op.
  await setNotificationChannelAsync(CHANNEL_ID, {
    // Shown in Android's notification settings; updated in the current language on every call.
    name: i18n.t('announcement.title'),
    importance: AndroidImportance.DEFAULT,
  });
}

/** True when the OS lets the app post notifications. Never shows a prompt. */
export async function hasPushPermission(): Promise<boolean> {
  return (await getPermissionsAsync()).granted;
}

/** Shows the OS prompt unless the user already answered it. @returns Whether it is granted. */
export async function ensurePushPermission(): Promise<boolean> {
  await createChannel();
  const current = await getPermissionsAsync();
  if (current.granted || current.status !== 'undetermined') return current.granted;
  return (await requestPermissionsAsync()).granted;
}

/** @throws When the device cannot get a token (no Play services, Expo Go, offline). */
export async function getPushToken(projectId: string): Promise<string> {
  await createChannel();
  return (await getExpoPushTokenAsync({ projectId })).data;
}

function announcementIdOf(response: NotificationResponse): string | null {
  const id: unknown = response.notification.request.content.data?.announcementId;
  return typeof id === 'string' && id !== '' ? id : null;
}

// Notification ids already acted on in this process: a root remount (Android activity relaunch)
// or the launch response repeating a listener tap must not open the same announcement twice.
const handledNotificationIds = new Set<string>();

/** The announcement id of a tap not handled before, marking it handled; otherwise null. */
function claimTap(response: NotificationResponse | null): string | null {
  if (response === null) return null;
  const key = response.notification.request.identifier;
  if (handledNotificationIds.has(key)) return null;
  handledNotificationIds.add(key);
  clearLastNotificationResponse();
  return announcementIdOf(response);
}

/** Calls back with the announcement id of every newly tapped notification. @returns Unsubscribe. */
export function onNotificationTap(callback: (id: string) => void): () => void {
  const subscription = addNotificationResponseReceivedListener((response) => {
    const id = claimTap(response);
    if (id !== null) callback(id);
  });
  return () => subscription.remove();
}

/** The announcement whose notification launched the app, once; null when already handled. */
export function takeLaunchTapId(): string | null {
  return claimTap(getLastNotificationResponse());
}
