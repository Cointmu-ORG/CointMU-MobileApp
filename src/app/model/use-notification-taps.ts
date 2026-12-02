import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { onNotificationTap, takeLaunchTapId, useAnnouncementStore } from '@/entities/announcement';
import { useSessionStore } from '@/entities/auth';
import { ROUTES } from '@/shared/config';

type PendingOpen = {
  readonly pendingId: string | null;
  readonly isUnlocked: boolean;
  readonly isReady: boolean;
  /** In the foreground: until then auto-lock has not decided yet whether the app stays unlocked. */
  readonly isActive: boolean;
};

/** The announcement to open now: a tapped one, once the app is active, unlocked and started. */
export function resolvePendingOpen({
  pendingId,
  isUnlocked,
  isReady,
  isActive,
}: PendingOpen): string | null {
  return isUnlocked && isReady && isActive ? pendingId : null;
}

/**
 * Android delivers a tap before the app reports `active`, and auto-lock locks on `active`. Opening
 * on the tap would push the screen just before the lock redirect replaces it (review I1), so a tap
 * waits for `active`; the lock and this update land in the same render.
 */
function useIsAppActive(): boolean {
  const [isActive, setIsActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setIsActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return isActive;
}

/**
 * Opens the announcement of a tapped notification (D-102). A tap is only remembered: the auth
 * guard keeps a locked app on the lock screen, and the announcement opens right after unlock.
 * The screen shows the signed feed's copy of it, never the unsigned push text.
 */
export function useNotificationTaps(isReady: boolean): void {
  const isUnlocked = useSessionStore((state) => state.isUnlocked);
  const pendingId = useAnnouncementStore((state) => state.pendingOpenId);
  const isActive = useIsAppActive();

  useEffect(() => {
    const { setPendingOpenId } = useAnnouncementStore.getState();
    const launchId = takeLaunchTapId();
    if (launchId !== null) setPendingOpenId(launchId);
    return onNotificationTap(setPendingOpenId);
  }, []);

  const openId = resolvePendingOpen({ pendingId, isUnlocked, isReady, isActive });
  useEffect(() => {
    if (openId === null) return;
    useAnnouncementStore.getState().setPendingOpenId(null);
    router.push({ pathname: ROUTES.announcement, params: { id: openId } });
  }, [openId]);
}
