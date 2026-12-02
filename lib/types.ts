export type CoolerStatus = "ON" | "OFF";

/** `sim` dipertahankan untuk membaca riwayat dari versi lama. */
export type TelemetrySource = "live" | "sim";

export type MqttStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

/**
 * Payload yang dikirim firmware ESP32 (lihat plan/project_iot/sketch.ino).
 * `temp` / `humidity` boleh null bila payload fail-safe dikirim manual
 * (firmware asli tidak mengirim apa pun saat sensor gagal).
 */
export interface TelemetryPayload {
  temp: number | null;
  humidity: number | null;
  status_cooler: CoolerStatus;
}

export interface TelemetryRecord {
  id: number;
  receivedAt: number;
  time: string;
  temp: number | null;
  humidity: number | null;
  cooler: CoolerStatus;
  alarm: boolean;
  alarmReasons: string[];
  sensorError: boolean;
  source: TelemetrySource;
}

export interface AlarmIncident {
  id: number;
  time: string;
  type: string;
  detail: string;
  acked: boolean;
}
