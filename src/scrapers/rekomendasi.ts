import { fetchKomikuPopuler } from "./populer";

const domain = process.env.KOMIKU || "komiku.org";
const KOMIKU_BASE = `https://${domain.replace(/^https?:\/\//, "")}`;

export async function fetchKomikuRekomendasi(
  limitOrBaseUrl: number | string = 20,
  maybeLimit?: number | string
) {
  let limit = 20;
  if (
    typeof limitOrBaseUrl === "string" &&
    (limitOrBaseUrl.startsWith("http://") || limitOrBaseUrl.startsWith("https://"))
  ) {
    limit = Number(maybeLimit) || 20;
  } else {
    limit = Number(limitOrBaseUrl) || 20;
  }

  try {
    const popular = await fetchKomikuPopuler(1, limit);
    const list = popular?.comics || [];
    const recommendations = list.slice(0, limit).map((c: any, i: number) => ({
      title: c.title,
      link: c.link?.replace(KOMIKU_BASE, "") || c.link,
      image: c.image,
      chapter: c.chapter,
      recommendation_score: Number((9.5 - i * 0.1).toFixed(2)),
      reason: "Popular comic",
    }));

    return {
      creator: "Komiku",
      based_on: "popular_comics",
      recommendations,
      count: recommendations.length,
      generated_at: new Date().toISOString(),
    };
  } catch (e) {
    console.error("Komiku rekomendasi error:", e);
    return null;
  }
}
