"use client";

import { Clock, Radio, RotateCw, Snowflake, Wifi, WifiOff } from "lucide-react";

import { Chip } from "@/components/ui/chip";
import { MQTT_TOPIC } from "@/lib/config";
import { formatTime } from "@/lib/telemetry";
import type { MqttStatus, TelemetryRecord, TelemetrySource } from "@/lib/types";

const statusMeta: Record<
  MqttStatus,
  { label: string; tone: "green" | "amber" | "red" }
> = {
  connected: { label: "HiveMQ Connected", tone: "green" },
  connecting: { label: "Menghubungkan…", tone: "amber" },
  reconnecting: { label: "Menyambung ulang…", tone: "amber" },
  disconnected: { label: "Tidak terhubung", tone: "red" },
};

interface HeaderProps {
  status: MqttStatus;
  connectionError: string | null;
  retryCount: number;
  fallback: boolean;
  mode: TelemetrySource;
  offline: boolean;
  latest: TelemetryRecord | null;
  lastReceivedAt: number | null;
  rejected: number;
  onReconnect: () => void;
}

export function Header({
  status,
  connectionError,
  retryCount,
  fallback,
  mode,
  offline,
  latest,
  lastReceivedAt,
  rejected,
  onReconnect,
}: HeaderProps) {
  const meta = statusMeta[status];
  const awaiting = lastReceivedAt === null;
  const statusLabel =
    status === "reconnecting" && retryCount > 0
      ? `${meta.label} (${retryCount})`
      : meta.label;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
            <Snowflake className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-semibold leading-6 tracking-tight text-ink sm:text-lg">
                IIoT Monitoring Gudang Beku — Kelompok 3
              </h1>
              <span className="rounded border border-line bg-surface-low px-1.5 py-0.5 font-mono text-[11px] text-ink-muted">
                UAS_Kel_3_5A
              </span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] leading-4 text-ink-muted">
              wss://broker.hivemq.com:8884/mqtt · Topic: {MQTT_TOPIC}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "sim" ? (
            <Chip tone="amber">MODE SIMULASI</Chip>
          ) : (
            <Chip tone="neutral">DATA LIVE</Chip>
          )}

          <Chip tone={meta.tone}>
            <span
              className={`h-2 w-2 rounded-full ${
                meta.tone === "green"
                  ? "bg-safe-emerald"
                  : meta.tone === "amber"
                    ? "bg-warn-amber"
                    : "bg-danger"
              }`}
              aria-hidden="true"
            />
            {statusLabel}
          </Chip>

          {fallback && (
            <Chip tone="blue">
              <Radio className="h-3 w-3" aria-hidden="true" />
              Sumber: riwayat DB
            </Chip>
          )}

          <Chip tone={offline ? "amber" : awaiting ? "neutral" : "blue"}>
            {offline ? (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Wifi className="h-3 w-3" aria-hidden="true" />
            )}
            {offline
              ? "ESP32 Offline (> 15s)"
              : awaiting
                ? "Menunggu data ESP32"
                : "ESP32 Online · 5s"}
          </Chip>

          <span className="inline-flex items-center gap-1.5 rounded border border-line bg-surface-low px-2 py-1 font-mono text-[11px] text-ink">
            <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
            {lastReceivedAt ? formatTime(lastReceivedAt) : "--:--:--"}
          </span>

          {status !== "connected" && (
            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1.5 rounded border border-line bg-card px-2 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-low focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              Hubungkan ulang
            </button>
          )}
        </div>
      </div>

      {connectionError && status !== "connected" && (
        <div className="border-t border-danger/20 bg-danger-container/50">
          <p className="mx-auto flex w-full max-w-[1440px] items-start gap-1.5 px-4 py-1.5 text-[11px] leading-4 text-on-danger-container sm:px-6">
            <Radio className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              Diagnostik koneksi broker: {connectionError}. Dashboard mencoba
              menyambung ulang otomatis dan tetap menampilkan riwayat
              tersimpan. Jika perlu, matikan VPN/adblock lalu klik “Hubungkan
              ulang”.
            </span>
          </p>
        </div>
      )}

      {rejected > 0 && (
        <div className="border-t border-warn-amber/30 bg-warn-amber-container/60">
          <p className="mx-auto flex w-full max-w-[1440px] items-center gap-1.5 px-4 py-1 text-[11px] text-on-warn-amber-container sm:px-6">
            <Radio className="h-3 w-3" aria-hidden="true" />
            {rejected} pesan dari topic diabaikan karena format payload tidak
            valid (broker publik tanpa autentikasi).
          </p>
        </div>
      )}

      {latest === null && status === "connected" && (
        <span className="sr-only">Terhubung ke broker, menunggu payload.</span>
      )}
    </header>
  );
}
