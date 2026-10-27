import { Elysia, t } from "elysia";
import { rows, withTransaction } from "../db";
import { RATES } from "../config/rates";
import { ApiError } from "../lib/errors";
import { toMoney } from "../lib/money";
import { publicTransaction, publicUnlock } from "../lib/rows";
import {
  ErrorSchema,
  UnlockBody,
  UnlockListResponse,
  UnlockResponse,
} from "../schemas";
import { protectedApp } from "../plugins/auth";
import { resolveComicSeed } from "./helpers";

export const unlockRoutes = protectedApp("unlock-routes")
  .post(
    "/unlocks",
    async ({ auth, body, set }) => {
      const slug = body.comic_slug.trim();
      const seed = await resolveComicSeed(slug, body.comic_title);
      const price = RATES.unlockComic;

      const result = await withTransaction(async (connection) => {
        const [readerRows] = (await connection.query(
          "SELECT id, balance FROM readers WHERE id = ? FOR UPDATE",
          [auth!.id]
        )) as any[];
        const reader = readerRows[0];
        if (!reader) throw new ApiError(401, "reader tidak ditemukan");

        const [existingRows] = (await connection.query(
          "SELECT id FROM unlocks WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
          [auth!.id, slug]
        )) as any[];
if (existingRows[0]) {
throw new ApiError(409, "judul ini sudah dibuka");
}

const balance = toMoney(reader.balance);
if (balance < price) {
throw new ApiError(402, "saldo tidak cukup untuk membuka judul ini");
}

        const balanceAfter = balance - price;
        await connection.execute("UPDATE readers SET balance = ? WHERE id = ?", [
          balanceAfter,
          auth!.id,
        ]);

        let insertedId: number;
        try {
          const [inserted] = (await connection.execute(
            "INSERT INTO unlocks (reader_id, comic_slug, comic_title, price) VALUES (?, ?, ?, ?)",
            [auth!.id, slug, seed.title, price]
          )) as any[];
          insertedId = Number(inserted.insertId);
} catch (error: any) {
if (error?.code === "ER_DUP_ENTRY") {
throw new ApiError(409, "judul ini sudah dibuka");
}
throw error;
}

        const [transactionInserted] = (await connection.execute(
          "INSERT INTO transactions (reader_id, type, amount, balance_after, reference) VALUES (?, 'unlock', ?, ?, ?)",
          [auth!.id, -price, balanceAfter, `unlock:${slug}`]
        )) as any[];

        const [unlockRows] = (await connection.query(
          "SELECT * FROM unlocks WHERE id = ? LIMIT 1",
          [insertedId]
        )) as any[];
        const [transactionRows] = (await connection.query(
          "SELECT * FROM transactions WHERE id = ? LIMIT 1",
          [transactionInserted.insertId]
        )) as any[];

        return {
          unlock: publicUnlock(unlockRows[0]),
          charge: price,
          balance: balanceAfter,
          transaction: publicTransaction(transactionRows[0]),
        };
      });

      set.status = 201;
      return result;
    },
    {
      body: UnlockBody,
      response: {
        201: UnlockResponse,
        400: ErrorSchema,
        401: ErrorSchema,
        402: ErrorSchema,
        409: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["Balance"],
summary: "Buka akses satu judul",
description:
"Membayar Rp1.000 sekali untuk membuka akses judul. Chapter tetap dibeli terpisah dengan tarif baca. Gagal 402 jika saldo kurang, 409 jika sudah pernah dibuka.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .get(
    "/unlocks",
    async ({ auth }) => {
      const items = await rows(
        "SELECT * FROM unlocks WHERE reader_id = ? ORDER BY created_at DESC, id DESC",
        [auth!.id]
      );
      return { items: items.map(publicUnlock) };
    },
    {
      query: t.Object({}),
      response: {
        200: UnlockListResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Balance"],
summary: "Daftar judul yang sudah dibuka",
description: "Menampilkan semua judul yang sudah dibuka oleh reader.",
        security: [{ bearerAuth: [] }],
      },
    }
  );
