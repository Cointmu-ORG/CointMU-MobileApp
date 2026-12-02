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

function announcementIdOf(response: NotificationResponse | null): string | null {
  const id: unknown = response?.notification.request.content.data?.announcementId;
  return typeof id === 'string' && id !== '' ? id : null;
}

/** Calls back with the announcement id of every tapped notification. @returns Unsubscribe. */
export function onNotificationTap(callback: (id: string) => void): () => void {
  const subscription = addNotificationResponseReceivedListener((response) => {
    const id = announcementIdOf(response);
    if (id !== null) callback(id);
  });
  return () => subscription.remove();
}

/** The announcement whose notification launched the app, read once and then forgotten. */
export function takeLaunchTapId(): string | null {
  const id = announcementIdOf(getLastNotificationResponse());
  if (id !== null) clearLastNotificationResponse();
  return id;
}
