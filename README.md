# IIoT Monitoring Gudang Makanan Beku — Kelompok 3

Dashboard monitoring suhu & kelembapan gudang beku secara real-time. Data dikirim
oleh ESP32 (Wokwi) melalui **MQTT over Secure WebSocket** ke broker HiveMQ dan
divisualisasikan di browser.

- **Proyek:** UAS_Kel_3_5A — Informatika UIN Sjech M. Djamil Djambek Bukittinggi
- **Stack:** Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + MQTT.js
- **Hosting target:** Vercel
- **Database:** Supabase (PostgreSQL) — histori telemetri + ekspor CSV

## Arsitektur data

```text
DHT22 ──> ESP32 (hysteresis + fail-safe) ──TCP 1883──> broker.hivemq.com
                                                          │
                                             WSS 8884 /mqtt│
                                                          ▼
                                           Browser (dashboard Next.js)
                                           evaluasi alarm + tampilan live
                                                          │
                                    POST /api/telemetry   │  (batch tiap 5 dtk)
                                                          ▼
                                        Supabase Postgres (public.telemetry)
                                                          │
                                    GET /api/telemetry    │  riwayat + ekspor CSV
                                                          ▼
                                                    Browser
```

Browser **tidak** memegang kredensial Supabase. Semua baca/tulis lewat API Route
Next.js yang memakai secret key di server (`SUPABASE_SERVICE_ROLE_KEY`). Kunci
itu tidak boleh diberi prefix `NEXT_PUBLIC_`.

Simpan data berjalan selama dashboard terbuka (tab aktif menjadi *leader* lewat
`localStorage` agar tidak dobel saat beberapa tab dibuka). Ingester 24/7 belum
ada — data hanya tercatat ketika ada tab dashboard yang terhubung.

Firmware hanya mengirim `temp`, `humidity`, dan `status_cooler` setiap 5 detik.
Status alarm dan fail-safe dihitung di sisi klien sesuai PRD:

- **Alarm:** `temp >= -15.0°C` **atau** `humidity >= 85.0%`.
- **Sensor error:** `temp`/`humidity` bernilai `null`/`NaN`.
- **Offline:** tidak ada payload baru selama **> 15 detik** (NFR-02).

`status_cooler` ditampilkan apa adanya dari payload — status hysteresis berada di
perangkat, bukan dihitung ulang oleh web.

> **Catatan firmware:** project Wokwi tidak diubah. Saat sensor DHT22 gagal,
> firmware tidak mengirim payload (hanya memaksa cooler ON). Karena itu dashboard
> akan menampilkannya sebagai **ESP32 Offline**, bukan "sensor error". Visualisasi
> sensor error tersedia melalui **Mode Simulasi**.

## Fitur

| Kode  | Fitur                                                                            |
| ----- | -------------------------------------------------------------------------------- |
| UI-01 | Header + status koneksi MQTT, status ESP32, timestamp pembaruan terakhir          |
| UI-02 | Gauge suhu radial dengan zona hysteresis (-40°C s.d. 40°C)                       |
| UI-03 | Gauge kelembapan radial (0–100%) dengan ambang 85%                              |
| UI-04 | Kartu status mesin pendingin (ON/OFF) + ikon kipas animasi                       |
| UI-05 | Kartu & banner alarm dengan alasan pemicu                                        |
| UI-06 | Line chart suhu + kelembapan, rolling buffer 50 titik, garis referensi -18/-22°C |
| UI-07 | Tabel riwayat (database + sesi aktif, pagination 50 baris) + ekspor `gudang_beku.csv` |
| UI-08 | Manajemen alarm: aturan ambang, buzzer lokal (Web Audio), ack insiden |

**Mode simulasi** (panel di atas dashboard) menyuntikkan payload tiruan ke
pipeline yang sama untuk mendemokan skenario normal, suhu tercapai, suhu kritis,
RH tinggi, sensor error, dan offline — tanpa mengubah firmware.

## Konfigurasi

Nilai default sudah sesuai PRD. Dapat ditimpa lewat environment variable:

```bash
NEXT_PUBLIC_MQTT_URL=wss://broker.hivemq.com:8884/mqtt
NEXT_PUBLIC_MQTT_TOPIC=gudang_beku/kelompok_3/data
```

Broker publik tidak memakai autentikasi. Payload yang tidak sesuai skema
diabaikan, dan jumlahnya ditampilkan kecil di header.

### Database (Supabase)

1. Buat project Supabase, lalu jalankan `supabase/schema.sql` di **SQL Editor**
   (membuat tabel, unique index anti-duplikat, index waktu, RLS, dan grant).
2. Salin `.env.example` menjadi `.env.local`, lalu isi:
   - `SUPABASE_URL` → Project URL (contoh `https://abcd1234.supabase.co`).
     Jangan memakai URL `.../rest/v1/`.
   - `SUPABASE_SERVICE_ROLE_KEY` → secret key / `service_role` dari
     **Settings → API**. Bukan publishable/anon key.
   - `ADMIN_TOKEN` → opsional; hanya untuk mengaktifkan
     `DELETE /api/telemetry` (hapus riwayat). Kosongkan untuk menonaktifkan.
