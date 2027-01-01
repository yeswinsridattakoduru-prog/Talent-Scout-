"use client";

import type {
  BuilderScorecard,
  ProblemStatementFit,
  RequirementStatus,
} from "@/lib/schema";
import { SIGNAL_CATEGORY_LIST } from "@/lib/signals";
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

const STATUS_STYLE: Record<RequirementStatus, string> = {
  Met: "border-[#141413] bg-[#141413] text-[#FFFFFF]",
  Partial: "border-[#D94A1E] bg-[#FFFFFF] text-[#D94A1E]",
  Missing: "border-[#D8D4CA] bg-[#F6F5F1] text-[#636059]",
};

function formatArtifactPath(url: string): string {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.hostname.toLowerCase().replace(/^www\./, "") === "github.com") {
      if (parts.length >= 4 && parts[2] === "blob") {
        // repo/file
        return `${parts[1]}/${parts.slice(4).join("/")}`;
      }
      if (parts.length >= 4 && parts[2] === "commit") {
        return `${parts[1]}/${parts[3].slice(0, 7)}`;
      }
      if (parts.length >= 2) {
        return `${parts[0]}/${parts[1]}`;
      }
    }
    return parsed.hostname + (parts.length > 0 ? `/${parts.slice(-1)[0]}` : "");
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/, "");
  }
}

