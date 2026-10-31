import { Elysia, t } from "elysia";
import {
  getDetail,
  getGenre,
  getGenres,
  getLatest,
  getPopular,
  getRecommended,
  getSearch,
} from "../adapters/mangadex";
import { env } from "../config/env";
import { ApiError } from "../lib/errors";
import { assertAllowedImageUrl, proxyImages } from "../lib/images";
import {
  ErrorSchema,
  GenreParams,
  KomikuDetailResponse,
  KomikuGenreQuery,
  KomikuGenresResponse,
  KomikuImageQuery,
  KomikuListQuery,
  KomikuListResponse,
  KomikuPopularQuery,
  KomikuRecommendedQuery,
  KomikuSearchQuery,
  KomikuSearchResponse,
  SlugParams,
} from "../schemas";
import { limitOf, pageOf } from "./helpers";

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const IMAGE_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
};

async function fetchAllowedImage(start: URL): Promise<Response> {
  let current = start;

  for (let attempt = 0; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response: Response;

    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          ...IMAGE_HEADERS,
          Referer: `${env.mangadexWebUrl}/`,
        },
      });
    } catch (error) {
      throw new ApiError(502, "gagal mengambil gambar dari MangaDex");
    } finally {
      clearTimeout(timeout);
    }

    if (REDIRECT_CODES.has(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new ApiError(502, "redirect gambar tidak valid");
      current = assertAllowedImageUrl(new URL(location, current).toString());
      continue;
    }

    return response;
  }

  throw new ApiError(502, "terlalu banyak redirect gambar");
}

export const komikuRoutes = new Elysia({ name: "mangadex-routes", prefix: "/komiku" })
  .get(
    "/latest",
    async ({ query }) => {
      const { data, source } = await getLatest(pageOf(query.page), limitOf(query.limit));
      return { ...proxyImages(data), source };
    },
    {
      query: KomikuListQuery,
      response: {
        200: KomikuListResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Komik terbaru",
        description:
          "Mengambil daftar komik terbaru dari MangaDex. Hasil disimpan di Redis (cache-aside) selama CACHE_TTL_SECONDS. Semua URL gambar diubah ke /komiku/image?url=.",
      },
    }
  )
  .get(
    "/popular",
    async ({ query }) => {
      const { data, source } = await getPopular(
        pageOf(query.page),
        limitOf(query.limit),
        query.periode ?? "harian"
      );
      return { ...proxyImages(data), source };
    },
    {
      query: KomikuPopularQuery,
      response: {
        200: KomikuListResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Komik populer",
        description:
          "Mengambil komik populer MangaDex berdasarkan jumlah follower melalui cache Redis. Parameter periode dipertahankan untuk kompatibilitas.",
      },
    }
  )
  .get(
    "/recommended",
    async ({ query }) => {
      const { data, source } = await getRecommended(limitOf(query.limit, 10));
      return { ...proxyImages(data), source };
    },
    {
      query: KomikuRecommendedQuery,
      response: {
        200: KomikuListResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Rekomendasi komik",
        description: "Rekomendasi berbasis daftar komik populer MangaDex, disimpan di cache Redis.",
      },
    }
  )
  .get(
    "/search",
    async ({ query }) => {
      const { data, source } = await getSearch(
        query.q,
        pageOf(query.page),
        limitOf(query.limit)
      );
      return { ...proxyImages(data), source };
    },
    {
      query: KomikuSearchQuery,
      response: {
        200: KomikuSearchResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Cari komik",
        description: "Mencari komik MangaDex berdasarkan kata kunci. Key cache memuat query, page, dan limit.",
      },
    }
  )
  .get(
    "/genres",
    async () => {
      const { data, source } = await getGenres();
      return { ...data, source };
    },
    {
      query: t.Object({}),
      response: {
        200: KomikuGenresResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Daftar genre",
        description: "Daftar genre yang tersedia di MangaDex.",
      },
    }
  )
  .get(
    "/genres/:genre",
    async ({ params, query }) => {
      const { data, source } = await getGenre(
        params.genre,
        pageOf(query.page),
        limitOf(query.limit)
      );
      return { ...proxyImages(data), source };
    },
    {
      params: GenreParams,
      query: KomikuGenreQuery,
      response: {
        200: KomikuListResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Komik berdasarkan genre",
        description: "Mengambil komik dari genre tertentu melalui cache Redis.",
      },
    }
  )
  .get(
    "/comics/:slug",
    async ({ params }) => {
      const { data, source } = await getDetail(params.slug);
      return { ...proxyImages(data), source };
    },
    {
      params: SlugParams,
      response: {
        200: KomikuDetailResponse,
        400: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Detail komik dan daftar chapter",
        description:
          "Detail komik beserta daftar chapter. Cover/thumbnail diubah ke proxy /komiku/image. Gambar chapter tidak diekspos di endpoint publik.",
      },
    }
  )
  .get(
    "/image",
    async ({ query }) => {
      const target = assertAllowedImageUrl(query.url);
      const upstream = await fetchAllowedImage(target);

      if (!upstream.ok) {
        throw new ApiError(502, `gagal mengambil gambar (HTTP ${upstream.status})`);
      }

      const contentType = upstream.headers.get("content-type");
      if (
        contentType &&
        !contentType.toLowerCase().startsWith("image/") &&
        !contentType.toLowerCase().includes("application/octet-stream")
      ) {
        throw new ApiError(502, "respons upstream bukan gambar");
      }

      if (!upstream.body) {
        throw new ApiError(502, "gambar kosong dari upstream");
      }

      const headers = new Headers();
      if (contentType) headers.set("Content-Type", contentType);
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) headers.set("Content-Length", contentLength);
      headers.set("Cache-Control", `public, max-age=${env.cacheTtlSeconds}`);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Cross-Origin-Resource-Policy", "cross-origin");

      return new Response(upstream.body, { status: 200, headers });
    },
    {
      query: KomikuImageQuery,
      detail: {
        tags: ["MangaDex"],
        summary: "Proxy gambar MangaDex",
        description:
          "Streaming gambar dari host MangaDex yang ada di allowlist. Mencegah SSRF dengan memvalidasi host, protokol, port, dan redirect. Biner tidak disimpan di Redis; header Cache-Control diberikan agar browser/CDN dapat menyimpan.",
        responses: {
          200: {
            description: "Biner gambar",
            content: {
              "image/*": { schema: { type: "string", format: "binary" } },
            },
          },
          400: { description: "Parameter url tidak valid" },
          403: { description: "Host/protokol/port tidak ada di allowlist" },
          502: { description: "Upstream MangaDex gagal" },
        },
      },
    }
  );
