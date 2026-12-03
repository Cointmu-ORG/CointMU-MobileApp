import { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncPushToken, useAnnouncementStore } from '@/entities/announcement';
import { env } from '@/shared/config';

// The bot re-signs the feed at least hourly; announcements are not urgent to the minute.
const ANNOUNCEMENT_POLL_INTERVAL_MS = 3_600_000;
// Once per launch, not per unlock: phones on one network share an IP and the bot's rate limit.
let hasSyncedPushToken = false;

/**
 * Keeps the announcement feed fresh while the app is unlocked and in the foreground (D-101): now,
 * on every return to the foreground and then hourly. Also re-registers the push token once per
 * launch, after the first unlock, since Expo tokens can change (D-102). Off when the build has no feed configured.
 */
export function useAnnouncementPolling(isEnabled: boolean): void {
  useEffect(() => {
    if (!isEnabled || !env.announcements) return;
    const refresh = () => void useAnnouncementStore.getState().refresh();
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer !== null) return;
      refresh();
      timer = setInterval(refresh, ANNOUNCEMENT_POLL_INTERVAL_MS);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };

    if (AppState.currentState !== 'background') start();
    const subscription = AppState.addEventListener('change', (state) =>
      state === 'active' ? start() : stop(),
    );
    return () => {
      subscription.remove();
      stop();
    };
  }, [isEnabled]);

  useEffect(() => {
    if (!isEnabled || hasSyncedPushToken) return;
    hasSyncedPushToken = true;
    void syncPushToken();
  }, [isEnabled]);
}
