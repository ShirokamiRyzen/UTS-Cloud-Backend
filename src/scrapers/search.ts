const domain = process.env.KOMIKU || "komiku.org";
const KOMIKU_BASE = `https://${domain.replace(/^https?:\/\//, "")}`;
const KOMIKU_API = `https://api.${domain.replace(/^https?:\/\//, "")}`;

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

export async function fetchKomikuSearch(
  query: string,
  page?: number | string,
  limit?: number | string
): Promise<any>;
export async function fetchKomikuSearch(
  baseUrl: string,
  query: string,
  page?: number | string,
  limit?: number | string
): Promise<any>;
export async function fetchKomikuSearch(
  arg1: string,
  arg2?: string | number,
  arg3?: number | string,
  arg4?: number | string
) {
  let query = "";
  let page = 1;
  let limit = 20;

  if (
    typeof arg2 === "string" &&
    (arg1.startsWith("http://") || arg1.startsWith("https://"))
  ) {
    query = arg2;
    page = Number(arg3) || 1;
    limit = Number(arg4) || 20;
  } else {
    query = arg1;
    page = Number(arg2) || 1;
    limit = Number(arg3) || 20;
  }

  try {
    const q = query.trim();
    if (!q) return null;

    const url = `${KOMIKU_API}/?post_type=manga&s=${encodeURIComponent(q)}`;
    const referer = `${KOMIKU_BASE}/?s=${encodeURIComponent(q)}&post_type=manga`;

    const res = await fetch(url, {
      headers: { ...HDR, Referer: referer },
    });
    if (!res.ok) return null;
    const html = await res.text();

    const blocks =
      html.match(/<div class="bge">[\s\S]*?(?=<div class="bge">|$)/g) || [];

    const data = blocks
      .map((b) => {
        const href = f(/<a href="([^"]+)"/, b) || "";
        const info = txt(f(/<div class="tpe1_inf">([\s\S]*?)<\/div>/, b));
        const thumbnail = ent(f(/<img src="([^"]+)"/, b)) || "";
        return {
          title: txt(f(/<h3>([\s\S]*?)<\/h3>/, b)),
          altTitle: f(/data-alt="([^"]*)"/, b) || null,
          slug: href.replace(/^\/manga\//, "").replace(/\/$/, ""),
          href,
          link: href,
          image: thumbnail,
          poster: thumbnail,
          thumbnail,
          type: info.split(/\s+/)[0] || null,
          genre: info.replace(/^\S+\s*/, "") || null,
          description:
            txt(f(/<span class="judul2">([\s\S]*?)<\/span>/, b)) ||
            txt(f(/<p>([\s\S]*?)<\/p>/, b)) ||
            null,
        };
      })
      .filter((c) => c.title && c.slug);

    return {
      status: true,
      creator: "Komiku",
      message: "Berhasil mendapatkan hasil pencarian",
      q,
      url: referer,
      total: data.length,
      data,
    };
  } catch (e) {
    console.error("Komiku search error:", e);
    return null;
  }
}
