import { formatMetric } from "@/lib/telemetry";
import type { TelemetryRecord } from "@/lib/types";

const HEADER = [
  "No",
  "Waktu",
  "Suhu (°C)",
  "Kelembapan (%)",
  "Status Cooler",
  "Status Alarm",
];

function escapeCell(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

/** Membuat CSV sesuai kolom pada PRD UI-07. */
export function buildCsv(records: TelemetryRecord[]): string {
  const rows = records.map((record, index) => [
    String(index + 1),
    record.time,
    formatMetric(record.temp),
    formatMetric(record.humidity),
    record.cooler,
    record.alarm ? "BAHAYA" : "NORMAL",
  ]);

  const lines = [HEADER, ...rows].map((cells) =>
    cells.map(escapeCell).join(","),
  );

  return `\uFEFF${lines.join("\r\n")}`;
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, content: string): void {
  downloadBlob(
    filename,
    new Blob([content], { type: "text/csv;charset=utf-8;" }),
  );
}
