import * as Notifications from 'expo-notifications';

import { i18n } from '@/shared/i18n';
import { logger } from '@/shared/lib';

import { useAnnouncementStore } from './announcement-store';
import { enablePush, syncPushToken } from './enable-push';

import { seedWalletRecord } from '../../../../jest.seed-wallet';

const PUSH = {
  tokensUrl: 'https://bot.example.invalid/v1/push-tokens',
  projectId: '0c3a8a39-5b1e-4f7b-9d4e-2f6a1b7c8d9e',
};

jest.mock('@/shared/config', () => {
  const actual = jest.requireActual<typeof import('@/shared/config')>('@/shared/config');
  return { ...actual, env: { ...actual.env, push: null } };
});
const config = jest.requireMock<{ env: { push: typeof PUSH | null } }>('@/shared/config');
const notifications = jest.mocked(Notifications);

function grant(isGranted: boolean) {
  const status = isGranted ? 'granted' : 'denied';
  const response = { status, granted: isGranted } as Notifications.NotificationPermissionsStatus;
  notifications.getPermissionsAsync.mockResolvedValue(response);
  notifications.requestPermissionsAsync.mockResolvedValue(response);
}

let fetchSpy: jest.SpyInstance;

beforeEach(async () => {
  await i18n.changeLanguage('id');
  jest.clearAllMocks();
  config.env.push = PUSH;
  useAnnouncementStore.setState({ pushPrompt: 'unasked', postedToken: null, postedAtMs: 0 });
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
  jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('enablePush', () => {
  it('creates the channel, asks, posts the token and remembers the choice', async () => {
    notifications.getPermissionsAsync.mockResolvedValueOnce({
      status: 'undetermined',
      granted: false,
    } as Notifications.NotificationPermissionsStatus);
    notifications.requestPermissionsAsync.mockResolvedValueOnce({
      status: 'granted',
      granted: true,
    } as Notifications.NotificationPermissionsStatus);

    await expect(enablePush()).resolves.toBe(true);

    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'announcements',
      expect.objectContaining({ name: 'Pengumuman' }),
    );
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: PUSH.projectId });
    expect(fetchSpy).toHaveBeenCalledWith(
      PUSH.tokensUrl,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(useAnnouncementStore.getState().pushPrompt).toBe('accepted');
  });

  it('posts nothing and records "declined" when permission is denied', async () => {
    grant(false);

    await expect(enablePush()).resolves.toBe(false);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useAnnouncementStore.getState().pushPrompt).toBe('declined');
  });

  it('stays "accepted" when the token cannot be fetched, so the next launch retries', async () => {
    grant(true);
    notifications.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('no Play services'));

    await expect(enablePush()).resolves.toBe(true);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith('Push token registration failed', expect.anything());
    expect(useAnnouncementStore.getState().pushPrompt).toBe('accepted');
  });

  it('does nothing when push is not configured', async () => {
    config.env.push = null;
    await expect(enablePush()).resolves.toBe(false);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('syncPushToken', () => {
  it('posts the token only after the user accepted and the OS still allows it', async () => {
    grant(true);
    await syncPushToken();
    expect(fetchSpy).not.toHaveBeenCalled();

    useAnnouncementStore.setState({ pushPrompt: 'accepted' });
    await syncPushToken();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    grant(false);
    await syncPushToken();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('syncPushToken dedupe (review M2)', () => {
  const DAY_MS = 86_400_000;

  beforeEach(() => {
    grant(true);
    useAnnouncementStore.setState({ pushPrompt: 'accepted' });
  });

  it('does not post the same token again on the next launch', async () => {
    await syncPushToken();
    await syncPushToken();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(useAnnouncementStore.getState().postedToken).toBe('ExponentPushToken[test]');
  });

  it('posts again when Expo hands out a new token', async () => {
    await syncPushToken();
    notifications.getExpoPushTokenAsync.mockResolvedValueOnce({
      type: 'expo',
      data: 'ExponentPushToken[new]',
    });
    await syncPushToken();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('posts again after a week, in case the bot lost it', async () => {
    useAnnouncementStore.setState({
      postedToken: 'ExponentPushToken[test]',
      postedAtMs: Date.now() - 8 * DAY_MS,
    });
    await syncPushToken();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('does not remember a token the bot refused', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    await syncPushToken();
    expect(useAnnouncementStore.getState().postedToken).toBeNull();
  });
});

describe('push token payload (forbidden #9: no wallet data)', () => {
  // Public Hardhat test account; never holds real funds.
  const WALLET_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
  const ADDRESS_PATTERN = /0x[0-9a-fA-F]{40}/;

  it('sends the Expo token and nothing else, even with a wallet open', async () => {
    seedWalletRecord({ source: 'mnemonic', address: WALLET_ADDRESS });
    grant(true);

    await enablePush();

    const init = fetchSpy.mock.calls[0]?.[1] as RequestInit;
    const body: unknown = JSON.parse(String(init.body));
    expect(Object.keys(body as object)).toEqual(['token']);
    expect(body).toEqual({ token: 'ExponentPushToken[test]' });
    expect(String(init.body)).not.toMatch(ADDRESS_PATTERN);
    expect(JSON.stringify(init.headers)).not.toMatch(ADDRESS_PATTERN);
  });
});
