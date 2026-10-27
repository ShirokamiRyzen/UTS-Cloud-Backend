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

export async function fetchKomikuPopuler(
  pageOrBaseUrl: number | string = 1,
  limitOrPage: number | string = 20,
  maybeLimitOrPeriode?: number | string,
  maybePeriode?: string
) {
  let page = 1;
  let limit = 20;
  let periode = "harian";

  if (
    typeof pageOrBaseUrl === "string" &&
    (pageOrBaseUrl.startsWith("http://") || pageOrBaseUrl.startsWith("https://"))
  ) {
    page = Number(limitOrPage) || 1;
    limit = Number(maybeLimitOrPeriode) || 20;
    if (typeof maybePeriode === "string") {
      periode = maybePeriode;
    }
  } else {
    page = Number(pageOrBaseUrl) || 1;
    limit = Number(limitOrPage) || 20;
    if (typeof maybeLimitOrPeriode === "string") {
      periode = maybeLimitOrPeriode;
    }
  }

  try {
    const SRC = `${KOMIKU_BASE}/p/ranking/`;
    const res = await fetch(SRC, { headers: HDR });
    if (!res.ok) return null;
    const html = await res.text();

    const validPeriode = [
      "harian",
      "mingguan",
      "bulanan",
      "total",
    ].includes(periode)
      ? periode
      : "harian";

    const at = html.indexOf(`id="rank-${validPeriode}"`);
    let blocks: string[] = [];
    if (at !== -1) {
      const rest = html.slice(at);
      const next = rest
        .slice(1)
        .search(/id="rank-(?:harian|mingguan|bulanan|total)"/);
      blocks =
        (next === -1 ? rest : rest.slice(0, next + 1)).match(
          /<article class="ls4">[\s\S]*?<\/article>/g
        ) || [];
    }

    const clean = (s: string) =>
      txt(s).replace(/^Baca\s+(?:Komik|Manga|Manhwa|Manhua)\s+/i, "");

    const comics = blocks
      .map((b) => {
        const title =
          clean(f(/<h4>[\s\S]*?title="([^"]*)"[\s\S]*?<\/h4>/, b) || "") ||
          clean(f(/<h4>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a><\/h4>/, b) || "");
        const rawLink = f(/<div class="ls4v">\s*<a href="([^"]+)"/, b) || "";
        const link = rawLink.startsWith("http")
          ? rawLink
          : `${KOMIKU_BASE}${rawLink}`;
        const image = (f(/data-src="([^"]+)"/, b) || "").replace(
          /([?&]resize=)[\d,]+(&quality=\d+)?/,
          "$1450,235&quality=60"
        );
        const chapter = txt(
          f(/<a href="[^"]+" class="ls24"[^>]*>([\s\S]*?)<\/a>/, b)
        );

        return { title, link, image, chapter };
      })
      .filter((c) => c.title && c.link !== KOMIKU_BASE);

    const pageNum = Math.max(1, page);
    const limitNum = Math.max(1, limit);
    const start = (pageNum - 1) * limitNum;
    const shown = comics.slice(start, start + limitNum);

    return {
      creator: "Komiku",
      comics: shown,
      pagination: {
        current_page: pageNum,
        per_page: limitNum,
        total: comics.length,
        has_more: start + limitNum < comics.length,
      },
    };
  } catch (e) {
    console.error("Komiku populer error:", e);
    return null;
  }
}
