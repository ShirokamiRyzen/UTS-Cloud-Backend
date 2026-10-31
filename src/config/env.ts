const text = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
};

const integer = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
};

const list = (value: string | undefined, fallback: string[]): string[] => {
  const raw = value?.trim() ? value : fallback.join(",");
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
};

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

const appUrl = text(process.env.APP_URL, "http://localhost:3000").replace(/\/$/, "");
const mangadexApiUrl = text(
  process.env.MANGADEX_API_URL,
  "https://api.mangadex.org"
).replace(/\/+$/, "");
const mangadexWebUrl = text(
  process.env.MANGADEX_WEB_URL,
  "https://mangadex.org"
).replace(/\/+$/, "");
const mangadexUploadsUrl = text(
  process.env.MANGADEX_UPLOADS_URL,
  "https://uploads.mangadex.org"
).replace(/\/+$/, "");

const mangadexHosts = Array.from(
  new Set(
    [
      "mangadex.org",
      "uploads.mangadex.org",
      "mangadex.network",
      hostOf(mangadexApiUrl),
      hostOf(mangadexWebUrl),
      hostOf(mangadexUploadsUrl),
    ].filter(Boolean)
  )
);

const allowedHosts = Array.from(
  new Set([
    ...list(process.env.IMAGE_ALLOWED_HOSTS, mangadexHosts),
    ...mangadexHosts,
  ])
);

export const env = {
  port: integer(process.env.PORT ?? process.env.APP_PORT, 3000),
  appUrl,

  jwtSecret: text(process.env.JWT_SECRET, "uts-cloud-dev-secret-change-me"),
  jwtExpiresIn: text(process.env.JWT_EXPIRES_IN, "7d"),

  db: {
    host: text(process.env.DATABASE_HOST, "127.0.0.1"),
    port: integer(process.env.DATABASE_PORT, 3306),
    user: text(process.env.DATABASE_USER, "uts"),
    password: process.env.DATABASE_PASSWORD ?? "uts",
    name: text(process.env.DATABASE_NAME, "uts_komiku"),
  },

  redis: {
    host: text(process.env.REDIS_HOST, "127.0.0.1"),
    port: integer(process.env.REDIS_PORT, 6379),
    password: text(process.env.REDIS_PASSWORD, ""),
    db: integer(process.env.REDIS_DB, 0),
  },

  cacheTtlSeconds: Math.max(1, integer(process.env.CACHE_TTL_SECONDS, 3600)),
  scrapeThrottleMs: Math.max(0, integer(process.env.SCRAPE_THROTTLE_MS, 800)),
  scrapeLockTtlSeconds: Math.max(1, integer(process.env.SCRAPE_LOCK_TTL_SECONDS, 20)),

  mangadexApiUrl,
  mangadexWebUrl,
  mangadexUploadsUrl,
  mangadexLanguages: list(process.env.MANGADEX_LANGUAGES, ["id", "en"]),
  mangadexUserAgent: text(
    process.env.MANGADEX_USER_AGENT,
    `UTS-Cloud-Backend/1.0 (+${appUrl})`
  ),
  mangadexMinIntervalMs: Math.max(
    0,
    integer(process.env.MANGADEX_MIN_INTERVAL_MS, 250)
  ),
  mangadexTimeoutMs: Math.max(1000, integer(process.env.MANGADEX_TIMEOUT_MS, 15000)),
  mangadexMaxChapters: Math.max(1, integer(process.env.MANGADEX_MAX_CHAPTERS, 1000)),

  imageAllowedHosts: allowedHosts,
} as const;
