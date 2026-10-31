import { env } from "../config/env";

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

let nextSlot = 0;
let chain: Promise<unknown> = Promise.resolve();

async function schedule<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = nextSlot - Date.now();
    if (wait > 0) await sleep(wait);
    nextSlot = Date.now() + env.mangadexMinIntervalMs;
    return task();
  });
  chain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export type QueryValue =
  | string
  | number
  | boolean
  | undefined
  | null
  | Array<string | number | boolean>;

function queryString(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(`${key}[]`, String(item));
    } else {
      search.append(key, String(value));
    }
  }
  return search.toString();
}

async function requestOnce(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.mangadexTimeoutMs);
  try {
    return await fetch(url, {
      headers: {
        "User-Agent": env.mangadexUserAgent,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function retryDelayMs(response: Response): number {
  const rateLimit = Number(response.headers.get("x-ratelimit-retry-after"));
  if (Number.isFinite(rateLimit) && rateLimit > 0) {
    return Math.min(Math.max(rateLimit * 1000 - Date.now(), 1000), 10000);
  }
  const retryAfter = Number(response.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(Math.max(retryAfter * 1000, 1000), 10000);
  }
  return 2000;
}

export async function mangadexGet<T>(
  path: string,
  params: Record<string, QueryValue> = {}
): Promise<T> {
  const search = queryString(params);
  const url = `${env.mangadexApiUrl}${path}${search ? `?${search}` : ""}`;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await schedule(() => requestOnce(url));

    if (response.status === 429) {
      await sleep(retryDelayMs(response));
      continue;
    }

    if (!response.ok) {
      throw new Error(
        `MangaDex ${response.status} ${response.statusText} (${url})`
      );
    }

    return (await response.json()) as T;
  }

  throw new Error(`MangaDex rate limit tidak pulih (${url})`);
}
