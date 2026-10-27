import { toMoney, toNumber } from "./money";

export const publicReader = (row: Record<string, any>) => ({
  id: Number(row.id),
  username: String(row.username),
  display_name: row.display_name === null || row.display_name === undefined ? null : String(row.display_name),
  balance: toMoney(row.balance),
  created_at: String(row.created_at),
});

export const publicLibrary = (row: Record<string, any>) => ({
  id: Number(row.id),
  reader_id: Number(row.reader_id),
  comic_slug: String(row.comic_slug),
  comic_title: String(row.comic_title),
  cover_url: row.cover_url === null || row.cover_url === undefined ? null : String(row.cover_url),
  note: row.note === null || row.note === undefined ? null : String(row.note),
  status: String(row.status),
  created_at: String(row.created_at),
});

export const publicUnlock = (row: Record<string, any>) => ({
  id: Number(row.id),
  reader_id: Number(row.reader_id),
  comic_slug: String(row.comic_slug),
  comic_title: String(row.comic_title),
  price: toMoney(row.price),
  created_at: String(row.created_at),
});

export const publicReading = (row: Record<string, any>) => ({
  id: Number(row.id),
  reader_id: Number(row.reader_id),
  comic_slug: String(row.comic_slug),
  chapter_slug: String(row.chapter_slug),
  source: String(row.source) as "scrape" | "cache" | "free",
  pages: toNumber(row.pages),
  bandwidth_mb: toNumber(row.bandwidth_mb),
  charge: toMoney(row.charge),
  created_at: String(row.created_at),
});

export const publicTransaction = (row: Record<string, any>) => ({
  id: Number(row.id),
  reader_id: Number(row.reader_id),
  type: String(row.type) as "topup" | "read" | "unlock",
  amount: toMoney(row.amount),
  balance_after: toMoney(row.balance_after),
  reference: row.reference === null || row.reference === undefined ? null : String(row.reference),
  created_at: String(row.created_at),
});
