import AsyncStorage from '@react-native-async-storage/async-storage';
import { router as appRouter } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { useAnnouncementStore, type Announcement } from '@/entities/announcement';
import { storeNewPin, useSessionStore } from '@/entities/auth';
import { useWalletStore } from '@/entities/wallet';
import { i18n } from '@/shared/i18n';
import { DEFAULT_APPEARANCE, useAppearanceStore } from '@/shared/model';

import { preloadRoutes } from '../../../jest.preload-routes';
import { seedWallet } from '../../../jest.seed-wallet';

// Home polls balances and history behind the announcement; a stub node, no real RPC.
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  createRpcProvider: () => ({
    getBalance: jest.fn(async () => 0n),
    getBlockNumber: jest.fn(async () => 100),
    getBlock: jest.fn(async () => ({ timestamp: 0, prefetchedTransactions: [] })),
    getLogs: jest.fn(async () => []),
    getCode: jest.fn(async () => '0x'),
    getTransactionReceipt: jest.fn(async () => null),
    send: jest.fn(async () => '0x778'),
    destroy: jest.fn(),
  }),
}));

preloadRoutes();

// Public Hardhat test account; never holds real funds.
const PHRASE = 'test test test test test test test test test test test junk';
const ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const TIMEOUT = { timeout: 5_000 };
const HOUR_MS = 3_600_000;

const ANNOUNCEMENT: Announcement = {
  id: 'x',
  type: 'maintenance',
  title: 'Node maintenance tonight',
  message: 'Sending may fail for a few minutes.',
  platforms: ['mobile'],
  minVersion: null,
  maxVersion: null,
  startAtMs: Date.now() - HOUR_MS,
  endAtMs: Date.now() + HOUR_MS,
  link: null,
  isDismissible: true,
};

beforeEach(async () => {
  jest.useRealTimers();
  // The React Native Jest preset stubs AppState.currentState; a cold start is in the foreground.
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  await i18n.changeLanguage('en');
  await AsyncStorage.setItem('muvo.installed', '1');
  await storeNewPin('135790');
  await seedWallet({ secret: { kind: 'mnemonic', phrase: PHRASE }, address: ADDRESS });
  useWalletStore.getState().activate();
  useWalletStore.setState({ hasHydrated: true });
  useAppearanceStore.setState({ ...DEFAULT_APPEARANCE, hasHydrated: true });
  useSessionStore.getState().lock();
  useAnnouncementStore.setState({ items: [ANNOUNCEMENT], pendingOpenId: null });
});

const stubbedCurrentState: unknown = AppState.currentState;
afterEach(() => {
  Object.defineProperty(AppState, 'currentState', {
    value: stubbedCurrentState,
    configurable: true,
  });
});

describe('cold start from a notification (review: navigation race)', () => {
  it('shows the lock screen first, then the announcement above Home after unlock', async () => {
    // The tap that launched the app, as takeLaunchTapId would record it.
    useAnnouncementStore.setState({ pendingOpenId: 'x' });
    const router = await renderRouter('./app', { initialUrl: '/' });
    expect(await screen.findByText('Enter your PIN', {}, TIMEOUT)).toBeOnTheScreen();
    expect(screen.queryByText('Node maintenance tonight')).toBeNull();

    await act(async () => useSessionStore.getState().unlock());

    expect(await screen.findByText('Node maintenance tonight', {}, TIMEOUT)).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/announcement/x');
    expect(useAnnouncementStore.getState().pendingOpenId).toBeNull();
    expect(appRouter.canGoBack()).toBe(true);

    await act(async () => appRouter.back());
    expect(router.getPathname()).toBe('/');
  });
});
