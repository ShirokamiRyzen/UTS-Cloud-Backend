import { Elysia, t } from "elysia";
import { one, rows, withTransaction } from "../db";
import { ApiError } from "../lib/errors";
import { toMoney } from "../lib/money";
import { publicTransaction } from "../lib/rows";
import {
  BalanceResponse,
  ErrorSchema,
  TopupBody,
  TopupResponse,
  TransactionListResponse,
} from "../schemas";
import { protectedApp } from "../plugins/auth";

export const balanceRoutes = protectedApp("balance-routes")
  .get(
    "/balance",
    async ({ auth }) => {
      const reader = await one("SELECT balance FROM readers WHERE id = ? LIMIT 1", [
        auth!.id,
      ]);
      if (!reader) throw new ApiError(401, "reader tidak ditemukan");
      return { balance: toMoney(reader.balance) };
    },
    {
      query: t.Object({}),
      response: {
        200: BalanceResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Balance"],
        summary: "Saldo reader",
        description: "Menampilkan saldo rupiah reader yang sedang login.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .post(
    "/balance/topup",
    async ({ auth, body }) => {
      const result = await withTransaction(async (connection) => {
        const [readerRows] = (await connection.query(
          "SELECT id, balance FROM readers WHERE id = ? FOR UPDATE",
          [auth!.id]
        )) as any[];
        const reader = readerRows[0];
        if (!reader) throw new ApiError(401, "reader tidak ditemukan");

        const balance = toMoney(reader.balance) + body.amount;
        await connection.execute("UPDATE readers SET balance = ? WHERE id = ?", [
          balance,
          auth!.id,
        ]);

        const [inserted] = (await connection.execute(
          "INSERT INTO transactions (reader_id, type, amount, balance_after, reference) VALUES (?, 'topup', ?, ?, ?)",
          [auth!.id, body.amount, balance, "topup:simulasi"]
        )) as any[];

        const [transactionRows] = (await connection.query(
          "SELECT * FROM transactions WHERE id = ? LIMIT 1",
          [inserted.insertId]
        )) as any[];

        return {
          balance,
          transaction: publicTransaction(transactionRows[0]),
        };
      });

      return result;
    },
    {
      body: TopupBody,
      response: {
        200: TopupResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Balance"],
        summary: "Topup saldo (simulasi)",
        description:
          "Menambah saldo langsung tanpa payment gateway. Nominal Rp1.000 sampai Rp1.000.000 dan dicatat pada tabel transactions.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .get(
    "/transactions",
    async ({ auth }) => {
      const items = await rows(
        "SELECT * FROM transactions WHERE reader_id = ? ORDER BY created_at DESC, id DESC",
        [auth!.id]
      );
      return { items: items.map(publicTransaction) };
    },
    {
      query: t.Object({}),
      response: {
        200: TransactionListResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Billing"],
        summary: "Buku besar transaksi reader",
        description:
          "Menampilkan seluruh transaksi topup, read, dan unlock milik reader beserta saldo setelah transaksi.",
        security: [{ bearerAuth: [] }],
      },
    }
  );
