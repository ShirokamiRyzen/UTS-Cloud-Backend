const text = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
};

const integer = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
};

const domain = text(process.env.KOMIKU, "komiku.org")
  .replace(/^https?:\/\//i, "")
  .replace(/\/.*$/, "")
  .toLowerCase();

const allowedHosts = text(
  process.env.IMAGE_ALLOWED_HOSTS,
  [
    domain,
    `www.${domain}`,
    `img.${domain}`,
    `cdn.${domain}`,
    `api.${domain}`,
    "komiku.to",
    "thumbnail.komiku.to",
  ].join(",")
)
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

export const env = {
  port: integer(process.env.PORT ?? process.env.APP_PORT, 3000),
  appUrl: text(process.env.APP_URL, "http://localhost:3000").replace(/\/$/, ""),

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

  komikuDomain: domain,
  imageAllowedHosts: allowedHosts,
} as const;
