import { getOrFetch, peekCache, type Sourced } from "../cache/komiku-cache";
import {
  fetchChapter,
  fetchDetail,
  fetchGenre,
  fetchGenres,
  fetchLatest,
  fetchPopular,
  fetchRecommended,
  fetchSearch,
} from "../mangadex";

const keyPart = (value: string): string => encodeURIComponent(value);

export function getLatest(page: number, limit: number): Promise<Sourced<any>> {
  return getOrFetch(
    `latest:page=${page}:limit=${limit}`,
    () => fetchLatest(page, limit),
    "komik terbaru"
  );
}

export function getPopular(
  page: number,
  limit: number,
  periode: string
): Promise<Sourced<any>> {
  return getOrFetch(
    `popular:page=${page}:limit=${limit}:periode=${keyPart(periode)}`,
    () => fetchPopular(page, limit, periode),
    "komik populer"
  );
}

export function getRecommended(limit: number): Promise<Sourced<any>> {
  return getOrFetch(
    `recommended:limit=${limit}`,
    () => fetchRecommended(limit),
    "rekomendasi komik"
  );
}

export function getSearch(
  q: string,
  page: number,
  limit: number
): Promise<Sourced<any>> {
  return getOrFetch(
    `search:q=${keyPart(q)}:page=${page}:limit=${limit}`,
    () => fetchSearch(q, page, limit),
    "hasil pencarian"
  );
}

export function getGenres(): Promise<Sourced<any>> {
  return getOrFetch("genres", () => fetchGenres(), "daftar genre");
}

export function getGenre(
  genre: string,
  page: number,
  limit: number
): Promise<Sourced<any>> {
  return getOrFetch(
    `genre:name=${keyPart(genre)}:page=${page}:limit=${limit}`,
    () => fetchGenre(genre, page, limit),
    `genre ${genre}`
  );
}

export function getDetail(slug: string): Promise<Sourced<any>> {
  return getOrFetch(
    `detail:slug=${keyPart(slug)}`,
    () => fetchDetail(slug),
    `detail komik ${slug}`
  );
}

export function getChapter(slug: string): Promise<Sourced<any>> {
  return getOrFetch(
    `chapter:slug=${keyPart(slug)}`,
    () => fetchChapter(slug),
    `chapter ${slug}`
  );
}

export function peekChapter(slug: string): Promise<Sourced<any> | null> {
  return peekCache(`chapter:slug=${keyPart(slug)}`);
}
