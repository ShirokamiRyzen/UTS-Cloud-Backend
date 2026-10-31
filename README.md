# UTS Cloud Computing - Komiku Prabayar API

REST API baca komik prabayar dengan saldo rupiah untuk menunjukkan utility computing. Stack: ElysiaJS (Bun + TypeScript), MariaDB (mysql2 pool), Redis (ioredis), dan klien MangaDex API di `src/mangadex/` yang dipanggil lewat adapter tipis. Tidak ada scraping HTML, jadi tidak terhalang Cloudflare.

## Fitur

- Endpoint publik data MangaDex: terbaru, populer, rekomendasi, pencarian, genre, detail, dan proxy gambar.
- Cache-aside Redis dengan TTL `CACHE_TTL_SECONDS` (default 3600 detik), throttle scrape, lock `SET NX`, hit/miss counter.
- Proxy gambar hanya untuk host MangaDex (allowlist), streaming, tanpa menyimpan biner di Redis.
- Auth JWT, rak komik, saldo, topup simulasi, unlock judul, metering pembacaan, usage, billing, dan statistik cache.
- Schema database dibuat otomatis saat server start.
- Dokumentasi OpenAPI interaktif di `/openapi`.

## Struktur

```text
.
├── src/
│ ├── adapters/mangadex.ts # adapter tipis ke MangaDex API
│   ├── cache/komiku-cache.ts    # cache-aside, lock, throttle, stats
│   ├── config/env.ts            # konfigurasi .env
│   ├── config/rates.ts          # tarif scrape/cache/unlock
│   ├── db/index.ts              # pool MariaDB + transaksi
│   ├── lib/                     # error, uang, row mapper, gambar
│ ├── mangadex/ # klien API + mapper data MangaDex
│ ├── plugins/auth.ts # JWT + auth guard
│ ├── routes/ # Auth, Komik, Library, Balance, Metering, Billing, Cache
│   ├── scripts/seed-demo.ts     # seed akun demo
│   └── index.ts                 # komposisi app + startup
├── schema.sql                   # dijalankan otomatis
├── docker-compose.yml           # MariaDB + Redis
├── requests.http                # skenario demo berurutan
├── .env.example
└── package.json
```

## Setup dan run

Prasyarat: Bun 1.x dan Docker.

```bash
# .env sudah disediakan; atau salin .env.example menjadi .env lalu sesuaikan
bun install
docker compose up -d
docker compose exec app bun run seed:demo
docker compose logs -f app
```

Buka:

- API: `http://localhost:3000`
- Dokumentasi OpenAPI: `http://localhost:3000/openapi`

Akun demo: username `demo`, password `demo12345`, saldo Rp10.000. Jalankan ulang `docker compose exec app bun run seed:demo` untuk mengembalikan saldo demo ke Rp10.000.

`docker-compose.yml` memakai image `oven/bun:1` tanpa Dockerfile/build. Seluruh folder proyek di-bind mount ke `/app`, jadi kode di host langsung dipakai container dan tidak perlu rebuild image. Data MariaDB dan Redis disimpan di named volume `mariadb_data` dan `redis_data`. Setelah mengubah kode, cukup restart container aplikasi:

```bash
docker compose restart app
```

Untuk menjalankan API langsung di host (hot reload):

```bash
docker compose up -d mariadb redis
bun run dev
```

## Sumber data MangaDex

