import type { TelemetryRecord } from "@/lib/types";

/** Satu perangkat untuk proyek UAS ini. */
export const DEVICE_ID = "kelompok_3";

export const MAX_POST_BATCH = 100;
/** Supabase/PostgREST membatasi jumlah baris per request (default 1.000). */
export const MAX_PAGE_SIZE = 1_000;
export const MAX_EXPORT_ROWS = 100_000;

/** Bentuk baris tabel `public.telemetry` di Supabase. */
export interface TelemetryRow {
  id: number;
  device_id: string;
  received_at: string;
  time_label: string;
  temp: number | null;
  humidity: number | null;
  cooler: "ON" | "OFF";
  alarm: boolean;
  alarm_reasons: string[] | null;
  sensor_error: boolean;
  source: "live" | "sim";
}

const TEMP_MIN = -60;
const TEMP_MAX = 80;

/**
 * Validasi record yang dikirim browser sebelum masuk database.
 * Sengaja ketat: endpoint tulis bisa diakses publik (tanpa login).
 */
export function isRecordPayload(value: unknown): value is TelemetryRecord {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Record<string, unknown>;
  const { receivedAt, temp, humidity } = record;

  if (
    typeof receivedAt !== "number" ||
    !Number.isFinite(receivedAt) ||
    receivedAt <= 0 ||
    receivedAt > Date.now() + 5 * 60 * 1_000
  ) {
    return false;
  }

  if (typeof record.time !== "string" || record.time.length > 32) return false;

  if (
    temp !== null &&
    (typeof temp !== "number" ||
      !Number.isFinite(temp) ||
      temp < TEMP_MIN ||
      temp > TEMP_MAX)
  ) {
    return false;
  }

  if (
    humidity !== null &&
    (typeof humidity !== "number" ||
      !Number.isFinite(humidity) ||
      humidity < 0 ||
      humidity > 100)
  ) {
    return false;
  }

  return (
    (record.cooler === "ON" || record.cooler === "OFF") &&
    typeof record.alarm === "boolean" &&
    Array.isArray(record.alarmReasons) &&
    record.alarmReasons.every((reason) => typeof reason === "string") &&
    typeof record.sensorError === "boolean" &&
    (record.source === "live" || record.source === "sim")
  );
}

export function toRow(
  record: TelemetryRecord,
): Omit<TelemetryRow, "id" | "device_id"> & { device_id: string } {
  return {
    device_id: DEVICE_ID,
    received_at: new Date(record.receivedAt).toISOString(),
    time_label: record.time,
    temp: record.temp,
    humidity: record.humidity,
    cooler: record.cooler,
    alarm: record.alarm,
    alarm_reasons: record.alarmReasons
      .slice(0, 10)
      .map((reason) => reason.slice(0, 300)),
    sensor_error: record.sensorError,
    source: record.source,
  };
}

export function fromRow(row: TelemetryRow): TelemetryRecord {
  const receivedAt = Date.parse(row.received_at);

  return {
    id: Number(row.id),
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : Date.now(),
    time: row.time_label,
    temp: row.temp,
    humidity: row.humidity,
    cooler: row.cooler,
    alarm: row.alarm,
    alarmReasons: Array.isArray(row.alarm_reasons) ? row.alarm_reasons : [],
    sensorError: row.sensor_error,
    source: row.source,
  };
}

export function clampInt(
  raw: string | null,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === null) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Mengembalikan ISO string atau null bila parameter tidak valid. */
export function parseDate(raw: string | null): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
