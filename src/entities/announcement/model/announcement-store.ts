import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { env } from '@/shared/config';
import { logger } from '@/shared/lib';

import { fetchFeedBody } from '../api/feed-client';
import {
  FeedRejectedError,
  MAX_FEED_AGE_MS,
  verifyFeed,
  type Announcement,
  type FeedRejectReason,
} from '../lib/feed';

const ANNOUNCEMENTS_STORAGE_VERSION = 1;

/** The push opt-in card: not shown yet, turned on, or "Not now" (D-102). */
export type PushPrompt = 'unasked' | 'accepted' | 'declined';
const PUSH_PROMPTS: readonly string[] = ['unasked', 'accepted', 'declined'];

export type AnnouncementPrefs = {
  /** Ids the user dismissed; pruned to the live feed on every good refresh. */
  readonly dismissedIds: readonly string[];
  readonly pushPrompt: PushPrompt;
  /** issuedAt of the newest feed accepted; an older one is refused as a rollback (D-101). */
  readonly maxIssuedAtMs: number;
  /** The Expo token the bot last accepted (public), and when; it is re-posted only on change. */
  readonly postedToken: string | null;
  readonly postedAtMs: number;
};

const DEFAULT_PREFS: AnnouncementPrefs = {
  dismissedIds: [],
  pushPrompt: 'unasked',
  maxIssuedAtMs: 0,
  postedToken: null,
  postedAtMs: 0,
};

/** Validates a stored record field by field; storage is outside the app's control. */
export function migrateAnnouncements(persisted: unknown): AnnouncementPrefs {
  const stored =
    typeof persisted === 'object' && persisted !== null
      ? (persisted as Record<string, unknown>)
      : {};
  const { dismissedIds, pushPrompt, maxIssuedAtMs, postedToken, postedAtMs } = stored;
  return {
    dismissedIds: Array.isArray(dismissedIds)
      ? dismissedIds.filter((id): id is string => typeof id === 'string')
      : DEFAULT_PREFS.dismissedIds,
    pushPrompt:
      typeof pushPrompt === 'string' && PUSH_PROMPTS.includes(pushPrompt)
        ? (pushPrompt as PushPrompt)
        : DEFAULT_PREFS.pushPrompt,
    maxIssuedAtMs:
      typeof maxIssuedAtMs === 'number' && Number.isFinite(maxIssuedAtMs)
        ? maxIssuedAtMs
        : DEFAULT_PREFS.maxIssuedAtMs,
    postedToken: typeof postedToken === 'string' ? postedToken : DEFAULT_PREFS.postedToken,
    postedAtMs:
      typeof postedAtMs === 'number' && Number.isFinite(postedAtMs)
        ? postedAtMs
        : DEFAULT_PREFS.postedAtMs,
  };
}

type AnnouncementState = AnnouncementPrefs & {
  /** The last verified feed, in memory only; empty until the first good refresh. */
  readonly items: readonly Announcement[];
  /**
   * When the last refresh ran: the time the banner filters start and end windows against, so
   * rendering stays pure and the banner is re-checked on every (hourly) refresh.
   */
  readonly checkedAtMs: number;
  /** Why the last refresh rejected the feed; null after a good one. `future`/`stale` mean the clock. */
  readonly lastRejectReason: FeedRejectReason | null;
  /** Set once the first refresh of this launch finished, good or not. */
  readonly hasRefreshed: boolean;
  /** The stored prefs were read; until then the push card must not guess. */
  readonly hasHydrated: boolean;
  /** A notification tapped while the app was locked; opened after unlock. Not persisted. */
  readonly pendingOpenId: string | null;
  refresh: () => Promise<void>;
  dismiss: (id: string) => void;
  setPushPrompt: (prompt: PushPrompt) => void;
  setPostedToken: (token: string, atMs: number) => void;
  setPendingOpenId: (id: string | null) => void;
};

/**
 * Announcements from the signed feed (D-101). A failed refresh keeps the last good feed, so a
 * tampered or unreachable feed never empties the banner or replaces it. Persisted
 * (`muvo.announcements`, public data) and kept when a wallet is removed: it is about the app.
 */
export const useAnnouncementStore = create<AnnouncementState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_PREFS,
      items: [],
      checkedAtMs: 0,
      lastRejectReason: null,
      hasRefreshed: false,
      hasHydrated: false,
      pendingOpenId: null,
      refresh: async () => {
        const config = env.announcements;
        if (!config) return;
        const nowMs = Date.now();
        try {
          const body = await fetchFeedBody(config.feedUrl);
          const feed = verifyFeed(body, config.signer, nowMs, get().maxIssuedAtMs);
          // An id gone from the feed has ended or been withdrawn: its dismissal is not needed.
          const liveIds = new Set(feed.items.map((item) => item.id));
          set({
            items: feed.items,
            maxIssuedAtMs: feed.issuedAtMs,
            lastRejectReason: null,
            dismissedIds: get().dismissedIds.filter((id) => liveIds.has(id)),
          });
        } catch (error) {
          keepLastFeedUnlessExpired(nowMs);
          if (error instanceof FeedRejectedError) {
            set({ lastRejectReason: error.reason });
            logger.warn('Announcement feed rejected', { reason: error.reason });
          } else {
            logger.warn('Announcement feed unavailable', { error });
          }
        } finally {
          set({ hasRefreshed: true, checkedAtMs: nowMs });
        }
      },
      dismiss: (id) => {
        const { items, dismissedIds } = get();
        const isAllowed = items.some((item) => item.id === id && item.isDismissible);
        if (isAllowed && !dismissedIds.includes(id)) set({ dismissedIds: [...dismissedIds, id] });
      },
      setPushPrompt: (pushPrompt) => set({ pushPrompt }),
      setPostedToken: (postedToken, postedAtMs) => set({ postedToken, postedAtMs }),
      setPendingOpenId: (pendingOpenId) => set({ pendingOpenId }),
    }),
    {
      name: 'muvo.announcements',
      version: ANNOUNCEMENTS_STORAGE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ dismissedIds, pushPrompt, maxIssuedAtMs, postedToken, postedAtMs }) => ({
        dismissedIds,
        pushPrompt,
        maxIssuedAtMs,
        postedToken,
        postedAtMs,
      }),
      migrate: (persisted) => migrateAnnouncements(persisted),
      merge: (persisted, current) => ({ ...current, ...migrateAnnouncements(persisted) }),
      onRehydrateStorage: () => () => useAnnouncementStore.setState({ hasHydrated: true }),
    },
  ),
);

/**
 * A blocked or failing feed keeps the last good one on screen, but not past the age a fresh feed
 * may have: after that a withdrawn item would outlive its withdrawal for as long as the block lasts.
 */
function keepLastFeedUnlessExpired(nowMs: number): void {
  const { maxIssuedAtMs, items } = useAnnouncementStore.getState();
  if (items.length > 0 && nowMs - maxIssuedAtMs > MAX_FEED_AGE_MS) {
    useAnnouncementStore.setState({ items: [] });
  }
}
