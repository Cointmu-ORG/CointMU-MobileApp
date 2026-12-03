import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { onNotificationTap, takeLaunchTapId, useAnnouncementStore } from '@/entities/announcement';
import { useSessionStore } from '@/entities/auth';
import { ROUTES } from '@/shared/config';

type PendingOpen = {
  readonly pendingId: string | null;
  readonly isUnlocked: boolean;
  /** In the foreground: until then auto-lock has not decided yet whether the app stays unlocked. */
  readonly isActive: boolean;
  /** The current route. Right after unlock it is still the lock screen until the guard redirects. */
  readonly pathname: string;
};

/**
 * The announcement to open now: a tapped one, once the app is active and unlocked, and
 * the auth guard has moved off the lock screen. Pushing before that redirect lands lets its
 * replace() drop the announcement (cold start: tap, lock screen, unlock, Home).
 */
export function resolvePendingOpen(open: PendingOpen): string | null {
  const { pendingId, isUnlocked, isActive, pathname } = open;
  return isUnlocked && isActive && pathname !== ROUTES.lock ? pendingId : null;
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
 * Remembers the announcement of a tapped notification (D-102), from launch on: the tap that
 * started the app and every later one. Opening it is useOpenPendingAnnouncement's job.
 */
export function useNotificationTaps(): void {
  useEffect(() => {
    const { setPendingOpenId } = useAnnouncementStore.getState();
    const launchId = takeLaunchTapId();
    if (launchId !== null) setPendingOpenId(launchId);
    return onNotificationTap(setPendingOpenId);
  }, []);
}

/**
 * Opens a remembered announcement once it is safe to navigate: the auth guard keeps a locked app
 * on the lock screen, and the announcement opens right after unlock, above Home. The screen shows
 * the signed feed's copy, never the unsigned push text. Call it only inside the started app: it
 * follows the route, and the root layout must not re-render on every navigation.
 */
export function useOpenPendingAnnouncement(): void {
  const isUnlocked = useSessionStore((state) => state.isUnlocked);
  const pendingId = useAnnouncementStore((state) => state.pendingOpenId);
  const isActive = useIsAppActive();
  const pathname = usePathname();

  const openId = resolvePendingOpen({ pendingId, isUnlocked, isActive, pathname });
  useEffect(() => {
    if (openId === null) return;
    useAnnouncementStore.getState().setPendingOpenId(null);
    router.push({ pathname: ROUTES.announcement, params: { id: openId } });
  }, [openId]);
}
