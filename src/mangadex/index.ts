import { env } from "../config/env";
import { mangadexGet } from "./client";

type LocalizedString = Record<string, string>;

type MangaRelationship = {
  id: string;
  type: string;
  attributes?: Record<string, any>;
};

export type Manga = {
  id: string;
  attributes: {
    title?: LocalizedString;
    altTitles?: LocalizedString[];
    description?: LocalizedString;
    originalLanguage?: string;
    lastVolume?: string;
    lastChapter?: string;
    publicationDemographic?: string | null;
    status?: string;
    year?: number | null;
    contentRating?: string;
    updatedAt?: string;
    tags?: Array<{
      id: string;
      attributes: { name?: LocalizedString; group?: string };
    }>;
    [key: string]: any;
  };
  relationships?: MangaRelationship[];
};

export type Chapter = {
  id: string;
  attributes: {
    chapter?: string | null;
    title?: string | null;
    volume?: string | null;
    translatedLanguage?: string;
    externalUrl?: string | null;
    pages?: number;
    readableAt?: string | null;
    [key: string]: any;
  };
};

type MangaCollection = {
  data: Manga[];
  total: number;
  limit: number;
  offset: number;
};

type ChapterCollection = {
  data: Chapter[];
  total: number;
  limit: number;
  offset: number;
};

type TagCollection = {
  data: Array<{
    id: string;
    attributes: { name?: LocalizedString; group?: string };
  }>;
};

type AtHomeResponse = {
  baseUrl: string;
  chapter: {
    hash: string;
    data: string[];
    dataSaver: string[];
  };
};

const CONTENT_RATINGS = ["safe", "suggestive"];
const MANGA_INCLUDES = ["cover_art", "author", "artist"];
const MAX_COLLECTION_OFFSET = 10000;

function offsetFor(page: number, limit: number): number {
  return Math.max(0, Math.min((page - 1) * limit, MAX_COLLECTION_OFFSET - limit));
}

function localized(
  values: LocalizedString | undefined,
  preferred: string[] = env.mangadexLanguages
): string {
  if (!values) return "";
  for (const language of preferred) {
    const value = values[language];
    if (typeof value === "string" && value.trim()) return value;
  }
  for (const language of ["en", "id"]) {
    const value = values[language];
    if (typeof value === "string" && value.trim()) return value;
  }
  const first = Object.values(values).find(
    (value) => typeof value === "string" && value.trim()
  );
  return first ?? "";
}

function relationshipName(
  manga: Manga,
  type: "author" | "artist"
): string | null {
  const relation = manga.relationships?.find((item) => item.type === type);
  const name = relation?.attributes?.name;
  return typeof name === "string" && name.trim() ? name : null;
}

function coverFileName(manga: Manga): string | null {
  const relation = manga.relationships?.find(
    (item) => item.type === "cover_art"
  );
  const fileName = relation?.attributes?.fileName;
  return typeof fileName === "string" && fileName ? fileName : null;
}

function coverUrl(mangaId: string, fileName: string | null): string | null {
  if (!fileName) return null;
  return `${env.mangadexUploadsUrl}/covers/${mangaId}/${fileName}.512.jpg`;
}

function tagNames(manga: Manga): string[] {
  return (manga.attributes.tags ?? [])
    .map((tag) => localized(tag.attributes.name))
    .filter(Boolean);
}

function summarize(title: string, synopsis: string): string | null {
  const text = synopsis.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return [
    `Cerita ${title}`,
    ...text
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean)
      .slice(0, 5),
  ].join("\n");
}

function chapterToItem(chapter: Chapter) {
  const number = chapter.attributes.chapter?.trim();
  const rawTitle = chapter.attributes.title?.trim();
  const label = number ? `Chapter ${number}` : rawTitle || "Chapter";

  return {
    chapter: label,
    title: rawTitle || label,
    slug: chapter.id,
    link: `${env.mangadexWebUrl}/chapter/${chapter.id}`,
    date: chapter.attributes.readableAt?.slice(0, 10) ?? null,
    external_url: chapter.attributes.externalUrl?.trim() || null,
  };
}

function mangaToComic(manga: Manga) {
  const title = localized(manga.attributes.title) || manga.id;
  const cover = coverUrl(manga.id, coverFileName(manga));
  const genres = tagNames(manga);
  const lastChapter = manga.attributes.lastChapter?.trim();

  return {
    title,
    link: `${env.mangadexWebUrl}/title/${manga.id}`,
    slug: manga.id,
    image: cover,
    poster: cover,
    thumbnail: cover,
    chapter: lastChapter ? `Chapter ${lastChapter}` : null,
    time_ago: manga.attributes.updatedAt ?? null,
    type: "Manga",
    genre: genres.join(", ") || null,
    description: localized(manga.attributes.description) || null,
  };
}

