import { isAddress } from 'ethers';

/** Where the signed announcement feed is served and who must have signed it (D-101). */
export type AnnouncementConfig = {
  readonly feedUrl: string;
  /** The bot's signer address; a feed signed by any other key is ignored. */
  readonly signer: string;
};

/** Where the Expo push token goes and the expo.dev project it belongs to (D-102). */
export type PushConfig = {
  readonly tokensUrl: string;
  readonly projectId: string;
};

/** Public, non-secret runtime config. Every EXPO_PUBLIC_* value ships inside the app bundle. */
export type Env = {
  /** Preset CointMU RPC nodes, in the order they are offered. The first is the default. */
  readonly rpcUrls: readonly string[];
  readonly chainId: number;
  /** Block explorer base URL for tx links (Q-27); null hides the links. */
  readonly explorerUrl: string | null;
  /**
   * GlitchTip DSN for error reports (D-77); null turns reporting off. Kept as written: error
   * reporting validates it, and a bad value must switch reporting off, never stop the app.
   */
  readonly glitchtipDsn: string | null;
  /**
   * Staking screens (D-99). Off unless EXPO_PUBLIC_FEATURE_STAKING is exactly `true`; set it only
   * in a local .env for design review. Never set in .env.example, CI or the release workflow.
   */
  readonly isStakingEnabled: boolean;
  /** Announcement banner (D-101); null when its env vars are unset. */
  readonly announcements: AnnouncementConfig | null;
  /** Push notifications (D-102); null without the feed or without its own env vars. */
  readonly push: PushConfig | null;
};

type EnvSource = Readonly<Record<string, string | undefined>>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_RPC_PROTOCOLS: readonly string[] = ['http:', 'https:'];

