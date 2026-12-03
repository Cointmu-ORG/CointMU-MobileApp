import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AppState, type AppStateStatus } from 'react-native';

import { useAnnouncementStore } from '@/entities/announcement';
import { useSessionStore } from '@/entities/auth';

import { useNotificationTaps, useOpenPendingAnnouncement } from './use-notification-taps';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/' }));

const notifications = jest.mocked(Notifications);
const appStateListeners: ((state: AppStateStatus) => void)[] = [];
let tapCount = 0;

function tap(announcementId: string): void {
  tapCount += 1;
  const listener = notifications.addNotificationResponseReceivedListener.mock.calls.at(-1)?.[0];
  if (!listener) throw new Error('no tap listener registered');
  listener({
    notification: {
      request: { identifier: `hook-${tapCount}`, content: { data: { announcementId } } },
    },
  } as unknown as Notifications.NotificationResponse);
}

function emitAppState(state: AppStateStatus): void {
  Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
  appStateListeners.forEach((listener) => listener(state));
}

beforeEach(() => {
  jest.clearAllMocks();
  appStateListeners.length = 0;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListeners.push(listener);
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  useAnnouncementStore.setState({ pendingOpenId: null });
  useSessionStore.setState({ isUnlocked: true });
});

afterEach(() => jest.restoreAllMocks());

describe('useNotificationTaps (review I1)', () => {
  it('opens a tap at once while the app is open and unlocked', async () => {
    await renderHook(() => {
      useNotificationTaps();
      useOpenPendingAnnouncement();
    });
    await act(async () => tap('a1'));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/announcement/[id]',
      params: { id: 'a1' },
    });
  });

  it('keeps a tap that arrives before the app is active, and waits for unlock when auto-lock fires', async () => {
    await renderHook(() => {
      useNotificationTaps();
      useOpenPendingAnnouncement();
    });
    await act(async () => emitAppState('background'));

    // Android delivers the tap before the app reports `active`; auto-lock then locks on `active`.
    await act(async () => tap('a2'));
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => {
      emitAppState('active');
      useSessionStore.setState({ isUnlocked: false });
    });

    expect(router.push).not.toHaveBeenCalled();
    expect(useAnnouncementStore.getState().pendingOpenId).toBe('a2');

    await act(async () => useSessionStore.setState({ isUnlocked: true }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(useAnnouncementStore.getState().pendingOpenId).toBeNull();
  });
});
