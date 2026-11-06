import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { env } from "./config/env";
import { closeCache, connectRedis } from "./cache/komiku-cache";
import { closeDb, initDb } from "./db";
import { ApiError } from "./lib/errors";
import { authMeRoutes, authRoutes } from "./routes/auth";
import { balanceRoutes } from "./routes/balance";
import { billingRoutes, ratesRoutes } from "./routes/billing";
import { cacheRoutes } from "./routes/cache";
import { mangaRoutes } from "./routes/manga";
import { libraryRoutes } from "./routes/library";
import { readingRoutes } from "./routes/readings";
import { unlockRoutes } from "./routes/unlocks";

process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[uncaughtException]", error);
});

await initDb().catch((error) => {
  console.error("[db] gagal inisialisasi database:", error);
  process.exit(1);
});

await connectRedis();

const app = new Elysia()
  .use(cors())
  .use(
    openapi({
      path: "/openapi",
      documentation: {
        openapi: "3.1.0",
        info: {
title: "UTS Cloud Computing - Komik Prabayar API",
version: "1.0.0",
description:
"REST API layanan baca komik prabayar (saldo rupiah) untuk menunjukkan utility computing: metering chapter, tarif scrape/cache, unlock judul, dan cache-aside Redis. Data komik diambil dari MangaDex API melalui adapter tipis. Semua endpoint selain /manga/*, /auth/register, /auth/login, dan /billing/rates memerlukan JWT.",
        },
        servers: [{ url: env.appUrl, description: "Base URL" }],
        tags: [
          { name: "Auth", description: "Registrasi, login, dan profil reader" },
          { name: "MangaDex", description: "Data publik MangaDex" },
          { name: "Library", description: "Rak komik milik reader" },
          { name: "Balance", description: "Saldo, topup, dan unlock judul" },
          { name: "Metering", description: "Pembacaan chapter dan usage" },
          { name: "Billing", description: "Tagihan, transaksi, dan tarif" },
          { name: "Cache", description: "Statistik dan pembersihan cache" },
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
              description:
                "Tempel token dari POST /auth/login. Di Scalar isi panel Authentication dengan token saja, atau header Authorization dengan format: Bearer <token>.",
            },
          },
        },
      },
    })
  )
  .onError(({ code, error, set }) => {
    if (error instanceof ApiError) {
      set.status = error.status;
      return { error: error.message };
    }

    if (code === "VALIDATION") {
      const detail = (error as any)?.all?.[0]?.message;
      set.status = 400;
      return { error: typeof detail === "string" ? detail : "validasi gagal" };
    }

    if (code === "NOT_FOUND") {
      set.status = 404;
      return { error: "endpoint tidak ditemukan" };
    }

    if (code === "PARSE") {
      set.status = 400;
      return { error: "body JSON tidak valid" };
    }

    console.error("[error]", error);
    set.status = 500;
    return { error: "terjadi kesalahan pada server" };
  })
  .get(
    "/",
    () => ({
      name: "UTS Cloud Computing - Komik Prabayar API",
      docs: "/openapi",
      health: "ok",
      comic_source: "MangaDex",
    }),
    {
      query: t.Object({}),
      detail: {
        tags: [],
        summary: "Health check",
        description: "Informasi singkat API dan tautan dokumentasi OpenAPI.",
      },
    }
  )
  .use(mangaRoutes)
  .use(authRoutes)
  .use(authMeRoutes)
  .use(libraryRoutes)
  .use(balanceRoutes)
  .use(unlockRoutes)
  .use(readingRoutes)
  .use(billingRoutes)
  .use(ratesRoutes)
  .use(cacheRoutes)
  .listen(env.port);

console.log(`Komik prabayar API berjalan di ${env.appUrl}`);
console.log(`Dokumentasi OpenAPI: ${env.appUrl}/openapi`);

const shutdown = async (signal: string): Promise<void> => {
  console.log(`\n[server] menerima ${signal}, menutup koneksi...`);
  try {
    await closeCache();
    await closeDb();
  } finally {
    process.exit(0);
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

export type App = typeof app;
