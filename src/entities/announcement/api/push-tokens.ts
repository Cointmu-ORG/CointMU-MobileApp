import { fetchWithTimeout } from './feed-client';

const HTTP_NO_CONTENT = 204;

/**
 * Registers this install's Expo push token with the bot (POST /v1/push-tokens). The body is the
 * token and nothing else: no wallet data leaves the phone (D-102).
 * @throws On a timeout or any answer but 204.
 */
export async function registerPushToken(
  url: string,
  token: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    },
    fetchFn,
  );
  if (response.status !== HTTP_NO_CONTENT) {
    throw new Error(`push token registration: HTTP ${response.status}`);
  }
}
