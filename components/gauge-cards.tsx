import { RadialGauge } from "@/components/radial-gauge";
import { HUMIDITY_RANGE, TEMP_RANGE } from "@/lib/config";
import {
  formatMetric,
  humidityChip,
  temperatureChip,
} from "@/lib/telemetry";
import type { TelemetryRecord } from "@/lib/types";

interface GaugeCardProps {
  record: TelemetryRecord | null;
  stale: boolean;
}

export function TemperatureGauge({ record, stale }: GaugeCardProps) {
  const chip = temperatureChip(record);
  const displayValue = record
    ? record.sensorError
      ? "NaN"
      : formatMetric(record.temp)
    : "—";

  return (
    <RadialGauge
      title="Suhu Ruangan (°C)"
      subtitle="DHT22 · -40°C s.d. 40°C"
      ariaLabel="Gauge suhu ruangan gudang beku"
      displayValue={displayValue}
      needleValue={record?.temp ?? null}
      min={TEMP_RANGE.min}
      max={TEMP_RANGE.max}
      unit="°C"
      chipLabel={chip.label}
      chipTone={chip.tone}
      stale={stale}
      zones={[
        { from: -40, to: -22, color: "#0284C7" },
        { from: -22, to: -18, color: "#059669" },
        { from: -18, to: -15, color: "#D97706" },
        { from: -15, to: 40, color: "#BA1A1A" },
      ]}
      tickLabels={["-40°", "0°", "+40°"]}
      footer={
        <footer className="grid grid-cols-4 gap-1 border-t border-line/60 pt-3 text-center">
          <LegendItem color="bg-cryo-blue" label="≤ -22°" />
          <LegendItem color="bg-safe-emerald" label="-21.9..-18" />
          <LegendItem color="bg-warn-amber" label="-18..-15.1" />
          <LegendItem color="bg-danger" label="≥ -15°" />
        </footer>
      }
    />
  );
}

export function HumidityGauge({ record, stale }: GaugeCardProps) {
  const chip = humidityChip(record);
  const displayValue = record
    ? record.sensorError
      ? "NaN"
      : formatMetric(record.humidity)
    : "—";

  return (
    <RadialGauge
      title="Kelembapan (%)"
      subtitle="RH · 0% s.d. 100%"
      ariaLabel="Gauge kelembapan udara gudang beku"
      displayValue={displayValue}
      needleValue={record?.humidity ?? null}
      min={HUMIDITY_RANGE.min}
      max={HUMIDITY_RANGE.max}
      unit="%"
      chipLabel={chip.label}
      chipTone={chip.tone}
      stale={stale}
      zones={[
        { from: 0, to: 85, color: "#0284C7" },
        { from: 85, to: 100, color: "#BA1A1A" },
      ]}
      tickLabels={["0%", "50%", "100%"]}
      footer={
        <footer className="grid grid-cols-2 gap-2 border-t border-line/60 pt-3 text-center">
          <LegendItem color="bg-cryo-blue" label="Normal: < 85% RH" />
          <LegendItem color="bg-danger" label="Risiko Es: ≥ 85% RH" />
        </footer>
      }
    />
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center">
      <span className={`mb-1 h-1.5 w-full rounded-full ${color}`} />
      <span className="font-mono text-[11px] leading-4 text-ink-muted">
        {label}
      </span>
    </div>
  );
}
