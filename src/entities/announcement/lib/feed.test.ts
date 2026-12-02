import { Wallet } from 'ethers';

import { FeedRejectedError, selectVisible, verifyFeed, type Announcement } from './feed';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const NOW = Date.parse('2026-12-02T12:00:00+07:00');
const signer = Wallet.createRandom();

function rawItem(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'a1',
    type: 'info',
    title: 'Node upgrade',
    message: 'Nodes restart tonight.',
    platforms: ['mobile', 'desktop'],
    startAt: '2026-12-02T08:00:00+07:00',
    endAt: '2026-12-03T08:00:00+07:00',
    dismissible: true,
    ...overrides,
  };
}

async function signed(items: unknown[], extra: Record<string, unknown> = {}, by = signer) {
  const payload = JSON.stringify({
    version: 1,
    issuedAt: '2026-12-02T11:30:00+07:00',
    items,
    ...extra,
  });
  return { payload, signature: await by.signMessage(payload), signer: by.address };
}

function reasonOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (error) {
    return error instanceof FeedRejectedError ? error.reason : 'other';
  }
}

describe('verifyFeed', () => {
  it('reads the items of a feed signed by the embedded signer', async () => {
    const { items, issuedAtMs } = verifyFeed(await signed([rawItem()]), signer.address, NOW);
    expect(issuedAtMs).toBe(Date.parse('2026-12-02T11:30:00+07:00'));
    expect(items).toEqual([
      {
        id: 'a1',
        type: 'info',
        title: 'Node upgrade',
        message: 'Nodes restart tonight.',
        platforms: ['mobile', 'desktop'],
        minVersion: null,
        maxVersion: null,
        startAtMs: Date.parse('2026-12-02T08:00:00+07:00'),
        endAtMs: Date.parse('2026-12-03T08:00:00+07:00'),
        link: null,
        isDismissible: true,
      },
    ]);
  });

  it('rejects a feed signed by another key, even when it names our signer', async () => {
    const body = {
      ...(await signed([rawItem()], {}, Wallet.createRandom())),
      signer: signer.address,
    };
    expect(reasonOf(() => verifyFeed(body, signer.address, NOW))).toBe('bad_signature');
  });

  it('rejects a payload changed after signing', async () => {
    const body = await signed([rawItem()]);
    const tampered = { ...body, payload: body.payload.replace('Node upgrade', 'Send CMU now') };
    expect(reasonOf(() => verifyFeed(tampered, signer.address, NOW))).toBe('bad_signature');
  });

  it('rejects a missing envelope, a malformed signature and a payload that is not a feed', async () => {
    expect(reasonOf(() => verifyFeed(null, signer.address, NOW))).toBe('bad_envelope');
    const body = await signed([rawItem()]);
    expect(reasonOf(() => verifyFeed({ ...body, signature: '0x12' }, signer.address, NOW))).toBe(
      'bad_signature',
    );
    const text = 'not json';
    const notJson = { payload: text, signature: await signer.signMessage(text) };
    expect(reasonOf(() => verifyFeed(notJson, signer.address, NOW))).toBe('bad_payload');
    const v2 = await signed([rawItem()], { version: 2 });
    expect(reasonOf(() => verifyFeed(v2, signer.address, NOW))).toBe('bad_payload');
  });

  it('rejects a feed issued more than 24 hours ago or more than 10 minutes ahead', async () => {
    const old = await signed([], { issuedAt: new Date(NOW - 25 * HOUR_MS).toISOString() });
    expect(reasonOf(() => verifyFeed(old, signer.address, NOW))).toBe('stale');
    const ahead = await signed([], { issuedAt: new Date(NOW + 11 * MINUTE_MS).toISOString() });
    expect(reasonOf(() => verifyFeed(ahead, signer.address, NOW))).toBe('future');
    const skewed = await signed([], { issuedAt: new Date(NOW + 9 * MINUTE_MS).toISOString() });
    expect(verifyFeed(skewed, signer.address, NOW).items).toEqual([]);
  });

  it('rejects a feed issued before the newest one already accepted (rollback)', async () => {
    const accepted = Date.parse('2026-12-02T11:30:00+07:00');
    const older = await signed([], { issuedAt: new Date(accepted - HOUR_MS).toISOString() });
    expect(reasonOf(() => verifyFeed(older, signer.address, NOW, accepted))).toBe('rollback');
    // The same feed served again (cache) is not a rollback.
    const same = await signed([]);
    expect(verifyFeed(same, signer.address, NOW, accepted).items).toEqual([]);
  });

  it('drops a malformed item and keeps the others', async () => {
    const body = await signed([
      rawItem({ id: 'bad', type: 'promo' }),
      rawItem({ id: 'bad-version', minVersion: '1.2' }),
      rawItem({ id: 'bad-time', endAt: 'tomorrow' }),
      rawItem({ id: 'ok' }),
    ]);
    expect(verifyFeed(body, signer.address, NOW).items.map((item) => item.id)).toEqual(['ok']);
  });

  it('keeps an official link and drops any other, keeping the item', async () => {
    const body = await signed([
      rawItem({ id: 'docs', link: 'https://docs.cointmu.net/release/1.3' }),
      rawItem({ id: 'phish', link: 'https://docs.cointmu.net.evil.invalid/' }),
      rawItem({ id: 'http', link: 'http://docs.cointmu.net/x' }),
    ]);
    expect(verifyFeed(body, signer.address, NOW).items.map((item) => item.link)).toEqual([
      'https://docs.cointmu.net/release/1.3',
      null,
      null,
    ]);
  });

  it('never lets a warning be dismissed, whatever the feed says', async () => {
    const body = await signed([rawItem({ type: 'warning', dismissible: true })]);
    expect(verifyFeed(body, signer.address, NOW).items[0]?.isDismissible).toBe(false);
  });
});

