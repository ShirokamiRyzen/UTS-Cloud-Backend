import { env } from "../config/env";
import { ApiError } from "./errors";

export const IMAGE_PROXY_PATH = "/komiku/image";

const IMAGE_STRING_KEYS = new Set([
  "image",
  "cover",
  "thumbnail",
  "poster",
  "image_url",
  "cover_url",
]);

const IMAGE_ARRAY_KEYS = new Set(["images", "raw_images", "imagesproxy"]);

export function proxyImageUrl(value: unknown): unknown {
  if (typeof value !== "string" || value.length === 0) return value;
  if (value.startsWith(`${IMAGE_PROXY_PATH}?`)) return value;

  let absolute = value;
  if (value.startsWith("//")) {
    absolute = `https:${value}`;
  } else if (!/^https?:\/\//i.test(value)) {
if (value.startsWith("/")) {
absolute = new URL(value, `${env.mangadexWebUrl}/`).toString();
} else {
      return value;
    }
  }

  return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(absolute)}`;
}

export function proxyImages<T>(input: T, key?: string): T {
  if (Array.isArray(input)) {
    if (key && IMAGE_ARRAY_KEYS.has(key)) {
      return input.map((item) =>
        typeof item === "string" ? proxyImageUrl(item) : proxyImages(item)
      ) as T;
    }
    return input.map((item) => proxyImages(item)) as T;
  }

  if (input && typeof input === "object") {
    const output: Record<string, unknown> = {};
    for (const [childKey, childValue] of Object.entries(input as Record<string, unknown>)) {
      if (typeof childValue === "string" && IMAGE_STRING_KEYS.has(childKey)) {
        output[childKey] = proxyImageUrl(childValue);
      } else if (Array.isArray(childValue) && IMAGE_ARRAY_KEYS.has(childKey)) {
        output[childKey] = childValue.map((item) =>
          typeof item === "string" ? proxyImageUrl(item) : proxyImages(item)
        );
      } else {
        output[childKey] = proxyImages(childValue, childKey);
      }
    }
    return output as T;
  }

  return input;
}

export function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return env.imageAllowedHosts.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
}

export function assertAllowedImageUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError(400, "url gambar tidak valid");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ApiError(403, "protokol gambar tidak diizinkan");
  }

  if (url.username || url.password) {
    throw new ApiError(403, "url gambar tidak diizinkan");
  }

  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new ApiError(403, "port gambar tidak diizinkan");
  }

  if (!isAllowedImageHost(url.hostname)) {
    throw new ApiError(403, "host gambar tidak diizinkan");
  }

  return url;
}
