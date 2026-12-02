import * as Notifications from 'expo-notifications';

import { onNotificationTap, takeLaunchTapId } from './push-client';

const notifications = jest.mocked(Notifications);

function response(identifier: string, announcementId: unknown): Notifications.NotificationResponse {
  return {
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
    notification: {
      date: 0,
      request: { identifier, content: { data: { announcementId } }, trigger: null },
    },
  } as unknown as Notifications.NotificationResponse;
}

function deliverTap(tap: Notifications.NotificationResponse): void {
  const listener = notifications.addNotificationResponseReceivedListener.mock.calls.at(-1)?.[0];
  if (!listener) throw new Error('no tap listener registered');
  listener(tap);
}

beforeEach(() => jest.clearAllMocks());

describe('notification taps (review M3)', () => {
  it('opens a tapped announcement once, even if the launch response repeats it', () => {
    const onTap = jest.fn();
    const unsubscribe = onNotificationTap(onTap);
    const tap = response('notif-1', 'a1');

    deliverTap(tap);
    notifications.getLastNotificationResponse.mockReturnValueOnce(tap);

    expect(onTap).toHaveBeenCalledWith('a1');
    expect(notifications.clearLastNotificationResponse).toHaveBeenCalled();
    expect(takeLaunchTapId()).toBeNull();
    unsubscribe();
  });

  it('does not reopen the launch tap after the root remounts', () => {
    notifications.getLastNotificationResponse.mockReturnValue(response('notif-2', 'a2'));
    expect(takeLaunchTapId()).toBe('a2');
    expect(takeLaunchTapId()).toBeNull();
    notifications.getLastNotificationResponse.mockReturnValue(null);
  });

  it('ignores a tap without an announcement id', () => {
    const onTap = jest.fn();
    onNotificationTap(onTap);
    deliverTap(response('notif-3', 42));
    expect(onTap).not.toHaveBeenCalled();
  });
});
