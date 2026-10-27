import { getOrFetch, peekCache, type Sourced } from "../cache/komiku-cache";
import { fetchKomikuChapter } from "../scrapers/chapter";
import { fetchKomikuShow } from "../scrapers/detail";
import { fetchKomikuGenre, fetchKomikuGenres } from "../scrapers/genre";
import { fetchKomikuPopuler } from "../scrapers/populer";
import { fetchKomikuRekomendasi } from "../scrapers/rekomendasi";
import { fetchKomikuSearch } from "../scrapers/search";
import { fetchKomikuTerbaru } from "../scrapers/terbaru";

const keyPart = (value: string): string => encodeURIComponent(value);

export function getLatest(page: number, limit: number): Promise<Sourced<any>> {
  return getOrFetch(
    `latest:page=${page}:limit=${limit}`,
    () => fetchKomikuTerbaru(page, limit),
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
    () => fetchKomikuPopuler(page, limit, periode),
    "komik populer"
  );
}

export function getRecommended(limit: number): Promise<Sourced<any>> {
  return getOrFetch(
    `recommended:limit=${limit}`,
    () => fetchKomikuRekomendasi(limit),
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
    () => fetchKomikuSearch(q, page, limit),
    "hasil pencarian"
  );
}

export function getGenres(): Promise<Sourced<any>> {
  return getOrFetch("genres", () => fetchKomikuGenres(), "daftar genre");
}

export function getGenre(
  genre: string,
  page: number,
  limit: number
): Promise<Sourced<any>> {
  return getOrFetch(
    `genre:name=${keyPart(genre)}:page=${page}:limit=${limit}`,
    () => fetchKomikuGenre(genre, page, limit),
    `genre ${genre}`
  );
}

export function getDetail(slug: string): Promise<Sourced<any>> {
  return getOrFetch(
    `detail:slug=${keyPart(slug)}`,
    () => fetchKomikuShow(slug),
    `detail komik ${slug}`
  );
}

export function getChapter(slug: string): Promise<Sourced<any>> {
  return getOrFetch(
    `chapter:slug=${keyPart(slug)}`,
    () => fetchKomikuChapter(slug),
    `chapter ${slug}`
  );
}

export function peekChapter(slug: string): Promise<Sourced<any> | null> {
  return peekCache(`chapter:slug=${keyPart(slug)}`);
}
