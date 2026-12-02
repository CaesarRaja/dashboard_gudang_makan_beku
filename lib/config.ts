/**
 * Konfigurasi dashboard.
 *
 * Nilai dapat ditimpa lewat environment variable (mis. di Vercel):
 * NEXT_PUBLIC_MQTT_URL, NEXT_PUBLIC_MQTT_TOPIC.
 */
export const MQTT_URL =
  process.env.NEXT_PUBLIC_MQTT_URL ?? "wss://broker.hivemq.com:8884/mqtt";

export const MQTT_TOPIC =
  process.env.NEXT_PUBLIC_MQTT_TOPIC ?? "gudang_beku/kelompok_3/data";

/** Firmware mengirim data setiap 5 detik. */
export const SAMPLE_INTERVAL_MS = 5_000;

/** NFR-02: anggap perangkat offline bila tidak ada payload > 15 detik. */
export const OFFLINE_TIMEOUT_MS = 15_000;

/** UI-06: rolling buffer grafik. */
export const MAX_CHART_POINTS = 50;

/** Batas aman log sesi di memori/localStorage. */
export const MAX_RECORDS = 5_000;

/** UI-07: jumlah baris per halaman tabel log. */
export const PAGE_SIZE = 50;

/** Ambang batas sesuai firmware (sketch.ino) dan PRD Bab 2. */
export const THRESHOLDS = {
  coolerOn: -18.0,
  coolerOff: -22.0,
  tempAlarm: -15.0,
  humidityAlarm: 85.0,
} as const;

export const TEMP_RANGE = { min: -40, max: 40 } as const;
export const HUMIDITY_RANGE = { min: 0, max: 100 } as const;

/** Log sesi dipulihkan hanya jika pembaruan terakhir masih segar (mis. setelah refresh). */
export const RESTORE_WINDOW_MS = 10 * 60 * 1_000;

export const STORAGE_KEY = "gudang-beku:telemetry:v1";
