import { Shield, ShieldCheck, ShieldExclamationPoint } from "lucide-react";

import { Chip } from "@/components/ui/chip";
import { THRESHOLDS } from "@/lib/config";
import type { TelemetryRecord } from "@/lib/types";

interface StatusCardProps {
  record: TelemetryRecord | null;
  stale: boolean;
}

export function CoolerCard({ record, stale }: StatusCardProps) {
  const awaiting = record === null;
  const isOn = record?.cooler === "ON";
  const spinning = isOn && !stale;

  const container = awaiting
    ? "border-line bg-surface-low text-ink"
    : isOn
      ? "border-cryo-blue/30 bg-cryo-blue-container text-on-cryo-blue-container"
      : "border-line bg-surface-container text-ink";

  return (
    <article
      className={`flex flex-1 flex-col justify-between gap-4 rounded-xl border p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors duration-150 sm:p-6 ${container}`}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
          Status Mesin Pendingin
        </span>
        <span className="rounded-full border border-black/10 bg-white/70 px-2 py-0.5 font-mono text-[11px] font-medium">
          {record?.cooler ?? "—"}
        </span>
      </header>

      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/80">
          <svg
            viewBox="0 0 24 24"
            className={`h-7 w-7 ${spinning ? "fan-spinning text-on-cryo-blue-container" : "text-ink-muted"}`}
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12,11a1,1,0,1,0,1,1A1,1,0,0,0,12,11Zm0-9C9.5,2,8.5,4.2,9.4,6.4c.5,1.2,1.5,2.4,2.1,3.6h1c.6-1.2,1.6-2.4,2.1-3.6C15.5,4.2,14.5,2,12,2Zm0,20c2.5,0,3.5-2.2,2.6-4.4-.5-1.2-1.5-2.4-2.1-3.6h-1c-.6,1.2-1.6,2.4-2.1,3.6C8.5,19.8,9.5,22,12,22ZM2,12c0,2.5,2.2,3.5,4.4,2.6,1.2-.5,2.4-1.5,3.6-2.1v-1c-1.2-.6-2.4-1.6-3.6-2.1C4.2,8.5,2,9.5,2,12Zm20,0c0-2.5-2.2-3.5-4.4-2.6-1.2.5-2.4,1.5-3.6,2.1v1c1.2.6,2.4,1.6,3.6,2.1C19.8,15.5,22,14.5,22,12Z" />
          </svg>
        </div>

        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold leading-5">
            {awaiting
              ? "MENUNGGU DATA SENSOR"
              : isOn
                ? "COOLER AKTIF (PENDINGINAN)"
                : "COOLER STANDBY (TERCAPAI)"}
          </h3>
          <p className="mt-0.5 text-xs leading-4 opacity-80">
            Hysteresis: {THRESHOLDS.coolerOn}°C (ON) / {THRESHOLDS.coolerOff}
            °C (OFF)
          </p>
        </div>
      </div>

      <p className="text-[11px] leading-4 opacity-70">
        {stale
          ? "Status terakhir sebelum data terputus."
          : "Status dibaca langsung dari payload status_cooler ESP32."}
      </p>
    </article>
  );
}

export function AlarmCard({ record, stale }: StatusCardProps) {
  const awaiting = record === null;
  const isAlarm = record?.alarm ?? false;

  const container = awaiting
    ? "border-line bg-surface-low text-ink"
    : isAlarm
      ? "alarm-pulse border-danger bg-danger-container text-on-danger-container"
      : "border-safe-emerald/30 bg-safe-emerald-container text-on-safe-emerald-container";

  const Icon = awaiting
    ? Shield
    : isAlarm
      ? ShieldExclamationPoint
      : ShieldCheck;

  const title = awaiting
    ? "MENUNGGU DATA SENSOR"
    : isAlarm
      ? "PERINGATAN BAHAYA"
      : "SISTEM NORMAL — AMAN";

  const description = awaiting
    ? "Belum ada payload valid diterima dari ESP32."
    : isAlarm
      ? (record?.alarmReasons[0] ?? "Kondisi kritis terdeteksi.")
      : `Ambang Kritis: ≥ ${THRESHOLDS.tempAlarm}°C atau ≥ ${THRESHOLDS.humidityAlarm}% RH`;

  return (
    <article
      className={`flex flex-1 flex-col justify-between gap-4 rounded-xl border p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors duration-150 sm:p-6 ${container}`}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
          Keselamatan Operasional
        </span>
        <Chip tone={awaiting ? "neutral" : isAlarm ? "red" : "green"}>
          {awaiting ? "IDLE" : isAlarm ? "BAHAYA" : "NORMAL"}
        </Chip>
      </header>

      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/80">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold leading-5">
            {title}
          </h3>
          <p className="mt-0.5 line-clamp-2 text-xs leading-4 opacity-80">
            {description}
          </p>
        </div>
      </div>

      <p className="text-[11px] leading-4 opacity-70">
        {stale
          ? "Alarm terakhir dibekukan sampai data baru masuk."
          : "Evaluasi client-side: suhu ≥ -15°C, RH ≥ 85%, atau sensor error."}
      </p>
    </article>
  );
}
