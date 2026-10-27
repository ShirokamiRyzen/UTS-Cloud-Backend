import { Elysia, t } from "elysia";
import { authBase, protectedApp } from "../plugins/auth";
import { exec, one } from "../db";
import { ApiError } from "../lib/errors";
import { publicReader } from "../lib/rows";
import {
  ErrorSchema,
  LoginBody,
  LoginResponse,
  MeResponse,
  RegisterBody,
} from "../schemas";

export const authRoutes = new Elysia({ name: "auth-routes", prefix: "/auth" })
  .use(authBase)
  .post(
    "/register",
    async ({ body, set }) => {
      const passwordHash = await Bun.password.hash(body.password);
      const displayName = body.display_name?.trim() || body.username;
      let insertId = 0;

      try {
        const inserted = await exec(
          "INSERT INTO readers (username, display_name, password_hash, balance) VALUES (?, ?, ?, 0)",
          [body.username, displayName, passwordHash]
        );
        insertId = Number(inserted.insertId);
      } catch (error: any) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw new ApiError(409, "username sudah dipakai");
        }
        throw error;
      }

      const reader = await one(
        "SELECT id, username, display_name, balance, created_at FROM readers WHERE id = ? LIMIT 1",
        [insertId]
      );

      if (!reader) {
        set.status = 201;
        return {
          reader: {
            id: insertId,
            username: body.username,
            display_name: displayName,
            balance: 0,
            created_at: new Date().toISOString(),
          },
        };
      }

      set.status = 201;
      return { reader: publicReader(reader) };
    },
    {
      body: RegisterBody,
      response: {
        201: MeResponse,
        400: ErrorSchema,
        409: ErrorSchema,
      },
      detail: {
        tags: ["Auth"],
        summary: "Registrasi reader baru",
        description:
          "Membuat akun reader. Username unik 3-30 karakter (huruf kecil/angka/underscore), password minimal 8 karakter, saldo awal Rp0.",
      },
    }
  )
  .post(
    "/login",
    async ({ body, jwt, set }) => {
      const reader = await one(
        "SELECT id, username, display_name, password_hash, balance, created_at FROM readers WHERE username = ? LIMIT 1",
        [body.username]
      );

      let valid = false;
      if (reader) {
        try {
          valid = await Bun.password.verify(body.password, String(reader.password_hash));
        } catch {
          valid = false;
        }
      }

      if (!reader || !valid) {
        set.status = 401;
        return { error: "username atau password salah" };
      }

      const token = await jwt.sign({
        sub: String(reader.id),
        username: String(reader.username),
      });

      return { token, reader: publicReader(reader) };
    },
    {
      body: LoginBody,
      response: {
        200: LoginResponse,
        400: ErrorSchema,
        401: ErrorSchema,
      },
      detail: {
        tags: ["Auth"],
        summary: "Login dan dapatkan JWT",
        description:
          "Mengembalikan JWT bearer token. Gunakan header Authorization: Bearer <token> untuk endpoint terlindungi.",
      },
    }
  );

export const authMeRoutes = protectedApp("auth-me-routes", "/auth").get(
  "/me",
  async ({ auth }) => {
    if (!auth) throw new ApiError(401, "token tidak valid atau tidak ada");

    const reader = await one(
      "SELECT id, username, display_name, balance, created_at FROM readers WHERE id = ? LIMIT 1",
      [auth.id]
    );

    if (!reader) throw new ApiError(401, "reader tidak ditemukan");
    return { reader: publicReader(reader) };
  },
  {
    query: t.Object({}),
    response: {
      200: MeResponse,
      400: ErrorSchema,
      401: ErrorSchema,
    },
    detail: {
      tags: ["Auth"],
      summary: "Profil reader yang sedang login",
      description: "Mengembalikan profil dan saldo reader berdasarkan JWT.",
      security: [{ bearerAuth: [] }],
    },
  }
);