function requireVar(source: EnvSource, name: string): string {
  const value = source[name]?.trim();
  if (!value) {
    throw new Error(`Missing env var ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

/** True for an absolute http(s) URL with a host. Used for preset and user-added RPC nodes. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ALLOWED_RPC_PROTOCOLS.includes(url.protocol) && url.hostname !== '';
  } catch {
    return false;
  }
}

function httpHost(value: string | null): string | null {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'http:' ? url.hostname : null;
  } catch {
    // Not a URL: it names no host.
    return null;
  }
}

/**
 * False for an http:// URL that an Android release build refuses: its network security config
 * (plugins/android-network-security.js, D-87) allows cleartext only for the hosts of the http://
 * URLs known at build time, the preset nodes and the GlitchTip DSN. https:// is always allowed.
 */
export function isCleartextAllowed(
  value: string,
  permitted: readonly (string | null)[] = [...env.rpcUrls, env.glitchtipDsn],
): boolean {
  const host = httpHost(value);
  return host === null || permitted.some((url) => httpHost(url) === host);
}

function parseRpcUrls(raw: string): string[] {
  const urls = [
    ...new Set(
      raw
        .split(',')
        .map((url) => url.trim())
        .filter(Boolean),
    ),
  ];
  const invalid = urls.find((url) => !isHttpUrl(url));
  if (invalid !== undefined || urls.length === 0) {
    throw new Error('EXPO_PUBLIC_RPC_URLS must be a comma-separated list of http(s) URLs.');
  }
  return urls;
}

/** Validates env vars once at startup and fails fast with the variable name. */
export function readEnv(source: EnvSource): Env {
  const rpcUrls = parseRpcUrls(requireVar(source, 'EXPO_PUBLIC_RPC_URLS'));
  const chainId = Number(requireVar(source, 'EXPO_PUBLIC_CHAIN_ID'));
  if (!Number.isSafeInteger(chainId) || chainId <= 0) {
    throw new Error('EXPO_PUBLIC_CHAIN_ID must be a positive integer.');
  }
  return {
    rpcUrls,
    chainId,
    explorerUrl: parseExplorerUrl(source.EXPO_PUBLIC_EXPLORER_URL),
    glitchtipDsn: source.EXPO_PUBLIC_GLITCHTIP_DSN?.trim() || null,
    isStakingEnabled: source.EXPO_PUBLIC_FEATURE_STAKING?.trim() === 'true',
    ...parseAnnouncementsAndPush(source),
  };
}

function requireHttpsUrl(source: EnvSource, name: string): string {
  const value = requireVar(source, name);
  if (!isHttpUrl(value) || new URL(value).protocol !== 'https:') {
    throw new Error(`${name} must be an https URL.`);
  }
  return value;
}

/** Both vars of a pair, or neither; one alone is a misconfigured build. */
function hasPair(source: EnvSource, first: string, second: string): boolean {
  const hasFirst = Boolean(source[first]?.trim());
  const hasSecond = Boolean(source[second]?.trim());
  if (hasFirst !== hasSecond) throw new Error(`Set ${hasFirst ? second : first} too, or neither.`);
  return hasFirst;
}

function parseAnnouncementsAndPush(source: EnvSource): Pick<Env, 'announcements' | 'push'> {
  if (!hasPair(source, 'EXPO_PUBLIC_ANNOUNCE_FEED_URL', 'EXPO_PUBLIC_ANNOUNCE_SIGNER')) {
    return { announcements: null, push: null };
  }
  const feedUrl = requireHttpsUrl(source, 'EXPO_PUBLIC_ANNOUNCE_FEED_URL');
  const signer = requireVar(source, 'EXPO_PUBLIC_ANNOUNCE_SIGNER');
  if (!isAddress(signer)) throw new Error('EXPO_PUBLIC_ANNOUNCE_SIGNER must be a 0x address.');
  const announcements = { feedUrl, signer };
  if (!hasPair(source, 'EXPO_PUBLIC_PUSH_TOKENS_URL', 'EXPO_PUBLIC_EAS_PROJECT_ID')) {
    return { announcements, push: null };
  }
  const tokensUrl = requireHttpsUrl(source, 'EXPO_PUBLIC_PUSH_TOKENS_URL');
  const projectId = requireVar(source, 'EXPO_PUBLIC_EAS_PROJECT_ID');
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('EXPO_PUBLIC_EAS_PROJECT_ID must be the expo.dev project UUID.');
  }
  return { announcements, push: { tokensUrl, projectId } };
}

function parseExplorerUrl(raw: string | undefined): string | null {
  const value = raw?.trim().replace(/\/+$/, '');
  if (!value) return null;
  if (!isHttpUrl(value)) throw new Error('EXPO_PUBLIC_EXPLORER_URL must be an http(s) URL.');
  return value;
}

/** Explorer page for a tx hash, or null when no explorer is configured. */
export function explorerTxUrl(hash: string, explorerUrl: string | null = env.explorerUrl) {
  return explorerUrl === null ? null : `${explorerUrl}/tx/${hash}`;
}

// Expo only inlines EXPO_PUBLIC_* when accessed as literal `process.env.NAME`.
export const env: Env = readEnv({
  EXPO_PUBLIC_RPC_URLS: process.env.EXPO_PUBLIC_RPC_URLS,
  EXPO_PUBLIC_CHAIN_ID: process.env.EXPO_PUBLIC_CHAIN_ID,
  EXPO_PUBLIC_EXPLORER_URL: process.env.EXPO_PUBLIC_EXPLORER_URL,
  EXPO_PUBLIC_GLITCHTIP_DSN: process.env.EXPO_PUBLIC_GLITCHTIP_DSN,
  EXPO_PUBLIC_FEATURE_STAKING: process.env.EXPO_PUBLIC_FEATURE_STAKING,
  EXPO_PUBLIC_ANNOUNCE_FEED_URL: process.env.EXPO_PUBLIC_ANNOUNCE_FEED_URL,
  EXPO_PUBLIC_ANNOUNCE_SIGNER: process.env.EXPO_PUBLIC_ANNOUNCE_SIGNER,
  EXPO_PUBLIC_PUSH_TOKENS_URL: process.env.EXPO_PUBLIC_PUSH_TOKENS_URL,
  EXPO_PUBLIC_EAS_PROJECT_ID: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
});