function listParams(
  extra: Record<string, string | number | boolean | string[]>
): Record<string, string | number | boolean | string[]> {
  return {
    includes: MANGA_INCLUDES,
    contentRating: CONTENT_RATINGS,
    hasAvailableChapters: true,
    availableTranslatedLanguage: [...env.mangadexLanguages],
    ...extra,
  };
}

export async function fetchLatest(page = 1, limit = 20) {
  const pageNum = Math.max(1, page);
  const limitNum = Math.max(1, limit);
  const offset = offsetFor(pageNum, limitNum);

  try {
    const result = await mangadexGet<MangaCollection>(
      "/manga",
      listParams({
        limit: limitNum,
        offset,
        "order[latestUploadedChapter]": "desc",
      })
    );
    const comics = result.data.map(mangaToComic);

    return {
      creator: "MangaDex",
      comics,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        total: result.total,
        count: comics.length,
        has_more: offset + comics.length < result.total,
      },
    };
  } catch (error) {
    console.error("MangaDex latest error:", error);
    return null;
  }
}

export async function fetchPopular(
  page = 1,
  limit = 20,
  periode = "total"
) {
  const pageNum = Math.max(1, page);
  const limitNum = Math.max(1, limit);
  const offset = offsetFor(pageNum, limitNum);

  try {
    const result = await mangadexGet<MangaCollection>(
      "/manga",
      listParams({
        limit: limitNum,
        offset,
        "order[followedCount]": "desc",
      })
    );
    const comics = result.data.map(mangaToComic);

    return {
      creator: "MangaDex",
      periode,
      comics,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        total: result.total,
        count: comics.length,
        has_more: offset + comics.length < result.total,
      },
    };
  } catch (error) {
    console.error("MangaDex popular error:", error);
    return null;
  }
}

export async function fetchRecommended(limit = 20) {
  const limitNum = Math.max(1, limit);

  try {
    const popular = await fetchPopular(1, limitNum, "total");
    const list = popular?.comics ?? [];
    const recommendations = list.map((comic, index) => ({
      ...comic,
      recommendation_score: Number((9.5 - index * 0.1).toFixed(2)),
      reason: "Popular comic",
    }));

    return {
      creator: "MangaDex",
      based_on: "followed_count",
      recommendations,
      count: recommendations.length,
      generated_at: new Date().toISOString(),
    };
  } catch (error) {
    console.error("MangaDex recommendation error:", error);
    return null;
  }
}

export async function fetchSearch(query: string, page = 1, limit = 20) {
  const q = query.trim();
  if (!q) return null;

  const pageNum = Math.max(1, page);
  const limitNum = Math.max(1, limit);
  const offset = offsetFor(pageNum, limitNum);

  try {
    const result = await mangadexGet<MangaCollection>(
      "/manga",
      listParams({
        title: q,
        limit: limitNum,
        offset,
        "order[relevance]": "desc",
      })
    );
    const data = result.data.map(mangaToComic);

    return {
      status: true,
      creator: "MangaDex",
      message: "Berhasil mendapatkan hasil pencarian",
      q,
      url: `${env.mangadexWebUrl}/search?q=${encodeURIComponent(q)}`,
      total: result.total,
      data,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        count: data.length,
        has_more: offset + data.length < result.total,
      },
    };
  } catch (error) {
    console.error("MangaDex search error:", error);
    return null;
  }
}

