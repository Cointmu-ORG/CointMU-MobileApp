import { router } from 'expo-router';
import { useEffect } from 'react';

import { onNotificationTap, takeLaunchTapId, useAnnouncementStore } from '@/entities/announcement';
import { useSessionStore } from '@/entities/auth';
import { ROUTES } from '@/shared/config';

type PendingOpen = {
  readonly pendingId: string | null;
  readonly isUnlocked: boolean;
  readonly isReady: boolean;
};

/** The announcement to open now: a tapped one, once the app is unlocked and done starting. */
export function resolvePendingOpen({ pendingId, isUnlocked, isReady }: PendingOpen): string | null {
  return isUnlocked && isReady ? pendingId : null;
}

/**
 * Opens the announcement of a tapped notification (D-102). A tap is only remembered: the auth
 * guard keeps a locked app on the lock screen, and the announcement opens right after unlock.
 * The screen shows the signed feed's copy of it, never the unsigned push text.
 */
export function useNotificationTaps(isReady: boolean): void {
  const isUnlocked = useSessionStore((state) => state.isUnlocked);
  const pendingId = useAnnouncementStore((state) => state.pendingOpenId);

  useEffect(() => {
    const { setPendingOpenId } = useAnnouncementStore.getState();
    const launchId = takeLaunchTapId();
    if (launchId !== null) setPendingOpenId(launchId);
    return onNotificationTap(setPendingOpenId);
  }, []);

  const openId = resolvePendingOpen({ pendingId, isUnlocked, isReady });
  useEffect(() => {
    if (openId === null) return;
    useAnnouncementStore.getState().setPendingOpenId(null);
    router.push({ pathname: ROUTES.announcement, params: { id: openId } });
  }, [openId]);
}