Semua data komik berasal dari [MangaDex API](https://api.mangadex.org/docs/). `comic_slug` dan `chapter_slug` sekarang berupa ID MangaDex (UUID), bukan slug Komiku. Pengaturan yang tersedia di `.env`:

- `MANGADEX_LANGUAGES` urutan bahasa terjemahan yang diprioritaskan (default `id,en`).
- `MANGADEX_MIN_INTERVAL_MS` jeda antar request API agar aman di bawah batas 5 request/detik (default `250`).
- `MANGADEX_MAX_CHAPTERS` batas chapter yang diambil saat membuka detail (default `1000`).
- `MANGADEX_USER_AGENT` User-Agent aplikasi; wajib diisi identitas asli, jangan menyamar sebagai browser.

Gambar chapter diambil lewat MangaDex@Home dan tetap diproksikan melalui `/komiku/image`; host `*.mangadex.network` sudah masuk allowlist. Chapter tanpa nomor (null/kosong) difilter, sedangkan chapter yang hanya tersedia sebagai tautan eksternal tetap ditampilkan dengan `external_url` dan tidak bisa dibeli/dibaca di aplikasi. Hormati [Acceptable Usage Policy MangaDex](https://api.mangadex.org/docs/): kredit MangaDex/scanlation group dan jangan menjual akses konten dari API mereka.

## Tarif dan aturan biaya

- Baca chapter dari scrape baru: Rp500.
- Baca chapter dari cache: Rp200.
- Chapter yang pernah dibaca: gratis saat dibaca ulang. Pembelian akses judul tidak membebaskan chapter.
- Buka akses judul: Rp1.000 sekali bayar; chapter tetap dibeli terpisah.
- Estimasi bandwidth: `pages × 0.4 MB`.

Biaya dipotong dalam transaksi DB yang sama dengan pencatatan `readings` dan `transactions`, memakai `SELECT ... FOR UPDATE` pada baris reader. Jika saldo kurang, respons `402` dan tidak ada catatan yang dibuat.

## Skenario demo

Buka `requests.http` di REST Client (VS Code/IntelliJ) lalu jalankan request berurutan. Ganti `@comicSlug` dan `@chapterSlug` dengan ID MangaDex (UUID) yang valid; ambil dari respons `/komiku/latest` atau `/komiku/search`. Alur:

1. Login untuk mendapatkan token.
2. CRUD rak komik.
3. Topup saldo.
4. Baca chapter pertama (biaya penuh).
5. Baca chapter yang sama (gratis).
6. Buka akses judul.
7. Lihat usage, billing, dan statistik cache.

## Contoh fetch dan JWT

Endpoint publik (tanpa token): `/komiku/*`, `/auth/register`, `/auth/login`, `/billing/rates`. Endpoint lain wajib mengirim header:

```http
Authorization: Bearer <token>
```

Ambil token dulu dari login, lalu pakai token itu. JWT bersifat stateless: jika `JWT_SECRET` diganti atau server dijalankan dengan secret berbeda, token lama otomatis tidak valid dan harus login ulang.

**PowerShell**

```powershell
$login = Invoke-RestMethod -Method Post http://localhost:3000/auth/login `
  -ContentType "application/json" `
  -Body '{"username":"demo","password":"demo12345"}'

$token = $login.token
Invoke-RestMethod http://localhost:3000/cache/stats `
  -Headers @{ Authorization = "Bearer $token" }
```

**curl**

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"demo","password":"demo12345"}' | jq -r .token)

curl -s http://localhost:3000/cache/stats \
  -H "Authorization: Bearer $TOKEN"
```

**JavaScript / Bun**

```ts
const base = "http://localhost:3000";

const loginResponse = await fetch(`${base}/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ username: "demo", password: "demo12345" }),
});
const login = await loginResponse.json();
if (!loginResponse.ok) throw new Error(login.error);

const statsResponse = await fetch(`${base}/cache/stats`, {
  headers: { Authorization: `Bearer ${login.token}` },
});
console.log(statsResponse.status, await statsResponse.json());
```

Jika mendapat `401 {"error":"token tidak valid atau tidak ada"}`, periksa: header bernama `Authorization`, ada spasi setelah `Bearer`, token disalin utuh tanpa tanda kutip, token berasal dari server/.env yang sama, dan belum kedaluwarsa (`JWT_EXPIRES_IN=7d`). Setelah mengubah `.env`, restart server lalu login lagi.

## Redis mati

Jika Redis tidak tersedia, API tetap berjalan: cache dilewati, data diambil langsung dari MangaDex, source pada metering menjadi `scrape`, dan warning dicatat di log. Endpoint meter/billing tetap berjalan.

## Catatan keamanan

- Proxy gambar memvalidasi skema, host (allowlist `IMAGE_ALLOWED_HOSTS`), port, kredensial URL, dan redirect agar tidak menjadi SSRF.
- Semua query MariaDB memakai placeholder parameter.
- Password di-hash dengan `Bun.password`.
- Uang disimpan sebagai `BIGINT` rupiah.
