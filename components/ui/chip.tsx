import type { ReactNode } from "react";

import type { Tone } from "@/lib/telemetry";

const toneClasses: Record<Tone, string> = {
  blue: "bg-cryo-blue-container text-on-cryo-blue-container",
  green: "bg-safe-emerald-container text-on-safe-emerald-container",
  amber: "bg-warn-amber-container text-on-warn-amber-container",
  red: "bg-danger-container text-on-danger-container",
  neutral: "bg-surface-container text-ink-muted",
};

interface ChipProps {
  tone: Tone;
  children: ReactNode;
  className?: string;
}

export function Chip({ tone, children, className = "" }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-wide whitespace-nowrap ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
