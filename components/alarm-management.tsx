"use client";

import {
  Bell,
  BellOff,
  CheckCheck,
  CircleCheck,
  CircleDot,
} from "lucide-react";

import { CardShell } from "@/components/ui/card-shell";
import { Chip } from "@/components/ui/chip";
import { THRESHOLDS } from "@/lib/config";
import type { AlarmIncident } from "@/lib/types";

const RULES = [
  {
    label: "Suhu Kritis Ruangan",
    detail: `Pemicu: temp ≥ ${THRESHOLDS.tempAlarm.toFixed(1)} °C`,
    tone: "red" as const,
    badge: "AKTIF",
  },
  {
    label: "Kelembapan Berlebih",
    detail: `Pemicu: humidity ≥ ${THRESHOLDS.humidityAlarm.toFixed(1)} %`,
    tone: "red" as const,
    badge: "AKTIF",
  },
  {
    label: "Fail-Safe Sensor DHT22",
    detail: "Pemicu: payload null / NaN",
    tone: "blue" as const,
    badge: "WAJIB",
  },
  {
    label: "Deteksi Offline ESP32",
    detail: "Pemicu: tidak ada payload > 15 detik",
    tone: "amber" as const,
    badge: "AKTIF",
  },
];

interface AlarmManagementProps {
  incidents: AlarmIncident[];
  unackedCount: number;
  buzzerOn: boolean;
  onToggleBuzzer: () => void;
  onAckIncident: (id: number) => void;
  onAckAll: () => void;
}

export function AlarmManagement({
  incidents,
  unackedCount,
  buzzerOn,
  onToggleBuzzer,
  onAckIncident,
  onAckAll,
}: AlarmManagementProps) {
  return (
    <CardShell className="flex flex-col gap-5 p-5 sm:p-6">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-lg font-semibold leading-6 tracking-tight text-ink">
            Manajemen Peringatan Alarm
          </h2>
          <p className="mt-0.5 text-xs leading-4 text-ink-muted">
            Aturan ambang batas fail-safe, kontrol buzzer lokal, dan konfirmasi
            insiden alarm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleBuzzer}
            aria-pressed={buzzerOn}
            title="Bunyi pendek via Web Audio saat alarm baru muncul (audio browser memerlukan interaksi pengguna)."
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              buzzerOn
                ? "border-warn-amber/50 bg-warn-amber-container text-on-warn-amber-container"
                : "border-line bg-surface-low text-ink hover:bg-surface-container"
            }`}
          >
            {buzzerOn ? (
              <Bell className="h-4 w-4" aria-hidden="true" />
            ) : (
              <BellOff className="h-4 w-4" aria-hidden="true" />
            )}
            {buzzerOn ? "Buzzer: Aktif" : "Buzzer: Senyap"}
          </button>

          <button
            type="button"
            onClick={onAckAll}
            disabled={unackedCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Konfirmasi Semua
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-2 lg:col-span-5">
          <h3 className="font-display text-[15px] font-semibold text-ink">
            Aturan Ambang Batas (Client-Side)
          </h3>
          <div className="divide-y divide-line/60 overflow-hidden rounded-lg border border-line bg-surface-low">
            {RULES.map((rule) => (
              <div
                key={rule.label}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-4 text-ink">
                    {rule.label}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] leading-4 text-ink-muted">
                    {rule.detail}
                  </p>
                </div>
                <Chip tone={rule.tone}>{rule.badge}</Chip>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-semibold text-ink">
              Log Insiden Peringatan
            </h3>
            <Chip tone={unackedCount > 0 ? "red" : "green"}>
              {unackedCount} Belum Dikonfirmasi
            </Chip>
          </div>

          <div className="flex flex-col divide-y divide-line/60 overflow-hidden rounded-lg border border-line bg-card">
            {incidents.length === 0 ? (
              <div className="flex items-center gap-2 px-4 py-5 text-xs text-ink-muted">
                <CircleCheck
                  className="h-4 w-4 text-safe-emerald"
                  aria-hidden="true"
                />
                Belum ada insiden alarm pada sesi ini.
              </div>
            ) : (
              incidents.map((incident) => (
                <div
                  key={incident.id}
                  className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <CircleDot
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        incident.acked
                          ? "text-safe-emerald"
                          : "text-danger"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-4 text-ink">
                        {incident.type}
                        <span className="ml-2 font-mono text-[11px] font-medium text-ink-muted">
                          {incident.time}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] leading-4 text-ink-muted">
                        {incident.detail}
                      </p>
                    </div>
                  </div>

                  {incident.acked ? (
                    <span className="shrink-0 self-start text-[11px] font-semibold text-safe-emerald sm:self-center">
                      Dikonfirmasi
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAckIncident(incident.id)}
                      className="shrink-0 self-start rounded border border-line bg-surface-low px-2 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none sm:self-center"
                    >
                      Konfirmasi
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </CardShell>
  );
}
