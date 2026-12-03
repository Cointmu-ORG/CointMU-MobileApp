import { env, type PushConfig } from '@/shared/config';
import { logger } from '@/shared/lib';

import { ensurePushPermission, getPushToken, hasPushPermission } from '../api/push-client';
import { registerPushToken } from '../api/push-tokens';
import { useAnnouncementStore } from './announcement-store';

// The bot drops tokens Expo reports invalid; a weekly re-post covers a bot that lost its table.
const TOKEN_REFRESH_MS = 7 * 86_400_000;

async function sendToken(config: PushConfig, token: string): Promise<void> {
  await registerPushToken(config.tokensUrl, token);
  useAnnouncementStore.getState().setPostedToken(token, Date.now());
}

/** True when the bot already has this exact token from the last week. */
function isAlreadyPosted(token: string): boolean {
  const { postedToken, postedAtMs } = useAnnouncementStore.getState();
  return token === postedToken && Date.now() - postedAtMs < TOKEN_REFRESH_MS;
}

function logTokenFailure(error: unknown): void {
  // The token itself is never logged. The next launch tries again.
  logger.warn('Push token registration failed', { error });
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
  if (!isGranted) return false;
  // An explicit "Turn on" always posts: the user just asked for it.
  try {
    await sendToken(config, await getPushToken(config.projectId));
  } catch (error) {
    logTokenFailure(error);
  }
  return true;
}

/**
 * Once per launch: re-registers the token when the user turned push on, the OS still allows it,
 * and the token changed or was last posted over a week ago. Never shows a prompt.
 */
export async function syncPushToken(): Promise<void> {
  const config = env.push;
  if (!config || useAnnouncementStore.getState().pushPrompt !== 'accepted') return;
  if (!(await hasPushPermission())) return;
  try {
    const token = await getPushToken(config.projectId);
    // Not on every launch: that would hand the bot a beacon timed with the RPC calls (review M2).
    if (!isAlreadyPosted(token)) await sendToken(config, token);
  } catch (error) {
    logTokenFailure(error);
  }
}
