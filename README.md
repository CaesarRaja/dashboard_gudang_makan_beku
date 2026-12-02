# IIoT Monitoring Gudang Makanan Beku — Kelompok 3

Dashboard monitoring suhu & kelembapan gudang beku secara real-time. Data dikirim
oleh ESP32 (Wokwi) melalui **MQTT over Secure WebSocket** ke broker HiveMQ dan
divisualisasikan di browser.

- **Proyek:** UAS_Kel_3_5A — Informatika UIN Sjech M. Djamil Djambek Bukittinggi
- **Stack:** Next.js 16 (App Router) + Tailwind CSS v4 + TypeScript + MQTT.js
- **Hosting target:** Vercel
- **Database:** tidak ada — arsitektur murni client-side

## Arsitektur data

```text
DHT22 ──> ESP32 (hysteresis + fail-safe) ──TCP 1883──> broker.hivemq.com
                                                          │
                                             WSS 8884 /mqtt│
                                                          ▼
                                           Browser (dashboard Next.js)
                                           evaluasi alarm + log sesi
```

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
| UI-07 | Tabel log sesi (pagination 50 baris) + ekspor `gudang_beku.csv`                  |
| UI-08 | Manajemen alarm: aturan ambang, buzzer lokal (Web Audio), ack insiden            |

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
  use-telemetry.ts    # koneksi MQTT, state sesi, simulasi, offline
lib/
  config.ts           # broker, topic, ambang, batas buffer
  telemetry.ts        # validasi payload, evaluasi alarm, helper
  csv.ts              # builder + download CSV
  simulation.ts       # skenario demo
  types.ts
plan/                 # PRD, mockup desain, project Wokwi (referensi)
```

## Batasan

- Log hanya hidup selama sesi browser (disimpan sementara di `localStorage` agar
  tahan refresh; dipulihkan bila data terakhir < 10 menit).
- Tanpa database, autentikasi, atau histori lintas perangkat.
- Grafik memakai sumbu suhu -30…-5°C dan RH 50…100% agar detail rentang kerja
  gudang beku terlihat; nilai di luar rentang akan dijepit pada sumbu.
