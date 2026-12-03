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

async function feedResponse(
  items: unknown[],
  by = signer,
  issuedAtMs = Date.now(),
): Promise<Response> {
  const issuedAt = new Date(issuedAtMs).toISOString();
  const payload = JSON.stringify({ version: 1, issuedAt, items });
  const body = { payload, signature: await by.signMessage(payload), signer: by.address };
  return new Response(JSON.stringify(body), { status: 200 });
}

beforeAll(() => {
  jest.requireMock<{ env: { announcements: { signer: string } } }>(
    '@/shared/config',
  ).env.announcements.signer = signer.address;
});

beforeEach(() => {
  useAnnouncementStore.setState({
    items: [],
    dismissedIds: [],
    pushPrompt: 'unasked',
    maxIssuedAtMs: 0,
    lastRejectReason: null,
  });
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

describe('rollback and clock protection (review I2, M1)', () => {
  const HOUR_MS = 3_600_000;

  it('refuses an older signed feed replayed after a newer one, and remembers the newest', async () => {
    const newer = Date.now();
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(await feedResponse([item('new')]));
    await useAnnouncementStore.getState().refresh();
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(await feedResponse([item('old')], signer, newer - HOUR_MS));

    await useAnnouncementStore.getState().refresh();

    const state = useAnnouncementStore.getState();
    expect(state.items.map((a) => a.id)).toEqual(['new']);
    expect(state.lastRejectReason).toBe('rollback');
    expect(state.maxIssuedAtMs).toBeGreaterThanOrEqual(newer);
  });

  it('persists the newest issuedAt, so a restart still refuses the older feed', () => {
    expect(migrateAnnouncements({ maxIssuedAtMs: 1234 }).maxIssuedAtMs).toBe(1234);
    expect(migrateAnnouncements({ maxIssuedAtMs: 'x' }).maxIssuedAtMs).toBe(0);
  });

  it('drops held items once the last good feed is older than 24 hours', async () => {
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    useAnnouncementStore.setState({
      items: [{ ...(await verifiedItem('held')) }],
      maxIssuedAtMs: Date.now() - 25 * HOUR_MS,
    });
    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Network request failed'));

    await useAnnouncementStore.getState().refresh();

    expect(useAnnouncementStore.getState().items).toEqual([]);
  });

  it('records a clock-related rejection so the screen can say why', async () => {
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const tomorrow = Date.now() + 24 * HOUR_MS;
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(await feedResponse([item('a')], signer, tomorrow));

    await useAnnouncementStore.getState().refresh();

    expect(useAnnouncementStore.getState().lastRejectReason).toBe('future');
  });

  it('clears the reason after a good refresh', async () => {
    useAnnouncementStore.setState({ lastRejectReason: 'future' });
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(await feedResponse([item('a')]));
    await useAnnouncementStore.getState().refresh();
    expect(useAnnouncementStore.getState().lastRejectReason).toBeNull();
  });
});

async function verifiedItem(id: string) {
  jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(await feedResponse([item(id)]));
  await useAnnouncementStore.getState().refresh();
  const found = useAnnouncementStore.getState().items[0];
  if (!found) throw new Error('fixture feed did not verify');
  return found;
}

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
    const defaults = { dismissedIds: [], pushPrompt: 'unasked', maxIssuedAtMs: 0 };
    expect(migrateAnnouncements('garbage')).toMatchObject(defaults);
    expect(migrateAnnouncements({ dismissedIds: [1, 'a'], pushPrompt: 'maybe' })).toMatchObject({
      ...defaults,
      dismissedIds: ['a'],
    });
    expect(migrateAnnouncements({ dismissedIds: ['a'], pushPrompt: 'declined' })).toMatchObject({
      ...defaults,
      dismissedIds: ['a'],
      pushPrompt: 'declined',
    });
  });
});
