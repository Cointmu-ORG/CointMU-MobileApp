import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { env } from '@/shared/config';
import { logger } from '@/shared/lib';

import { fetchFeedBody } from '../api/feed-client';
import { FeedRejectedError, verifyFeed, type Announcement } from '../lib/feed';

const ANNOUNCEMENTS_STORAGE_VERSION = 1;

/** The push opt-in card: not shown yet, turned on, or "Not now" (D-102). */
export type PushPrompt = 'unasked' | 'accepted' | 'declined';
const PUSH_PROMPTS: readonly string[] = ['unasked', 'accepted', 'declined'];

export type AnnouncementPrefs = {
  /** Ids the user dismissed; pruned to the live feed on every good refresh. */
  readonly dismissedIds: readonly string[];
  readonly pushPrompt: PushPrompt;
};

const DEFAULT_PREFS: AnnouncementPrefs = { dismissedIds: [], pushPrompt: 'unasked' };

/** Validates a stored record field by field; storage is outside the app's control. */
export function migrateAnnouncements(persisted: unknown): AnnouncementPrefs {
  const stored =
    typeof persisted === 'object' && persisted !== null
      ? (persisted as Record<string, unknown>)
      : {};
  const { dismissedIds, pushPrompt } = stored;
  return {
    dismissedIds: Array.isArray(dismissedIds)
      ? dismissedIds.filter((id): id is string => typeof id === 'string')
      : DEFAULT_PREFS.dismissedIds,
    pushPrompt:
      typeof pushPrompt === 'string' && PUSH_PROMPTS.includes(pushPrompt)
        ? (pushPrompt as PushPrompt)
        : DEFAULT_PREFS.pushPrompt,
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
  /** Set once the first refresh of this launch finished, good or not. */
  readonly hasRefreshed: boolean;
  /** The stored prefs were read; until then the push card must not guess. */
  readonly hasHydrated: boolean;
  /** A notification tapped while the app was locked; opened after unlock. Not persisted. */
  readonly pendingOpenId: string | null;
  refresh: () => Promise<void>;
  dismiss: (id: string) => void;
  setPushPrompt: (prompt: PushPrompt) => void;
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
      hasRefreshed: false,
      hasHydrated: false,
      pendingOpenId: null,
      refresh: async () => {
        const config = env.announcements;
        if (!config) return;
        try {
          const items = verifyFeed(await fetchFeedBody(config.feedUrl), config.signer, Date.now());
          // An id gone from the feed has ended or been withdrawn: its dismissal is not needed.
          const liveIds = new Set(items.map((item) => item.id));
          set({ items, dismissedIds: get().dismissedIds.filter((id) => liveIds.has(id)) });
        } catch (error) {
          if (error instanceof FeedRejectedError) {
            logger.warn('Announcement feed rejected', { reason: error.reason });
          } else {
            logger.warn('Announcement feed unavailable', { error });
          }
        } finally {
          set({ hasRefreshed: true, checkedAtMs: Date.now() });
        }
      },
      dismiss: (id) => {
        const { items, dismissedIds } = get();
        const isAllowed = items.some((item) => item.id === id && item.isDismissible);
        if (isAllowed && !dismissedIds.includes(id)) set({ dismissedIds: [...dismissedIds, id] });
      },
      setPushPrompt: (pushPrompt) => set({ pushPrompt }),
      setPendingOpenId: (pendingOpenId) => set({ pendingOpenId }),
    }),
    {
      name: 'muvo.announcements',
      version: ANNOUNCEMENTS_STORAGE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ dismissedIds, pushPrompt }) => ({ dismissedIds, pushPrompt }),
      migrate: (persisted) => migrateAnnouncements(persisted),
      merge: (persisted, current) => ({ ...current, ...migrateAnnouncements(persisted) }),
      onRehydrateStorage: () => () => useAnnouncementStore.setState({ hasHydrated: true }),
    },
  ),
);
