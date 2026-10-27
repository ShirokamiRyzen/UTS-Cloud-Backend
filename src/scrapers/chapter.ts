const domain = process.env.KOMIKU || "komiku.org";
const KOMIKU_BASE = `https://${domain.replace(/^https?:\/\//, "")}`;

const BACKEND_BASE = (
  process.env.APP_URL ||
  process.env.BACKEND_URL ||
  process.env.PUBLIC_URL ||
  "https://stream.debian.web.id"
).replace(/\/$/, "");

const HDR: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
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

export async function fetchKomikuChapter(
  segmentOrBaseUrl: string,
  maybeSegment?: string
) {
  let segment = segmentOrBaseUrl;
  if (
    segmentOrBaseUrl.startsWith("http://") ||
    segmentOrBaseUrl.startsWith("https://")
  ) {
    segment = maybeSegment || "";
  }
  const slug = segment
    .replace(/^https?:\/\/[^/]+\//, "")
    .replace(/^\//, "")
    .replace(/\/$/, "");

  try {
    const url = `${KOMIKU_BASE}/${slug}/`;
    const res = await fetch(url, { headers: HDR });
    if (!res.ok) return null;
    const html = await res.text();

    const slugOf = (p: string | null) =>
      String(p || "")
        .replace(/^https?:\/\/[^/]+\//, "")
        .replace(/^\//, "")
        .replace(/\/$/, "");

    // Navigation extraction
    const prevPath =
      f(/<a[^>]+href="([^"]+)"[^>]*aria-label="Prev"/i, html) ||
      f(/<a[^>]+aria-label="Prev"[^>]*href="([^"]+)"/i, html) ||
      f(/<a[^>]+href="([^"]+)"[^>]*class="rl"[^>]*>[\s\S]*?caret-left/i, html) ||
      null;

    const nextPath =
      f(/<a[^>]+href="([^"]+)"[^>]*aria-label="Next"/i, html) ||
      f(/<a[^>]+aria-label="Next"[^>]*href="([^"]+)"/i, html) ||
      f(/<a[^>]+href="([^"]+)"[^>]*class="rl"[^>]*>[\s\S]*?caret-right/i, html) ||
      f(/<a[^>]+href="([^"]+)"[^>]*class="[^"]*next[^"]*"/i, html) ||
      null;

    const seriesMatch =
      f(/link_series:\s*"\\\/manga\\\/([^"\\]+)/, html) ||
      f(/href="https?:\/\/[^/]+\/manga\/([^"/]+)\//, html) ||
      f(/href="\/manga\/([^"/]+)\//, html);
    const chapterList = seriesMatch || null;

    // Chapter Images extraction
    const seen = new Set<string>();
    const images: string[] = [];

    const start = html.indexOf('id="Baca_Komik"');
    if (start !== -1) {
      const end = html.indexOf("</section>", start);
      const zone =
        end !== -1 ? html.slice(start, end) : html.slice(start, start + 500000);
      const matches = [...zone.matchAll(/<img[^>]+src="([^">]+)"/g)];
      for (const m of matches) {
        const src = ent(m[1]).trim();
        if (
          /^https?:\/\//i.test(src) &&
          !src.includes("komiku-promosi") &&
          !src.includes("/asset/") &&
          !seen.has(src)
        ) {
          seen.add(src);
          images.push(src);
        }
      }
    }

    // Fallback if id="Baca_Komik" was not found or yielded 0 images
    if (images.length === 0) {
      const matches = [...html.matchAll(/<img[^>]+src="([^">]+)"/g)];
      for (const m of matches) {
        const src = ent(m[1]).trim();
        if (
          /^https?:\/\//i.test(src) &&
          (src.includes("/upload") || m[0].includes("klazy")) &&
          !src.includes("komiku-promosi") &&
          !src.includes("/asset/") &&
          !seen.has(src)
        ) {
          seen.add(src);
          images.push(src);
        }
      }
    }

    if (images.length === 0) {
      return null;
    }

    // Titles
    const title =
      txt(f(/<h1[^>]*itemprop="name"[^>]*>([\s\S]*?)<\/h1>/, html)) ||
      txt(f(/<h1[^>]*>([\s\S]*?)<\/h1>/, html)) ||
      slug;

    const mangaTitle =
      f(/series:\s*"([^"]+)"/, html) ||
      title.replace(/^Komik\s+/i, "").replace(/\s+Chapter\s+.*$/i, "").trim() ||
      title;

    const chapterMatch = f(/chapter:\s*"([^"]+)"/, html);
    const chapterTitle = chapterMatch
      ? `Chapter ${chapterMatch}`
      : f(/data-chapter-title="([^"]*)"/, html) ||
        txt(f(/<span>([^<]*Chapter[^<]*)<\/span>/, html)) ||
        title;

    const prevSlug = prevPath && prevPath !== "#" ? slugOf(prevPath) : null;
    const nextSlug = nextPath && nextPath !== "#" ? slugOf(nextPath) : null;

    const proxiedImages = images.map(
      (img) => `${BACKEND_BASE}/comic/image-proxy?url=${encodeURIComponent(img)}`
    );

    return {
      status: true,
      creator: "Komiku",
      message: "success",
      title,
      manga_title: mangaTitle,
      chapter_title: chapterTitle,
      images: proxiedImages,
      imagesproxy: proxiedImages,
      raw_images: images,
      total_images: images.length,
      navigation: {
        previous: prevSlug,
        next: nextSlug,
        previousChapter: prevSlug,
        nextChapter: nextSlug,
        chapterList,
      },
    };
  } catch (e) {
    console.error(`Komiku chapter ${slug} error:`, e);
    return null;
  }
}
