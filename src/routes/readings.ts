import { Elysia, t } from "elysia";
import { exec, rows, withTransaction } from "../db";
import { RATES } from "../config/rates";
import { getChapter, getDetail, peekChapter } from "../adapters/mangadex";
import { ApiError } from "../lib/errors";
import { bandwidthForPages, toDecimal, toMoney } from "../lib/money";
import { publicReading } from "../lib/rows";
import { directImageUrl } from "../lib/images";
import {
  ErrorSchema,
  ReadingBody,
  ReadingListResponse,
  ReadingQuoteResponse,
  ReadingResponse,
  UsageResponse,
} from "../schemas";
import { protectedApp } from "../plugins/auth";

const extractImages = (chapter: any): string[] => {
  const raw = Array.isArray(chapter?.raw_images) ? chapter.raw_images : [];
  return raw.filter((item: unknown): item is string => typeof item === "string" && item.length > 0);
};

const chapterLabel = (chapter: any, fallback = "chapter sebelumnya"): string =>
  String(chapter?.chapter || chapter?.title || chapter?.slug || fallback);

const chapterNumber = (chapter: any): number | null => {
  const label = chapterLabel(chapter, "");
  const match = label.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
};

const orderedChapters = (chapters: any[]): any[] => {
  if (chapters.length === 0) return [];

  return chapters
    .map((chapter, index) => ({
      chapter,
      index,
      number: chapterNumber(chapter),
    }))
    .sort((a, b) => {
      if (a.number === null && b.number === null) return a.index - b.index;
      if (a.number === null) return -1;
      if (b.number === null) return 1;
      return (a.number as number) - (b.number as number) || a.index - b.index;
    })
    .map((item) => item.chapter);
};

