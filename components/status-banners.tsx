import { TriangleExclamationPoint, WifiOff } from "lucide-react";

import { formatTime } from "@/lib/telemetry";
import type { TelemetryRecord } from "@/lib/types";

interface StatusBannersProps {
  latest: TelemetryRecord | null;
  offline: boolean;
  lastReceivedAt: number | null;
}

export function StatusBanners({
  latest,
  offline,
  lastReceivedAt,
}: StatusBannersProps) {
  const alarm = latest?.alarm ?? false;

  if (!alarm && !offline) return null;

  return (
    <div className="flex flex-col gap-3">
      {alarm && latest && (
        <div
          role="alert"
          className="alarm-pulse flex flex-col justify-between gap-3 rounded-xl border border-danger bg-danger-container px-5 py-4 text-on-danger-container sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <TriangleExclamationPoint
              className="mt-0.5 h-5 w-5 shrink-0 text-danger"
              aria-hidden="true"
            />
            <div>
              <p className="font-display text-sm font-semibold leading-5">
                PERINGATAN BAHAYA: {latest.alarmReasons[0]}
              </p>
              <p className="mt-0.5 text-xs leading-4">
                {latest.alarmReasons.length > 1
                  ? latest.alarmReasons.slice(1).join(" · ")
                  : latest.sensorError
                    ? "Payload sensor tidak valid. Evaluasi fail-safe sisi klien aktif — periksa koneksi DHT22."
                    : "Evaluasi fail-safe aktif. Periksa unit kompresor pendingin dan segel pintu gudang beku."}
              </p>
            </div>
          </div>
          <span className="shrink-0 self-start rounded bg-danger px-2 py-0.5 font-mono text-[11px] font-medium text-white sm:self-center">
            ALARM AKTIF
          </span>
        </div>
      )}

      {offline && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-warn-amber/50 bg-warn-amber-container px-5 py-3.5 text-on-warn-amber-container"
        >
          <WifiOff
            className="mt-0.5 h-5 w-5 shrink-0 text-warn-amber"
            aria-hidden="true"
          />
          <div>
            <p className="font-display text-sm font-semibold leading-5">
              Perangkat ESP32 Offline / Tidak Mengirim Data
            </p>
            <p className="mt-0.5 text-xs leading-4">
              Tidak ada payload baru selama lebih dari 15 detik
              {lastReceivedAt
                ? ` — data terakhir ${formatTime(lastReceivedAt)}`
                : ""}
              . Grafik historis tetap dipertahankan.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