3. Di Vercel, tambahkan variabel yang sama pada **Project → Settings →
   Environment Variables**, lalu redeploy.

Tanpa kredensial valid, API mengembalikan `503` dan dashboard otomatis memakai
`localStorage` sebagai fallback (fitur live tetap berjalan).

Endpoint yang tersedia:

| Method | Path                    | Fungsi                                        |
| ------ | ----------------------- | --------------------------------------------- |
| POST   | `/api/telemetry`        | Simpan batch (maks 100 record, anti-duplikat) |
| GET    | `/api/telemetry`        | Riwayat terbaru (`page`, `pageSize`, `from`, `to`) atau `since` untuk baris baru |
| GET    | `/api/telemetry/export` | CSV seluruh riwayat tersimpan                 |
| DELETE | `/api/telemetry`        | Hapus riwayat; butuh `ADMIN_TOKEN`            |

Supabase membatasi **1.000 baris per request** (Settings → API → Max Rows).
Dashboard memuat hingga 5.000 baris terbaru secara bertahap (5 request), dan
ekspor CSV menggabungkan batch dengan batas 100.000 baris per unduhan — pakai
`from`/`to` untuk mengambil rentang waktu tertentu.

### Koneksi MQTT & fallback

Broker publik HiveMQ kadang menerima socket WSS 8884 tetapi tidak mengirim
CONNACK (`connack timeout`). Dashboard menanganinya berlapis:

1. Reconnect otomatis dengan backoff (20s → 40s → 60s); setelah gagal, client
   dibuat ulang dengan `clientId` baru.
2. Selama MQTT tidak sehat (atau data basi), dashboard polling
   `/api/telemetry?since=…` tiap 5 detik. Riwayat yang sudah tersimpan tetap
   tampil dengan chip **Sumber: riwayat DB**.
3. Tombol **Hubungkan ulang** memaksa koneksi baru kapan saja.

Supaya data tetap masuk walau WSS bermasalah, jalankan ingester di komputer
(terminal terpisah, cukup saat demo):

```bash
npm run ingester
```

Ingester memakai TCP 1883 (jalur yang sama dengan Wokwi) lalu menulis ke
Supabase, sehingga polling di dashboard tetap menampilkan data terbaru. Di
Vercel script ini tidak berjalan karena serverless tidak bisa menahan koneksi
MQTT; untuk pencatatan 24/7 jalankan di VPS/Render dengan environment variable
yang sama.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run start    # jalankan hasil build
npm run lint
```

## Struktur

```text
app/
  layout.tsx          # font, metadata
  page.tsx            # entry server component
  globals.css         # token Tailwind v4 + animasi
  api/
    telemetry/route.ts        # POST simpan batch, GET riwayat, DELETE admin
    telemetry/export/route.ts # ekspor CSV dari database
components/
  dashboard.tsx       # komposisi layout
  header.tsx
  simulation-panel.tsx
  status-banners.tsx
  gauge-cards.tsx     # gauge suhu & kelembapan
  radial-gauge.tsx    # SVG gauge generik
  status-cards.tsx    # cooler & alarm
  trend-chart.tsx     # SVG multi-line chart
  alarm-management.tsx
  telemetry-table.tsx
hooks/
  use-telemetry.ts    # MQTT, state sesi, simulasi, offline, sinkron DB
lib/
  config.ts           # broker, topic, ambang, batas buffer
  telemetry.ts        # validasi payload, evaluasi alarm, helper
  telemetry-db.ts     # mapping record ↔ baris tabel + validasi server
  supabase.ts         # client server-only (service role)
  csv.ts              # builder + download CSV
  simulation.ts       # skenario demo
  types.ts
supabase/
  schema.sql          # skema tabel, index, RLS, grant
scripts/
  ingester.mjs        # opsional: MQTT TCP 1883 → Supabase (tanpa WSS browser)
plan/                 # PRD, mockup desain, project Wokwi (referensi)
```

## Batasan

- Tanpa ingester, pencatatan hanya berjalan selama ada tab dashboard yang
  terbuka (atau selama `npm run ingester` berjalan di komputer).
- Di Vercel tidak ada proses MQTT permanen: data live bergantung pada WSS broker
  yang dipakai browser; riwayat tetap bisa dibaca/diekspor.
- Retensi data mengikuti batas project Supabase (free tier 500 MB ≈ 8 bulan pada
  laju 1 data/5 detik). `pg_cron` 90 hari tersedia opsional di `supabase/schema.sql`.
- Tanpa autentikasi pengguna; endpoint tulis dilindungi validasi ketat + cek
  origin, dan endpoint hapus butuh `ADMIN_TOKEN`.
- Grafik memakai sumbu suhu -30…-5°C dan RH 50…100% agar detail rentang kerja
  gudang beku terlihat; nilai di luar rentang akan dijepit pada sumbu.
