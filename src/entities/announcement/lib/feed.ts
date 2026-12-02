import { verifyMessage } from 'ethers';

import { compareVersions, isVersion } from './version';

/**
 * The signed announcement feed (spec: Cointmu-ORG/CointMU-Bot#22, D-101). The bot serves
 * {payload, signature, signer}; payload is the exact string it signed with EIP-191
 * personal_sign, so it is verified before it is parsed. Same rules as the desktop app.
 */

export const AnnouncementType = {
  INFO: 'info',
  UPDATE: 'update',
  MAINTENANCE: 'maintenance',
  WARNING: 'warning',
} as const;
export type AnnouncementType = (typeof AnnouncementType)[keyof typeof AnnouncementType];

/** Banner order: the most urgent first. */
const TYPE_RANK: Readonly<Record<AnnouncementType, number>> = {
  warning: 0,
  maintenance: 1,
  update: 2,
  info: 3,
};

const FEED_VERSION = 1;
const MOBILE_PLATFORM = 'mobile';
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
// The bot re-signs at least hourly; an older feed may be a replay.
const MAX_FEED_AGE_MS = 24 * HOUR_MS;
// How far issuedAt may run ahead of the phone's clock before the feed counts as forged.
const MAX_CLOCK_SKEW_MS = 10 * MINUTE_MS;
// Same prefixes as the bot's ANNOUNCE_LINK_ALLOWLIST default.
const OFFICIAL_LINK_PREFIXES: readonly string[] = [
  'https://docs.cointmu.net/',
  'https://github.com/Cointmu-ORG/',
];
const TYPES: ReadonlySet<string> = new Set(Object.values(AnnouncementType));

/** Why a whole feed was rejected; also the reason code that is logged. */
export const FeedRejectReason = {
  BAD_ENVELOPE: 'bad_envelope',
  BAD_SIGNATURE: 'bad_signature',
  BAD_PAYLOAD: 'bad_payload',
  STALE: 'stale',
  FUTURE: 'future',
} as const;
export type FeedRejectReason = (typeof FeedRejectReason)[keyof typeof FeedRejectReason];

export class FeedRejectedError extends Error {
  constructor(
    readonly reason: FeedRejectReason,
    detail: string,
  ) {
    super(`announcement feed rejected (${reason}): ${detail}`);
    this.name = 'FeedRejectedError';
  }
}

/** One verified feed item. */
export type Announcement = {
  readonly id: string;
  readonly type: AnnouncementType;
  readonly title: string;
  readonly message: string;
  readonly platforms: readonly string[];
  readonly minVersion: string | null;
  readonly maxVersion: string | null;
  readonly startAtMs: number;
  readonly endAtMs: number;
  /** An official https link, or null (an unofficial one is dropped, not the item). */
  readonly link: string | null;
  readonly isDismissible: boolean;
};

/** What decides whether a verified item is shown now. */
export type ViewerContext = {
  readonly nowMs: number;
  readonly appVersion: string;
  readonly dismissedIds: ReadonlySet<string>;
};

type Dict = Record<string, unknown>;

function asDict(value: unknown): Dict | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Dict)
    : null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/** True for an https URL, written as the URL parser writes it, under an official prefix. */
export function isOfficialLink(url: string): boolean {
  try {
    return new URL(url).href === url && OFFICIAL_LINK_PREFIXES.some((p) => url.startsWith(p));
  } catch {
    // Not a URL: not official.
    return false;
  }
}

/** @returns The version, null when absent, undefined when malformed. */
function readVersion(value: unknown): string | null | undefined {
  if (value === undefined) return null;
  return typeof value === 'string' && isVersion(value) ? value : undefined;
}

