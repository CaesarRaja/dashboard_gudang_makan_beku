import { HUMIDITY_RANGE, TEMP_RANGE, THRESHOLDS } from "@/lib/config";
import type {
  CoolerStatus,
  TelemetryPayload,
  TelemetryRecord,
  TelemetrySource,
} from "@/lib/types";

const pad = (value: number) => String(value).padStart(2, "0");

export function formatTime(at: number): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Membaca nilai numerik payload. Mengembalikan:
 * - number  → nilai valid
 * - null    → field ada tapi null / NaN (indikasi sensor error)
 * - undefined → field hilang atau tipe salah (payload tidak valid)
 */
function readMetric(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  return undefined;
}

function readCooler(value: unknown): CoolerStatus | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  if (normalized === "ON") return "ON";
  if (normalized === "OFF") return "OFF";
  return null;
}

/**
 * Validasi payload dari broker publik (tanpa auth) agar pesan asing
 * tidak merusak gauge/chart. Mengembalikan null bila tidak valid.
 */
export function parseTelemetry(raw: string): TelemetryPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const data = parsed as Record<string, unknown>;
  const temp = readMetric(data.temp);
  const humidity = readMetric(data.humidity);
  const cooler = readCooler(data.status_cooler);

  if (temp === undefined || humidity === undefined || cooler === null) {
    return null;
  }

  if (
    temp !== null &&
    (temp < TEMP_RANGE.min - 20 || temp > TEMP_RANGE.max + 20)
  ) {
    return null;
  }

  if (
    humidity !== null &&
    (humidity < HUMIDITY_RANGE.min || humidity > HUMIDITY_RANGE.max)
  ) {
    return null;
  }

  return { temp, humidity, status_cooler: cooler };
}

export interface AlarmEvaluation {
  alarm: boolean;
  sensorError: boolean;
  reasons: string[];
}

/**
 * Firmware tidak mengirim field `alarm`, sehingga status alarm dihitung
 * di sisi klien berdasarkan aturan PRD Bab 2.
 */
export function evaluateAlarm(payload: TelemetryPayload): AlarmEvaluation {
  const { temp, humidity } = payload;
  const sensorError = temp === null || humidity === null;

  if (sensorError) {
    return {
      alarm: true,
      sensorError: true,
      reasons: ["Gangguan Sensor DHT22 (payload null / NaN)"],
    };
  }

  const reasons: string[] = [];
  if (temp >= THRESHOLDS.tempAlarm) {
    reasons.push(
      `Suhu Kritis Melebihi ${THRESHOLDS.tempAlarm.toFixed(1)}°C (${temp.toFixed(1)}°C)`,
    );
  }
  if (humidity >= THRESHOLDS.humidityAlarm) {
    reasons.push(
      `Kelembapan Tinggi ≥ ${THRESHOLDS.humidityAlarm.toFixed(1)}% RH (${humidity.toFixed(1)}%)`,
    );
  }

  return { alarm: reasons.length > 0, sensorError: false, reasons };
}

let recordSequence = 0;

export function createRecord(
  payload: TelemetryPayload,
  receivedAt: number,
  source: TelemetrySource,
): TelemetryRecord {
  const evaluation = evaluateAlarm(payload);
  recordSequence += 1;

  return {
    id: receivedAt * 1_000 + (recordSequence % 1_000),
    receivedAt,
    time: formatTime(receivedAt),
    temp: payload.temp,
    humidity: payload.humidity,
    cooler: payload.status_cooler,
    alarm: evaluation.alarm,
    alarmReasons: evaluation.reasons,
    sensorError: evaluation.sensorError,
    source,
  };
}

export type Tone = "blue" | "green" | "amber" | "red" | "neutral";

export interface ZoneChip {
  label: string;
  tone: Tone;
}

export function temperatureChip(record: TelemetryRecord | null): ZoneChip {
  if (!record) return { label: "MENUNGGU DATA", tone: "neutral" };
  if (record.sensorError || record.temp === null) {
    return { label: "SENSOR ERROR", tone: "red" };
  }

  const temp = record.temp;
  if (temp <= THRESHOLDS.coolerOff) {
    return { label: "SUHU TERCAPAI", tone: "blue" };
  }
  if (temp <= THRESHOLDS.coolerOn - 0.1) {
    return { label: "AMAN HYSTERESIS", tone: "green" };
  }
  if (temp <= THRESHOLDS.tempAlarm - 0.1) {
    return { label: "BATAS ATAS (ON)", tone: "amber" };
  }
  return { label: "SUHU KRITIS", tone: "red" };
}

export function humidityChip(record: TelemetryRecord | null): ZoneChip {
  if (!record) return { label: "MENUNGGU DATA", tone: "neutral" };
  if (record.sensorError || record.humidity === null) {
    return { label: "SENSOR ERROR", tone: "red" };
  }
  if (record.humidity < THRESHOLDS.humidityAlarm) {
    return { label: "NORMAL (< 85%)", tone: "blue" };
  }
  return { label: "RISIKO KRISTAL ES", tone: "red" };
}

export function clientId(): string {
  const random = Math.random().toString(16).slice(2, 10);
  return `web_gudang_kel3_${random}`;
}

export function formatMetric(value: number | null, digits = 1): string {
  return value === null ? "NaN" : value.toFixed(digits);
}
