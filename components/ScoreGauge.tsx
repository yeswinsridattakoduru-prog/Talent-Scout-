"use client";

import type { SignalTier } from "@/lib/schema";

interface ScoreGaugeProps {
  score: number;
  tier: SignalTier;
}

const TIER_STROKE: Record<SignalTier, string> = {
  "High Signal Builder": "#10b981",
  "Promising Hardware/AI Builder": "#38bdf8",
  "Early / Simulation-Only": "#f59e0b",
  "Low Physical AI Signal": "#71717a",
};

export function ScoreGauge({ score, tier }: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const strokeColor = TIER_STROKE[tier];

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-3xl font-semibold tracking-tight text-white">
          {clamped}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
          / 100
        </span>
      </div>
    </div>
  );
}
