import { resolvePendingOpen } from './use-notification-taps';

describe('resolvePendingOpen', () => {
  it('waits while the app is locked or still starting', () => {
    expect(resolvePendingOpen({ pendingId: 'a1', isUnlocked: false, isReady: true })).toBeNull();
    expect(resolvePendingOpen({ pendingId: 'a1', isUnlocked: true, isReady: false })).toBeNull();
  });

  it('opens the tapped announcement once the app is unlocked and ready', () => {
    expect(resolvePendingOpen({ pendingId: 'a1', isUnlocked: true, isReady: true })).toBe('a1');
  });

  it('opens nothing without a tap', () => {
    expect(resolvePendingOpen({ pendingId: null, isUnlocked: true, isReady: true })).toBeNull();
  });
});
