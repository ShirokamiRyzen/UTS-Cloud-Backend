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

const summarize = (title: string, synopsis: string): string => [
  "Cerita " + title,
  ...String(synopsis)
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 5),
].join("\n");

export async function fetchKomikuShow(
  slugOrBaseUrl: string,
  maybeSlug?: string
) {
  let slug = slugOrBaseUrl;
  if (
    slugOrBaseUrl.startsWith("http://") ||
    slugOrBaseUrl.startsWith("https://")
  ) {
    slug = maybeSlug || "";
  }
  slug = slug
    .replace(/^https?:\/\/[^/]+\/manga\//, "")
    .replace(/^\//, "")
    .replace(/\/$/, "");

  try {
    const url = `${KOMIKU_BASE}/manga/${slug}/`;
    const res = await fetch(url, { headers: HDR });
    if (!res.ok) return null;
    const html = await res.text();

    const info: Record<string, string> = {};
    for (const tr of html.match(
      /<tr>\s*<td>([^<]*):<\/td>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>/g
    ) || []) {
      info[txt(f(/<td>([^<]*):<\/td>/, tr))] = tr;
    }
    const cell = (label: string) =>
      txt(
        f(
          /<td>[\s\S]*?<\/td>\s*<td>([\s\S]*?)<\/td>/,
          info[label] ||
            Object.entries(info).find(([k]) =>
              k.toLowerCase().includes(label.toLowerCase())
            )?.[1]
        )
      ) || null;

    const genreBlock = f(/<ul class="genre">([\s\S]*?)<\/ul>/, html) || "";
    const genreMatches =
      genreBlock.match(
        /<li class="genre"><a href="\/genre\/[^"]*">([\s\S]*?)<\/a><\/li>/g
      ) || [];
    const genres = genreMatches.map((g) => ({
      name: txt(g),
      slug: f(/href="\/genre\/([^"/]+)\//, g) || "",
    }));

    const chapterMatches =
      html.match(/<tr itemprop="itemListElement"[\s\S]*?<\/tr>/g) ||
      html.match(/<tr[^>]*>[\s\S]*?<td class="judulseries">[\s\S]*?<\/tr>/g) ||
      [];

    const chapters = chapterMatches.map((tr) => {
      const a = f(/<a href="([^"]*)"/, tr) || "";
      const rawTitle =
        f(/<span itemprop="name"[^>]*>([\s\S]*?)<\/span>/, tr) ||
        f(/<a[^>]*>([\s\S]*?)<\/a>/, tr) ||
        "";
      const date =
        txt(f(/<td class="tanggalseries">([\s\S]*?)<\/td>/, tr)) ||
        txt(f(/<td class="tanggal[^"]*">([\s\S]*?)<\/td>/, tr)) ||
        null;
      const cleanSlug = a.replace(/^\//, "").replace(/\/$/, "");
      const fullTitle = txt(rawTitle);
      const chNum = fullTitle.replace(/^Chapter\s+/i, "").trim();
      return {
        chapter: fullTitle.startsWith("Chapter")
          ? fullTitle
          : `Chapter ${chNum}`,
        title: fullTitle,
        slug: cleanSlug,
        link: a.startsWith("/") ? a : `/${a}`,
        date,
      };
    });

    const title =
      txt(f(/<h1[^>]*itemprop="name"[^>]*>([\s\S]*?)<\/h1>/, html)) ||
      txt(f(/<h1[^>]*>([\s\S]*?)<\/h1>/, html)) ||
      slug;

    const rawCover =
      f(/<div class="ims">\s*<img src="([^"]+)"/, html) ||
      f(/<meta property="og:image" content="([^"]+)"/, html);
    const cover = rawCover
      ? rawCover.replace(/([?&]resize=)[\d,]+(&quality=\d+)?/, "$1450,235&quality=60")
      : "";

    const synopsis =
      txt(f(/<p class="desc" itemprop="description">([\s\S]*?)<\/p>/, html)) ||
      txt(f(/<p class="desc">([\s\S]*?)<\/p>/, html)) ||
      "";

    const titleIndonesian =
      cell("Judul Alternatif") || cell("Judul Indonesia") || "";

    const metadata = {
      type: cell("Jenis Komik") || cell("Tipe") || null,
      author: cell("Pengarang") || cell("Author") || null,
      status: cell("Status") || null,
      concept: cell("Konsep Cerita") || cell("Tema") || null,
      age_rating: cell("Rating") || cell("Umur") || null,
      reading_direction: cell("Cara Baca") || null,
    };

    return {
      status: true,
      creator: "Komiku",
      message: "success",
      slug,
      title,
      title_indonesian: titleIndonesian,
      image: cover,
      cover,
      thumbnail: cover,
      synopsis,
      synopsis_full: synopsis,
      summary: synopsis ? summarize(title, synopsis) : null,
      background_story: "",
      metadata,
      details: {
        indonesian_title: titleIndonesian,
        type: metadata.type,
        concept: metadata.concept,
        author: metadata.author,
        status: metadata.status,
        reading_direction: metadata.reading_direction,
      },
      genres,
      chapters,
      total_chapters: chapters.length,
      similar_manga: [],
    };
  } catch (e) {
    console.error(`Komiku show ${slug} error:`, e);
    return null;
  }
}
