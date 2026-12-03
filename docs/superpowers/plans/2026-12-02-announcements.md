# Announcements (banner + push) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Muvo shows signed admin announcements as a Home banner, and receives them as Expo push notifications that open the announcement.

**Architecture:** `entities/announcement` holds the pure feed logic (verify, parse, filter, order), the fetch and push API and the store. `widgets/announcement-banner` renders the banner and the push opt-in card. `pages/announcement` renders the detail screen. The app layer polls the feed, registers the token and routes notification taps.

**Tech Stack:** Expo SDK 58, expo-notifications, ethers v6 `verifyMessage`, Zustand persist (AsyncStorage), NativeWind, Jest + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-02-announcements-design.md`

## Global Constraints

- One new dependency: `expo-notifications`, installed with `npx expo install expo-notifications`.
- No new `features/` slice: that layer is at Steiger's 20-slice limit.
- Every i18n key goes in `src/shared/i18n/locales/en.json` and `id.json`.
- No hex colors in components. Use theme tokens: `info` uses accent, `update` success, `maintenance` warning, `warning` danger.
- Feed rules: version `1`; `MAX_FEED_AGE_MS` is 24 h; `MAX_CLOCK_SKEW_MS` is 10 min; `MAX_FEED_BYTES` is 256 KiB; `FETCH_TIMEOUT_MS` is 15 s; the platform is `mobile`.
- Official link prefixes: `https://docs.cointmu.net/` and `https://github.com/Cointmu-ORG/`.
- Only `expo-notifications` is imported in `entities/announcement/api/push-client.ts`.
- The push payload is never rendered. The detail screen shows only verified feed content.
- Persisted key `muvo.announcements`, version 1.

## Review Focus

- A notification is tapped while the app is locked. Expected: the lock screen appears first, then the announcement opens after unlock. Tested in Task 5 (`resolvePendingOpen`).
- A tap for an id that is not, or no longer, in the feed. Expected: "No longer available", never a blank screen and never the push text. Tested in Task 6.
- The feed is down or tampered with after a good fetch. Expected: the last good feed stays on screen. Tested in Task 3.
- A stored `muvo.announcements` record is corrupt. Expected: it falls back to the defaults and does not crash. Tested in Task 3.
- Permission is denied, or the app runs in Expo Go or on a device without Play services. Expected: nothing is posted, the error is logged and the card does not loop. Tested in Task 4.

---

### Task 1: Config and dependency

**Files:**

- Modify: `src/shared/config/env.ts`, `src/shared/config/env.test.ts` (create if missing), `.env.example`, `package.json`, `package-lock.json`, `app.json`, `jest.setup.ts`
- Create: `plugins/android-google-services.js`

**Interfaces:**

- Produces: `env.announcements: { feedUrl: string; signer: string } | null` and `env.push: { tokensUrl: string; projectId: string } | null`. `push` is null whenever `announcements` is null.

- [ ] Write the tests: both feed vars unset gives `announcements === null`. Only one set throws `/EXPO_PUBLIC_ANNOUNCE_SIGNER/` or `/EXPO_PUBLIC_ANNOUNCE_FEED_URL/`. An `http://` feed URL throws. A signer that is not an address throws. The push vars set without the feed vars give `push === null`. Valid values parse.
- [ ] Run `npx jest src/shared/config`. Expect FAIL.
- [ ] Implement these in `readEnv`, reading `EXPO_PUBLIC_ANNOUNCE_FEED_URL`, `EXPO_PUBLIC_ANNOUNCE_SIGNER`, `EXPO_PUBLIC_PUSH_TOKENS_URL` and `EXPO_PUBLIC_EAS_PROJECT_ID` (the ID must be a UUID).
- [ ] Run `npx expo install expo-notifications`. Add the plugin to `app.json` with `{ "icon": "./assets/android-icon-monochrome.png", "color": "#2563eb", "defaultChannel": "announcements", "enableRemoteNotifications": false }`. Remote iOS push is out of scope. Then add `./plugins/android-google-services.js`.
- [ ] The plugin sets `config.android.googleServicesFile` to `process.env.GOOGLE_SERVICES_JSON_PATH` when that file exists. Otherwise it returns the config unchanged.
- [ ] Mock `expo-notifications` in `jest.setup.ts`: permissions, channel, token, listeners and `getLastNotificationResponse`.
- [ ] Run `npx jest src/shared/config && npx tsc --noEmit`. Expect PASS.
- [ ] Commit: `feat(config): add announcement and push env, expo-notifications`.

