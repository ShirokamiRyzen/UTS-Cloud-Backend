import Redis from "ioredis";
import { env } from "../config/env";
import { ApiError } from "../lib/errors";

export type DataSource = "cache" | "scrape";

export type Sourced<T> = {
  data: T;
  source: DataSource;
};

const PREFIX = "komiku:cache:";
const LOCK_PREFIX = "komiku:lock:";

const redis = new Redis({
  host: env.redis.host,
  port: env.redis.port,
  password: env.redis.password || undefined,
  db: env.redis.db,
  lazyConnect: true,
  connectTimeout: 3000,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: (times) => Math.min(times * 1000, 10000),
});

let hits = 0;
let misses = 0;
let lastRedisWarningAt = 0;

const warnRedis = (error: unknown): void => {
  const now = Date.now();
  if (now - lastRedisWarningAt < 30000) return;
  lastRedisWarningAt = now;
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`[redis] tidak tersedia, fallback scrape: ${message}`);
};

redis.on("error", warnRedis);

export async function connectRedis(): Promise<void> {
  try {
    if (redis.status === "wait") await redis.connect();
    await redis.ping();
    console.log(`[redis] terhubung ke ${env.redis.host}:${env.redis.port}`);
  } catch (error) {
    warnRedis(error);
  }
}

export function redisStatus(): string {
  return redis.status;
}

const redisReady = (): boolean => redis.status === "ready";

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function readCache(key: string): Promise<string | null> {
  if (!redisReady()) return null;
  try {
    return await redis.get(key);
  } catch (error) {
    warnRedis(error);
    return null;
  }
}

export async function peekCache<T>(
  cacheKey: string
): Promise<Sourced<T> | null> {
  const raw = await readCache(`${PREFIX}${cacheKey}`);
  if (raw === null) return null;

  try {
    return { data: JSON.parse(raw) as T, source: "cache" };
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: unknown): Promise<void> {
  if (!redisReady()) return;
  try {
    await redis.set(key, JSON.stringify(value), "EX", env.cacheTtlSeconds);
  } catch (error) {
    warnRedis(error);
  }
}

async function acquireLock(key: string): Promise<string | null> {
  if (!redisReady()) return null;
  const token = crypto.randomUUID();
  try {
    const result = await redis.set(
      `${LOCK_PREFIX}${key}`,
      token,
      "PX",
      env.scrapeLockTtlSeconds * 1000,
      "NX"
    );
    return result === "OK" ? token : null;
  } catch (error) {
    warnRedis(error);
    return null;
  }
}

async function releaseLock(key: string, token: string): Promise<void> {
  if (!redisReady()) return;
  try {
    await redis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end',
      1,
      `${LOCK_PREFIX}${key}`,
      token
    );
  } catch (error) {
    warnRedis(error);
  }
}

let lastScrapeAt = 0;

async function throttle(): Promise<void> {
  if (env.scrapeThrottleMs <= 0) return;
  const wait = env.scrapeThrottleMs - (Date.now() - lastScrapeAt);
  if (wait > 0) await sleep(wait);
  lastScrapeAt = Date.now();
}

export async function getOrFetch<T>(
  cacheKey: string,
  loader: () => Promise<T | null | undefined>,
  label: string
): Promise<Sourced<T>> {
  const key = `${PREFIX}${cacheKey}`;
  const raw = await readCache(key);

  if (raw !== null) {
    hits += 1;
    try {
      return { data: JSON.parse(raw) as T, source: "cache" };
    } catch {
      if (redisReady()) await redis.del(key).catch(() => undefined);
      misses += 1;
    }
  } else {
    misses += 1;
  }

  const lockToken = await acquireLock(key);
  if (redisReady() && lockToken === null) {
    const steps = Math.min(40, Math.ceil((env.scrapeLockTtlSeconds * 1000) / 250));
    for (let i = 0; i < steps; i += 1) {
      await sleep(250);
      const waited = await readCache(key);
      if (waited !== null) {
        try {
          hits += 1;
          return { data: JSON.parse(waited) as T, source: "cache" };
        } catch {
          break;
        }
      }
    }
  }

  try {
    await throttle();
    let data: T | null | undefined;
    try {
      data = await loader();
    } catch (error) {
      console.error(`[scraper] ${label} gagal:`, error);
      throw new ApiError(502, `gagal mengambil ${label} dari komiku.org`);
    }

    if (data === null || data === undefined) {
      throw new ApiError(502, `gagal mengambil ${label} dari komiku.org`);
    }

    await writeCache(key, data);
    return { data, source: "scrape" };
  } finally {
    if (lockToken) await releaseLock(key, lockToken);
  }
}

export type CacheStats = {
  hit: number;
  miss: number;
  hit_ratio: number;
  keys: number;
  ttl_seconds: number;
  redis: string;
  connected: boolean;
};

export async function getCacheStats(): Promise<CacheStats> {
  let keys = 0;

  if (redisReady()) {
    try {
      let cursor = "0";
      do {
        const [next, batch] = (await redis.scan(
          cursor,
          "MATCH",
          `${PREFIX}*`,
          "COUNT",
          100
        )) as [string, string[]];
        keys += batch.length;
        cursor = next;
      } while (cursor !== "0");
    } catch (error) {
      warnRedis(error);
    }
  }

  const total = hits + misses;
  return {
    hit: hits,
    miss: misses,
    hit_ratio: total === 0 ? 0 : Number((hits / total).toFixed(4)),
    keys,
    ttl_seconds: env.cacheTtlSeconds,
    redis: redis.status,
    connected: redisReady(),
  };
}

export async function clearKomikuCache(): Promise<number> {
  if (!redisReady()) {
    throw new ApiError(502, "redis tidak tersedia, cache tidak dapat dikosongkan");
  }

  let deleted = 0;
  try {
    let cursor = "0";
    do {
      const [next, batch] = (await redis.scan(
        cursor,
        "MATCH",
        `${PREFIX}*`,
        "COUNT",
        100
      )) as [string, string[]];
      cursor = next;
      if (batch.length > 0) {
        deleted += await redis.del(...batch);
      }
    } while (cursor !== "0");
  } catch (error) {
    warnRedis(error);
    throw new ApiError(502, "redis gagal mengosongkan cache");
  }

  return deleted;
}

export async function closeCache(): Promise<void> {
  await redis.quit().catch(() => redis.disconnect());
}
