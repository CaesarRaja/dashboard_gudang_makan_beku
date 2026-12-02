"use client";

import { Download, Trash } from "lucide-react";
import { useEffect, useState } from "react";

import { CardShell } from "@/components/ui/card-shell";
import { Chip } from "@/components/ui/chip";
import { PAGE_SIZE } from "@/lib/config";
import { buildCsv, downloadBlob, downloadCsv } from "@/lib/csv";
import { formatMetric } from "@/lib/telemetry";
import type { TelemetryRecord } from "@/lib/types";

interface TelemetryTableProps {
  records: TelemetryRecord[];
  onClear: () => void;
}

export function TelemetryTable({ records, onClear }: TelemetryTableProps) {
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const ordered = [...records].reverse();
  const start = (safePage - 1) * PAGE_SIZE;
  const rows = ordered.slice(start, start + PAGE_SIZE);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);

    try {
      const response = await fetch("/api/telemetry/export", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(String(response.status));

      const blob = await response.blob();
      const text = await blob.text();
      const dataRows = Math.max(0, text.trim().split(/\r?\n/).length - 1);

      if (dataRows === 0) throw new Error("empty");

      downloadBlob("gudang_beku.csv", blob);
      setToast(`gudang_beku.csv diunduh dari database (${dataRows} baris).`);
    } catch {
      if (records.length === 0) {
        setToast("Belum ada riwayat untuk diekspor.");
        return;
      }

      downloadCsv("gudang_beku.csv", buildCsv(records));
      setToast(
        `gudang_beku.csv dibuat dari sesi ini (${records.length} baris).`,
      );
    } finally {
      setExporting(false);
    }
  };

  const handleClear = () => {
    if (records.length === 0) return;
    if (!window.confirm("Hapus seluruh log telemetri sesi ini?")) return;
    onClear();
    setPage(1);
    setToast("Log sesi dibersihkan.");
  };

  return (
    <>
      <CardShell className="flex flex-col gap-4 p-5 sm:p-6">
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold leading-6 tracking-tight text-ink">
              Riwayat Log Telemetri
            </h2>
            <p className="mt-0.5 text-xs leading-4 text-ink-muted">
              Riwayat tersimpan + sesi aktif ({records.length} baris) · ekspor
              gudang_beku.csv
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleClear}
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-low px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash className="h-4 w-4" aria-hidden="true" />
              Reset Sesi
            </button>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? "Menyiapkan…" : "Download CSV"}
            </button>
          </div>
        </header>

        <div className="w-full overflow-x-auto rounded-lg border border-line">
          <table className="w-full border-collapse text-left">
            <thead className="bg-surface-low">
              <tr className="border-b border-line">
                {["No", "Waktu", "Suhu (°C)", "RH (%)", "Cooler", "Alarm"].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-xs text-ink-muted"
                  >
                    Belum ada data telemetri pada sesi ini.
                  </td>
                </tr>
              ) : (
                rows.map((record, index) => (
                  <tr
                    key={record.id}
                    className="transition-colors hover:bg-surface-low"
                  >
                    <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-ink-muted">
                      {records.length - (start + index)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px] tabular-nums text-ink">
                      {record.time}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-ink">
                      {formatMetric(record.temp)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-ink">
                      {formatMetric(record.humidity)}
                    </td>
                    <td className="px-4 py-2.5">
                      <Chip tone={record.cooler === "ON" ? "blue" : "neutral"}>
                        {record.cooler}
                      </Chip>
                    </td>
                    <td className="px-4 py-2.5">
                      <Chip tone={record.alarm ? "red" : "green"}>
                        {record.alarm ? "BAHAYA" : "NORMAL"}
                      </Chip>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <footer className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
          <p className="font-mono text-[11px] text-ink-muted">
            Menampilkan {rows.length} dari {records.length} baris · halaman{" "}
            {safePage}/{totalPages}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className="rounded border border-line bg-surface-low px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              ← Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className="rounded border border-line bg-surface-low px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              Berikutnya →
            </button>
          </div>
        </footer>
      </CardShell>

      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 rounded-lg border border-line bg-ink px-4 py-2.5 text-xs text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
