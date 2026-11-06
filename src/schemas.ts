import { t } from "elysia";

export const EmptyQuery = t.Object({});
export const EmptyResponse = t.Object({}, { additionalProperties: true });

export const ErrorSchema = t.Object(
  { error: t.String() },
  { examples: [{ error: "pesan kesalahan" }], description: "Format error standar" }
);

const NullableString = t.Union([t.String(), t.Null()]);
const OptionalNullableString = t.Optional(NullableString);

export const MangaDexId = t.String({
  minLength: 36,
  maxLength: 36,
  pattern:
    "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$",
  description: "ID MangaDex (UUID)",
});

export const SourceSchema = t.Union([t.Literal("cache"), t.Literal("scrape")]);
export const ReadingSourceSchema = t.Union([
  t.Literal("cache"),
  t.Literal("scrape"),
  t.Literal("free"),
]);

export const RegisterBody = t.Object(
  {
    username: t.String({
      minLength: 3,
      maxLength: 30,
      pattern: "^[a-z0-9_]+$",
      description: "Huruf kecil, angka, atau underscore",
    }),
    password: t.String({ minLength: 8, maxLength: 128 }),
    display_name: t.Optional(t.String({ maxLength: 100 })),
  },
  {
    examples: [
      {
      username: "user3",
      password: "rahasia123",
      display_name: "User Tiga",
      },
    ],
  }
);

export const LoginBody = t.Object(
  {
    username: t.String({ minLength: 1, maxLength: 30 }),
    password: t.String({ minLength: 1, maxLength: 128 }),
  },
  { examples: [{ username: "user1", password: "user123" }] }
);

export const ReaderSchema = t.Object(
  {
    id: t.Number(),
    username: t.String(),
    display_name: t.Optional(NullableString),
    balance: t.Number(),
    created_at: t.String(),
  },
  {
    additionalProperties: true,
    examples: [
      {
      id: 1,
      username: "user1",
      display_name: "User Satu",
      balance: 10000,
      created_at: "2026-01-01 10:00:00",
      },
    ],
  }
);

export const LoginResponse = t.Object(
  {
    token: t.String(),
    reader: ReaderSchema,
  },
  {
    examples: [
      {
        token: "<token-asli-dari-response-login>",
    reader: {
      id: 1,
      username: "user1",
      display_name: "User Satu",
      balance: 10000,
      created_at: "2026-01-01 10:00:00",
    },
      },
    ],
  }
);

export const MeResponse = t.Object(
  { reader: ReaderSchema },
  { examples: [{ reader: { id: 1, username: "user1", display_name: "User Satu", balance: 10000, created_at: "2026-01-01 10:00:00" } }] }
);

export const LibraryStatus = t.Union([
  t.Literal("want"),
  t.Literal("reading"),
  t.Literal("done"),
]);

export const LibraryCreateBody = t.Object(
  {
    comic_slug: MangaDexId,
    status: t.Optional(LibraryStatus),
    note: t.Optional(t.String({ maxLength: 500 })),
    comic_title: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
    cover_url: t.Optional(t.String({ minLength: 1, maxLength: 2048 })),
  },
  {
    examples: [
      {
        comic_slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
        status: "reading",
        note: "Baca ulang arc awal",
      },
    ],
  }
);

export const LibraryUpdateBody = t.Object(
  {
    status: t.Optional(LibraryStatus),
    note: t.Optional(t.String({ maxLength: 500 })),
  },
  { examples: [{ status: "done", note: "Sudah tamat" }] }
);

export const SlugParams = t.Object({
  slug: MangaDexId,
});

export const GenreParams = t.Object({
  genre: t.String({ minLength: 1, maxLength: 100 }),
});

export const LibraryItemSchema = t.Object(
  {
    id: t.Number(),
    reader_id: t.Number(),
    comic_slug: t.String(),
    comic_title: t.String(),
    cover_url: t.Optional(NullableString),
    note: t.Optional(NullableString),
    status: t.String(),
    created_at: t.String(),
  },
  { additionalProperties: true }
);

export const LibraryListResponse = t.Object(
  { items: t.Array(LibraryItemSchema) },
  { additionalProperties: true }
);

export const LibraryItemResponse = t.Object(
  { item: LibraryItemSchema },
  { additionalProperties: true }
);

