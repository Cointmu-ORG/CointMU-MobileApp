import { fetchFeedBody } from './feed-client';

const URL_ = 'https://bot.example.invalid/v1/announcements';
const LIMIT_BYTES = 256 * 1024;

function respond(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
  return jest.fn(
    async () => new Response(body, { status: init.status ?? 200, headers: init.headers }),
  );
}

describe('fetchFeedBody', () => {
  it('returns the parsed JSON body', async () => {
    await expect(fetchFeedBody(URL_, respond('{"payload":"x"}'))).resolves.toEqual({
      payload: 'x',
    });
  });

  it('throws on a non-ok status', async () => {
    await expect(fetchFeedBody(URL_, respond('{}', { status: 503 }))).rejects.toThrow('HTTP 503');
  });

  it('refuses a declared Content-Length over 256 KiB', async () => {
    const fetchFn = respond('{}', { headers: { 'content-length': String(LIMIT_BYTES + 1) } });
    await expect(fetchFeedBody(URL_, fetchFn)).rejects.toThrow('over');
  });

  it('refuses a body over 256 KiB that declared no length', async () => {
    const big = JSON.stringify({ payload: 'é'.repeat(LIMIT_BYTES / 2 + 1) });
    await expect(fetchFeedBody(URL_, respond(big))).rejects.toThrow('over');
  });

  it('passes an abort signal so a hung server times out', async () => {
    const fetchFn = respond('{}');
    await fetchFeedBody(URL_, fetchFn);
    expect(fetchFn).toHaveBeenCalledWith(
      URL_,
      expect.objectContaining({ signal: expect.anything() }),
    );
  });
});
