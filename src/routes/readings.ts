import { Elysia, t } from "elysia";
import { rows, withTransaction } from "../db";
import { RATES } from "../config/rates";
import { getChapter } from "../adapters/komiku";
import { ApiError } from "../lib/errors";
import { bandwidthForPages, toDecimal, toMoney } from "../lib/money";
import { publicReading } from "../lib/rows";
import { proxyImageUrl } from "../lib/images";
import {
  ErrorSchema,
  ReadingBody,
  ReadingListResponse,
  ReadingResponse,
  UsageResponse,
} from "../schemas";
import { protectedApp } from "../plugins/auth";

const extractImages = (chapter: any): string[] => {
  const raw = Array.isArray(chapter?.raw_images) ? chapter.raw_images : [];
  return raw.filter((item: unknown): item is string => typeof item === "string" && item.length > 0);
};

export const readingRoutes = protectedApp("reading-routes")
  .post(
    "/readings",
    async ({ auth, body }) => {
      const result = await withTransaction(async (connection) => {
        const [readerRows] = (await connection.query(
          "SELECT id, balance FROM readers WHERE id = ? FOR UPDATE",
          [auth!.id]
        )) as any[];
        const reader = readerRows[0];
        if (!reader) throw new ApiError(401, "reader tidak ditemukan");

const [previousRows] = (await connection.query(
"SELECT id FROM readings WHERE reader_id = ? AND comic_slug = ? AND chapter_slug = ? LIMIT 1",
[auth!.id, body.comic_slug, body.chapter_slug]
)) as any[];

const isFree = Boolean(previousRows[0]);
        const chapter = await getChapter(body.chapter_slug);
        const rawImages = extractImages(chapter.data);

        if (rawImages.length === 0) {
          throw new ApiError(502, "gambar chapter tidak ditemukan di komiku.org");
        }

        const images = rawImages.map((image) => String(proxyImageUrl(image)));
        const source: "scrape" | "cache" | "free" = isFree
          ? "free"
          : chapter.source;
        const charge = isFree
          ? 0
          : chapter.source === "cache"
            ? RATES.readCache
            : RATES.readScrape;

        const balance = toMoney(reader.balance);
        if (balance < charge) {
          throw new ApiError(402, "saldo tidak cukup untuk membaca chapter ini");
        }

        const balanceAfter = balance - charge;
        const pages = images.length;
        const bandwidthMb = bandwidthForPages(pages);

        if (charge > 0) {
          await connection.execute("UPDATE readers SET balance = ? WHERE id = ?", [
            balanceAfter,
            auth!.id,
          ]);
        }

        const [readingInserted] = (await connection.execute(
          "INSERT INTO readings (reader_id, comic_slug, chapter_slug, source, pages, bandwidth_mb, charge) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [
            auth!.id,
            body.comic_slug,
            body.chapter_slug,
            source,
            pages,
            bandwidthMb,
            charge,
          ]
        )) as any[];

        await connection.execute(
          "INSERT INTO transactions (reader_id, type, amount, balance_after, reference) VALUES (?, 'read', ?, ?, ?)",
          [
            auth!.id,
            -charge,
            balanceAfter,
            `read:${body.comic_slug}/${body.chapter_slug}`,
          ]
        );

        const [readingRows] = (await connection.query(
          "SELECT * FROM readings WHERE id = ? LIMIT 1",
          [readingInserted.insertId]
        )) as any[];

        return {
          reading: publicReading(readingRows[0]),
          images,
          source,
          charge,
          balance: balanceAfter,
          pages,
          bandwidth_mb: bandwidthMb,
        };
      });

      return result;
    },
    {
      body: ReadingBody,
      response: {
        200: ReadingResponse,
        400: ErrorSchema,
        401: ErrorSchema,
        402: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["Metering"],
        summary: "Baca chapter (berbayar/metering)",
description:
"Mengambil gambar chapter lewat cache-aside. Biaya Rp500 jika data berasal dari scrape dan Rp200 jika dari cache. Chapter yang pernah dibaca gratis (source free, charge 0); pembelian akses judul tidak membebaskan chapter. Saldo dikunci dengan SELECT ... FOR UPDATE dan dipotong dalam transaksi DB yang sama dengan readings dan transactions.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .get(
    "/readings",
    async ({ auth }) => {
      const items = await rows(
        "SELECT * FROM readings WHERE reader_id = ? ORDER BY created_at DESC, id DESC",
        [auth!.id]
      );
      return { items: items.map(publicReading) };
    },
    {
      query: t.Object({}),
      response: {
        200: ReadingListResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Metering"],
        summary: "Riwayat pembacaan",
        description: "Menampilkan semua catatan pembacaan chapter oleh reader.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .get(
    "/usage",
    async ({ auth }) => {
      const sourceRows = await rows(
        "SELECT source, COUNT(*) AS chapters, COALESCE(SUM(pages), 0) AS pages, COALESCE(SUM(bandwidth_mb), 0) AS bandwidth_mb, COALESCE(SUM(charge), 0) AS charge FROM readings WHERE reader_id = ? GROUP BY source",
        [auth!.id]
      );

      const bySource = { scrape: 0, cache: 0, free: 0 };
      let totalChapters = 0;
      let totalPages = 0;
      let totalBandwidth = 0;
      let totalCharge = 0;

      for (const row of sourceRows) {
        const source = String(row.source);
        const chapters = Number(row.chapters) || 0;
        if (source === "scrape" || source === "cache" || source === "free") {
          bySource[source] = chapters;
        }
        totalChapters += chapters;
        totalPages += Number(row.pages) || 0;
        totalBandwidth += Number(row.bandwidth_mb) || 0;
        totalCharge += toMoney(row.charge);
      }

      const unlockRow = await rows(
        "SELECT COUNT(*) AS total FROM unlocks WHERE reader_id = ?",
        [auth!.id]
      );

      const comicRows = await rows(
        `SELECT comic_slug,
                COUNT(*) AS chapters,
                COALESCE(SUM(pages), 0) AS pages,
                COALESCE(SUM(bandwidth_mb), 0) AS bandwidth_mb,
                COALESCE(SUM(charge), 0) AS charge,
                SUM(CASE WHEN source = 'scrape' THEN 1 ELSE 0 END) AS scrape,
                SUM(CASE WHEN source = 'cache' THEN 1 ELSE 0 END) AS cache,
                SUM(CASE WHEN source = 'free' THEN 1 ELSE 0 END) AS free
         FROM readings
         WHERE reader_id = ?
         GROUP BY comic_slug
         ORDER BY chapters DESC, comic_slug ASC`,
        [auth!.id]
      );

      return {
        by_source: bySource,
        totals: {
          chapters: totalChapters,
          pages: totalPages,
          bandwidth_mb: Number(totalBandwidth.toFixed(2)),
          charge: totalCharge,
        },
        unlocks: Number(unlockRow[0]?.total) || 0,
        per_comic: comicRows.map((row) => ({
          comic_slug: String(row.comic_slug),
          chapters: Number(row.chapters) || 0,
          pages: Number(row.pages) || 0,
          bandwidth_mb: Number(Number(row.bandwidth_mb).toFixed(2)) || 0,
          charge: toMoney(row.charge),
          scrape: Number(row.scrape) || 0,
          cache: Number(row.cache) || 0,
          free: Number(row.free) || 0,
        })),
      };
    },
    {
      query: t.Object({}),
      response: {
        200: UsageResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Metering"],
        summary: "Ringkasan penggunaan",
        description:
          "Menghitung jumlah chapter per source (scrape/cache/free), total halaman, total MB, jumlah unlock, dan rincian per komik.",
        security: [{ bearerAuth: [] }],
      },
    }
  );
