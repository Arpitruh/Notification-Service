import { describe, expect, it, vi } from 'vitest';
import { awaitAuthReady, AUTH_READINESS_TIMEOUT_MS, AUTH_LOGIN_TIMEOUT_MS, DASHBOARD_LOGIN_TIMEOUT_MS } from '../../src/services/auth-readiness.js';

describe('cold-start authentication readiness', () => {
  it('waits for actual JSON readiness and never sends credentials', async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<html>Starting</html>', { status: 200, headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(Response.json({ status: 'unavailable' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'ready' }));
    expect(await awaitAuthReady('https://auth.example.com/', request, 1000, 0)).toBe(true);
    expect(request).toHaveBeenCalledTimes(3);
    for (const [url, options] of request.mock.calls) {
      expect(url).toBe('https://auth.example.com/ready');
      expect(options?.method).toBe('GET');
      expect(options?.headers).toBeUndefined();
      expect(options?.body).toBeUndefined();
      expect(options?.redirect).toBe('error');
    }
  });
  it('fails closed after a bounded wait when the service is unavailable', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: 'unavailable' }, { status: 503 }));
    expect(await awaitAuthReady('https://auth.example.com', request, 20, 5)).toBe(false);
  });
  it('does not start with a browser timeout shorter than backend readiness plus login', () => {
    expect(DASHBOARD_LOGIN_TIMEOUT_MS).toBeGreaterThan(AUTH_READINESS_TIMEOUT_MS + AUTH_LOGIN_TIMEOUT_MS);
  });
});