function readTime(value: unknown): number {
  return typeof value === 'string' ? Date.parse(value) : Number.NaN;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/** @returns The item, or null when it breaks spec #22 (the rest of the feed still counts). */
function parseFeedItem(raw: unknown): Announcement | null {
  const item = asDict(raw);
  if (!item) return null;
  const { id, type, title, message, platforms, link, dismissible } = item;
  const minVersion = readVersion(item.minVersion);
  const maxVersion = readVersion(item.maxVersion);
  const startAtMs = readTime(item.startAt);
  const endAtMs = readTime(item.endAt);
  const isValid =
    isNonEmptyString(id) &&
    typeof type === 'string' &&
    TYPES.has(type) &&
    isNonEmptyString(title) &&
    typeof message === 'string' &&
    isStringArray(platforms) &&
    minVersion !== undefined &&
    maxVersion !== undefined &&
    Number.isFinite(startAtMs) &&
    Number.isFinite(endAtMs) &&
    typeof dismissible === 'boolean' &&
    (link === undefined || typeof link === 'string');
  if (!isValid) return null;
  const announcementType = type as AnnouncementType;
  return {
    id,
    type: announcementType,
    title,
    message,
    platforms,
    minVersion,
    maxVersion,
    startAtMs,
    endAtMs,
    link: typeof link === 'string' && isOfficialLink(link) ? link : null,
    // Spec: a warning can never be dismissed, whatever the feed says.
    isDismissible: dismissible && announcementType !== AnnouncementType.WARNING,
  };
}

function parsePayload(payload: string, nowMs: number): Announcement[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw new FeedRejectedError(FeedRejectReason.BAD_PAYLOAD, 'not JSON');
  }
  const feed = asDict(parsed);
  const issuedAtMs = readTime(feed?.issuedAt);
  if (!feed || feed.version !== FEED_VERSION || !Number.isFinite(issuedAtMs)) {
    throw new FeedRejectedError(FeedRejectReason.BAD_PAYLOAD, `not a v${FEED_VERSION} feed`);
  }
  if (!Array.isArray(feed.items)) {
    throw new FeedRejectedError(FeedRejectReason.BAD_PAYLOAD, 'items missing');
  }
  if (nowMs - issuedAtMs > MAX_FEED_AGE_MS) {
    throw new FeedRejectedError(FeedRejectReason.STALE, `issued at ${String(feed.issuedAt)}`);
  }
  if (issuedAtMs - nowMs > MAX_CLOCK_SKEW_MS) {
    throw new FeedRejectedError(FeedRejectReason.FUTURE, `issued at ${String(feed.issuedAt)}`);
  }
  return feed.items.map(parseFeedItem).filter((item): item is Announcement => item !== null);
}

function recoverSigner(payload: string, signature: string): string {
  try {
    return verifyMessage(payload, signature);
  } catch {
    throw new FeedRejectedError(FeedRejectReason.BAD_SIGNATURE, 'malformed signature');
  }
}

/**
 * Verifies a served feed and reads its items.
 * @param body - The parsed JSON of GET /v1/announcements.
 * @param signer - The address embedded at build time; the response's own `signer` is ignored.
 * @param nowMs - The current time.
 * @returns The feed's well-formed items.
 * @throws FeedRejectedError for a bad envelope, signature or payload, or a stale or future feed.
 */
export function verifyFeed(body: unknown, signer: string, nowMs: number): Announcement[] {
  const envelope = asDict(body);
  const payload = envelope?.payload;
  const signature = envelope?.signature;
  if (typeof payload !== 'string' || typeof signature !== 'string') {
    throw new FeedRejectedError(FeedRejectReason.BAD_ENVELOPE, 'payload or signature missing');
  }
  const recovered = recoverSigner(payload, signature);
  if (recovered.toLowerCase() !== signer.toLowerCase()) {
    throw new FeedRejectedError(FeedRejectReason.BAD_SIGNATURE, 'signed by another key');
  }
  return parsePayload(payload, nowMs);
}

function isInVersionRange(item: Announcement, appVersion: string): boolean {
  const aboveMin =
    item.minVersion === null || (compareVersions(appVersion, item.minVersion) ?? -1) >= 0;
  const belowMax =
    item.maxVersion === null || (compareVersions(appVersion, item.maxVersion) ?? 1) <= 0;
  return aboveMin && belowMax;
}

function isVisible(item: Announcement, context: ViewerContext): boolean {
  const { nowMs, appVersion, dismissedIds } = context;
  return (
    item.platforms.includes(MOBILE_PLATFORM) &&
    item.startAtMs <= nowMs &&
    nowMs < item.endAtMs &&
    isInVersionRange(item, appVersion) &&
    !(item.isDismissible && dismissedIds.has(item.id))
  );
}

/**
 * @returns The items to show now on this app, the most urgent type first, then the newest.
 */
export function selectVisible(
  items: readonly Announcement[],
  context: ViewerContext,
): Announcement[] {
  return items
    .filter((item) => isVisible(item, context))
    .sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || b.startAtMs - a.startAtMs);
}
