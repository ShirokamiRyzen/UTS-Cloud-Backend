import { Elysia, t } from "elysia";
import { exec, one, rows } from "../db";
import { ApiError } from "../lib/errors";
import { publicLibrary } from "../lib/rows";
import {
  ErrorSchema,
  LibraryCreateBody,
  LibraryItemResponse,
  LibraryListResponse,
  LibraryUpdateBody,
  MessageResponse,
  SlugParams,
} from "../schemas";
import { protectedApp } from "../plugins/auth";
import { resolveComicSeed } from "./helpers";

export const libraryRoutes = protectedApp("library-routes")
  .get(
    "/library",
    async ({ auth }) => {
      const items = await rows(
        "SELECT * FROM library WHERE reader_id = ? ORDER BY created_at DESC, id DESC",
        [auth!.id]
      );
      return { items: items.map(publicLibrary) };
    },
    {
      query: t.Object({}),
      response: {
        200: LibraryListResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Library"],
        summary: "Daftar rak komik milik reader",
        description: "Menampilkan semua komik di rak komik reader yang sedang login.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .post(
    "/library",
    async ({ auth, body, set }) => {
      const slug = body.comic_slug.trim();
      const seed = await resolveComicSeed(slug, body.comic_title, body.cover_url);

      try {
        const result = await exec(
          "INSERT INTO library (reader_id, comic_slug, comic_title, cover_url, note, status) VALUES (?, ?, ?, ?, ?, ?)",
          [
            auth!.id,
            slug,
            seed.title,
            seed.cover,
            body.note?.trim() || null,
            body.status ?? "want",
          ]
        );

        const item = await one("SELECT * FROM library WHERE id = ? LIMIT 1", [
          result.insertId,
        ]);

        set.status = 201;
        return { item: publicLibrary(item) };
      } catch (error: any) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw new ApiError(409, "komik sudah ada di rak");
        }
        throw error;
      }
    },
    {
      body: LibraryCreateBody,
      response: {
        201: LibraryItemResponse,
        400: ErrorSchema,
        401: ErrorSchema,
        409: ErrorSchema,
        502: ErrorSchema,
      },
      detail: {
        tags: ["Library"],
        summary: "Tambahkan komik ke rak",
        description:
          "Menambahkan komik ke rak reader. comic_title dan cover_url opsional; bila kosong backend mengambil detail dari cache/scraper Komiku.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .put(
    "/library/:slug",
    async ({ auth, params, body }) => {
      if (body.status === undefined && body.note === undefined) {
        throw new ApiError(400, "tidak ada perubahan: kirim status atau note");
      }

      const existing = await one(
        "SELECT id FROM library WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
        [auth!.id, params.slug]
      );
      if (!existing) throw new ApiError(404, "komik tidak ada di rak");

      const updates: string[] = [];
      const values: any[] = [];

      if (body.status !== undefined) {
        updates.push("status = ?");
        values.push(body.status);
      }
      if (body.note !== undefined) {
        updates.push("note = ?");
        values.push(body.note.trim() || null);
      }

      values.push(auth!.id, params.slug);
      await exec(
        `UPDATE library SET ${updates.join(", ")} WHERE reader_id = ? AND comic_slug = ?`,
        values
      );

      const item = await one(
        "SELECT * FROM library WHERE reader_id = ? AND comic_slug = ? LIMIT 1",
        [auth!.id, params.slug]
      );

      return { item: publicLibrary(item) };
    },
    {
      params: SlugParams,
      body: LibraryUpdateBody,
      response: {
        200: LibraryItemResponse,
        400: ErrorSchema,
        401: ErrorSchema,
        404: ErrorSchema,
      },
      detail: {
        tags: ["Library"],
        summary: "Ubah status atau catatan rak",
        description: "Mengubah status (want/reading/done) dan/atau catatan pada satu komik di rak.",
        security: [{ bearerAuth: [] }],
      },
    }
  )
  .delete(
    "/library/:slug",
    async ({ auth, params }) => {
      const result = await exec(
        "DELETE FROM library WHERE reader_id = ? AND comic_slug = ?",
        [auth!.id, params.slug]
      );

      if (result.affectedRows === 0) {
        throw new ApiError(404, "komik tidak ada di rak");
      }

      return { message: "komik dihapus dari rak" };
    },
    {
      params: SlugParams,
      response: {
        200: MessageResponse,
        400: ErrorSchema,
        401: ErrorSchema,
        404: ErrorSchema,
      },
      detail: {
        tags: ["Library"],
        summary: "Hapus komik dari rak",
        description: "Menghapus satu komik dari rak komik reader.",
        security: [{ bearerAuth: [] }],
      },
    }
  );