export const MessageResponse = t.Object(
  { message: t.String() },
  { examples: [{ message: "operasi berhasil" }] }
);

export const BalanceResponse = t.Object(
  { balance: t.Number() },
  { examples: [{ balance: 15000 }] }
);

export const TopupBody = t.Object(
  {
    amount: t.Integer({ minimum: 1000, maximum: 1000000 }),
  },
  { examples: [{ amount: 5000 }] }
);

export const TransactionSchema = t.Object(
  {
    id: t.Number(),
    reader_id: t.Number(),
    type: t.Union([t.Literal("topup"), t.Literal("read"), t.Literal("unlock")]),
    amount: t.Number(),
    balance_after: t.Number(),
    reference: t.Optional(NullableString),
    created_at: t.String(),
  },
  { additionalProperties: true }
);

export const TransactionListResponse = t.Object(
  { items: t.Array(TransactionSchema) },
  { additionalProperties: true }
);

export const TopupResponse = t.Object(
  {
    balance: t.Number(),
    transaction: TransactionSchema,
  },
  {
    examples: [
      {
        balance: 15000,
        transaction: {
          id: 3,
          reader_id: 1,
          type: "topup",
          amount: 5000,
          balance_after: 15000,
          reference: "topup:simulasi",
          created_at: "2026-01-01 10:05:00",
        },
      },
    ],
  }
);