### Task 2: Feed logic (pure)

**Files:**

- Create: `src/entities/announcement/lib/feed.ts`, `feed.test.ts`, `version.ts`, `version.test.ts`, `src/entities/announcement/index.ts`

**Interfaces:**

- Produces: `AnnouncementType` (const object), `type Announcement` (`id`, `type`, `title`, `message`, `platforms`, `minVersion | null`, `maxVersion | null`, `startAtMs`, `endAtMs`, `link | null`, `isDismissible`), `FeedRejectReason`, `FeedRejectedError`, `verifyFeed(body: unknown, signer: string, nowMs: number): Announcement[]`, `selectVisible(items, { nowMs, appVersion, dismissedIds: ReadonlySet<string> }): Announcement[]` (ordered), and `compareVersions(a, b): number | null`.
- [ ] Write the tests with an `ethers.Wallet.createRandom()` signer. Cover: good feed; wrong signer gives `bad_signature`; tampered payload gives `bad_signature`; non-JSON gives `bad_payload`; version 2 gives `bad_payload`; issued 25 h ago gives `stale`; issued 11 min ahead gives `future`; a malformed item is dropped while the others stay; an off-allowlist link becomes null; a `warning` with `dismissible: true` comes out with `isDismissible === false`; `selectVisible` filters platform, window (end exclusive), min and max version, and dismissed ids (except warnings), and orders by type rank, then newest `startAt`.
- [ ] Run `npx jest src/entities/announcement`. Expect FAIL.
- [ ] Implement by porting from desktop `announcementFeed.ts` (CointMU-APP main). The version is `^\d+\.\d+\.\d+` with an optional `-suffix` that is ignored.
- [ ] Run the tests. Expect PASS. Commit: `feat(announcement): verify and filter the signed feed`.

### Task 3: Fetch, store and persistence

**Files:**

- Create: `src/entities/announcement/api/feed-client.ts` (+ test), `model/announcement-store.ts` (+ test). Update `index.ts`.

**Interfaces:**

- Produces: `fetchFeedBody(url: string, fetchFn?: typeof fetch): Promise<unknown>` and `useAnnouncementStore` with `items`, `dismissedIds: string[]`, `pushPrompt: 'unasked' | 'accepted' | 'declined'`, `pendingOpenId: string | null`, `hasHydrated`, `refresh(): Promise<void>`, `dismiss(id)`, `setPushPrompt(p)`, `setPendingOpenId(id | null)`, plus `migrateAnnouncements(persisted: unknown)`.
- [ ] Write the tests. Non-ok status throws. A Content-Length over 256 KiB throws, and so does a body text over 256 KiB. `refresh` sets the items and prunes dismissed ids to live ids. A rejected feed keeps the previous items and calls `logger.warn` with `{ reason }`. `dismiss` ignores a warning and unknown ids. `migrateAnnouncements(garbage)` returns the defaults.
- [ ] Run the tests. Expect FAIL.
- [ ] Implement. `refresh` is a no-op when `env.announcements` is null. The timeout uses `AbortController` and `setTimeout`. Persist only `dismissedIds` and `pushPrompt`.
- [ ] Run the tests. Expect PASS. Commit: `feat(announcement): fetch the feed and keep dismissals`.

### Task 4: Push client and registration

**Files:**

- Create: `src/entities/announcement/api/push-client.ts`, `api/push-tokens.ts` (+ test), `src/app/model/use-push-registration.ts`

**Interfaces:**

- Produces: `ensurePushPermission(): Promise<boolean>` (creates the channel `announcements` first and asks only when undetermined), `hasPushPermission(): Promise<boolean>`, `getPushToken(projectId): Promise<string>`, `onNotificationTap(cb: (id: string) => void): () => void`, `takeLaunchTapId(): string | null` (reads and clears the last response), `registerPushToken(url, token, fetchFn?): Promise<void>`, and `enablePush(): Promise<boolean>` (permission, then token, then POST; sets `pushPrompt` to `accepted` or `declined`).
- [ ] Write the tests. `registerPushToken` POSTs `{"token": ...}` as JSON and throws on a non-204. `enablePush` with permission denied sets `declined` and posts nothing. `enablePush` when the token call throws logs the error and still sets `accepted`, so the next launch retries.
- [ ] Run the tests. Expect FAIL. Implement. `getPushToken` passes `{ projectId }`. Tap ids come only from `data.announcementId` when it is a non-empty string.
- [ ] `usePushRegistration(isUnlocked)`: once per launch, when push is configured, `pushPrompt === 'accepted'` and the permission is granted, it gets the token and posts it. Errors go to `logger.warn`.
- [ ] Run the tests. Expect PASS. Commit: `feat(announcement): register the expo push token with the bot`.

