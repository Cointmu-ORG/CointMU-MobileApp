import { explorerTxUrl, isCleartextAllowed, isHttpUrl, readEnv } from './env';

const CHAIN = { EXPO_PUBLIC_CHAIN_ID: '1912' };

describe('readEnv', () => {
  it('reads a comma-separated node list, trimmed and without duplicates', () => {
    const env = readEnv({
      ...CHAIN,
      EXPO_PUBLIC_RPC_URLS: ' https://a.invalid , http://b.invalid:8545,,https://a.invalid',
    });
    expect(env).toEqual({
      rpcUrls: ['https://a.invalid', 'http://b.invalid:8545'],
      chainId: 1912,
      explorerUrl: null,
      glitchtipDsn: null,
      isStakingEnabled: false,
      announcements: null,
      push: null,
    });
  });

  it('fails fast on a missing list or a non-http entry', () => {
    expect(() => readEnv(CHAIN)).toThrow('EXPO_PUBLIC_RPC_URLS');
    expect(() => readEnv({ ...CHAIN, EXPO_PUBLIC_RPC_URLS: 'https://a.invalid,ftp://b' })).toThrow(
      'comma-separated list',
    );
  });
});

describe('staking flag (D-99)', () => {
  const NODES = { ...CHAIN, EXPO_PUBLIC_RPC_URLS: 'https://a.invalid' };

  it('is off unless set to exactly "true"', () => {
    expect(readEnv(NODES).isStakingEnabled).toBe(false);
    for (const value of ['', '1', 'yes', 'TRUE', 'false']) {
      expect(readEnv({ ...NODES, EXPO_PUBLIC_FEATURE_STAKING: value }).isStakingEnabled).toBe(
        false,
      );
    }
    expect(readEnv({ ...NODES, EXPO_PUBLIC_FEATURE_STAKING: ' true ' }).isStakingEnabled).toBe(
      true,
    );
  });
});

describe('explorer URL (Q-27)', () => {
  const NODES = { ...CHAIN, EXPO_PUBLIC_RPC_URLS: 'https://a.invalid' };

  it('is optional and builds tx links without a double slash', () => {
    const env = readEnv({ ...NODES, EXPO_PUBLIC_EXPLORER_URL: 'https://scan.example.invalid/' });
    expect(explorerTxUrl('0xabc', env.explorerUrl)).toBe('https://scan.example.invalid/tx/0xabc');
    expect(explorerTxUrl('0xabc', null)).toBeNull();
  });

  it('rejects a non-http explorer URL', () => {
    expect(() => readEnv({ ...NODES, EXPO_PUBLIC_EXPLORER_URL: 'javascript:alert(1)' })).toThrow(
      'EXPO_PUBLIC_EXPLORER_URL',
    );
  });
});

describe('isHttpUrl', () => {
  it.each([
    ['https://rpc.example.invalid', true],
    ['http://10.0.0.1:8545/path', true],
    ['ftp://rpc.example.invalid', false],
    ['rpc.example.invalid', false],
    ['https://', false],
  ])('%s → %s', (value, expected) => {
    expect(isHttpUrl(value)).toBe(expected);
  });
});

describe('isCleartextAllowed', () => {
  const permitted = ['http://10.0.0.1:8545', 'https://rpc.example.invalid', null];

  it.each([
    ['https://anything.example.invalid', true],
    ['http://10.0.0.1:8545', true],
    // The Android rule is per host: another port on a permitted host passes.
    ['http://10.0.0.1:9000', true],
    ['http://10.0.0.2:8545', false],
    // Permitted over https only, so http:// to it is still blocked.
    ['http://rpc.example.invalid', false],
  ])('%s → %s', (value, expected) => {
    expect(isCleartextAllowed(value, permitted)).toBe(expected);
  });
});

describe('announcements and push config (D-101, D-102)', () => {
  const NODES = { ...CHAIN, EXPO_PUBLIC_RPC_URLS: 'https://a.invalid' };
  const SIGNER = '0x1111111111111111111111111111111111111111';
  const FEED = {
    EXPO_PUBLIC_ANNOUNCE_FEED_URL: 'https://bot.example.invalid/v1/announcements',
    EXPO_PUBLIC_ANNOUNCE_SIGNER: SIGNER,
  };
  const PUSH = {
    EXPO_PUBLIC_PUSH_TOKENS_URL: 'https://bot.example.invalid/v1/push-tokens',
    EXPO_PUBLIC_EAS_PROJECT_ID: '0c3a8a39-5b1e-4f7b-9d4e-2f6a1b7c8d9e',
  };

  it('is off when no announcement var is set', () => {
    const env = readEnv({ ...NODES, ...PUSH });
    expect(env.announcements).toBeNull();
    expect(env.push).toBeNull();
  });

  it('needs the feed URL and the signer together', () => {
    expect(() =>
      readEnv({ ...NODES, EXPO_PUBLIC_ANNOUNCE_FEED_URL: FEED.EXPO_PUBLIC_ANNOUNCE_FEED_URL }),
    ).toThrow('EXPO_PUBLIC_ANNOUNCE_SIGNER');
    expect(() => readEnv({ ...NODES, EXPO_PUBLIC_ANNOUNCE_SIGNER: SIGNER })).toThrow(
      'EXPO_PUBLIC_ANNOUNCE_FEED_URL',
    );
  });

  it('refuses a plain http feed URL and a signer that is not an address', () => {
    expect(() =>
      readEnv({
        ...NODES,
        ...FEED,
        EXPO_PUBLIC_ANNOUNCE_FEED_URL: 'http://bot.example.invalid/feed',
      }),
    ).toThrow('EXPO_PUBLIC_ANNOUNCE_FEED_URL');
    expect(() => readEnv({ ...NODES, ...FEED, EXPO_PUBLIC_ANNOUNCE_SIGNER: '0x1234' })).toThrow(
      'EXPO_PUBLIC_ANNOUNCE_SIGNER',
    );
  });

  it('reads the feed, and push only with both push vars', () => {
    expect(readEnv({ ...NODES, ...FEED }).announcements).toEqual({
      feedUrl: FEED.EXPO_PUBLIC_ANNOUNCE_FEED_URL,
      signer: SIGNER,
    });
    expect(readEnv({ ...NODES, ...FEED }).push).toBeNull();
    expect(readEnv({ ...NODES, ...FEED, ...PUSH }).push).toEqual({
      tokensUrl: PUSH.EXPO_PUBLIC_PUSH_TOKENS_URL,
      projectId: PUSH.EXPO_PUBLIC_EAS_PROJECT_ID,
    });
  });

  it('refuses half a push config, an http tokens URL and a project id that is not a UUID', () => {
    const base = { ...NODES, ...FEED };
    expect(() =>
      readEnv({ ...base, EXPO_PUBLIC_PUSH_TOKENS_URL: PUSH.EXPO_PUBLIC_PUSH_TOKENS_URL }),
    ).toThrow('EXPO_PUBLIC_EAS_PROJECT_ID');
    expect(() =>
      readEnv({ ...base, ...PUSH, EXPO_PUBLIC_PUSH_TOKENS_URL: 'http://bot.example.invalid/t' }),
    ).toThrow('EXPO_PUBLIC_PUSH_TOKENS_URL');
    expect(() => readEnv({ ...base, ...PUSH, EXPO_PUBLIC_EAS_PROJECT_ID: 'muvo' })).toThrow(
      'EXPO_PUBLIC_EAS_PROJECT_ID',
    );
  });
});
