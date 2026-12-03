/** Shared by the feed and token requests: the bot answers fast or not at all. */
export const ANNOUNCEMENT_FETCH_TIMEOUT_MS = 15_000;
// The feed holds only live items; a body this large is not a feed.
const MAX_FEED_BYTES = 256 * 1024;

/**
 * Runs a request that is aborted after ANNOUNCEMENT_FETCH_TIMEOUT_MS.
 * @throws What fetch throws, including the abort.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  fetchFn: typeof fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANNOUNCEMENT_FETCH_TIMEOUT_MS);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches GET /v1/announcements and parses its JSON. Nothing is trusted yet: verifyFeed does that.
 * React Native's fetch has no streaming body, so the size is checked from Content-Length and then
 * from the text; shortcut: the whole body is in memory before the second check, fine at 256 KiB.
 * @throws On a non-ok status, a body over 256 KiB, a timeout or a body that is not JSON.
 */
export async function fetchFeedBody(url: string, fetchFn: typeof fetch = fetch): Promise<unknown> {
  const response = await fetchWithTimeout(
    url,
    { headers: { Accept: 'application/json' } },
    fetchFn,
  );
  if (!response.ok) throw new Error(`announcement feed: HTTP ${response.status}`);
  const declaredBytes = Number(response.headers.get('content-length'));
  if (declaredBytes > MAX_FEED_BYTES) {
    throw new Error(`announcement feed: Content-Length over ${MAX_FEED_BYTES} bytes`);
  }
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > MAX_FEED_BYTES) {
    throw new Error(`announcement feed: body over ${MAX_FEED_BYTES} bytes`);
  }
  return JSON.parse(text) as unknown;
}
