import { resolvePendingOpen } from './use-notification-taps';

describe('resolvePendingOpen', () => {
  it('waits while the app is locked or still starting', () => {
    expect(
      resolvePendingOpen({ pendingId: 'a1', isUnlocked: false, isReady: true, isActive: true }),
    ).toBeNull();
    expect(
      resolvePendingOpen({ pendingId: 'a1', isUnlocked: true, isReady: false, isActive: true }),
    ).toBeNull();
  });

  it('waits while the app is not in the foreground', () => {
    expect(
      resolvePendingOpen({ pendingId: 'a1', isUnlocked: true, isReady: true, isActive: false }),
    ).toBeNull();
  });

  it('opens the tapped announcement once the app is unlocked and ready', () => {
    expect(
      resolvePendingOpen({ pendingId: 'a1', isUnlocked: true, isReady: true, isActive: true }),
    ).toBe('a1');
  });

  it('opens nothing without a tap', () => {
    expect(
      resolvePendingOpen({ pendingId: null, isUnlocked: true, isReady: true, isActive: true }),
    ).toBeNull();
  });
});
