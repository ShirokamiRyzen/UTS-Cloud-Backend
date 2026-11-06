import { ApiError } from "../lib/errors";
import { directImageUrl } from "../lib/images";
import { getDetail } from "../adapters/mangadex";

export const pageOf = (value: unknown): number => {
  const page = Math.trunc(Number(value));
  return Number.isFinite(page) && page > 0 ? page : 1;
};

export const limitOf = (value: unknown, fallback = 20): number => {
  const limit = Math.trunc(Number(value));
  if (!Number.isFinite(limit) || limit <= 0) return fallback;
  return Math.min(50, limit);
};

export type ComicSeed = {
  title: string;
  cover: string | null;
};

export async function resolveComicSeed(
  slug: string,
  providedTitle?: string,
  providedCover?: string
): Promise<ComicSeed> {
  let title = providedTitle?.trim() || "";
  let cover: string | null = providedCover?.trim() || null;

  if (cover) {
    const direct = directImageUrl(cover);
    cover = typeof direct === "string" ? direct : null;
  }

  if (!title || !cover) {
    try {
      const detail = await getDetail(slug);
      if (!title) title = String(detail?.data?.title || slug).trim();
      if (!cover) {
        const rawCover = detail?.data?.cover || detail?.data?.image || detail?.data?.thumbnail || "";
      const direct = directImageUrl(rawCover);
      cover = typeof direct === "string" && direct ? direct : null;
      }
    } catch (error) {
      if (!(error instanceof ApiError)) {
        console.warn(`[mangadex] gagal mengambil detail ${slug}:`, error);
      }
    }
  }

  return {
    title: title || slug,
    cover,
  };
}

export function requireAuth<T extends { id: number; username: string } | null>(
  auth: T
): NonNullable<T> {
  if (!auth) throw new ApiError(401, "token tidak valid atau tidak ada");
  return auth as NonNullable<T>;
}