### Task 5: App wiring (polling, taps, route)

**Files:**

- Create: `src/app/model/use-announcement-polling.ts`, `src/app/model/use-notification-taps.ts`, `src/app/model/notification-taps.test.ts`, `app/announcement/[id].tsx`
- Modify: `src/app/routes/root-layout.tsx`, `src/shared/config/routes.ts`, `src/shared/config/constants.ts`

**Interfaces:**

- Produces: `ROUTES.announcement: '/announcement/[id]'`, `ANNOUNCEMENT_POLL_INTERVAL_MS = 3_600_000`, and the pure `resolvePendingOpen({ pendingId, isUnlocked, isReady }): string | null`.
- [ ] Write the tests for `resolvePendingOpen`: locked gives null; unlocked and ready with an id gives the id; no id gives null.
- [ ] Implement the polling, in the same shape as `useTxPolling`: refresh on start and on becoming active, then every hour. Implement the taps: the launch tap and the listener both call `setPendingOpenId`. An effect pushes `{ pathname: ROUTES.announcement, params: { id } }` when `resolvePendingOpen` returns an id, then clears it.
- [ ] Wire the three hooks in `RootLayout`. Add `{ name: 'announcement/[id]', titleKey: 'announcement.title' }` to `SUB_SCREENS`.
- [ ] Run `npx jest src/app && npx tsc --noEmit`. Expect PASS. Commit: `feat(app): poll announcements and open them from notifications`.

### Task 6: UI (banner, opt-in, detail) and i18n

**Files:**

- Create: `src/widgets/announcement-banner/{index.ts, ui/announcement-banner.tsx, ui/announcement-card.tsx, ui/push-opt-in-card.tsx, ui/announcement-banner.test.tsx}`, `src/pages/announcement/{index.ts, ui/announcement-page.tsx, ui/announcement-page.test.tsx}`, `src/entities/announcement/ui/type-badge.tsx` (icon + label per type)
- Modify: `src/pages/home/ui/home-page.tsx` (banner above the carousel), `en.json`, `id.json`

- [ ] Write the tests. The banner renders nothing when there are no items. With 5 items it shows 3 and a "+2 more" button that expands to all and then collapses. No dismiss button appears on a warning. Dismiss calls `dismiss(id)`. Each card has the type label text. The opt-in card is hidden unless `env.push` is set and the prompt is `unasked`; "Not now" sets `declined`. The page with a known id shows the title, message and link. With an unknown id it shows the loading state while refreshing, then `announcement.unavailable`.
- [ ] Run. Expect FAIL. Implement using `PressableSurface`, `Text`, `Button` and `useThemeColors` from `shared/ui`. Links open via `Linking.openURL` only when non-null. Add the keys `announcement.*` (title, types, more `{{count}}`, less, dismiss, unavailable, window, openLink, push.title, push.body, push.enable, push.later) to both locales.
- [ ] Run `npx jest && npx tsc --noEmit && npm run lint && npm run lint:fsd && npm run format:check`. Expect PASS. Commit: `feat(announcement): show the banner, push opt-in and detail screen`.

### Task 7: Release workflow and docs

**Files:**

- Modify: `.github/workflows/release.yml`, `README.md` (Android releases), `.agent/decisions.md` (D-101, D-102), `.agent/architecture.md` (folder map, §11 config, a new Announcements section)

- [ ] In `release.yml`, add the env from `vars`: `EXPO_PUBLIC_ANNOUNCE_FEED_URL`, `EXPO_PUBLIC_ANNOUNCE_SIGNER`, `EXPO_PUBLIC_PUSH_TOKENS_URL`, `EXPO_PUBLIC_EAS_PROJECT_ID`. Before prebuild, add a step that decodes `secrets.GOOGLE_SERVICES_JSON_BASE64` into `$RUNNER_TEMP/google-services.json` and exports `GOOGLE_SERVICES_JSON_PATH`. When the secret is missing, it emits `::notice::` saying push is disabled.
- [ ] Docs: the owner steps (expo.dev project, FCM v1 key, the secret and the vars).
- [ ] Run `npx expo prebuild --platform android --no-install` once with `GOOGLE_SERVICES_JSON_PATH` unset, into a temp copy. Expect success. Then remove the generated `android/`.
- [ ] Commit: `ci(release): pass announcement config and google-services to the apk build`.
