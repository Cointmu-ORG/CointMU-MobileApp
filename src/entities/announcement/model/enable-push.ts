import { env, type PushConfig } from '@/shared/config';
import { logger } from '@/shared/lib';

import { ensurePushPermission, getPushToken, hasPushPermission } from '../api/push-client';
import { registerPushToken } from '../api/push-tokens';
import { useAnnouncementStore } from './announcement-store';

async function postToken(config: PushConfig): Promise<void> {
  try {
    await registerPushToken(config.tokensUrl, await getPushToken(config.projectId));
  } catch (error) {
    // The token itself is never logged. The next launch tries again.
    logger.warn('Push token registration failed', { error });
  }
}

/**
 * "Turn on" in the push card: asks the OS, then registers the token. A denial is remembered as
 * "declined" so the card goes away; a token failure keeps "accepted" so the next launch retries.
 * @returns Whether notifications are allowed.
 */
export async function enablePush(): Promise<boolean> {
  const config = env.push;
  if (!config) return false;
  const isGranted = await ensurePushPermission();
  useAnnouncementStore.getState().setPushPrompt(isGranted ? 'accepted' : 'declined');
  if (isGranted) await postToken(config);
  return isGranted;
}

/**
 * Once per launch: re-registers the token when the user turned push on and the OS still allows it,
 * since Expo tokens can change. Never shows a prompt.
 */
export async function syncPushToken(): Promise<void> {
  const config = env.push;
  if (!config || useAnnouncementStore.getState().pushPrompt !== 'accepted') return;
  if (await hasPushPermission()) await postToken(config);
}
