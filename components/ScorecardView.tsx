"use client";

import { AlertTriangle, Cpu, ExternalLink, Layers, Radio, Compass } from "lucide-react";
import type { BuilderScorecard, SignalTier } from "@/lib/schema";
import { SIGNAL_CATEGORY_LIST, type SignalCategoryKey } from "@/lib/signals";
import { ScoreGauge } from "./ScoreGauge";
import { DimensionCard } from "./DimensionCard";
import { IntroNotesPanel } from "./IntroNotesPanel";

interface ScorecardViewProps {
  scorecard: BuilderScorecard;
  meta?: {
    repos_inspected?: number;
    skipped_forks?: number;
    rate_limit_remaining?: number | null;
  };
}

const TIER_BADGE: Record<SignalTier, string> = {
  "High Signal Builder":
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  "Promising Hardware/AI Builder":
    "border-sky-500/40 bg-sky-500/10 text-sky-300",
  "Early / Simulation-Only":
    "border-amber-500/40 bg-amber-500/10 text-amber-300",
  "Low Physical AI Signal":
    "border-zinc-600/50 bg-zinc-500/10 text-zinc-300",
};

const CATEGORY_ICON: Record<SignalCategoryKey, typeof Layers> = {
  robotics_middleware_and_sim: Layers,
  autonomy_and_control: Compass,
  embedded_and_hardware: Cpu,
  teleop_vision_and_edge_ai: Radio,
};

const SOURCE_LABEL = {
  github: "GitHub Profile",
  project_url: "Project Link",
  pasted_text: "Pasted Writeup",
};

export function ScorecardView({ scorecard, meta }: ScorecardViewProps) {
  const totalSignals = SIGNAL_CATEGORY_LIST.reduce(
    (sum, cat) => sum + scorecard.detected_stack[cat.key].length,
    0
  );

  const profileUrl =
    scorecard.profile.profile_url &&
    (scorecard.profile.profile_url.startsWith("http://") ||
      scorecard.profile.profile_url.startsWith("https://"))
      ? scorecard.profile.profile_url
      : null;

  return (
    <div className="space-y-6">
      {/* Top Scorecard Summary */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0e121a] p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <ScoreGauge score={scorecard.overall_score} tier={scorecard.signal_tier} />

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  TIER_BADGE[scorecard.signal_tier]
                }`}
              >
                {scorecard.signal_tier}
              </span>
              <span className="rounded-full border border-slate-800 bg-slate-950 px-2.5 py-0.5 font-mono text-[11px] text-slate-400">
                {SOURCE_LABEL[scorecard.profile.source_type]}
              </span>
              {typeof meta?.repos_inspected === "number" && (
                <span className="font-mono text-[11px] text-slate-500">
                  {meta.repos_inspected} repos inspected
                  {typeof meta.skipped_forks === "number" && meta.skipped_forks > 0
                    ? ` · ${meta.skipped_forks} forks skipped`
                    : ""}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-white">
                {scorecard.profile.handle_or_name}
              </h2>
              {profileUrl && (
                <a
                  href={profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-slate-400 hover:text-emerald-400"
                >
                  <span>open source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              {scorecard.one_line_summary}
            </p>
          </div>
        </div>

        {/* Grouped Detected Stack Signals */}
        <div className="mt-6 border-t border-slate-800/80 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Detected Stack Signals ({totalSignals})
            </h3>
            <span className="font-mono text-[11px] text-slate-500">
              Analyzed {new Date(scorecard.profile.analyzed_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SIGNAL_CATEGORY_LIST.map((cat) => {
              const Icon = CATEGORY_ICON[cat.key];
              const tags = scorecard.detected_stack[cat.key];
              return (
                <div
                  key={cat.key}
                  className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3"
                >
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <Icon className="h-3.5 w-3.5 text-emerald-400/80" />
                    <span className="truncate">{cat.shortLabel}</span>
                  </div>
                  {tags.length === 0 ? (
                    <span className="text-[11px] text-slate-600">None detected</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2x2 Dimension Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        <DimensionCard
          title="Hardware & Robotics Depth"
          subtitle="Real physical builds, CAD/PCB, firmware, and middleware depth"
          dimension={scorecard.dimensions.hardware_and_robotics_depth}
        />
        <DimensionCard
          title="Shipped Proof of Work"
          subtitle="Complete artifacts, runnable setups, launch files, and demos"
          dimension={scorecard.dimensions.shipped_proof_of_work}
        />
        <DimensionCard
          title="Stack Relevance"
          subtitle="Fit across ROS 2, autonomy, embedded buses, and edge AI"
          dimension={scorecard.dimensions.stack_relevance}
        />
        <DimensionCard
          title="Builder Velocity"
          subtitle="Commit cadence, recency, and original shipping frequency"
          dimension={scorecard.dimensions.builder_velocity}
        />
      </div>

      {/* Gaps & Caveats */}
      {scorecard.gaps_or_caveats.length > 0 && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <h3>Gaps &amp; Caveats</h3>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-amber-100/90">
            {scorecard.gaps_or_caveats.map((gap, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                <span>{gap}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Intro Note Drafts */}
      <IntroNotesPanel notes={scorecard.intro_notes} />
    </div>
  );
}
