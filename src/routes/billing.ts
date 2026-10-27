import { Elysia, t } from "elysia";
import { one, rows } from "../db";
import { RATES_PUBLIC } from "../config/rates";
import { ApiError } from "../lib/errors";
import { toMoney } from "../lib/money";
import { BillingResponse, ErrorSchema, RatesResponse } from "../schemas";
import { protectedApp } from "../plugins/auth";

const TYPES = ["topup", "read", "unlock"] as const;

export const billingRoutes = protectedApp("billing-routes")
  .get(
    "/billing",
    async ({ auth }) => {
      const typeRows = await rows(
        "SELECT type, COUNT(*) AS count, COALESCE(SUM(ABS(amount)), 0) AS subtotal FROM transactions WHERE reader_id = ? GROUP BY type",
        [auth!.id]
      );

      const found = new Map<string, { count: number; subtotal: number }>();
      for (const row of typeRows) {
        found.set(String(row.type), {
          count: Number(row.count) || 0,
          subtotal: toMoney(row.subtotal),
        });
      }

      const byType = TYPES.map((type) => ({
        type,
        count: found.get(type)?.count ?? 0,
        subtotal: found.get(type)?.subtotal ?? 0,
      }));

      const totalTopup = byType
        .filter((item) => item.type === "topup")
        .reduce((sum, item) => sum + item.subtotal, 0);
      const totalSpent = byType
        .filter((item) => item.type !== "topup")
        .reduce((sum, item) => sum + item.subtotal, 0);

      const reader = await one("SELECT balance FROM readers WHERE id = ? LIMIT 1", [
        auth!.id,
      ]);
      if (!reader) throw new ApiError(401, "reader tidak ditemukan");

      return {
        by_type: byType,
        total_spent: totalSpent,
        total_topup: totalTopup,
        balance: toMoney(reader.balance),
      };
    },
    {
      query: t.Object({}),
      response: {
        200: BillingResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Billing"],
        summary: "Ringkasan tagihan dan pengeluaran",
        description:
          "Menampilkan jumlah dan subtotal per jenis transaksi, total pengeluaran (read + unlock), total topup, dan saldo akhir.",
        security: [{ bearerAuth: [] }],
      },
    }
  );

export const ratesRoutes = new Elysia({ name: "rates-routes" }).get(
    "/billing/rates",
    () => ({ ...RATES_PUBLIC }),
    {
      query: t.Object({}),
      response: {
        200: RatesResponse,
        400: ErrorSchema,
      },
      detail: {
        tags: ["Billing"],
        summary: "Tarif layanan (publik)",
        description:
          "Tarif baca chapter dari scrape (Rp500), dari cache (Rp200), unlock judul (Rp1.000), dan estimasi bandwidth per halaman (0,4 MB).",
      },
    }
  );
