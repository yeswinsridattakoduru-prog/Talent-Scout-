"use client";

import type { SignalTier } from "@/lib/schema";

interface ScoreGaugeProps {
  score: number;
  tier: SignalTier;
}

export function ScoreGauge({ score, tier }: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const isHighSignal = tier === "High Signal Builder";

  return (
    <div className="flex shrink-0 flex-col items-start sm:items-end">
      <div className="flex items-baseline gap-1.5 leading-none">
        <span
          className={`text-5xl font-semibold tracking-tight tabular-nums sm:text-[56px] ${
            isHighSignal ? "text-[#D94A1E]" : "text-[#141413]"
          }`}
        >
          {clamped}
        </span>
        <span className="font-mono text-sm text-[#636059] tabular-nums">/100</span>
      </div>
      <span
        className={`mt-2.5 inline-block rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide ${
          isHighSignal
            ? "border-[#D94A1E] text-[#D94A1E]"
            : "border-[#D8D4CA] text-[#141413]"
        }`}
      >
        {tier}
      </span>
    </div>
  );
}
