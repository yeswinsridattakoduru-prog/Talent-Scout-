"use client";

import type { SourceType } from "@/lib/schema";

interface LoadingStepsProps {
  mode: SourceType;
  activeStep: number;
}

const STEPS_BY_MODE: Record<SourceType, string[]> = {
  github: [
    "Resolving profile and filtering original repositories",
    "Inspecting repository file trees and recent commits",
    "Matching robotics, embedded, and edge AI signals",
    "Synthesizing datasheet and outreach drafts",
  ],
  project_url: [
    "Fetching project page",
    "Extracting writeup and repository links",
    "Matching robotics, embedded, and edge AI signals",
    "Synthesizing datasheet and outreach drafts",
  ],
  pasted_text: [
    "Parsing build writeup",
    "Scanning for hardware, ROS, and edge AI signals",
    "Structuring proof-of-work evidence",
    "Synthesizing datasheet and outreach drafts",
  ],
};

export function LoadingSteps({ mode, activeStep }: LoadingStepsProps) {
  const steps = STEPS_BY_MODE[mode];
  const label = steps[Math.min(activeStep, steps.length - 1)] ?? steps[0];

  return (
    <div className="border-t border-b border-[#E4E1D9] py-6">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <p className="font-mono text-xs text-[#141413]">{label}…</p>
        <span className="shrink-0 font-mono text-[11px] text-[#636059] tabular-nums">
          {Math.min(activeStep + 1, steps.length)} / {steps.length}
        </span>
      </div>
      <div className="relative h-[2px] w-full overflow-hidden bg-[#E4E1D9]">
        <div className="animate-indeterminate absolute inset-y-0 left-0 w-1/3 bg-[#D94A1E]" />
      </div>
    </div>
  );
}