export const UnlockBody = t.Object(
  {
    comic_slug: MangaDexId,
    comic_title: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
  },
  { examples: [{ comic_slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7" }] }
);

export const UnlockSchema = t.Object(
  {
    id: t.Number(),
    reader_id: t.Number(),
    comic_slug: t.String(),
    comic_title: t.String(),
    price: t.Number(),
    created_at: t.String(),
  },
  { additionalProperties: true }
);

export const UnlockListResponse = t.Object(
  { items: t.Array(UnlockSchema) },
  { additionalProperties: true }
);

export const UnlockResponse = t.Object(
  {
    unlock: UnlockSchema,
    charge: t.Number(),
    balance: t.Number(),
    transaction: t.Optional(TransactionSchema),
  },
  {
    examples: [
      {
        unlock: {
          id: 1,
          reader_id: 1,
          comic_slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
          comic_title: "Solo Leveling: Arise",
          price: 1000,
          created_at: "2026-01-01 10:10:00",
        },
        charge: 1000,
        balance: 14000,
      },
    ],
  }
);

export const ReadingBody = t.Object(
  {
    comic_slug: MangaDexId,
    chapter_slug: MangaDexId,
    bulk: t.Optional(t.Boolean()),
  },
  {
    examples: [
      {
        comic_slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
        chapter_slug: "2c7ff917-1171-42fe-9405-0b966fc8076b",
      },
    ],
  }
);

export const ReadingPurchaseSchema = t.Object({
  slug: t.String(),
  title: t.String(),
  source: ReadingSourceSchema,
  price: t.Number(),
});

export const ReadingQuoteResponse = t.Object({
  target: t.String(),
  target_read: t.Boolean(),
  unlocked: t.Boolean(),
  chapters: t.Array(ReadingPurchaseSchema),
  total: t.Number(),
  balance: t.Number(),
});

export const ReadingSchema = t.Object(
  {
    id: t.Number(),
    reader_id: t.Number(),
    comic_slug: t.String(),
    chapter_slug: t.String(),
    source: ReadingSourceSchema,
    pages: t.Number(),
    bandwidth_mb: t.Number(),
    charge: t.Number(),
    created_at: t.String(),
  },
  { additionalProperties: true }
);

export const ReadingListResponse = t.Object(
  { items: t.Array(ReadingSchema) },
  { additionalProperties: true }
);

export const ReadingResponse = t.Object(
  {
    reading: ReadingSchema,
    images: t.Array(t.String()),
    source: ReadingSourceSchema,
    charge: t.Number(),
    balance: t.Number(),
    pages: t.Number(),
    bandwidth_mb: t.Number(),
    purchased: t.Optional(t.Array(ReadingPurchaseSchema)),
  },
  {
    examples: [
      {
        reading: {
          id: 1,
          reader_id: 1,
          comic_slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
          chapter_slug: "2c7ff917-1171-42fe-9405-0b966fc8076b",
          source: "scrape",
          pages: 61,
          bandwidth_mb: 24.4,
          charge: 500,
          created_at: "2026-01-01 10:15:00",
        },
        images: [
          "https://cmdxd98sb0x3yprd.mangadex.network/data/833fc7bbf31885f8a24f139636a60962/1-231a1a1aa4c677484e7ed1e74dfef723a6d50542dc4784c06a33fdc658d53872.png",
        ],
        source: "scrape",
        charge: 500,
        balance: 9500,
        pages: 61,
        bandwidth_mb: 24.4,
      },
    ],
  }
);

const SourceCountSchema = t.Object({
  scrape: t.Number(),
  cache: t.Number(),
  free: t.Number(),
});

export const UsageResponse = t.Object(
  {
    by_source: SourceCountSchema,
    totals: t.Object({
      chapters: t.Number(),
      pages: t.Number(),
      bandwidth_mb: t.Number(),
      charge: t.Number(),
    }),
    unlocks: t.Number(),
    per_comic: t.Array(
      t.Object(
        {
          comic_slug: t.String(),
          chapters: t.Number(),
          pages: t.Number(),
          bandwidth_mb: t.Number(),
          charge: t.Number(),
          scrape: t.Number(),
          cache: t.Number(),
          free: t.Number(),
        },
        { additionalProperties: true }
      )
    ),
  },
  { additionalProperties: true }
);

export const BillingResponse = t.Object(
  {
    by_type: t.Array(
      t.Object({
        type: t.Union([t.Literal("topup"), t.Literal("read"), t.Literal("unlock")]),
        count: t.Number(),
        subtotal: t.Number(),
      })
    ),
    total_spent: t.Number(),
    total_topup: t.Number(),
    balance: t.Number(),
  },
  {
    examples: [
      {
        by_type: [
          { type: "topup", count: 1, subtotal: 5000 },
          { type: "read", count: 1, subtotal: 500 },
          { type: "unlock", count: 1, subtotal: 1000 },
        ],
        total_spent: 1500,
        total_topup: 5000,
        balance: 13500,
      },
    ],
  }
);

export const RatesResponse = t.Object(
  {
    currency: t.String(),
    read_from_scrape: t.Number(),
    read_from_cache: t.Number(),
    unlock_comic: t.Number(),
    bandwidth_mb_per_page: t.Number(),
  },
  {
    examples: [
      {
        currency: "IDR",
        read_from_scrape: 500,
        read_from_cache: 200,
        unlock_comic: 1000,
        bandwidth_mb_per_page: 0.4,
      },
    ],
  }
);

export const CacheStatsResponse = t.Object(
  {
    hit: t.Number(),
    miss: t.Number(),
    hit_ratio: t.Number(),
    keys: t.Number(),
    ttl_seconds: t.Number(),
    redis: t.String(),
    connected: t.Boolean(),
  },
  {
    examples: [
      {
        hit: 4,
        miss: 2,
        hit_ratio: 0.6667,
        keys: 2,
        ttl_seconds: 3600,
        redis: "ready",
        connected: true,
      },
    ],
  }
);

export const CacheClearResponse = t.Object(
  {
    deleted: t.Number(),
    message: t.String(),
  },
  { examples: [{ deleted: 2, message: "cache komik dikosongkan" }] }
);

export const ComicItemSchema = t.Object(
  {
    title: t.String(),
    link: t.Optional(NullableString),
    slug: t.Optional(NullableString),
    image: t.Optional(NullableString),
    poster: t.Optional(NullableString),
    thumbnail: t.Optional(NullableString),
    chapter: t.Optional(NullableString),
    time_ago: t.Optional(NullableString),
    type: t.Optional(NullableString),
    genre: t.Optional(NullableString),
    description: t.Optional(NullableString),
  },
  {
    additionalProperties: true,
    examples: [
      {
        title: "Solo Leveling: Arise",
        link: "https://mangadex.org/title/83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
        slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
        image:
          "https://uploads.mangadex.org/covers/83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7/8adc4d87-41c4-4f8b-a800-d0fccf9b10c5.jpg.512.jpg",
        poster:
          "https://uploads.mangadex.org/covers/83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7/8adc4d87-41c4-4f8b-a800-d0fccf9b10c5.jpg.512.jpg",
        thumbnail:
          "https://uploads.mangadex.org/covers/83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7/8adc4d87-41c4-4f8b-a800-d0fccf9b10c5.jpg.512.jpg",
        chapter: null,
        time_ago: "2024-06-21T12:57:52+00:00",
        type: "Manga",
        genre:
          "Monsters, Action, Long Strip, Adventure, Magic, Drama, Fantasy, Web Comic, Supernatural, Full Color",
        description:
          "Webtoon series based on the game \"Solo Leveling: Arise\", this spin-off is set around the original series and is focused on various characters.",
      },
    ],
  }
);

export const ChapterItemSchema = t.Object(
  {
    chapter: t.Optional(t.String()),
    title: t.String(),
    slug: t.String(),
    link: t.String(),
    date: OptionalNullableString,
  },
  { additionalProperties: true }
);

export const MangaListResponse = t.Object(
  {
    creator: t.Optional(NullableString),
    source: SourceSchema,
    comics: t.Optional(t.Array(ComicItemSchema)),
    recommendations: t.Optional(t.Array(ComicItemSchema)),
    pagination: t.Optional(t.Any()),
    count: t.Optional(t.Number()),
    generated_at: t.Optional(t.String()),
    based_on: t.Optional(t.String()),
  },
  { additionalProperties: true }
);

export const MangaSearchResponse = t.Object(
  {
    status: t.Optional(t.Boolean()),
    creator: t.Optional(NullableString),
    message: t.Optional(t.String()),
    q: t.Optional(t.String()),
    url: t.Optional(t.String()),
    total: t.Optional(t.Number()),
    data: t.Optional(t.Array(ComicItemSchema)),
    source: SourceSchema,
  },
  { additionalProperties: true }
);

export const MangaGenresResponse = t.Object(
  {
    status: t.Optional(t.Boolean()),
    creator: t.Optional(NullableString),
    message: t.Optional(t.String()),
    data: t.Optional(
      t.Array(t.Object({ value: t.String(), name: t.String() }))
    ),
    source: SourceSchema,
  },
  { additionalProperties: true }
);

export const MangaDetailResponse = t.Object(
  {
    status: t.Optional(t.Boolean()),
    creator: t.Optional(NullableString),
    message: t.Optional(t.String()),
    slug: t.String(),
    title: t.String(),
    title_indonesian: t.Optional(NullableString),
    image: t.Optional(NullableString),
    cover: t.Optional(NullableString),
    thumbnail: t.Optional(NullableString),
    synopsis: t.Optional(NullableString),
    synopsis_full: t.Optional(NullableString),
    summary: t.Optional(NullableString),
    metadata: t.Optional(t.Any()),
    details: t.Optional(t.Any()),
    genres: t.Optional(
      t.Array(t.Object({ name: t.String(), slug: t.String() }, { additionalProperties: true }))
    ),
    chapters: t.Array(ChapterItemSchema),
    total_chapters: t.Optional(t.Number()),
    source: SourceSchema,
  },
  {
    additionalProperties: true,
    examples: [
      {
        status: true,
        slug: "83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7",
        title: "Solo Leveling: Arise",
        image:
          "https://uploads.mangadex.org/covers/83ff1ad8-7ec5-4134-a8a1-40f1b37a4cc7/8adc4d87-41c4-4f8b-a800-d0fccf9b10c5.jpg.512.jpg",
        chapters: [
          {
            chapter: "Chapter 1",
            title: "Chapter 1",
            slug: "2c7ff917-1171-42fe-9405-0b966fc8076b",
            link: "https://mangadex.org/chapter/2c7ff917-1171-42fe-9405-0b966fc8076b",
            date: "2024-07-15",
          },
        ],
        total_chapters: 1,
        source: "cache",
      },
    ],
  }
);

export const MangaListQuery = t.Object({
  page: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});

export const MangaPopularQuery = t.Object({
  page: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
  periode: t.Optional(
    t.Union([t.Literal("harian"), t.Literal("mingguan"), t.Literal("bulanan"), t.Literal("total")])
  ),
});

export const MangaRecommendedQuery = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});

export const MangaSearchQuery = t.Object({
  q: t.String({ minLength: 1, maxLength: 120 }),
  page: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});

export const MangaGenreQuery = t.Object({
  page: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});
