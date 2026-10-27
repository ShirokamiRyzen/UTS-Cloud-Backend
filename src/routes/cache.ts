import { Elysia, t } from "elysia";
import { getCacheStats } from "../cache/komiku-cache";
import { CacheStatsResponse, ErrorSchema } from "../schemas";
import { protectedApp } from "../plugins/auth";

export const cacheRoutes = protectedApp("cache-routes")
.get(
"/cache/stats",
async () => getCacheStats(),
{
query: t.Object({}),
response: {
200: CacheStatsResponse,
400: ErrorSchema,
401: ErrorSchema,
},
detail: {
tags: ["Cache"],
summary: "Statistik cache komik",
description:
"Menampilkan hit, miss, hit ratio, jumlah key komik di Redis, TTL cache, dan status koneksi Redis.",
security: [{ bearerAuth: [] }],
},
}
);
