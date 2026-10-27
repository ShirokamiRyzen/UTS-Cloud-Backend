import { Elysia, t } from "elysia";
import { jwt } from "@elysiajs/jwt";
import { env } from "../config/env";

export const AuthHeaderSchema = t.Object({
  authorization: t.Optional(
    t.String({
      description: "JWT bearer token dari POST /auth/login. Format: Bearer <token>",
    })
  ),
});

export type AuthUser = {
  id: number;
  username: string;
};

export const authBase = new Elysia({ name: "auth-jwt" }).use(
  jwt({
    name: "jwt",
    secret: env.jwtSecret,
    exp: env.jwtExpiresIn,
  })
);

const extractTokens = (header: string | undefined): string[] => {
  if (!header) return [];

  const tokens: string[] = [];
  for (const part of header.split(",")) {
    let token = part.trim().replace(/^["']|["']$/g, "").trim();

    while (/^bearer\s+/i.test(token)) {
      token = token.replace(/^bearer\s+/i, "").trim();
    }

    if (token) tokens.push(token);
  }

  return tokens;
};

const resolveAuth = async ({ jwt, headers }: any) => {
  for (const token of extractTokens(headers.authorization)) {
    try {
      const payload = await jwt.verify(token);
      if (!payload || payload.sub === undefined || payload.sub === null) {
        continue;
      }

      const id = Number(payload.sub);
      if (!Number.isInteger(id) || id <= 0) continue;

      return {
        auth: {
          id,
          username: String(payload.username ?? ""),
        } as AuthUser,
      };
    } catch {
      continue;
    }
  }

  return { auth: null as AuthUser | null };
};

export const protectedApp = (name: string, prefix?: string) =>
  new Elysia({ name, prefix })
    .use(authBase)
    .derive(resolveAuth)
    .guard({ headers: AuthHeaderSchema })
    .onBeforeHandle(({ auth, set }: any) => {
      if (!auth) {
        set.status = 401;
        return { error: "token tidak valid atau tidak ada" };
      }
    });
