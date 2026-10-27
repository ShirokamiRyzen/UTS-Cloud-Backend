export const RATES = {
  readScrape: 500,
  readCache: 200,
  unlockComic: 1000,
} as const;

export const BANDWIDTH_MB_PER_PAGE = 0.4;

export const RATES_PUBLIC = {
  currency: "IDR",
  read_from_scrape: RATES.readScrape,
  read_from_cache: RATES.readCache,
  unlock_comic: RATES.unlockComic,
  bandwidth_mb_per_page: BANDWIDTH_MB_PER_PAGE,
} as const;
