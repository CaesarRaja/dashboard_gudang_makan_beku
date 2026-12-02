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

/** Gabungkan riwayat dari database dengan data live tanpa duplikat. */
function mergeRecords(
  incoming: TelemetryRecord[],
  current: TelemetryRecord[],
): TelemetryRecord[] {
  const byTime = new Map<number, TelemetryRecord>();

  for (const record of incoming) byTime.set(record.receivedAt, record);
  for (const record of current) byTime.set(record.receivedAt, record);

  return [...byTime.values()]
    .sort((a, b) => a.receivedAt - b.receivedAt)
    .slice(-MAX_RECORDS);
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
  const [retryCount, setRetryCount] = useState(0);
  const [fallback, setFallback] = useState(false);

  const modeRef = useRef<TelemetrySource>("live");
  const buzzerRef = useRef(false);
  const alarmRef = useRef(false);
  const connectedRef = useRef(false);
  const incidentIdRef = useRef(1);
  const pendingRef = useRef<TelemetryRecord[]>([]);
  const leaderRef = useRef(false);
  const tabIdRef = useRef("");
  const failureRef = useRef(0);
  const latestReceivedRef = useRef<number | null>(null);
  const lastPollRef = useRef(0);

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
        latestReceivedRef.current = now;
        setFallback(false);
      }

      // Antrekan untuk disimpan ke database (batch tiap 5 detik).
      pendingRef.current.push(record);
      if (pendingRef.current.length > 200) {
        pendingRef.current = pendingRef.current.slice(-200);
      }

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

  // Muat riwayat: prioritaskan database, fallback ke cache localStorage.
  // Ditunda satu tick agar HTML hasil prerender dan render klien pertama sama
  // (menghindari hydration mismatch) sekaligus tidak memicu cascading render.
  useEffect(() => {
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      let restoredFromDb = false;

      try {
        // Ambil bertahap: PostgREST membatasi baris per request, jadi minta
        // beberapa halaman sampai buffer penuh atau data habis.
        const pageSize = 1_000;
        const collected: TelemetryRecord[] = [];
        const maxPages = Math.ceil(MAX_RECORDS / pageSize);

        for (let page = 1; page <= maxPages && !cancelled; page += 1) {
          const response = await fetch(
            `/api/telemetry?page=${page}&pageSize=${pageSize}`,
            { cache: "no-store" },
          );

          if (!response.ok) throw new Error(String(response.status));

          const data: unknown = await response.json();
          const list = (data as { records?: unknown } | null)?.records;

          if (!Array.isArray(list) || list.length === 0) break;

          collected.push(...list.filter(isTelemetryRecord));

          if (list.length < pageSize) break;
        }

        const valid = collected.slice(0, MAX_RECORDS);

        if (valid.length > 0 && !cancelled) {
          const newest = valid[0].receivedAt;

          setRecords((current) => mergeRecords(valid, current));
          setLastReceivedAt((current) => current ?? newest);
          latestReceivedRef.current = Math.max(
            latestReceivedRef.current ?? 0,
            newest,
          );
          restoredFromDb = true;
        }
      } catch {
        // API/database tidak tersedia → pakai cache localStorage di bawah.
      }

      if (!restoredFromDb) {
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const valid = parsed.filter(isTelemetryRecord).slice(-MAX_RECORDS);
              const last = valid.length > 0 ? valid[valid.length - 1] : null;

              if (last && Date.now() - last.receivedAt <= RESTORE_WINDOW_MS) {
                if (!cancelled) {
                  setRecords((current) => mergeRecords(valid, current));
                  setLastReceivedAt((current) => current ?? last.receivedAt);
                  latestReceivedRef.current = Math.max(
                    latestReceivedRef.current ?? 0,
                    last.receivedAt,
                  );
                }
              } else if (valid.length > 0) {
                window.localStorage.removeItem(STORAGE_KEY);
              }
            }
          }
        } catch {
          // localStorage dapat diblokir (mode privat / kuota penuh).
        }
      }

      if (!cancelled) setHydrated(true);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Simpan log dengan debounce agar tidak menulis tiap 5 detik.
  useEffect(() => {
    if (!hydrated) return;

    const timer = window.setTimeout(() => {
      try {
        if (records.length === 0) {
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          // Cache lokal hanya cadangan: simpan sebagian agar tidak menulis
          // ~1 MB ke localStorage setiap kali data baru masuk.
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(records.slice(-500)),
          );
        }
      } catch {
        // Abaikan kegagalan penyimpanan.
      }
    }, 1_500);

    return () => window.clearTimeout(timer);
  }, [records, hydrated]);

  // Simpan ke database: hanya satu tab (leader) yang mengirim agar tidak dobel.
  useEffect(() => {
    const leaderKey = `${STORAGE_KEY}:leader`;

    if (!tabIdRef.current) {
      tabIdRef.current = `tab_${Math.random().toString(36).slice(2, 10)}`;
    }
    const tabId = tabIdRef.current;

    const claimLeadership = () => {
      try {
        const now = Date.now();
        const raw = window.localStorage.getItem(leaderKey);

        if (raw) {
          const parsed = JSON.parse(raw) as { id?: unknown; at?: unknown };
          const isSelf = parsed.id === tabId;
          const isFresh =
            typeof parsed.at === "number" && now - parsed.at < 8_000;

          if (!isSelf && isFresh) {
            leaderRef.current = false;
            return;
          }
        }

        window.localStorage.setItem(
          leaderKey,
          JSON.stringify({ id: tabId, at: now }),
        );
        leaderRef.current = true;
      } catch {
        // localStorage diblokir → izinkan tab ini menulis.
        leaderRef.current = true;
      }
    };

    const flush = async () => {
      if (!leaderRef.current || pendingRef.current.length === 0) return;

      const batch = pendingRef.current.splice(0, 50);

      try {
        const response = await fetch("/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records: batch }),
          keepalive: true,
        });

        if (!response.ok) throw new Error(await response.text());
      } catch {
        // Simpan kembali untuk dicoba pada tick berikutnya.
        pendingRef.current = [...batch, ...pendingRef.current].slice(-200);
      }
    };

    claimLeadership();

    const leaderTimer = window.setInterval(claimLeadership, 3_000);
    const flushTimer = window.setInterval(() => {
      void flush();
    }, 5_000);

    const handlePageHide = () => {
      if (pendingRef.current.length === 0) return;

      const batch = pendingRef.current.splice(0, 50);

      try {
        const blob = new Blob([JSON.stringify({ records: batch })], {
          type: "application/json",
        });

        if (!navigator.sendBeacon("/api/telemetry", blob)) {
          pendingRef.current = [...batch, ...pendingRef.current].slice(-200);
        }
      } catch {
        pendingRef.current = [...batch, ...pendingRef.current].slice(-200);
      }
    };

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      window.clearInterval(leaderTimer);
      window.clearInterval(flushTimer);
      window.removeEventListener("pagehide", handlePageHide);

      try {
        const raw = window.localStorage.getItem(leaderKey);
        if (raw && (JSON.parse(raw) as { id?: unknown }).id === tabId) {
          window.localStorage.removeItem(leaderKey);
        }
      } catch {
        // Abaikan.
      }
    };
  }, []);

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
          "Broker tidak merespons dalam 15 detik (port 8884/WSS bisa diblokir jaringan, VPN, firewall, atau extension). Dashboard mencoba menyambung ulang otomatis.",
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

    // Broker publik kadang menerima socket tetapi tidak mengirim CONNACK
    // ("connack timeout"), sehingga reconnect internal mqtt.js tidak pernah
    // selesai. Setelah beberapa saat, buang client dan buat ulang dengan
    // clientId baru memakai backoff (20s → 40s → 60s).
    const resetDelay = Math.min(
      60_000,
      20_000 * 2 ** Math.min(failureRef.current, 2),
    );

    const resetTimer = window.setTimeout(() => {
      if (disposed || connectedRef.current) return;
      failureRef.current += 1;
      setRetryCount(failureRef.current);
      setConnectionAttempt((value) => value + 1);
    }, resetDelay);

    client.on("connect", () => {
      if (disposed) return;
      connectedRef.current = true;
      failureRef.current = 0;
      setRetryCount(0);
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
          "Koneksi ke broker terputus atau ditolak. Periksa jaringan/port 8884 (WSS), VPN, firewall, dan extension browser. Dashboard menyambung ulang otomatis.",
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
      window.clearTimeout(resetTimer);
      // Jangan removeAllListeners(): timer connack yang masih berjalan dapat
      // memancarkan "error" tanpa listener dan menjadi uncaught exception.
      client.end(true);
    };
  }, [ingest, connectionAttempt]);

  // Fallback: saat broker tidak terhubung (atau data basi), ambil baris baru
  // dari database tiap 5 detik. Hanya request pendek, jadi aman di Vercel.
  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (cancelled || modeRef.current !== "live") return;

      const now = Date.now();
      const last = latestReceivedRef.current;
      const stale = last === null || now - last > OFFLINE_TIMEOUT_MS;
      const interval = connectedRef.current ? 15_000 : 5_000;

      if (connectedRef.current && !stale) return;
      if (now - lastPollRef.current < interval) return;
      lastPollRef.current = now;

      const query = last
        ? `since=${encodeURIComponent(new Date(last).toISOString())}&pageSize=200`
        : "page=1&pageSize=200";

      try {
        const response = await fetch(`/api/telemetry?${query}`, {
          cache: "no-store",
        });
        if (!response.ok || cancelled) return;

        const data: unknown = await response.json();
        const list = (data as { records?: unknown } | null)?.records;

        if (!Array.isArray(list) || cancelled) return;

        const valid = list.filter(isTelemetryRecord);
        if (valid.length === 0) return;

        const newest = valid.reduce(
          (max, record) => Math.max(max, record.receivedAt),
          last ?? 0,
        );

        latestReceivedRef.current = newest;
        setRecords((current) => mergeRecords(valid, current));
        setLastReceivedAt((current) =>
          current === null ? newest : Math.max(current, newest),
        );
        setFallback(true);
      } catch {
        // Diamkan: percobaan berikutnya tetap berjalan.
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 5_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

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
    pendingRef.current = [];
    alarmRef.current = false;
    wasOfflineRef.current = false;
    latestReceivedRef.current = null;
    lastPollRef.current = 0;
    setFallback(false);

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
    retryCount,
    fallback,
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
