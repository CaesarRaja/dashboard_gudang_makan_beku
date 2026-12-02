import { CardShell } from "@/components/ui/card-shell";
import { THRESHOLDS } from "@/lib/config";
import { clamp } from "@/lib/telemetry";
import type { TelemetryRecord } from "@/lib/types";

const WIDTH = 960;
const HEIGHT = 280;
const PAD = { left: 56, right: 56, top: 24, bottom: 36 };
const INNER_W = WIDTH - PAD.left - PAD.right;
const INNER_H = HEIGHT - PAD.top - PAD.bottom;

const TEMP_DOMAIN = { min: -30, max: -5 } as const;
const HUMID_DOMAIN = { min: 50, max: 100 } as const;

interface TrendChartProps {
  records: TelemetryRecord[];
  offline: boolean;
}

export function TrendChart({ records, offline }: TrendChartProps) {
  const count = records.length;

  const xFor = (index: number) =>
    PAD.left + (count === 1 ? INNER_W / 2 : (index / (count - 1)) * INNER_W);

  const yTemp = (value: number) =>
    PAD.top +
    INNER_H -
    ((clamp(value, TEMP_DOMAIN.min, TEMP_DOMAIN.max) - TEMP_DOMAIN.min) /
      (TEMP_DOMAIN.max - TEMP_DOMAIN.min)) *
      INNER_H;

  const yHumid = (value: number) =>
    PAD.top +
    INNER_H -
    ((clamp(value, HUMID_DOMAIN.min, HUMID_DOMAIN.max) - HUMID_DOMAIN.min) /
      (HUMID_DOMAIN.max - HUMID_DOMAIN.min)) *
      INNER_H;

  const tempTicks = [-30, -25, -20, -15, -10, -5];
  const step = Math.max(1, Math.ceil(count / 8));

  const tempPath = records
    .map(
      (record, index) =>
        `${index === 0 ? "M" : "L"} ${xFor(index).toFixed(1)} ${yTemp(record.temp ?? 0).toFixed(1)}`,
    )
    .join(" ");

  const humidPath = records
    .map(
      (record, index) =>
        `${index === 0 ? "M" : "L"} ${xFor(index).toFixed(1)} ${yHumid(record.humidity ?? 0).toFixed(1)}`,
    )
    .join(" ");

  return (
    <CardShell className="flex flex-col gap-4 p-5 sm:p-6">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="font-display text-lg font-semibold leading-6 tracking-tight text-ink">
            Grafik Tren Suhu &amp; Kelembapan Real-Time
          </h2>
          <p className="mt-0.5 text-xs leading-4 text-ink-muted">
            Rolling buffer 50 titik terakhir (interval 5 detik) · Garis
            referensi hysteresis {THRESHOLDS.coolerOn}°C &amp;{" "}
            {THRESHOLDS.coolerOff}°C
            {offline ? " · menampilkan data historis" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <LegendLine className="bg-cryo-blue" label="Suhu (°C)" />
          <LegendLine className="bg-safe-emerald" label="Kelembapan (%)" />
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-0 w-3 border-t-2 border-dashed border-warn-amber" />
            <span className="font-mono text-[11px] text-ink-muted">
              -18°C ON / -22°C OFF
            </span>
          </div>
        </div>
      </header>

      {count === 0 ? (
        <div className="flex h-[240px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-surface-low text-center">
          <p className="text-sm font-semibold text-ink">Menunggu data telemetri</p>
          <p className="max-w-sm text-xs leading-4 text-ink-muted">
            Grafik akan terisi setelah payload pertama diterima dari HiveMQ,
            atau gunakan panel simulasi untuk demo.
          </p>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full min-w-[640px]"
            role="img"
            aria-label="Grafik garis suhu dan kelembapan"
          >
            {tempTicks.map((value, index) => {
              const y = yTemp(value);
              const humidityValue = HUMID_DOMAIN.min + index * 10;
              return (
                <g key={value}>
                  <line
                    x1={PAD.left}
                    y1={y}
                    x2={PAD.left + INNER_W}
                    y2={y}
                    stroke="#DCE3EC"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-ink-muted font-mono text-[11px]"
                  >
                    {value}°C
                  </text>
                  <text
                    x={PAD.left + INNER_W + 10}
                    y={y + 4}
                    textAnchor="start"
                    className="fill-safe-emerald font-mono text-[11px]"
                  >
                    {humidityValue}%
                  </text>
                </g>
              );
            })}

            <line
              x1={PAD.left}
              y1={yTemp(THRESHOLDS.coolerOn)}
              x2={PAD.left + INNER_W}
              y2={yTemp(THRESHOLDS.coolerOn)}
              stroke="#D97706"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text
              x={PAD.left + 8}
              y={yTemp(THRESHOLDS.coolerOn) - 5}
              className="fill-on-warn-amber-container font-mono text-[10px]"
            >
              -18°C (Batas Cooler ON)
            </text>

            <line
              x1={PAD.left}
              y1={yTemp(THRESHOLDS.coolerOff)}
              x2={PAD.left + INNER_W}
              y2={yTemp(THRESHOLDS.coolerOff)}
              stroke="#0284C7"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text
              x={PAD.left + 8}
              y={yTemp(THRESHOLDS.coolerOff) + 13}
              className="fill-on-cryo-blue-container font-mono text-[10px]"
            >
              -22°C (Batas Cooler OFF)
            </text>

            <path
              d={humidPath}
              fill="none"
              stroke="#059669"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={tempPath}
              fill="none"
              stroke="#0284C7"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {records.map((record, index) => (
              <g key={record.id}>
                <circle
                  cx={xFor(index)}
                  cy={yTemp(record.temp ?? 0)}
                  r={3.5}
                  fill="#0284C7"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                >
                  <title>{`${record.time} — Suhu: ${record.temp?.toFixed(1)}°C`}</title>
                </circle>
                <circle
                  cx={xFor(index)}
                  cy={yHumid(record.humidity ?? 0)}
                  r={3}
                  fill="#059669"
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                >
                  <title>{`${record.time} — RH: ${record.humidity?.toFixed(1)}%`}</title>
                </circle>
              </g>
            ))}

            {records.map((record, index) => {
              if (index % step !== 0 && index !== count - 1) return null;
              return (
                <text
                  key={`x-${record.id}`}
                  x={xFor(index)}
                  y={PAD.top + INNER_H + 20}
                  textAnchor="middle"
                  className="fill-ink-muted font-mono text-[10px]"
                >
                  {record.time}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </CardShell>
  );
}

function LegendLine({
  className,
  label,
}: {
  className: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`inline-block h-0.5 w-3 ${className}`} />
      <span className="text-[11px] font-semibold text-ink">{label}</span>
    </div>
  );
}
