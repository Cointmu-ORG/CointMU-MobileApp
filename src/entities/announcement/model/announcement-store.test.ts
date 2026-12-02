import { Wallet } from 'ethers';

import { logger } from '@/shared/lib';

import { migrateAnnouncements, useAnnouncementStore } from './announcement-store';

const signer = Wallet.createRandom();

jest.mock('@/shared/config', () => {
  const actual = jest.requireActual<typeof import('@/shared/config')>('@/shared/config');
  return {
    ...actual,
    env: {
      ...actual.env,
      announcements: { feedUrl: 'https://bot.example.invalid/v1/announcements', signer: '' },
    },
  };
});

function item(id: string, type = 'info'): Record<string, unknown> {
  return {
    id,
    type,
    title: `Title ${id}`,
    message: 'Body',
    platforms: ['mobile'],
    startAt: new Date(Date.now() - 60_000).toISOString(),
    endAt: new Date(Date.now() + 3_600_000).toISOString(),
    dismissible: true,
  };
}

async function feedResponse(items: unknown[], by = signer): Promise<Response> {
  const payload = JSON.stringify({ version: 1, issuedAt: new Date().toISOString(), items });
  const body = { payload, signature: await by.signMessage(payload), signer: by.address };
  return new Response(JSON.stringify(body), { status: 200 });
}

beforeAll(() => {
  jest.requireMock<{ env: { announcements: { signer: string } } }>(
    '@/shared/config',
  ).env.announcements.signer = signer.address;
});

beforeEach(() => {
  useAnnouncementStore.setState({ items: [], dismissedIds: [], pushPrompt: 'unasked' });
});

afterEach(() => jest.restoreAllMocks());

describe('useAnnouncementStore.refresh', () => {
  it('keeps the verified items and forgets dismissals of ids no longer in the feed', async () => {
    useAnnouncementStore.setState({ dismissedIds: ['a', 'gone'] });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(await feedResponse([item('a'), item('b')]));

    await useAnnouncementStore.getState().refresh();

    const state = useAnnouncementStore.getState();
    expect(state.items.map((a) => a.id)).toEqual(['a', 'b']);
    expect(state.dismissedIds).toEqual(['a']);
    expect(state.checkedAtMs).toBeGreaterThan(0);
  });

  it('keeps the last good feed when a forged one arrives, and logs only the reason', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(await feedResponse([item('a')]));
    await useAnnouncementStore.getState().refresh();
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(await feedResponse([item('evil')], Wallet.createRandom()));

    await useAnnouncementStore.getState().refresh();

    expect(useAnnouncementStore.getState().items.map((a) => a.id)).toEqual(['a']);
    expect(warn).toHaveBeenCalledWith('Announcement feed rejected', { reason: 'bad_signature' });
  });

  it('keeps the last good feed when the server is down', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(await feedResponse([item('a')]));
    await useAnnouncementStore.getState().refresh();
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Network request failed'));

    await useAnnouncementStore.getState().refresh();

    expect(useAnnouncementStore.getState().items.map((a) => a.id)).toEqual(['a']);
  });
});

describe('useAnnouncementStore.dismiss', () => {
  it('stores a dismissible id once and ignores warnings and unknown ids', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(await feedResponse([item('a'), item('w', 'warning')]));
    await useAnnouncementStore.getState().refresh();
    const { dismiss } = useAnnouncementStore.getState();

    dismiss('a');
    dismiss('a');
    dismiss('w');
    dismiss('unknown');

    expect(useAnnouncementStore.getState().dismissedIds).toEqual(['a']);
  });
});

describe('migrateAnnouncements', () => {
  it('falls back to the defaults for a corrupt record', () => {
    expect(migrateAnnouncements('garbage')).toEqual({ dismissedIds: [], pushPrompt: 'unasked' });
    expect(migrateAnnouncements({ dismissedIds: [1, 'a'], pushPrompt: 'maybe' })).toEqual({
      dismissedIds: ['a'],
      pushPrompt: 'unasked',
    });
    expect(migrateAnnouncements({ dismissedIds: ['a'], pushPrompt: 'declined' })).toEqual({
      dismissedIds: ['a'],
      pushPrompt: 'declined',
    });
  });
});
