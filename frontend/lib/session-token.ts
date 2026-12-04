/**
 * The Clerk session token for an API call, without waiting forever.
 *
 * `getToken()` waits for Clerk's script to load. When that script is
 * blocked or slow (an ad blocker, a flaky network), the promise never
 * settles and the UI would spin on "preparing" for good. API requests also
 * carry the session cookie, so after a short wait the call goes ahead
 * without the Bearer token and the server decides (401 when signed out).
 */
export async function sessionToken(
  getToken: () => Promise<string | null>,
  timeoutMs = 5000,
): Promise<string | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const token = await Promise.race([getToken().catch(() => null), timeout]);
    return token || undefined;
  } finally {
    clearTimeout(timer);
  }
}
