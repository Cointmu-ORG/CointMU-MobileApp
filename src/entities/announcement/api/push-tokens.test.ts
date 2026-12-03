import { registerPushToken } from './push-tokens';

const TOKENS_URL = 'https://bot.example.invalid/v1/push-tokens';

describe('registerPushToken', () => {
  it('posts the token as JSON and accepts 204', async () => {
    const fetchFn = jest.fn(async () => new Response(null, { status: 204 }));

    await registerPushToken(TOKENS_URL, 'ExponentPushToken[abc]', fetchFn);

    expect(fetchFn).toHaveBeenCalledWith(
      TOKENS_URL,
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"token":"ExponentPushToken[abc]"}',
      }),
    );
  });

  it('throws with the status on anything but 204', async () => {
    const fetchFn = jest.fn(async () => new Response('{}', { status: 429 }));
    await expect(registerPushToken(TOKENS_URL, 'ExponentPushToken[abc]', fetchFn)).rejects.toThrow(
      'HTTP 429',
    );
  });
});
