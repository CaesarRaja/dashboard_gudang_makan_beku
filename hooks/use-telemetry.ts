"use client";

import mqtt from "mqtt";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  MAX_CHART_POINTS,
  MAX_RECORDS,
  MQTT_TOPIC,
  MQTT_URL,
  OFFLINE_TIMEOUT_MS,
  RESTORE_WINDOW_MS,
  STORAGE_KEY,
} from "@/lib/config";
import { scenarioPayload, type ScenarioId } from "@/lib/simulation";
import {
  clientId,
  createRecord,
  formatTime,
  parseTelemetry,
} from "@/lib/telemetry";
import type {
  AlarmIncident,
  MqttStatus,
  TelemetryPayload,
  TelemetryRecord,
  TelemetrySource,
} from "@/lib/types";

function playBeep(): void {
  if (typeof window === "undefined") return;

  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtor) return;

    const context = new AudioCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "square";
    oscillator.frequency.value = 880;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.18);
    oscillator.onended = () => {
      void context.close();
    };
  } catch {
    // Browser dapat memblokir audio tanpa interaksi pengguna.
  }
}

function isTelemetryRecord(value: unknown): value is TelemetryRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<TelemetryRecord>;

  return (
    typeof record.receivedAt === "number" &&
    typeof record.time === "string" &&
    (record.cooler === "ON" || record.cooler === "OFF") &&
    typeof record.alarm === "boolean" &&
    Array.isArray(record.alarmReasons)
  );
}

