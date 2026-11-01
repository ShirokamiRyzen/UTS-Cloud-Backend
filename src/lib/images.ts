import { env } from "../config/env";

const IMAGE_STRING_KEYS = new Set([
  "image",
  "cover",
  "thumbnail",
  "poster",
  "image_url",
  "cover_url",
]);

const IMAGE_ARRAY_KEYS = new Set(["images", "raw_images", "imagesproxy"]);

export function directImageUrl(value: unknown): unknown {
  if (typeof value !== "string" || value.length === 0) return value;

  if (value.startsWith("//")) return `https:${value}`;

  if (!/^https?:\/\//i.test(value)) {
    if (value.startsWith("/")) {
      return new URL(value, `${env.mangadexWebUrl}/`).toString();
    }
    return value;
  }

  return value;
}

export function directImageUrls<T>(input: T, key?: string): T {
  if (Array.isArray(input)) {
    if (key && IMAGE_ARRAY_KEYS.has(key)) {
      return input.map((item) =>
        typeof item === "string" ? directImageUrl(item) : directImageUrls(item)
      ) as T;
    }
    return input.map((item) => directImageUrls(item)) as T;
  }

  if (input && typeof input === "object") {
    const output: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(input as Record<string, unknown>)) {
      if (typeof childValue === "string" && IMAGE_STRING_KEYS.has(childKey)) {
        output[childKey] = directImageUrl(childValue);
      } else if (Array.isArray(childValue) && IMAGE_ARRAY_KEYS.has(childKey)) {
        output[childKey] = childValue.map((item) =>
          typeof item === "string" ? directImageUrl(item) : directImageUrls(item)
        );
      } else {
        output[childKey] = directImageUrls(childValue, childKey);
      }
    }
    return output as T;
  }

  return input;
}
