import { resolvePendingOpen } from './use-notification-taps';

describe('resolvePendingOpen', () => {
  it('waits while the app is locked', () => {
    expect(
      resolvePendingOpen({ pendingId: 'a1', isUnlocked: false, isActive: true, pathname: '/' }),
    ).toBeNull();
  });

  it('waits while the app is not in the foreground', () => {
    expect(
      resolvePendingOpen({
        pendingId: 'a1',
        isUnlocked: true,
        isActive: false,
        pathname: '/',
      }),
    ).toBeNull();
  });

  it('waits until the router has left the lock screen after unlock', () => {
    const open = { pendingId: 'a1', isUnlocked: true, isActive: true };
    expect(resolvePendingOpen({ ...open, pathname: '/lock' })).toBeNull();
    expect(resolvePendingOpen({ ...open, pathname: '/' })).toBe('a1');
  });

  it('opens the tapped announcement once the app is unlocked and ready', () => {
    expect(
      resolvePendingOpen({
        pendingId: 'a1',
        isUnlocked: true,
        isActive: true,
        pathname: '/',
      }),
    ).toBe('a1');
  });

  it('opens nothing without a tap', () => {
    expect(
      resolvePendingOpen({
        pendingId: null,
        isUnlocked: true,
        isActive: true,
        pathname: '/',
      }),
    ).toBeNull();
  });
});
