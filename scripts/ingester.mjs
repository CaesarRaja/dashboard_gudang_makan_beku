#!/usr/bin/env node
/**
 * Ingester telemetri gudang beku (opsional).
 *
 * Kenapa ada script ini?
 * - Browser hanya bisa MQTT lewat WebSocket (WSS 8884) yang kadang tidak
 *   menjawab CONNACK pada broker publik HiveMQ.
 * - Script ini memakai TCP 1883 (jalur yang dipakai Wokwi) yang jauh lebih
 *   stabil, lalu menulis ke Supabase. Dashboard akan menampilkan datanya lewat
 *   polling riwayat saat koneksi MQTT browser bermasalah.
 *
 * Jalankan di komputer sendiri saat demo:
 *   npm run ingester
 *
 * Tidak dipakai di Vercel (serverless tidak bisa menahan koneksi MQTT).
 * Untuk pencatatan 24/7, jalankan script ini di VPS/Render.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import mqtt from "mqtt";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  const env = { ...process.env };
  const file = path.join(ROOT, ".env.local");

  if (!fs.existsSync(file)) return env;

  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const index = trimmed.indexOf("=");
    if (index < 0) continue;

    const key = trimmed.slice(0, index).trim();
    if (!env[key]) env[key] = trimmed.slice(index + 1).trim();
  }

  return env;
}

const env = loadEnv();
const supabaseUrl = env.SUPABASE_URL?.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const mqttUrl = env.INGEST_MQTT_URL ?? "mqtt://broker.hivemq.com:1883";
const topic =
  env.INGEST_MQTT_TOPIC ??
  env.NEXT_PUBLIC_MQTT_TOPIC ??
  "gudang_beku/kelompok_3/data";
const deviceId = env.INGEST_DEVICE_ID ?? "kelompok_3";

if (!supabaseUrl || !supabaseKey) {
  console.error(
    "[ingester] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local.",
  );
  process.exit(1);
}

const headers = {
  apikey: supabaseKey,
  Authorization: `Bearer ${supabaseKey}`,
  "Content-Type": "application/json",
};

// Salinan aturan PRD Bab 2 (lihat lib/telemetry.ts → evaluateAlarm).
const TEMP_RANGE = { min: -40, max: 40 };
const THRESHOLDS = { tempAlarm: -15.0, humidityAlarm: 85.0 };

const pad = (value) => String(value).padStart(2, "0");

function formatTime(at) {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function readMetric(value) {
  if (value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return undefined;
}

function parsePayload(raw) {
  let data;
  try {
    data = JSON.parse(raw.toString());
  } catch {
    return null;
  }

  if (typeof data !== "object" || data === null) return null;

  const temp = readMetric(data.temp);
  const humidity = readMetric(data.humidity);
  const cooler = data.status_cooler;

  if (temp === undefined || humidity === undefined) return null;
  if (cooler !== "ON" && cooler !== "OFF") return null;

  if (
    temp !== null &&
    (temp < TEMP_RANGE.min || temp > TEMP_RANGE.max)
  ) {
    return null;
  }
  if (humidity !== null && (humidity < 0 || humidity > 100)) return null;

  return { temp, humidity, cooler };
}

function evaluateAlarm({ temp, humidity }) {
  if (temp === null || humidity === null) {
    return {
      alarm: true,
      sensorError: true,
      reasons: ["Gangguan Sensor DHT22 (payload null / NaN)"],
    };
  }

  const reasons = [];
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

function toRow(sample, receivedAt) {
  const evaluation = evaluateAlarm(sample);

  return {
    device_id: deviceId,
    received_at: new Date(receivedAt).toISOString(),
    time_label: formatTime(receivedAt),
    temp: sample.temp,
    humidity: sample.humidity,
    cooler: sample.cooler,
    alarm: evaluation.alarm,
    alarm_reasons: evaluation.reasons,
    sensor_error: evaluation.sensorError,
    source: "live",
  };
}

const queue = [];
let flushing = false;
let stored = 0;
let rejected = 0;

async function flush() {
  if (flushing || queue.length === 0) return;

  flushing = true;
  const batch = queue.splice(0, 50);

  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/telemetry?on_conflict=device_id,received_at`,
      {
        method: "POST",
        headers: {
          ...headers,
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify(batch),
      },
    );

    if (!response.ok) {
      throw new Error(`${response.status} ${await response.text()}`);
    }

    stored += batch.length;
    console.log(`[ingester] tersimpan ${stored} baris (buffer ${queue.length})`);
  } catch (error) {
    queue.unshift(...batch);
    if (queue.length > 200) queue.splice(0, queue.length - 200);
    console.error(
      `[ingester] gagal menyimpan: ${error instanceof Error ? error.message : error}`,
    );
  } finally {
    flushing = false;
  }
}

const client = mqtt.connect(mqttUrl, {
  clientId: `ingester_kel3_${Math.random().toString(16).slice(2, 8)}`,
  clean: true,
  keepalive: 30,
  reconnectPeriod: 4_000,
  connectTimeout: 15_000,
  protocolVersion: 4,
});

client.on("connect", () => {
  console.log(`[ingester] terhubung ke ${mqttUrl}`);
  client.subscribe(topic, { qos: 0 }, (error) => {
    if (error) {
      console.error(`[ingester] gagal subscribe: ${error.message}`);
      return;
    }
    console.log(`[ingester] subscribe ${topic}`);
  });
});

client.on("reconnect", () => console.log("[ingester] menyambung ulang…"));
client.on("error", (error) =>
  console.error(`[ingester] error MQTT: ${error.message}`),
);

client.on("message", (_topic, payload) => {
  const sample = parsePayload(payload);
  if (!sample) {
    rejected += 1;
    return;
  }

  queue.push(toRow(sample, Date.now()));
  if (queue.length >= 20) void flush();
});

const timer = setInterval(() => void flush(), 5_000);

const shutdown = async () => {
  console.log("\n[ingester] berhenti, menyimpan sisa buffer…");
  clearInterval(timer);
  client.end(true);
  await flush();
  console.log(
    `[ingester] total ${stored} baris tersimpan, ${rejected} payload ditolak.`,
  );
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
