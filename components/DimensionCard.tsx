"use client";

import { ExternalLink, FileCode2, GitCommitHorizontal, FolderGit2 } from "lucide-react";
import type { DimensionScore } from "@/lib/schema";

interface DimensionCardProps {
  title: string;
  subtitle: string;
  dimension: DimensionScore;
}

function getBarColor(score: number): string {
  if (score >= 19) return "bg-emerald-500";
  if (score >= 13) return "bg-sky-500";
  if (score >= 7) return "bg-amber-500";
  return "bg-zinc-500";
}

function getEvidenceIcon(label: string) {
  const lower = label.toLowerCase();
  if (lower.startsWith("commit ")) return GitCommitHorizontal;
  if (lower.includes("/") || lower.includes(".")) return FileCode2;
  return FolderGit2;
}

export function DimensionCard({ title, subtitle, dimension }: DimensionCardProps) {
  const pct = Math.max(0, Math.min(100, (dimension.score / 25) * 100));

  return (
    <div className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0e121a] p-5 transition-colors hover:border-slate-700/90">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
        </div>
        <div className="shrink-0 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-sm font-semibold text-white">
          {dimension.score}
          <span className="text-xs font-normal text-slate-500">/25</span>
        </div>
      </div>

      <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${getBarColor(
            dimension.score
          )}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-slate-300">{dimension.rationale}</p>

      <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3.5">
        <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Verified Evidence ({dimension.evidence.length})
        </p>

        {dimension.evidence.length === 0 ? (
          <p className="text-xs italic text-slate-500">
            No specific artifact links matched for this dimension.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {dimension.evidence.map((item, idx) => {
              const Icon = getEvidenceIcon(item.artifact_label);
              const isLink = item.url.startsWith("http://") || item.url.startsWith("https://");

              const content = (
                <>
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-emerald-400" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-xs text-slate-200 group-hover:text-white">
                        {item.artifact_label}
                      </span>
                      {isLink && (
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-500 group-hover:text-emerald-400" />
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="truncate">{item.repo_name}</span>
                      <span>·</span>
                      <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300/90">
                        {item.signal_matched}
                      </span>
                    </div>
                  </div>
                </>
              );

              if (isLink) {
                return (
                  <li key={`${item.url}-${idx}`}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-2 rounded-lg border border-slate-800/70 bg-slate-950/60 px-2.5 py-2 transition-colors hover:border-emerald-500/40 hover:bg-slate-900"
                    >
                      {content}
                    </a>
                  </li>
                );
              }

              return (
                <li
                  key={`${item.artifact_label}-${idx}`}
                  className="flex items-start gap-2 rounded-lg border border-slate-800/70 bg-slate-950/60 px-2.5 py-2"
                >
                  {content}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
