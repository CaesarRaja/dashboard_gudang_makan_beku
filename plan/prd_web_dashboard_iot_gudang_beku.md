# PRODUCT REQUIREMENTS DOCUMENT (PRD)
**Nama Produk:** Web Dashboard Monitoring IIoT Gudang Makanan Beku (*Cold Storage*)  
**Kode Proyek / Kelompok:** UAS_Kel_3_5A (Kelompok 3 — Informatika UIN Sjech M. Djamil Djambek Bukittinggi)  
**Target Tech Stack:** Next.js + Tailwind CSS (Hosted on Vercel)  
**Versi Dokumen:** 1.0  

---

## 1. Ringkasan Eksekutif & Tujuan Produk
Web dashboard ini berfungsi sebagai antarmuka pemantauan terpusat (*real-time monitoring*) untuk sistem kendali suhu dan kelembapan pada gudang penyimpanan makanan beku. Sistem mengadopsi arsitektur **Edge-First Industrial IoT**, di mana keputusan logika pendinginan (*hysteresis*) dan deteksi bahaya (*fail-safe*) dieksekusi secara mandiri oleh mikrokontroler **ESP32**, sementara web dashboard bertugas memvisualisasikan telemetri secara langsung melalui protokol **MQTT over WebSockets**, menampilkan komponen **Gauge**, **Line Chart**, indikator status **Cooler**, peringatan **Alarm**, serta pencatatan log data sementara untuk diekspor ke format CSV.

---

## 2. Arsitektur & Spesifikasi Konektivitas MQTT
Karena web di-host pada lingkungan HTTPS (Vercel), aplikasi web tidak menggunakan port TCP standar `1883`, melainkan terhubung melalui jalur aman **MQTT over Secure WebSockets (`wss://`)**:

| Parameter | Spesifikasi Teknis |
| :--- | :--- |
| **MQTT Broker** | `broker.hivemq.com` |
| **Protocol & Port Web** | `wss://broker.hivemq.com:8884/mqtt` (Secure WebSocket) |
| **Topic Subscribe** | `gudang_beku/kelompok_3/data` |
| **Interval Data Masuk** | Setiap 5000 ms (5 detik) |
| **Client ID Web** | Dinamis / Acak (`web_gudang_kel3_<random_hex>`) untuk mencegah tabrakan sesi |

### Skema & Penyesuaian Payload JSON
Berdasarkan kode implementasi pada **Bab 3 (Subbab 3.3)**, ESP32 mengirimkan struktur JSON berikut:

```json
{
  "temp": -20.5,
  "humidity": 65.0,
  "status_cooler": "ON"
}
```

> **Catatan Sinkronisasi Firmware vs Dashboard:**  
> Pada firmware Bab 3, atribut `alarm` dan `valid` (kondisi sensor putus/NaN) belum disertakan di dalam JSON. Oleh karena itu, **Web Dashboard wajib menghitung status Alarm & Fail-Safe di sisi klien (*client-side evaluation*)** berdasarkan aturan bisnis pada Bab 2 agar seluruh kebutuhan fungsional (F-04) dan nonfungsional (NF-01) tetap terpenuhi:
> * **Alarm Aktif (`true`):** Jika `temp >= -15.0` **ATAU** `humidity >= 85.0` **ATAU** data sensor bernilai `null`/`NaN`.
> * **Fail-Safe Sensor Error:** Jika `temp === null` atau `humidity === null` (atau `NaN`), tampilkan peringatan gangguan sensor DHT22.

---

## 3. Kebutuhan Fungsional Dashboard (Functional Requirements)

| ID | Fitur / Komponen | Deskripsi & Spesifikasi Perilaku UI |
| :--- | :--- | :--- |
| **UI-01** | **Header & Indikator Koneksi** | Menampilkan judul proyek (*IIoT Monitoring Gudang Beku — Kelompok 3*), status koneksi broker MQTT (`Connected` berwarna hijau / `Disconnected` merah / `Reconnecting` kuning), serta stempel waktu (*Last Updated*) pembaruan data terakhir. |
| **UI-02** | **Gauge Suhu Ruangan (°C)** | Widget **Radial / Arc Gauge** untuk menampilkan nilai `temp` secara *real-time* (rentang skala `-40°C` hingga `40°C`).<br>• **Zona Biru (`≤ -22°C`):** Suhu tercapai (Cooler OFF).<br>• **Zona Hijau (`-21.9°C` s.d. `-18.1°C`):** Rentang aman *hysteresis*.<br>• **Zona Kuning (`-18.0°C` s.d. `-15.1°C`):** Batas atas *hysteresis* (Cooler ON).<br>• **Zona Merah (`≥ -15.0°C`):** Suhu kritis (Alarm Aktif). |
| **UI-03** | **Gauge Kelembapan Udara (%)** | Widget **Radial / Arc Gauge** untuk menampilkan nilai `humidity` (rentang `0%` hingga `100%`).<br>• **Zona Hijau/Biru (`< 85%`):** Kelembapan normal.<br>• **Zona Merah (`≥ 85%`):** Risiko pembentukan kristal es berlebih (Alarm Aktif). |
| **UI-04** | **Status Card Mesin Pendingin (Cooler)** | Kartu indikator besar berbasis nilai `status_cooler`:<br>• **`ON`:** Latar belakang biru/hijau menyala dengan ikon kipas/kompresor berputar dan label *"COOLER AKTIF (PENDINGINAN)"*.<br>• **`OFF`:** Latar belakang abu-abu netral dengan label *"COOLER STANDBY (SUHU TERCAPAI)"*. |
| **UI-05** | **Status Card & Banner Alarm** | Kartu indikator keselamatan operasional gudang:<br>• **Normal:** Latar hijau lembut dengan status *"SISTEM NORMAL — AMAN"*.<br>• **Bahaya (`temp >= -15°C` / `humidity >= 85%` / Sensor Error):** Latar merah berkedip (*pulse animation*) disertai alasan pemicu alarm (misal: *"PERINGATAN: Suhu Kritis Melebihi -15°C"*). |
| **UI-06** | **Real-Time Multi-Line Chart** | Grafik garis (*Time-Series Line Chart*) yang memvisualisasikan tren perubahan **Suhu (°C)** dan **Kelembapan (%)** terhadap waktu (sumbu X = timestamp setiap 5 detik). Menyimpan *rolling buffer* maksimal **30–50 titik data terakhir** agar browser tetap ringan, dilengkapi garis referensi batas `-18°C` (Turn ON) dan `-22°C` (Turn OFF). |
| **UI-07** | **Tabel Log & Ekspor CSV** | Tabel riwayat telemetri yang masuk selama sesi browser aktif (kolom: *No, Waktu, Suhu, Kelembapan, Status Cooler, Status Alarm*) disertai tombol **"Download CSV"** untuk memenuhi kebutuhan pencatatan data historis (`gudang_beku.csv`). |

