"use client";

import { FlaskConical } from "lucide-react";
import { useState } from "react";

import { Chip } from "@/components/ui/chip";
import { SCENARIOS, type ScenarioId } from "@/lib/simulation";
import type { TelemetrySource } from "@/lib/types";

interface SimulationPanelProps {
  mode: TelemetrySource;
  onSwitchMode: (mode: TelemetrySource) => void;
  onRunScenario: (id: ScenarioId) => void;
  rejected: number;
}

export function SimulationPanel({
  mode,
  onSwitchMode,
  onRunScenario,
  rejected,
}: SimulationPanelProps) {
  const [active, setActive] = useState<ScenarioId | null>(null);
  const activeScenario = SCENARIOS.find((item) => item.id === active);

  const handleMode = (next: TelemetrySource) => {
    if (next === "sim") {
      // Beri umpan balik langsung agar tombol terasa berfungsi.
      onRunScenario("normal");
      setActive("normal");
      return;
    }

    onSwitchMode(next);
    setActive(null);
  };

  const handleScenario = (id: ScenarioId) => {
    onRunScenario(id);
    setActive(id);
  };

  return (
    <section
      aria-label="Simulasi skenario telemetri"
      className="rounded-xl border border-line bg-surface-low p-4"
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-primary">
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-semibold text-ink">
                Simulasi Payload ESP32
              </h2>
              <Chip tone={mode === "sim" ? "amber" : "neutral"}>
                {mode === "sim" ? "SIMULASI AKTIF" : "LIVE DARI BROKER"}
              </Chip>
            </div>
            <p className="mt-0.5 max-w-xl text-xs leading-4 text-ink-muted">
              Skenario disuntikkan ke pipeline evaluasi yang sama dengan data
              MQTT — tanpa mengubah project Wokwi. Berguna untuk demo UAS
              skenario sensor error &amp; offline.
            </p>
          </div>
        </div>

        <div
          className="inline-flex shrink-0 rounded-lg border border-line bg-card p-1"
          role="group"
          aria-label="Pilih sumber data"
        >
          <button
            type="button"
            onClick={() => handleMode("live")}
            aria-pressed={mode === "live"}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              mode === "live"
                ? "bg-primary text-white"
                : "text-ink-muted hover:bg-surface-low"
            }`}
          >
            Data Live
          </button>
          <button
            type="button"
            onClick={() => handleMode("sim")}
            aria-pressed={mode === "sim"}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              mode === "sim"
                ? "bg-primary text-white"
                : "text-ink-muted hover:bg-surface-low"
            }`}
          >
            Mode Simulasi
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {SCENARIOS.map((scenario) => {
          const isActive = active === scenario.id;
          return (
            <button
              key={scenario.id}
              type="button"
              onClick={() => handleScenario(scenario.id)}
              aria-pressed={isActive}
              title={scenario.hint}
              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold leading-4 transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                isActive
                  ? "border-primary bg-cryo-blue-container text-on-cryo-blue-container"
                  : "border-line bg-card text-ink hover:bg-surface-container"
              }`}
            >
              {scenario.label}
            </button>
          );
        })}
      </div>

      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-ink-muted">
        <span>
          {activeScenario
            ? `Skenario aktif: ${activeScenario.hint}`
            : "Pilih skenario untuk menyuntikkan payload tiruan."}
        </span>
        {rejected > 0 && (
          <span className="text-warn-amber">
            {rejected} payload live ditolak (tidak valid).
          </span>
        )}
      </p>
    </section>
  );
}
