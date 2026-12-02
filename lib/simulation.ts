import type { TelemetryPayload } from "@/lib/types";

export type ScenarioId =
  | "normal"
  | "cold"
  | "hot"
  | "humid"
  | "sensor"
  | "offline";

export interface Scenario {
  id: ScenarioId;
  label: string;
  hint: string;
  offline?: boolean;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "normal",
    label: "Normal (-19.5°C)",
    hint: "Suhu di rentang aman hysteresis, RH normal.",
  },
  {
    id: "cold",
    label: "Tercapai (-22.8°C)",
    hint: "Suhu ≤ -22°C, cooler OFF.",
  },
  {
    id: "hot",
    label: "Suhu Kritis (-13.8°C)",
    hint: "Suhu ≥ -15°C, alarm aktif.",
  },
  {
    id: "humid",
    label: "RH Tinggi (88.2%)",
    hint: "Kelembapan ≥ 85%, risiko kristal es.",
  },
  {
    id: "sensor",
    label: "Sensor Error (NaN)",
    hint: "Payload null, fail-safe sisi klien.",
  },
  {
    id: "offline",
    label: "ESP32 Offline (>15s)",
    hint: "Tidak ada payload baru diterima.",
    offline: true,
  },
];

function jitter(base: number, spread: number): number {
  return Number((base + (Math.random() * 2 - 1) * spread).toFixed(1));
}

/**
 * Menghasilkan payload tiruan yang masuk ke pipeline yang sama
 * dengan data MQTT asli (parse → validasi → evaluasi alarm).
 */
export function scenarioPayload(id: ScenarioId): TelemetryPayload | null {
  switch (id) {
    case "normal":
      return {
        temp: jitter(-19.5, 0.6),
        humidity: jitter(66, 2.5),
        status_cooler: "ON",
      };
    case "cold":
      return {
        temp: jitter(-22.8, 0.5),
        humidity: jitter(62, 2),
        status_cooler: "OFF",
      };
    case "hot":
      return {
        temp: jitter(-13.8, 0.5),
        humidity: jitter(68, 2),
        status_cooler: "ON",
      };
    case "humid":
      return {
        temp: jitter(-19.4, 0.4),
        humidity: jitter(88.2, 1.2),
        status_cooler: "ON",
      };
    case "sensor":
      return {
        temp: null,
        humidity: null,
        status_cooler: "ON",
      };
    case "offline":
      return null;
  }
}