---

## 4. Kebutuhan Nonfungsional (Non-Functional Requirements)

| ID | Parameter | Spesifikasi Target |
| :--- | :--- | :--- |
| **NFR-01** | **Latensi Visualisasi** | Pembaruan komponen Gauge, Chart, dan Status Card harus terjadi dalam waktu **< 500 ms** setelah payload diterima dari broker HiveMQ. |
| **NFR-02** | **Deteksi Offline Perangkat** | Karena ESP32 mengirim data setiap 5 detik, jika web tidak menerima pesan baru selama **> 15 detik**, dashboard menampilkan lencana peringatan *"Perangkat ESP32 Offline / Tidak Mengirim Data"* tanpa menghapus grafik yang sudah tercatat. |
| **NFR-03** | **Responsivitas UI** | Antarmuka menggunakan layout *grid* responsif (Tailwind CSS) sehingga dapat dipantau dengan rapi baik melalui layar laptop saat presentasi UAS maupun melalui *smartphone*. |

---

## 5. Tata Letak Antarmuka (Wireframe Layout)

```text
+-----------------------------------------------------------------------------------+
| [Logo] IIoT Monitoring Gudang Makanan Beku          [● HiveMQ Connected] [10:15:02]|
+-----------------------------------------------------------------------------------+
| [!] BANNER ALARM (Muncul otomatis jika Suhu >= -15°C, RH >= 85%, atau Sensor NaN) |
+-----------------------------------+-----------------------------------------------+
|        STATUS MESIN COOLER        |                 STATUS ALARM                  |
|      [ ❄ COOLER: ON / OFF ]       |         [ ✓ NORMAL / ⚠ BAHAYA ]               |
|   Batas Hysteresis: -18°C / -22°C |     Ambang Kritis: > -15°C atau >= 85% RH     |
+-----------------------------------+-----------------------------------------------+
|          GAUGE SUHU (°C)          |            GAUGE KELEMBAPAN (%)             |
|                                   |                                               |
|            (  -19.5 °C  )         |                 (   72.4 %   )                |
|      Min: -40°C  |  Max: 40°C     |            Min: 0%   |   Max: 100%            |
+-----------------------------------+-----------------------------------------------+
|               GRAFIK TREN SUHU & KELEMBAPAN REAL-TIME (LINE CHART)                |
|  °C / %                                                                           |
|   |        /\      /\                                                             |
|   |-------/--\----/--\------- (-18°C Batas ON)                                    |
|   |______/____\__/____\______ (-22°C Batas OFF)                                   |
|   +-----------------------------------------------------------------------------> |
|     10:14:30    10:14:35    10:14:40    10:14:45    10:14:50    10:14:55 (Waktu)  |
+-----------------------------------------------------------------------------------+
| RIWAYAT LOG TELEMETRI (Sesi Aktif)                            [Download CSV ⬇]    |
| Waktu     | Suhu (°C) | Kelembapan (%) | Status Cooler | Status Alarm             |
| 10:14:55  | -19.5     | 72.4           | ON            | NORMAL                   |
+-----------------------------------------------------------------------------------+
```

---

## 6. Rekomendasi Tech Stack & Struktur Komponen (Next.js)
* **Framework:** Next.js 14/15 (App Router) dengan komponen klien (`"use client"`).
* **Styling & Ikon:** Tailwind CSS + `lucide-react` (ikon termometer, tetesan air, kipas pendingin, dan lonceng alarm).
* **MQTT Client:** `mqtt` (MQTT.js) terhubung ke `wss://broker.hivemq.com:8884/mqtt`.
* **Visualisasi Grafik & Gauge:**
  * **Chart:** `recharts` atau `chart.js` (`react-chartjs-2`) untuk grafik garis *real-time*.
  * **Gauge:** Custom SVG Radial Gauge berbasis Tailwind CSS (lebih ringan dan terhindar dari *hydration error* pada Next.js SSR).