function ProblemFitSection({ fit }: { fit: ProblemStatementFit }) {
  const isStrong = fit.fit_verdict === "Strong Fit";
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#636059]">
          Problem Statement Fit
        </h3>
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm text-[#636059] tabular-nums">
            <span
              className={`font-semibold ${
                isStrong ? "text-[#D94A1E]" : "text-[#141413]"
              }`}
            >
              {fit.fit_score}
            </span>
            {" / 100"}
          </span>
          <span
            className={`rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide ${
              isStrong
                ? "border-[#D94A1E] text-[#D94A1E]"
                : fit.fit_verdict === "Partial Fit"
                  ? "border-[#141413] text-[#141413]"
                  : "border-[#D8D4CA] text-[#636059]"
            }`}
          >
            {fit.fit_verdict}
          </span>
        </div>
      </div>

      <div className="border border-[#E4E1D9] bg-[#FFFFFF]">
        <div className="border-b border-[#E4E1D9] px-5 py-4">
          <p className="text-sm leading-relaxed text-[#141413]">{fit.summary}</p>
        </div>

        <ul className="divide-y divide-[#E4E1D9]">
          {fit.requirements_checklist.map((item, idx) => (
            <li
              key={`${item.requirement}-${idx}`}
              className="grid grid-cols-1 gap-3 px-5 py-3.5 sm:grid-cols-[1fr_auto] sm:items-start sm:gap-6"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium text-[#141413]">
                  {item.requirement}
                </p>
                <p className="text-xs leading-relaxed text-[#636059]">
                  {item.evidence_note}
                </p>
                {item.evidence_url && (
                  <div className="pt-0.5">
                    <a
                      href={item.evidence_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-baseline gap-1 font-mono text-xs text-[#141413] transition-colors hover:text-[#D94A1E]"
                    >
                      <span className="shrink-0 text-[#636059]">↗</span>
                      <span className="truncate underline decoration-[#D8D4CA] underline-offset-4 hover:decoration-[#D94A1E]">
                        {formatArtifactPath(item.evidence_url)}
                      </span>
                    </a>
                  </div>
                )}
              </div>

              <span
                className={`inline-block w-fit shrink-0 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
                  STATUS_STYLE[item.status]
                }`}
              >
                {item.status.toUpperCase()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ScorecardView({ scorecard, meta }: ScorecardViewProps) {
  const profileUrl =
    scorecard.profile.profile_url &&
    (scorecard.profile.profile_url.startsWith("http://") ||
      scorecard.profile.profile_url.startsWith("https://"))
      ? scorecard.profile.profile_url
      : null;

  const nonEmptyCategories = SIGNAL_CATEGORY_LIST.filter(
    (cat) => scorecard.detected_stack[cat.key].length > 0
  );

  return (
    <article className="space-y-10">
      {/* Top Band */}
      <section className="flex flex-col justify-between gap-6 border-t border-[#141413] pt-7 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-[#141413]">
              {scorecard.profile.handle_or_name}
            </h2>
            {profileUrl && (
              <a
                href={profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-xs text-[#636059] underline decoration-[#D8D4CA] underline-offset-4 transition-colors hover:text-[#D94A1E] hover:decoration-[#D94A1E]"
              >
                ↗ {profileUrl.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            )}
          </div>

          <p className="max-w-xl text-[15px] leading-relaxed text-[#636059]">
            {scorecard.one_line_summary}
          </p>

          {typeof meta?.repos_inspected === "number" && (
            <p className="pt-1 font-mono text-[11px] text-[#636059] tabular-nums">
              {meta.repos_inspected} original repos inspected
              {typeof meta.skipped_forks === "number" && meta.skipped_forks > 0
                ? ` · ${meta.skipped_forks} forks skipped`
                : ""}
            </p>
          )}
        </div>

        <ScoreGauge score={scorecard.overall_score} tier={scorecard.signal_tier} />
      </section>

      {/* Problem Statement Fit (only when rubric provided) */}
      {scorecard.problem_statement_fit && (
        <ProblemFitSection fit={scorecard.problem_statement_fit} />
      )}

      {/* Detected Stack — 2-Column Spec Table */}
      {nonEmptyCategories.length > 0 && (
        <section>
          <h3 className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-[#636059]">
            Detected Stack
          </h3>
          <div className="border-t border-b border-[#E4E1D9] bg-[#FFFFFF]">
            <dl className="divide-y divide-[#E4E1D9]">
              {nonEmptyCategories.map((cat) => (
                <div
                  key={cat.key}
                  className="grid grid-cols-1 gap-3 px-5 py-3.5 sm:grid-cols-[220px_1fr] sm:items-baseline sm:gap-6"
                >
                  <dt className="font-mono text-[11px] uppercase tracking-wider text-[#636059]">
                    {cat.label}
                  </dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {scorecard.detected_stack[cat.key].map((tag) => (
                      <span
                        key={tag}
                        className="rounded-sm border border-[#E4E1D9] bg-[#F6F5F1] px-2 py-0.5 font-mono text-xs text-[#141413]"
                      >
                        {tag}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {/* Evaluation Dimensions — 2x2 Hairline Grid */}
      <section>
        <h3 className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-[#636059]">
          Evaluation Dimensions
        </h3>
        <div className="grid grid-cols-1 gap-px border border-[#E4E1D9] bg-[#E4E1D9] md:grid-cols-2">
          <DimensionCard
            title="Hardware & Robotics Depth"
            dimension={scorecard.dimensions.hardware_and_robotics_depth}
          />
          <DimensionCard
            title="Shipped Proof of Work"
            dimension={scorecard.dimensions.shipped_proof_of_work}
          />
          <DimensionCard
            title="Stack Relevance"
            dimension={scorecard.dimensions.stack_relevance}
          />
          <DimensionCard
            title="Builder Velocity"
            dimension={scorecard.dimensions.builder_velocity}
          />
        </div>
      </section>

      {/* Gaps & Caveats */}
      {scorecard.gaps_or_caveats.length > 0 && (
        <section>
          <h3 className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-[#636059]">
            Gaps &amp; Caveats
          </h3>
          <div className="border-t border-r border-b border-[#E4E1D9] border-l-2 border-l-[#D94A1E] bg-[#FFFFFF] px-6 py-5">
            <ul className="space-y-2 text-sm leading-relaxed text-[#141413]">
              {scorecard.gaps_or_caveats.map((gap, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-2 h-1 w-1 shrink-0 bg-[#636059]" />
                  <span>{gap}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Intro Note */}
      <IntroNotesPanel notes={scorecard.intro_notes} />
    </article>
  );
}
