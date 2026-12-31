"use client";

import { CheckCircle2, Loader2, Circle } from "lucide-react";
import type { SourceType } from "@/lib/schema";

interface LoadingStepsProps {
  mode: SourceType;
  activeStep: number;
}

const STEPS_BY_MODE: Record<SourceType, string[]> = {
  github: [
    "Resolving profile & filtering original repos",
    "Inspecting file trees & recent commits",
    "Matching robotics, embedded & AI signals",
    "Synthesizing scorecard & intro drafts",
  ],
  project_url: [
    "Fetching project page server-side",
    "Extracting readable writeup & GitHub links",
    "Matching Physical AI stack signals",
    "Synthesizing scorecard & intro drafts",
  ],
  pasted_text: [
    "Parsing pasted build writeup",
    "Scanning for hardware, ROS & edge AI signals",
    "Structuring proof-of-work evidence",
    "Synthesizing scorecard & intro drafts",
  ],
};

export function LoadingSteps({ mode, activeStep }: LoadingStepsProps) {
  const steps = STEPS_BY_MODE[mode];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0e121a] p-6">
      <div className="mb-4 flex items-center gap-2.5 text-sm font-medium text-slate-200">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
        <span>Analyzing builder proof-of-work…</span>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {steps.map((label, idx) => {
          const isDone = idx < activeStep;
          const isCurrent = idx === activeStep;
          return (
            <div
              key={label}
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                isCurrent
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : isDone
                    ? "border-slate-800 bg-slate-900/60 text-slate-300"
                    : "border-slate-800/60 bg-slate-950/40 text-slate-500"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : isCurrent ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-400" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-slate-600" />
              )}
              <span>{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
