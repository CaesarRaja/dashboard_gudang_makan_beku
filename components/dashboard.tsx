"use client";

import { AlarmManagement } from "@/components/alarm-management";
import { HumidityGauge, TemperatureGauge } from "@/components/gauge-cards";
import { Header } from "@/components/header";
import { SimulationPanel } from "@/components/simulation-panel";
import { AlarmCard, CoolerCard } from "@/components/status-cards";
import { StatusBanners } from "@/components/status-banners";
import { TelemetryTable } from "@/components/telemetry-table";
import { TrendChart } from "@/components/trend-chart";
import { useTelemetry } from "@/hooks/use-telemetry";

export function Dashboard() {
  const telemetry = useTelemetry();
  const stale = telemetry.offline;

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        status={telemetry.status}
        connectionError={telemetry.connectionError}
        retryCount={telemetry.retryCount}
        fallback={telemetry.fallback}
        mode={telemetry.mode}
        offline={telemetry.offline}
        latest={telemetry.latest}
        lastReceivedAt={telemetry.lastReceivedAt}
        rejected={telemetry.rejected}
        onReconnect={telemetry.reconnect}
      />

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 pt-5 pb-16 sm:gap-6 sm:px-6">
        <SimulationPanel
          mode={telemetry.mode}
          onSwitchMode={telemetry.switchMode}
          onRunScenario={telemetry.runScenario}
          rejected={telemetry.rejected}
        />

        <StatusBanners
          latest={telemetry.latest}
          offline={telemetry.offline}
          lastReceivedAt={telemetry.lastReceivedAt}
        />

        <section
          aria-label="Telemetri utama gudang beku"
          className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-12"
        >
          <div className="xl:col-span-4">
            <TemperatureGauge record={telemetry.latest} stale={stale} />
          </div>
          <div className="xl:col-span-4">
            <HumidityGauge record={telemetry.latest} stale={stale} />
          </div>
          <div className="flex flex-col gap-5 md:col-span-2 xl:col-span-4">
            <CoolerCard record={telemetry.latest} stale={stale} />
            <AlarmCard record={telemetry.latest} stale={stale} />
          </div>
        </section>

        <TrendChart records={telemetry.chartRecords} offline={telemetry.offline} />

        <AlarmManagement
          incidents={telemetry.incidents}
          unackedCount={telemetry.unackedCount}
          buzzerOn={telemetry.buzzerOn}
          onToggleBuzzer={telemetry.toggleBuzzer}
          onAckIncident={telemetry.ackIncident}
          onAckAll={telemetry.ackAllIncidents}
        />

        <TelemetryTable
          records={telemetry.records}
          onClear={telemetry.clearSession}
        />
      </main>

      <footer className="border-t border-line bg-card">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-1 px-4 py-4 text-[11px] leading-4 text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            UAS_Kel_3_5A · IIoT Monitoring Gudang Makanan Beku · Informatika
            UIN Sjech M. Djamil Djambek Bukittinggi
          </p>
          <p className="font-mono">
            Edge-first · data sesi disimpan lokal, tanpa database
          </p>
        </div>
      </footer>
    </div>
  );
}
