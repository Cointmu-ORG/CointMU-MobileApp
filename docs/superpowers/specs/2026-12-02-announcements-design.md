# Announcements: in-app banner and push notifications (issue #43)

## Intent

Admins post announcements (`info`, `update`, `maintenance`, `warning`) from the Discord bot
(Cointmu-ORG/CointMU-Bot#23). Muvo users get them without a new release, both as an in-app
banner and as push notifications. Spec: Cointmu-ORG/CointMU-Bot#22. Desktop shipped the same
banner in Cointmu-ORG/CointMU-App#175; mobile follows its feed rules so every client agrees.

## Goals

- The device asks for notification permission and posts its Expo push token to the bot.
- The release workflow can build an APK with FCM (`google-services.json`).
- Tapping a notification opens the details of that announcement.
- A banner on Home, colored by type, shows only verified feed items.
- Feed items are filtered by `platforms` (`mobile`), app version and `startAt`/`endAt`.
- Dismissed ids are stored. A `warning` can never be dismissed.

## Non-goals

- iOS push (APNs). There is no iOS build pipeline yet. The code is cross-platform, but no APNs
  credentials are set up.
- An announcement inbox or history. The feed only holds live items.
- Rendering the push text itself. The detail screen shows only what the signed feed says.

## Anti-goals

- Showing anything that the signed feed did not verify. A push message is unsigned.
- Any wallet data leaving the phone. The token request carries only the token.
- Asking for the OS permission prompt cold, without saying what it is for.

## Constraints

- The feed is `GET /v1/announcements` and returns `{payload, signature, signer}`. `payload` is the exact
  EIP-191 signed string. Recover with `ethers.verifyMessage` and compare to the embedded signer;
  ignore the response's `signer`.
- The token endpoint is `POST /v1/push-tokens` with the body `{"token":"ExponentPushToken[...]"}`.
  It answers 204, and is rate limited to 10/min per IP.
- Each push carries `data: { announcementId, type, link? }`.
- Expo Push needs an expo.dev project ID and an FCM v1 service account uploaded to expo.dev.
  Both are owner tasks outside the repo.
- Only one new dependency, `expo-notifications`, which the owner approved on 2026-12-02.
- FSD: the features layer is at Steiger's 20-slice limit, so no new feature slice.
- Every key exists in `en.json` and `id.json`. There are no hex colors in components.

## Approaches

1. **Entity, widget and page (picked).** `entities/announcement` holds the feed logic, the store and
   the push API. `widgets/announcement-banner` holds the banner and the opt-in card.
   `pages/announcement` holds the detail screen. The app layer wires polling and the
   notification tap. This fits FSD without raising the features limit.
2. **New `features/announcements` slice.** This is the natural FSD home for a user action, but it
   is the 21st feature slice and needs another Steiger exception (as D-100 did for pages).
3. **Full-screen permission gate like the error reporting notice.** It is consistent, but it blocks the
   app for something optional. A dismissible card on Home is lighter.

## Design

### Config (`shared/config/env`)

- `EXPO_PUBLIC_ANNOUNCE_FEED_URL` and `EXPO_PUBLIC_ANNOUNCE_SIGNER`: both or neither. The URL
  must be `https:` and the signer must be a 0x address, or startup fails with the variable name.
  If both are unset, the banner is off.
- `EXPO_PUBLIC_PUSH_TOKENS_URL` (https) and `EXPO_PUBLIC_EAS_PROJECT_ID` (UUID): both or neither.
  Push is off unless both are set and the feed is on.
- All of these are public values. They go in `.env.example` (commented) and in the release workflow as `vars`.

### Feed (`entities/announcement/lib`, pure)

This is ported from desktop `announcementFeed.ts`, without Node APIs:

- `verifyFeed(body, signer, nowMs)`: checks the envelope and the signature, then feed version 1. It rejects
  a feed issued more than 24 h ago (`stale`) or more than 10 min ahead (`future`).
- `parseFeedItem`: drops a malformed item and keeps the rest. A link that is not under an official prefix is
  dropped, but the item stays. `isDismissible` is forced false for `warning`.
- `selectVisible(items, { nowMs, appVersion, dismissedIds })`: keeps an item when its platforms include
  `mobile`, `startAt <= now < endAt` and `minVersion <= appVersion <= maxVersion`, and when it is not
  dismissed (warnings ignore dismissal). Results are ordered warning > maintenance > update > info,
  then newest `startAt` first.
- `compareVersions` handles `MAJOR.MINOR.PATCH`. A malformed version makes the whole item invalid.

### Fetch (`entities/announcement/api`)

- `fetchFeed(url)`: has a 15 s timeout, requires `ok`, and refuses a Content-Length over 256 KiB.
  The text length is checked as well, because React Native `fetch` has no streaming body.
- `registerPushToken(url, token)`: POST with a 15 s timeout. Anything other than 204 is logged with
  `logger.warn`, and there is no retry until the next launch.
- `push-client.ts` is the only file that imports `expo-notifications`. It creates the Android channel
  `announcements`, reads and requests permission, gets the Expo token, and exposes tap events.

### Store (`entities/announcement/model`)

- `useAnnouncementStore`: in-memory `items` (the last good verified feed), `refresh()`
  (a failure keeps the last feed and is logged with a reason code), and `dismiss(id)` (ignored for
  non-dismissible items).
- Persisted `muvo.announcements` v1: `dismissedIds` (pruned to the live ids on each good
  refresh) and `pushPrompt`: `unasked | accepted | declined`. These are public data, kept across wallet
  removal, and validated field by field when read.
- Session-only `pendingOpenId`: a notification tap that arrives while the app is locked.

### App wiring (`src/app/model`)

- `useAnnouncementPolling(isEnabled)`: refreshes while the app is unlocked and active, then every
  `ANNOUNCEMENT_POLL_INTERVAL_MS` (1 h), and pauses in the background, in the same shape as `useTxPolling`.
- `usePushRegistration`: once per launch, after unlock, when `pushPrompt === 'accepted'` and the
  permission is granted, it gets the token and posts it.
- `useNotificationTaps`: reads the last response at launch and listens for new ones. It stores
  `announcementId` as `pendingOpenId`. Once the app is unlocked and ready, it pushes
  `/announcement/<id>` and clears the pending id and the last response.

### UI

- `widgets/announcement-banner`:
  - `AnnouncementBanner` on Home, above the carousel. It shows at most 3 cards, then "+N more" or "Show less".
    Each card has a type icon and a text label as well as the color, so meaning is not carried by color alone:
    `info` uses accent (blue), `update` success (green), `maintenance` warning (orange), `warning` danger (red).
    A card shows the title, two lines of the message and a dismiss button when it is allowed. Tapping a card opens the detail.
  - `PushOptInCard`: shown when push is configured and `pushPrompt === 'unasked'`. It explains what is sent
    and offers "Turn on" (asks the OS, then registers) or "Not now" (`declined`).
- `pages/announcement`: the `app/announcement/[id].tsx` route under the sub-screen header. It shows the type
  chip, title, full message, time window and the official link (opened with `Linking`). An item that is not
  in the verified feed shows a loading state while a refresh runs, then "No longer available".

### Build

- `app.json`: adds the `expo-notifications` plugin (`defaultChannel: announcements`, icon from the
  monochrome asset, tinted with the brand color) and `./plugins/android-google-services.js`.
- `plugins/android-google-services.js`: sets `android.googleServicesFile` from
  `GOOGLE_SERVICES_JSON_PATH` when that file exists. Otherwise it changes nothing, so local builds still work.
- `release.yml`: decodes the `GOOGLE_SERVICES_JSON_BASE64` secret into `$RUNNER_TEMP` and passes the
  announce and push `vars`. It prints a notice, not a failure, when they are missing.
- `jest.setup.ts` mocks `expo-notifications`.

### Docs

- `decisions.md`: D-101 (announcement feed on mobile) and D-102 (push registration and tap flow).
- `architecture.md`: the folder map, the config list and a short Announcements section.
- README "Android releases": the new secret and vars, plus the owner's one-time expo.dev and Firebase steps.

## Left to the builder

The exact copy text, the card spacing within the existing tokens, and the test file split.

## Owner tasks (outside the repo)

1. Create the expo.dev project and put its ID in `EXPO_PUBLIC_EAS_PROJECT_ID` (a repo var).
2. Create the Firebase project for `com.cointmu.muvo`, upload the FCM v1 service account key to expo.dev,
   and save `google-services.json` base64-encoded as the `GOOGLE_SERVICES_JSON_BASE64` secret.
3. Set the `EXPO_PUBLIC_ANNOUNCE_FEED_URL`, `EXPO_PUBLIC_ANNOUNCE_SIGNER` and
   `EXPO_PUBLIC_PUSH_TOKENS_URL` repo vars to the bot's public https endpoints.
