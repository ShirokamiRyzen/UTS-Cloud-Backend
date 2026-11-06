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
import { directImageUrls } from "../lib/images";
import {
  ErrorSchema,
  GenreParams,
  MangaDetailResponse,
  MangaGenreQuery,
  MangaGenresResponse,
  MangaListQuery,
  MangaListResponse,
  MangaPopularQuery,
  MangaRecommendedQuery,
  MangaSearchQuery,
  MangaSearchResponse,
  SlugParams,
} from "../schemas";
import { limitOf, pageOf } from "./helpers";

export const mangaRoutes = new Elysia({ name: "mangadex-routes", prefix: "/manga" })
  .get(
    "/latest",
    async ({ query }) => {
      const { data, source } = await getLatest(pageOf(query.page), limitOf(query.limit));
      return { ...directImageUrls(data), source };
    },
    {
      query: MangaListQuery,
      response: {
        200: MangaListResponse,
        400: ErrorSchema,
        500: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Komik terbaru",
        description:
          "Mengambil daftar komik terbaru dari MangaDex. Hasil disimpan di Redis (cache-aside) selama CACHE_TTL_SECONDS. URL gambar memakai sumber asli MangaDex.",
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
      return { ...directImageUrls(data), source };
    },
    {
      query: MangaPopularQuery,
      response: {
        200: MangaListResponse,
        400: ErrorSchema,
        500: ErrorSchema,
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
      return { ...directImageUrls(data), source };
    },
    {
      query: MangaRecommendedQuery,
      response: {
        200: MangaListResponse,
        400: ErrorSchema,
        500: ErrorSchema,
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
      return { ...directImageUrls(data), source };
    },
    {
      query: MangaSearchQuery,
      response: {
        200: MangaSearchResponse,
        400: ErrorSchema,
        500: ErrorSchema,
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
        200: MangaGenresResponse,
        400: ErrorSchema,
        500: ErrorSchema,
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
      return { ...directImageUrls(data), source };
    },
    {
      params: GenreParams,
      query: MangaGenreQuery,
      response: {
        200: MangaListResponse,
        400: ErrorSchema,
        500: ErrorSchema,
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
      return { ...directImageUrls(data), source };
    },
    {
      params: SlugParams,
      response: {
        200: MangaDetailResponse,
        400: ErrorSchema,
        500: ErrorSchema,
      },
      detail: {
        tags: ["MangaDex"],
        summary: "Detail komik dan daftar chapter",
  description:
   "Detail komik beserta daftar chapter. Cover/thumbnail memakai URL asli MangaDex. Gambar chapter tidak diekspos di endpoint publik.",
  },
  }
  );