function item(overrides: Partial<Announcement>): Announcement {
  return {
    id: 'x',
    type: 'info',
    title: 't',
    message: 'm',
    platforms: ['mobile'],
    minVersion: null,
    maxVersion: null,
    startAtMs: NOW - HOUR_MS,
    endAtMs: NOW + HOUR_MS,
    link: null,
    isDismissible: true,
    ...overrides,
  };
}

describe('selectVisible', () => {
  const context = { nowMs: NOW, appVersion: '1.2.2', dismissedIds: new Set<string>() };
  const ids = (items: Announcement[]) => items.map((a) => a.id);

  it('keeps only mobile items inside their window', () => {
    const items = [
      item({ id: 'desktop', platforms: ['desktop', 'cli'] }),
      item({ id: 'later', startAtMs: NOW + 1 }),
      item({ id: 'ended', endAtMs: NOW }),
      item({ id: 'starts-now', startAtMs: NOW }),
    ];
    expect(ids(selectVisible(items, context))).toEqual(['starts-now']);
  });

  it('keeps items whose version range includes this app', () => {
    const items = [
      item({ id: 'too-old', maxVersion: '1.2.1' }),
      item({ id: 'too-new', minVersion: '1.3.0' }),
      item({ id: 'exact', minVersion: '1.2.2', maxVersion: '1.2.2' }),
    ];
    expect(ids(selectVisible(items, context))).toEqual(['exact']);
  });

  it('hides dismissed items, except warnings', () => {
    const items = [
      item({ id: 'info' }),
      item({ id: 'warn', type: 'warning', isDismissible: false }),
    ];
    const dismissedIds = new Set(['info', 'warn']);
    expect(ids(selectVisible(items, { ...context, dismissedIds }))).toEqual(['warn']);
  });

  it('orders warning, maintenance, update, info, then the newest start first', () => {
    const items = [
      item({ id: 'info', type: 'info' }),
      item({ id: 'update', type: 'update' }),
      item({ id: 'maint-old', type: 'maintenance', startAtMs: NOW - 2 * HOUR_MS }),
      item({ id: 'maint-new', type: 'maintenance' }),
      item({ id: 'warn', type: 'warning', isDismissible: false }),
    ];
    expect(ids(selectVisible(items, context))).toEqual([
      'warn',
      'maint-new',
      'maint-old',
      'update',
      'info',
    ]);
  });
});
