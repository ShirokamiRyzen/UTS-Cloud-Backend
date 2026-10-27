# UTS Cloud Computing - Komiku Prabayar API

REST API baca komik prabayar dengan saldo rupiah untuk menunjukkan utility computing. Stack: ElysiaJS (Bun + TypeScript), MariaDB (mysql2 pool), Redis (ioredis), dan scraper komiku.org di `src/scrapers/` yang dipanggil lewat adapter tipis.

## Fitur

- Endpoint publik scrape Komiku: terbaru, populer, rekomendasi, pencarian, genre, detail, dan proxy gambar.
- Cache-aside Redis dengan TTL `CACHE_TTL_SECONDS` (default 3600 detik), throttle scrape, lock `SET NX`, hit/miss counter.
- Proxy gambar hanya untuk host Komiku (allowlist), streaming, tanpa menyimpan biner di Redis.
- Auth JWT, rak komik, saldo, topup simulasi, unlock judul, metering pembacaan, usage, billing, dan statistik cache.
- Schema database dibuat otomatis saat server start.
- Dokumentasi OpenAPI interaktif di `/openapi`.

## Struktur

```text
.
├── src/
│   ├── adapters/komiku.ts       # adapter tipis ke scraper
│   ├── cache/komiku-cache.ts    # cache-aside, lock, throttle, stats
│   ├── config/env.ts            # konfigurasi .env
│   ├── config/rates.ts          # tarif scrape/cache/unlock
│   ├── db/index.ts              # pool MariaDB + transaksi
│   ├── lib/                     # error, uang, row mapper, gambar
│   ├── plugins/auth.ts          # JWT + auth guard
│   ├── routes/                  # Auth, Komiku, Library, Balance, Metering, Billing, Cache
│   ├── scrapers/                # scraper komiku.org (tidak diubah)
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

## Tarif dan aturan biaya

- Baca chapter dari scrape baru: Rp500.
- Baca chapter dari cache: Rp200.
- Chapter yang pernah dibaca: gratis saat dibaca ulang. Pembelian akses judul tidak membebaskan chapter.
- Buka akses judul: Rp1.000 sekali bayar; chapter tetap dibeli terpisah.
- Estimasi bandwidth: `pages × 0.4 MB`.

Biaya dipotong dalam transaksi DB yang sama dengan pencatatan `readings` dan `transactions`, memakai `SELECT ... FOR UPDATE` pada baris reader. Jika saldo kurang, respons `402` dan tidak ada catatan yang dibuat.

## Skenario demo

Buka `requests.http` di REST Client (VS Code/IntelliJ) lalu jalankan request berurutan. Ganti `@comicSlug` dan `@chapterSlug` dengan slug yang ada di Komiku bila perlu. Alur:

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

Jika Redis tidak tersedia, API tetap berjalan: cache dilewati, data di-scrape langsung, source pada metering menjadi `scrape`, dan warning dicatat di log. Endpoint meter/billing tetap berjalan.

## Catatan keamanan

- Proxy gambar memvalidasi skema, host (allowlist `IMAGE_ALLOWED_HOSTS`), port, kredensial URL, dan redirect agar tidak menjadi SSRF.
- Semua query MariaDB memakai placeholder parameter.
- Password di-hash dengan `Bun.password`.
- Uang disimpan sebagai `BIGINT` rupiah.