export function useTelemetry() {
  const [status, setStatus] = useState<MqttStatus>("connecting");
  const [records, setRecords] = useState<TelemetryRecord[]>([]);
  const [mode, setMode] = useState<TelemetrySource>("live");
  const [lastReceivedAt, setLastReceivedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [simOffline, setSimOffline] = useState(false);
  const [buzzerOn, setBuzzerOn] = useState(false);
  const [incidents, setIncidents] = useState<AlarmIncident[]>([]);
  const [rejected, setRejected] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);

  const modeRef = useRef<TelemetrySource>("live");
  const buzzerRef = useRef(false);
  const alarmRef = useRef(false);
  const connectedRef = useRef(false);
  const incidentIdRef = useRef(1);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    buzzerRef.current = buzzerOn;
  }, [buzzerOn]);

  const pushIncident = useCallback((type: string, detail: string) => {
    const incident: AlarmIncident = {
      id: incidentIdRef.current++,
      time: formatTime(Date.now()),
      type,
      detail,
      acked: false,
    };

    setIncidents((previous) => [incident, ...previous].slice(0, 50));

    if (buzzerRef.current) {
      playBeep();
    }
  }, []);

  const ingest = useCallback(
    (payload: TelemetryPayload, source: TelemetrySource) => {
      const now = Date.now();
      const record = createRecord(payload, now, source);

      setRecords((previous) => {
        const next = [...previous, record];
        return next.length > MAX_RECORDS
          ? next.slice(next.length - MAX_RECORDS)
          : next;
      });

      setLastReceivedAt(now);

      if (source === "live") {
        setOffline(false);
      } else {
        setSimOffline(false);
      }

      if (record.alarm && !alarmRef.current) {
        pushIncident(
          record.sensorError
            ? "Gangguan Sensor DHT22"
            : (record.alarmReasons[0] ?? "Alarm Aktif"),
          record.sensorError
            ? "Payload sensor tidak valid. Fail-safe sisi klien aktif."
            : record.alarmReasons.join(" · "),
        );
      }

      alarmRef.current = record.alarm;
    },
    [pushIncident],
  );

  // Muat log sesi sebelumnya dari localStorage (tanpa database).
  // Ditunda satu tick agar HTML hasil prerender dan render klien pertama sama
  // (menghindari hydration mismatch) sekaligus tidak memicu cascading render.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter(isTelemetryRecord).slice(-MAX_RECORDS);
            const last = valid.length > 0 ? valid[valid.length - 1] : null;

            if (last && Date.now() - last.receivedAt <= RESTORE_WINDOW_MS) {
              setRecords((current) => (current.length > 0 ? current : valid));
              setLastReceivedAt((current) => current ?? last.receivedAt);
            } else if (valid.length > 0) {
              window.localStorage.removeItem(STORAGE_KEY);
            }
          }
        }
      } catch {
        // localStorage dapat diblokir (mode privat / kuota penuh).
      } finally {
        setHydrated(true);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  // Simpan log dengan debounce agar tidak menulis tiap 5 detik.
  useEffect(() => {
    if (!hydrated) return;

    const timer = window.setTimeout(() => {
      try {
        if (records.length === 0) {
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(records.slice(-MAX_RECORDS)),
          );
        }
      } catch {
        // Abaikan kegagalan penyimpanan.
      }
    }, 1_500);

    return () => window.clearTimeout(timer);
  }, [records, hydrated]);

  // Watchdog: jangan biarkan status "Menghubungkan…" menggantung selamanya
  // ketika WebSocket diblokir jaringan/browser (tanpa event error/close).
  // Diletakkan sebelum efek koneksi agar tetap berjalan bila pembuatan client
  // MQTT gagal.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (connectedRef.current) return;
      setStatus("disconnected");
      setConnectionError(
        (current) =>
          current ??
          "Broker tidak merespons dalam 15 detik. Port 8884 (WSS) mungkin diblokir jaringan, VPN, firewall, atau extension browser.",
      );
    }, 15_000);

    return () => window.clearTimeout(timer);
  }, [connectionAttempt]);

  // Koneksi MQTT over Secure WebSocket.
  useEffect(() => {
    let disposed = false;
    let client: ReturnType<typeof mqtt.connect> | null = null;

    try {
      client = mqtt.connect(MQTT_URL, {
        clientId: clientId(),
        clean: true,
        keepalive: 30,
        reconnectPeriod: 4_000,
        connectTimeout: 15_000,
        protocolVersion: 4,
      });
    } catch (error) {
      // WebSocket dapat ditolak browser (kebijakan/extension) secara sinkron.
      const message = error instanceof Error ? error.message : String(error);
      window.setTimeout(() => {
        if (disposed) return;
        setStatus("disconnected");
        setConnectionError(message);
      }, 0);

      return () => {
        disposed = true;
      };
    }

    client.on("connect", () => {
      if (disposed) return;
      connectedRef.current = true;
      setStatus("connected");
      setConnectionError(null);
      client?.subscribe(MQTT_TOPIC, { qos: 0 });
    });

    client.on("reconnect", () => {
      if (!disposed) setStatus("reconnecting");
    });

    client.on("offline", () => {
      if (disposed) return;
      connectedRef.current = false;
      setStatus("reconnecting");
    });

    client.on("close", () => {
      if (disposed) return;
      connectedRef.current = false;
      setConnectionError(
        (current) =>
          current ??
          "Koneksi ke broker terputus atau ditolak. Periksa jaringan/port 8884 (WSS), VPN, firewall, dan extension browser, lalu klik “Hubungkan ulang”.",
      );
      setStatus((previous) =>
        previous === "connecting" ? "reconnecting" : "disconnected",
      );
    });

    client.on("error", (error) => {
      if (disposed) return;
      connectedRef.current = false;
      setConnectionError(
        error instanceof Error ? error.message : String(error),
      );
      setStatus((previous) =>
        previous === "connected" ? "reconnecting" : previous,
      );
    });

    client.on("message", (topic, payload) => {
      if (disposed || topic !== MQTT_TOPIC) return;
      if (modeRef.current !== "live") return;

      const parsed = parseTelemetry(payload.toString());
      if (!parsed) {
        setRejected((previous) => previous + 1);
        return;
      }

      ingest(parsed, "live");
    });

    return () => {
      disposed = true;
      // Jangan removeAllListeners(): timer connack yang masih berjalan dapat
      // memancarkan "error" tanpa listener dan menjadi uncaught exception.
      client.end(true);
    };
  }, [ingest, connectionAttempt]);

  // NFR-02: deteksi offline berdasarkan gap > 15 detik.
  useEffect(() => {
    if (mode !== "live") return;

    const timer = window.setInterval(() => {
      if (lastReceivedAt === null) return;
      setOffline(Date.now() - lastReceivedAt > OFFLINE_TIMEOUT_MS);
    }, 1_000);

    return () => window.clearInterval(timer);
  }, [mode, lastReceivedAt]);

  const effectiveOffline = mode === "sim" ? simOffline : offline;

  // Catat insiden saat perangkat pertama kali terdeteksi offline.
  const wasOfflineRef = useRef(false);
  useEffect(() => {
    if (effectiveOffline && !wasOfflineRef.current) {
      pushIncident(
        "ESP32 Offline",
        "Tidak ada payload baru diterima selama lebih dari 15 detik.",
      );
    }
    wasOfflineRef.current = effectiveOffline;
  }, [effectiveOffline, pushIncident]);

  const latest = records.length > 0 ? records[records.length - 1] : null;

  const chartRecords = useMemo(
    () =>
      records
        .filter((record) => record.temp !== null && record.humidity !== null)
        .slice(-MAX_CHART_POINTS),
    [records],
  );

  const unackedCount = useMemo(
    () => incidents.filter((incident) => !incident.acked).length,
    [incidents],
  );

  const switchMode = useCallback((next: TelemetrySource) => {
    modeRef.current = next;
    setMode(next);

    if (next === "sim") {
      setOffline(false);
    } else {
      setSimOffline(false);
      setOffline(false);
    }
  }, []);

  const runScenario = useCallback(
    (id: ScenarioId) => {
      const payload = scenarioPayload(id);

      switchMode("sim");

      if (!payload) {
        setSimOffline(true);
        return;
      }

      setSimOffline(false);
      ingest(payload, "sim");
    },
    [ingest, switchMode],
  );

  const ackIncident = useCallback((id: number) => {
    setIncidents((previous) =>
      previous.map((incident) =>
        incident.id === id ? { ...incident, acked: true } : incident,
      ),
    );
  }, []);

  const ackAllIncidents = useCallback(() => {
    setIncidents((previous) =>
      previous.map((incident) => ({ ...incident, acked: true })),
    );
  }, []);

  const toggleBuzzer = useCallback(() => {
    setBuzzerOn((previous) => !previous);
  }, []);

  const clearSession = useCallback(() => {
    setRecords([]);
    setIncidents([]);
    setLastReceivedAt(null);
    setOffline(false);
    setSimOffline(false);
    alarmRef.current = false;
    wasOfflineRef.current = false;

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Abaikan.
    }
  }, []);

  const reconnect = useCallback(() => {
    connectedRef.current = false;
    setStatus("connecting");
    setConnectionError(null);
    setConnectionAttempt((value) => value + 1);
  }, []);

  return {
    status,
    connectionError,
    latest,
    records,
    chartRecords,
    mode,
    offline: effectiveOffline,
    lastReceivedAt,
    rejected,
    incidents,
    unackedCount,
    buzzerOn,
    switchMode,
    runScenario,
    ackIncident,
    ackAllIncidents,
    toggleBuzzer,
    clearSession,
    reconnect,
  };
}