export const readingRoutes = protectedApp("reading-routes")
.post(
  "/readings",
  async ({ auth, body }) => {
    const detail = await getDetail(body.comic_slug);
    const chapters = orderedChapters(
      Array.isArray(detail.data?.chapters) ? detail.data.chapters : []
    );
    const chapterIndex = chapters.findIndex(
      (item) => String(item?.slug || "") === body.chapter_slug
    );

    if (chapterIndex < 0) {
      throw new ApiError(404, "chapter tidak ditemukan pada judul ini");
    }

const targetChapter = chapters[chapterIndex];
const targetSlug = String(targetChapter.slug || body.chapter_slug);

if (targetChapter.external_url) {
throw new ApiError(409, "chapter ini hanya tersedia di sumber resmi MangaDex");
}

const [existingRows, unlockRows] = await Promise.all([
      rows(
        "SELECT chapter_slug FROM readings WHERE reader_id = ? AND comic_slug = ?",
        [auth!.id, body.comic_slug]
      ),
      rows(
        "SELECT id FROM unlocks WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
        [auth!.id, body.comic_slug]
      ),
    ]);
    const readSlugs = new Set(
      existingRows.map((item) => String(item.chapter_slug))
    );
    const unlocked = Boolean(unlockRows[0]);
    const targetRead = readSlugs.has(targetSlug);

    if (!targetRead && !unlocked) {
      throw new ApiError(
        403,
        "beli akses judul ini terlebih dahulu sebelum membeli chapter"
      );
    }

    const bulk = Boolean(body.bulk);
    let picks: any[];

if (targetRead) {
picks = [targetChapter];
} else if (bulk) {
picks = chapters
.slice(0, chapterIndex + 1)
.filter((item) => !item?.external_url)
.filter((item) => !readSlugs.has(String(item.slug || "")));
} else {
const priorChapter = chapters
.slice(0, chapterIndex)
.reverse()
.find((item) => !item?.external_url);
if (priorChapter && !readSlugs.has(String(priorChapter.slug || ""))) {
throw new ApiError(
409,
`beli chapter sebelumnya dulu: ${chapterLabel(priorChapter)}`
);
}
picks = [targetChapter];
}

picks = picks.filter((item) => !item?.external_url);

    const fetched: {
      slug: string;
      title: string;
      source: "cache" | "scrape";
      images: string[];
      pages: number;
      bandwidth_mb: number;
      price: number;
    }[] = [];

    for (const entry of picks) {
      const slug = String(entry?.slug || "");
      if (!slug) continue;

      if (slug !== targetSlug) {
        const cached = await peekChapter(slug);
        const source: "cache" | "scrape" = cached ? "cache" : "scrape";
        fetched.push({
          slug,
          title: chapterLabel(entry, slug),
          source,
          images: [],
          pages: 0,
          bandwidth_mb: 0,
          price: source === "cache" ? RATES.readCache : RATES.readScrape,
        });
        continue;
      }

      const chapter = await getChapter(slug);
      const rawImages = extractImages(chapter.data);

      if (rawImages.length === 0) {
        throw new ApiError(
          502,
          `gambar chapter ${chapterLabel(entry, slug)} tidak ditemukan di MangaDex`
        );
      }

      const pages = rawImages.length;
      fetched.push({
        slug,
        title: chapterLabel(entry, slug),
        source: chapter.source,
        images: rawImages.map((image) => String(directImageUrl(image))),
        pages,
        bandwidth_mb: bandwidthForPages(pages),
        price: chapter.source === "cache" ? RATES.readCache : RATES.readScrape,
      });
    }

    const result = await withTransaction(async (connection) => {
      const [readerRows] = (await connection.query(
        "SELECT id, balance FROM readers WHERE id = ? FOR UPDATE",
        [auth!.id]
      )) as any[];
      const reader = readerRows[0];
      if (!reader) throw new ApiError(401, "reader tidak ditemukan");

      const [currentRows] = (await connection.query(
        "SELECT chapter_slug FROM readings WHERE reader_id = ? AND comic_slug = ?",
        [auth!.id, body.comic_slug]
      )) as any[];
      const currentRead = new Set(
        currentRows.map((item: any) => String(item.chapter_slug))
      );
      const targetReadNow = currentRead.has(targetSlug);

      const candidates = targetReadNow
        ? fetched.filter((item) => item.slug === targetSlug)
        : fetched.filter(
            (item) => item.slug === targetSlug || !currentRead.has(item.slug)
          );

      const items = candidates.map((item) => {
        const free = item.slug === targetSlug && targetReadNow;
        return {
          ...item,
          source: free ? ("free" as const) : item.source,
          charge: free ? 0 : item.price,
        };
      });

      if (items.length === 0) {
        throw new ApiError(409, "chapter sudah dibaca");
      }

      const totalCharge = items.reduce((total, item) => total + item.charge, 0);

      if (totalCharge > 0) {
        const [unlockRowsNow] = (await connection.query(
          "SELECT id FROM unlocks WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
          [auth!.id, body.comic_slug]
        )) as any[];

        if (!unlockRowsNow[0]) {
          throw new ApiError(
            403,
            "beli akses judul ini terlebih dahulu sebelum membeli chapter"
          );
        }
      }

      const balance = toMoney(reader.balance);
      if (balance < totalCharge) {
        throw new ApiError(
          402,
          items.length > 1
            ? "saldo tidak cukup untuk membeli semua chapter ini"
            : "saldo tidak cukup untuk membaca chapter ini"
        );
      }

      const balanceAfter = balance - totalCharge;

      if (totalCharge > 0) {
        await connection.execute("UPDATE readers SET balance = ? WHERE id = ?", [
          balanceAfter,
          auth!.id,
        ]);
      }

      let targetReadingId = 0;
      const purchased: {
        slug: string;
        title: string;
        source: "cache" | "scrape" | "free";
        price: number;
      }[] = [];

      for (const item of items) {
        const [inserted] = (await connection.execute(
          "INSERT INTO readings (reader_id, comic_slug, chapter_slug, source, pages, bandwidth_mb, charge) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [
            auth!.id,
            body.comic_slug,
            item.slug,
            item.source,
            item.pages,
            item.bandwidth_mb,
            item.charge,
          ]
        )) as any[];

        if (item.slug === targetSlug) {
          targetReadingId = Number(inserted.insertId);
        }

        purchased.push({
          slug: item.slug,
          title: item.title,
          source: item.source,
          price: item.charge,
        });
      }

      if (totalCharge > 0) {
        await connection.execute(
          "INSERT INTO transactions (reader_id, type, amount, balance_after, reference) VALUES (?, 'read', ?, ?, ?)",
          [
            auth!.id,
            -totalCharge,
            balanceAfter,
            `read:${body.comic_slug}/${targetSlug}`,
          ]
        );
      }

      const [readingRows] = (await connection.query(
        "SELECT * FROM readings WHERE id = ? LIMIT 1",
        [targetReadingId]
      )) as any[];

      const target = items.find((item) => item.slug === targetSlug) ?? items[0];

      return {
        reading: publicReading(readingRows[0]),
        images: target.images,
        source: target.source,
        charge: totalCharge,
        balance: balanceAfter,
        pages: target.pages,
        bandwidth_mb: target.bandwidth_mb,
        purchased,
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
      403: ErrorSchema,
      404: ErrorSchema,
      409: ErrorSchema,
      502: ErrorSchema,
    },
    detail: {
      tags: ["Metering"],
      summary: "Baca chapter (berbayar/metering)",
      description:
        "Mengambil gambar chapter lewat cache-aside. Biaya Rp500 jika data berasal dari scrape dan Rp200 jika dari cache. Chapter yang pernah dibaca gratis (source free, charge 0). Chapter baru hanya bisa dibeli setelah akses judul dibuka. Dengan bulk=true, semua chapter yang belum dibeli sampai chapter target ikut dibeli berurutan dan total harga memakai tarif cache untuk chapter yang sudah tersedia di cache. Saldo dikunci dengan SELECT ... FOR UPDATE dan dipotong dalam transaksi DB yang sama dengan readings dan transactions.",
      security: [{ bearerAuth: [] }],
    },
  }
)
.get(
  "/readings/quote",
  async ({ auth, query }) => {
    const detail = await getDetail(query.comic_slug);
    const chapters = orderedChapters(
      Array.isArray(detail.data?.chapters) ? detail.data.chapters : []
    );
    const chapterIndex = chapters.findIndex(
      (item) => String(item?.slug || "") === query.chapter_slug
    );

    if (chapterIndex < 0) {
      throw new ApiError(404, "chapter tidak ditemukan pada judul ini");
    }

    const target = chapters[chapterIndex];
    const targetSlug = String(target.slug || query.chapter_slug);
    const [readingRows, unlockRows, readerRows] = await Promise.all([
      rows(
        "SELECT chapter_slug FROM readings WHERE reader_id = ? AND comic_slug = ?",
        [auth!.id, query.comic_slug]
      ),
      rows(
        "SELECT id FROM unlocks WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
        [auth!.id, query.comic_slug]
      ),
      rows("SELECT balance FROM readers WHERE id = ? LIMIT 1", [auth!.id]),
    ]);
    const readSlugs = new Set(
      readingRows.map((item) => String(item.chapter_slug))
    );
    const targetRead = readSlugs.has(targetSlug);

const missing = targetRead
? []
: chapters
.slice(0, chapterIndex + 1)
.filter((item) => !item?.external_url)
.filter((item) => !readSlugs.has(String(item.slug || "")));

    const items: {
      slug: string;
      title: string;
      source: "cache" | "scrape";
      price: number;
    }[] = [];

    for (const entry of missing) {
      const slug = String(entry?.slug || "");
      if (!slug) continue;

      const cached = await peekChapter(slug);
      const source: "cache" | "scrape" = cached ? "cache" : "scrape";
      items.push({
        slug,
        title: chapterLabel(entry, slug),
        source,
        price: source === "cache" ? RATES.readCache : RATES.readScrape,
      });
    }

    return {
      target: targetSlug,
      target_read: targetRead,
      unlocked: Boolean(unlockRows[0]),
      chapters: items,
      total: items.reduce((total, item) => total + item.price, 0),
      balance: toMoney(readerRows[0]?.balance),
    };
  },
  {
    query: t.Object({
      comic_slug: t.String({ minLength: 1, maxLength: 255 }),
      chapter_slug: t.String({ minLength: 1, maxLength: 255 }),
    }),
    response: {
      200: ReadingQuoteResponse,
      400: ErrorSchema,
      401: ErrorSchema,
      404: ErrorSchema,
      502: ErrorSchema,
    },
    detail: {
      tags: ["Metering"],
      summary: "Perkiraan biaya pembelian chapter berurutan",
      description:
        "Mengembalikan daftar chapter yang belum dibeli sampai chapter target beserta harga perkiraan. Chapter yang sudah ada di cache memakai tarif cache; sisanya memakai tarif scrape.",
      security: [{ bearerAuth: [] }],
    },
  }
)
.get(
  "/readings/content",
  async ({ auth, query }) => {
    const [readingRows, readerRows] = await Promise.all([
      rows(
        "SELECT * FROM readings WHERE reader_id = ? AND comic_slug = ? AND chapter_slug = ? ORDER BY id DESC LIMIT 1",
        [auth!.id, query.comic_slug, query.chapter_slug]
      ),
      rows("SELECT balance FROM readers WHERE id = ? LIMIT 1", [auth!.id]),
    ]);

    const reading = readingRows[0];
    if (!reading) {
      throw new ApiError(403, "chapter ini belum dibeli");
    }

    const chapter = await getChapter(query.chapter_slug);
    const rawImages = extractImages(chapter.data);

    if (rawImages.length === 0) {
      throw new ApiError(502, "gambar chapter tidak ditemukan di MangaDex");
    }

    const images = rawImages.map((image) => String(directImageUrl(image)));
    const pages = images.length;
    const bandwidthMb = bandwidthForPages(pages);

    if (Number(reading.pages) === 0) {
      await exec(
        "UPDATE readings SET pages = ?, bandwidth_mb = ? WHERE id = ?",
        [pages, bandwidthMb, reading.id]
      );
      reading.pages = pages;
      reading.bandwidth_mb = bandwidthMb;
    }

    return {
      reading: publicReading(reading),
      images,
      source: "free" as const,
      charge: 0,
      balance: toMoney(readerRows[0]?.balance),
      pages,
      bandwidth_mb: bandwidthMb,
    };
  },
  {
    query: t.Object({
      comic_slug: t.String({ minLength: 1, maxLength: 255 }),
      chapter_slug: t.String({ minLength: 1, maxLength: 255 }),
    }),
    response: {
      200: ReadingResponse,
      400: ErrorSchema,
      401: ErrorSchema,
      403: ErrorSchema,
      502: ErrorSchema,
    },
    detail: {
      tags: ["Metering"],
      summary: "Ambil isi chapter yang sudah dibeli",
      description:
        "Mengembalikan gambar chapter tanpa memotong saldo dan tanpa menambah riwayat pembacaan. Hanya tersedia untuk chapter yang sudah pernah dibeli.",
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