export async function fetchGenres() {
  try {
    const result = await mangadexGet<TagCollection>("/manga/tag");
    const genres = result.data
      .filter((tag) => tag.attributes.group === "genre")
      .map((tag) => ({
        value: tag.id,
        name: localized(tag.attributes.name) || tag.id,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (genres.length === 0) return null;

    return {
      status: true,
      creator: "MangaDex",
      message: "success",
      data: genres,
    };
  } catch (error) {
    console.error("MangaDex genres error:", error);
    return null;
  }
}

export async function fetchGenre(
  genre: string,
  page = 1,
  limit = 20
) {
  const pageNum = Math.max(1, page);
  const limitNum = Math.max(1, limit);
  const offset = offsetFor(pageNum, limitNum);

  try {
    const result = await mangadexGet<MangaCollection>(
      "/manga",
      listParams({
        includedTags: [genre],
        limit: limitNum,
        offset,
        "order[followedCount]": "desc",
      })
    );
    const comics = result.data.map(mangaToComic);

    return {
      creator: "MangaDex",
      genre,
      comics,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        total: result.total,
        count: comics.length,
        has_more: offset + comics.length < result.total,
      },
    };
  } catch (error) {
    console.error(`MangaDex genre ${genre} error:`, error);
    return null;
  }
}

async function fetchAllChapters(mangaId: string): Promise<Chapter[]> {
  const perPage = 500;
  const max = env.mangadexMaxChapters;
  const collected: Chapter[] = [];
  let offset = 0;
  let total = 0;

  do {
    const remaining = max - collected.length;
    if (remaining <= 0) break;

    const result = await mangadexGet<ChapterCollection>(
      `/manga/${encodeURIComponent(mangaId)}/feed`,
      {
        limit: Math.min(perPage, remaining),
        offset,
        translatedLanguage: [...env.mangadexLanguages],
        "order[chapter]": "asc",
      }
    );

    total = result.total;
    collected.push(...result.data);
    offset += result.data.length;

    if (result.data.length === 0) break;
  } while (offset < total && collected.length < max);

  const languageRank = new Map(
    env.mangadexLanguages.map((language, index) => [language, index])
  );
  const byChapter = new Map<string, Chapter>();

  for (const chapter of collected) {
    const number = chapter.attributes.chapter?.trim();

    if (!number) continue;

    const key = number;
    const existing = byChapter.get(key);
    if (!existing) {
      byChapter.set(key, chapter);
      continue;
    }

    const rank =
      languageRank.get(chapter.attributes.translatedLanguage ?? "") ?? 99;
    const existingRank =
      languageRank.get(existing.attributes.translatedLanguage ?? "") ?? 99;
    if (rank < existingRank) byChapter.set(key, chapter);
  }

  return [...byChapter.values()];
}

export async function fetchDetail(mangaId: string) {
  try {
    const [detail, chapters] = await Promise.all([
      mangadexGet<{ data: Manga }>(
        `/manga/${encodeURIComponent(mangaId)}`,
        { includes: MANGA_INCLUDES }
      ),
      fetchAllChapters(mangaId),
    ]);

    const manga = detail.data;
    const title = localized(manga.attributes.title) || mangaId;
    const synopsis = localized(manga.attributes.description);
    const cover = coverUrl(mangaId, coverFileName(manga));
    const alternativeTitle =
      manga.attributes.altTitles?.find((item) => item.id)?.id ?? "";
    const author = relationshipName(manga, "author");
    const artist = relationshipName(manga, "artist");
    const chapterItems = chapters.map(chapterToItem);
    const genres = (manga.attributes.tags ?? []).map((tag) => ({
      name: localized(tag.attributes.name) || tag.id,
      slug: tag.id,
    }));

    const metadata = {
      type: "Manga",
      author,
      artist,
      status: manga.attributes.status ?? null,
      year: manga.attributes.year ?? null,
      age_rating: manga.attributes.contentRating ?? null,
      demographic: manga.attributes.publicationDemographic ?? null,
      original_language: manga.attributes.originalLanguage ?? null,
      last_chapter: manga.attributes.lastChapter || null,
      last_volume: manga.attributes.lastVolume || null,
    };

    return {
      status: true,
      creator: "MangaDex",
      message: "success",
      slug: mangaId,
      title,
      title_indonesian: alternativeTitle || null,
      image: cover,
      cover,
      thumbnail: cover,
      synopsis: synopsis || null,
      synopsis_full: synopsis || null,
      summary: summarize(title, synopsis),
      metadata,
      details: {
        indonesian_title: alternativeTitle || null,
        type: metadata.type,
        author,
        artist,
        status: metadata.status,
        year: metadata.year,
        demographic: metadata.demographic,
        original_language: metadata.original_language,
      },
      genres,
      chapters: chapterItems,
      total_chapters: chapterItems.length,
      similar_manga: [],
    };
  } catch (error) {
    console.error(`MangaDex detail ${mangaId} error:`, error);
    return null;
  }
}

export async function fetchChapter(chapterId: string) {
  try {
    const result = await mangadexGet<AtHomeResponse>(
      `/at-home/server/${encodeURIComponent(chapterId)}`
    );

    const original = result.chapter.data ?? [];
    const saver = result.chapter.dataSaver ?? [];
    const files = original.length > 0 ? original : saver;
    const folder = original.length > 0 ? "data" : "data-saver";

    if (!result.baseUrl || !result.chapter.hash || files.length === 0) {
      return null;
    }

    const images = files.map(
      (file) =>
        `${result.baseUrl}/${folder}/${result.chapter.hash}/${encodeURIComponent(file)}`
    );

    return {
      status: true,
      creator: "MangaDex",
      message: "success",
      title: chapterId,
      manga_title: null,
      chapter_title: chapterId,
      slug: chapterId,
      images,
      imagesproxy: images,
      raw_images: images,
      total_images: images.length,
      navigation: {
        previous: null,
        next: null,
        previousChapter: null,
        nextChapter: null,
        chapterList: null,
      },
    };
  } catch (error) {
    console.error(`MangaDex chapter ${chapterId} error:`, error);
    return null;
  }
}
