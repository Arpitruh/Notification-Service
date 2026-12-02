// The Auth Service may be asleep on a free Render instance. Wake it using
// a credential-free, idempotent readiness check rather than retrying sign-in.
export const AUTH_READINESS_TIMEOUT_MS = 65_000;
export const AUTH_LOGIN_TIMEOUT_MS = 15_000;
export const DASHBOARD_LOGIN_TIMEOUT_MS = 95_000;

export async function awaitAuthReady(
  baseUrl: string,
  request: typeof fetch = fetch,
  timeoutMs = AUTH_READINESS_TIMEOUT_MS,
  retryDelayMs = 2_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  const endpoint = baseUrl.replace(/\/$/, '') + '/ready';
  while (Date.now() < deadline) {
    try {
      const response = await request(endpoint, {
        method: 'GET',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.max(1, Math.min(15_000, deadline - Date.now()))),
      });
      // A Render waking-up HTML page can have a successful HTTP status;
      // only the actual application's readiness JSON qualifies.
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        const body: unknown = await response.json();
        if (body && typeof body === 'object' && 'status' in body && body.status === 'ready') return true;
      } else {
        await response.body?.cancel();
      }
    } catch {
      // GET is safe to retry. Do not log upstream bodies or credentials.
    }
    const remaining = deadline - Date.now();
    if (remaining > 0) await new Promise<void>(resolve => setTimeout(resolve, Math.min(retryDelayMs, remaining)));
  }
  return false;
}

const inflight = new Map<string, Promise<boolean>>();

/** Simultaneous login attempts share one readiness probe per Auth Service. */
export function ensureAuthReady(baseUrl: string): Promise<boolean> {
  const existing = inflight.get(baseUrl);
  if (existing) return existing;
  const pending = awaitAuthReady(baseUrl).finally(() => inflight.delete(baseUrl));
  inflight.set(baseUrl, pending);
  return pending;
}
