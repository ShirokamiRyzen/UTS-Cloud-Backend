const domain = process.env.KOMIKU || "komiku.org";
const KOMIKU_BASE = `https://${domain.replace(/^https?:\/\//, "")}`;

const HDR: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  "HX-Request": "true",
};

const ENT: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  mdash: "—",
  ndash: "–",
};

const ent = (s: string | null | undefined): string =>
  String(s || "")
    .replace(/&#0*(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCodePoint(parseInt(h, 16))
    )
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] || m);

const txt = (s: string | null | undefined): string =>
  ent(String(s || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

const f = (re: RegExp, s: string | null | undefined, g = 1): string | null => {
  const m = String(s || "").match(re);
  return m ? m[g] : null;
};

export async function fetchKomikuGenres() {
  try {
    const SRC = `${KOMIKU_BASE}/p/daftar-genre/`;
    const res = await fetch(SRC, { headers: HDR });
    if (!res.ok) return null;
    const html = await res.text();
    const re =
      /<a href="([^"]+)" class="gnr" data-nama="([^"]*)"[^>]*>\s*<b>([\s\S]*?)<\/b>/g;
    const genres: { value: string; name: string }[] = [];
    for (const m of html.matchAll(re)) {
      const val = m[1].replace(/\/$/, "").split("/").pop() || "";
      if (val) {
        genres.push({ value: val, name: txt(m[3]) });
      }
    }
    if (!genres.length) return null;
    return {
      status: true,
      creator: "Komiku",
      message: "success",
      data: genres,
    };
  } catch (e) {
    console.error("Komiku genres error:", e);
    return null;
  }
}

export async function fetchKomikuGenre(
  genre: string,
  page?: number | string,
  limit?: number | string
): Promise<any>;
export async function fetchKomikuGenre(
  baseUrl: string,
  genre: string,
  page?: number | string,
  limit?: number | string
): Promise<any>;
export async function fetchKomikuGenre(
  arg1: string,
  arg2?: string | number,
  arg3?: number | string,
  arg4?: number | string
) {
  let genre = "";
  let page = 1;
  let limit = 20;

  if (
    typeof arg2 === "string" &&
    (arg1.startsWith("http://") || arg1.startsWith("https://"))
  ) {
    genre = arg2;
    page = Number(arg3) || 1;
    limit = Number(arg4) || 20;
  } else {
    genre = arg1;
    page = Number(arg2) || 1;
    limit = Number(arg3) || 20;
  }

  try {
    const pageNum = Math.max(1, page);
    const limitNum = Math.max(1, limit);
    const pagesNeeded = Math.min(10, Math.ceil(limitNum / 10));

    const shell = `${KOMIKU_BASE}/pustaka/${
      pageNum > 1 ? `page/${pageNum}/` : ""
    }?genre=${encodeURIComponent(genre)}`;

    const shellRes = await fetch(shell, {
      headers: { ...HDR, Referer: shell },
    });
    if (!shellRes.ok) return null;
    const shellHtml = await shellRes.text();

    const nextOf = (h: string) =>
      (h.match(/hx-get="([^"]*\/manga\/[^"]*)"/g) || [])
        .map((m) => m.slice(8, -1))
        .pop() || null;

    let url: string | null = nextOf(shellHtml);
    const comics: any[] = [];

    for (let i = 0; i < pagesNeeded && url; i++) {
      const res = await fetch(url, {
        headers: { ...HDR, Referer: shell },
      });
      if (!res.ok) break;
      const html = await res.text();
      const found =
        html.match(/<div class="bge">[\s\S]*?(?=<div class="bge">|$)/g) || [];
      if (!found.length) break;

      for (const b of found) {
        const title = txt(f(/<h3>([\s\S]*?)<\/h3>/, b));
        const rawLink =
          f(/<div class="bgei">\s*<a href="([^"]+)"/, b) ||
          f(/<a href="([^"]+)"/, b);
        let link = "";
        if (rawLink) {
          try {
            const u = new URL(rawLink, KOMIKU_BASE);
            link = `${KOMIKU_BASE}${u.pathname}`;
          } catch {
            link = rawLink.startsWith("http")
              ? rawLink
              : `${KOMIKU_BASE}${rawLink}`;
          }
        }
        const image = (
          f(/<img src="([^"]+)"[^>]*class="sd rd"/, b) || ""
        ).replace(/([?&]resize=)[\d,]+(&quality=\d+)?/, "$1450,235&quality=60");
        const chapter = txt(
          f(/<span>Terbaru:\s*<\/span><span>([\s\S]*?)<\/span>/, b)
        );

        if (title && link) {
          comics.push({
            title,
            link,
            image,
            chapter,
            status: null,
            genre,
          });
        }
      }

      url = nextOf(html);
    }

    const seen = new Set<string>();
    const unique = comics.filter((c) => {
      const key = `${c.title}-${c.link}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const shown = unique.slice(0, limitNum);

    return {
      creator: "Komiku",
      genre,
      comics: shown,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        count: shown.length,
      },
    };
  } catch (e) {
    console.error(`Komiku genre ${genre} error:`, e);
    return null;
  }
}
