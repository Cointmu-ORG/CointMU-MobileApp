import { renderHook } from '@testing-library/react-native';

import { syncPushToken } from '@/entities/announcement';

import { useAnnouncementPolling } from './use-announcement-polling';

jest.mock('@/entities/announcement', () => ({
  syncPushToken: jest.fn(async () => undefined),
  useAnnouncementStore: { getState: () => ({ refresh: jest.fn(async () => undefined) }) },
}));

describe('useAnnouncementPolling', () => {
  it('re-registers the push token once per launch, not on every unlock', async () => {
    const { rerender } = await renderHook(
      ({ isEnabled }: { isEnabled: boolean }) => useAnnouncementPolling(isEnabled),
      {
        initialProps: { isEnabled: true },
      },
    );
    await rerender({ isEnabled: false });
    await rerender({ isEnabled: true });

    expect(syncPushToken).toHaveBeenCalledTimes(1);
  });
});
