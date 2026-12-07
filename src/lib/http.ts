/**
 * Tiny fetch helper with a per-process TTL cache and in-flight de-duplication.
 * Platform sites rate-limit aggressively (Codeforces: ~1 req / 2 s), so every adapter
 * goes through here. On Vercel the API routes also send s-maxage so the CDN absorbs repeats.
 */
const cache = new Map<string, { at: number; value: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export const UA =
  "Mozilla/5.0 (compatible; CodFollow/0.1; +https://github.com/ammarkarimi/codfollow)";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = load()
    .then((value) => {
      cache.set(key, { at: Date.now(), value });
      if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

interface FetchOpts {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

async function doFetch(url: string, opts: FetchOpts = {}, retry = true): Promise<Response> {
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers: {
      "User-Agent": UA,
      Accept: "application/json, text/html;q=0.9, */*;q=0.8",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15000),
    cache: "no-store",
  });
  // One polite retry when a site says "slow down" or is briefly unavailable.
  if ((res.status === 429 || res.status === 503) && retry) {
    await sleep(900);
    return doFetch(url, opts, false);
  }
  if (!res.ok) throw new HttpError(res.status, `${res.status} from ${new URL(url).host}`);
  return res;
}

export async function getJson<T>(url: string, opts?: FetchOpts): Promise<T> {
  return (await doFetch(url, opts)).json() as Promise<T>;
}

export async function getText(url: string, opts?: FetchOpts): Promise<string> {
  return (await doFetch(url, opts)).text();
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
