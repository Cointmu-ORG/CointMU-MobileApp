import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { useAccountBalancesStore } from '@/entities/account';
import { storeNewPin, useSessionStore } from '@/entities/auth';
import { useWalletStore } from '@/entities/wallet';
import { env, ROUTES } from '@/shared/config';
import { i18n } from '@/shared/i18n';
import { DEFAULT_APPEARANCE, useAppearanceStore } from '@/shared/model';

import { preloadRoutes } from '../../../../jest.preload-routes';
import { seedWallet } from '../../../../jest.seed-wallet';

// One stub node with 2 CMU on every address. No real RPC.
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  createRpcProvider: () => ({
    getBalance: jest.fn(async () => 2n * 10n ** 18n),
    getBlockNumber: jest.fn(async () => 5_000),
    getBlock: jest.fn(async () => ({ timestamp: 0, prefetchedTransactions: [] })),
    getLogs: jest.fn(async () => []),
    destroy: jest.fn(),
  }),
}));

preloadRoutes();

// Public Hardhat test account; never holds real funds.
const PHRASE = 'test test test test test test test test test test test junk';
const A0 = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const STAKE_ROUTES = [
  ROUTES.stake,
  ROUTES.stakeAmount,
  ROUTES.stakeReview,
  ROUTES.stakeUnavailable,
];

/** Nothing in the flow may look like staking worked, or ask for the PIN to sign nothing. */
function expectNoSuccessAndNoPin() {
  expect(screen.queryByText(/Staked!/)).toBeNull();
  expect(screen.queryByText('Confirm with your PIN')).toBeNull();
  expect(screen.queryByRole('button', { name: '1' })).toBeNull();
}

beforeEach(async () => {
  jest.useRealTimers();
  await i18n.changeLanguage('en');
  await AsyncStorage.setItem('muvo.installed', '1');
  await storeNewPin('135790');
  useAccountBalancesStore.getState().clear();
  await seedWallet({ secret: { kind: 'mnemonic', phrase: PHRASE }, address: A0 });
  useWalletStore.getState().activate();
  useWalletStore.setState({ hasHydrated: true });
  useSessionStore.getState().unlock();
  useAppearanceStore.setState({ ...DEFAULT_APPEARANCE, hasHydrated: true });
});

afterEach(() => jest.restoreAllMocks());

describe('staking flag off (D-99)', () => {
  it.each(STAKE_ROUTES)('redirects %s to Home', async (route) => {
    const app = await renderRouter('./app', { initialUrl: route });
    await waitFor(() => expect(app.getPathname()).toBe(ROUTES.home));
  });
});

describe('staking flag on (D-99)', () => {
  beforeEach(() => {
    jest.replaceProperty(env, 'isStakingEnabled', true);
  });

  it('shows the empty pool list with Continue disabled', async () => {
    await renderRouter('./app', { initialUrl: ROUTES.stake });
    expect(await screen.findByText('No pools yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('goes from amount to review to "not available yet", without a PIN or a success state', async () => {
    const app = await renderRouter('./app', { initialUrl: ROUTES.stakeAmount });
    const next = await screen.findByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Amount (CMU)'), '1.5');
    await fireEvent.press(next);

    await waitFor(() => expect(app.getPathname()).toBe(ROUTES.stakeReview));
    expect(await screen.findByText('1.5 CMU')).toBeOnTheScreen();
    expect(screen.getAllByText('N/A')).toHaveLength(5);
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm and stake' }));

    await waitFor(() => expect(app.getPathname()).toBe(ROUTES.stakeUnavailable));
    expect(screen.getByText("Staking isn't available yet")).toBeOnTheScreen();
    expect(
      screen.getByText('Nothing was signed or sent, and your CMU has not moved.'),
    ).toBeOnTheScreen();
    expectNoSuccessAndNoPin();

    await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
    await waitFor(() => expect(app.getPathname()).toBe(ROUTES.home));
  });
});
