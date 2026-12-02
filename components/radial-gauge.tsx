import type { ReactNode } from "react";

import { Chip } from "@/components/ui/chip";
import { clamp, type Tone } from "@/lib/telemetry";

const CX = 130;
const CY = 136;
const RADIUS = 88;
const START_ANGLE = -120;
const SWEEP = 240;
const NEEDLE_LENGTH = 78;

export interface GaugeZone {
  from: number;
  to: number;
  color: string;
}

interface RadialGaugeProps {
  title: string;
  subtitle: string;
  ariaLabel: string;
  displayValue: string;
  needleValue: number | null;
  min: number;
  max: number;
  unit: string;
  chipLabel: string;
  chipTone: Tone;
  zones: GaugeZone[];
  tickLabels: [string, string, string];
  footer: ReactNode;
  stale?: boolean;
}

function pointAt(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;

  return {
    x: CX + radius * Math.sin(radians),
    y: CY - radius * Math.cos(radians),
  };
}

export function RadialGauge({
  title,
  subtitle,
  ariaLabel,
  displayValue,
  needleValue,
  min,
  max,
  unit,
  chipLabel,
  chipTone,
  zones,
  tickLabels,
  footer,
  stale = false,
}: RadialGaugeProps) {
  const angleFor = (value: number) =>
    START_ANGLE + ((clamp(value, min, max) - min) / (max - min)) * SWEEP;

  const arcPath = (from: number, to: number) => {
    const start = angleFor(from);
    const end = angleFor(to);
    const startPoint = pointAt(start, RADIUS);
    const endPoint = pointAt(end, RADIUS);
    const largeArc = end - start > 180 ? 1 : 0;

    return `M ${startPoint.x.toFixed(2)} ${startPoint.y.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${endPoint.x.toFixed(2)} ${endPoint.y.toFixed(2)}`;
  };

  const needleAngle = needleValue === null ? START_ANGLE : angleFor(needleValue);
  const tickAngles = [START_ANGLE, 0, START_ANGLE + SWEEP];

  return (
    <article
      className={`${stale ? "opacity-80" : ""} flex h-full flex-col justify-between gap-4 rounded-xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-6`}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold leading-6 tracking-tight text-ink">
            {title}
          </h2>
          <p className="mt-0.5 text-xs leading-4 text-ink-muted">{subtitle}</p>
        </div>
        <Chip tone={chipTone}>{chipLabel}</Chip>
      </header>

      <div className="flex flex-col items-center">
        <svg
          viewBox="0 0 260 200"
          className="w-full max-w-[270px]"
          role="img"
          aria-label={ariaLabel}
        >
          {zones.map((zone) => (
            <path
              key={`${zone.from}-${zone.to}`}
              d={arcPath(zone.from, zone.to)}
              fill="none"
              stroke={zone.color}
              strokeWidth={16}
            />
          ))}

          {tickAngles.map((angle, index) => {
            const position = pointAt(angle, RADIUS + 20);
            return (
              <text
                key={angle}
                x={position.x}
                y={position.y + 4}
                textAnchor="middle"
                className="fill-ink-muted font-mono text-[10px]"
              >
                {tickLabels[index]}
              </text>
            );
          })}

          <g
            style={{
              transform: `rotate(${needleAngle.toFixed(1)}deg)`,
              transformOrigin: `${CX}px ${CY}px`,
              transition: "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <polygon
              points={`${CX - 3.5},${CY} ${CX},${CY - NEEDLE_LENGTH} ${CX + 3.5},${CY}`}
              fill="#191C1F"
            />
            <circle cx={CX} cy={CY} r={7} fill="#004B71" />
            <circle cx={CX} cy={CY} r={3} fill="#FFFFFF" />
          </g>
        </svg>

        <div className="-mt-3 flex items-baseline gap-1 tabular-nums">
          <span className="font-display text-4xl font-bold tracking-tight text-ink sm:text-[44px] sm:leading-[48px]">
            {displayValue}
          </span>
          <span className="font-display text-lg font-semibold text-ink-muted">
            {unit}
          </span>
        </div>
      </div>

      {footer}
    </article>
  );
}
