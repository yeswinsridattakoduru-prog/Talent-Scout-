"use client";

import type { DimensionScore } from "@/lib/schema";

interface DimensionCardProps {
  title: string;
  dimension: DimensionScore;
}

export function DimensionCard({ title, dimension }: DimensionCardProps) {
  const pct = Math.max(0, Math.min(100, (dimension.score / 25) * 100));

  return (
    <div className="flex flex-col bg-[#FFFFFF] p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-[15px] font-semibold tracking-tight text-[#141413]">
          {title}
        </h3>
        <span className="shrink-0 font-mono text-xs text-[#636059] tabular-nums">
          <span className="font-semibold text-[#141413]">{dimension.score}</span>
          {" / 25"}
        </span>
      </div>

      <div className="mt-3 h-[2px] w-full bg-[#EAE7DF]">
        <div
          className="h-full bg-[#141413] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="mt-4 text-sm leading-relaxed text-[#636059]">
        {dimension.rationale}
      </p>

      {dimension.evidence.length > 0 && (
        <ul className="mt-5 space-y-1.5 border-t border-[#EAE7DF] pt-4">
          {dimension.evidence.map((item, idx) => {
            const isLink =
              item.url.startsWith("http://") || item.url.startsWith("https://");
            const displayPath = item.artifact_label.startsWith(item.repo_name)
              ? item.artifact_label
              : `${item.repo_name}/${item.artifact_label}`;

            if (isLink) {
              return (
                <li key={`${item.url}-${idx}`} className="min-w-0">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${displayPath} — ${item.signal_matched}`}
                    className="group inline-flex max-w-full items-baseline gap-1.5 font-mono text-xs text-[#141413] transition-colors hover:text-[#D94A1E]"
                  >
                    <span className="shrink-0 text-[#636059] group-hover:text-[#D94A1E]">
                      ↗
                    </span>
                    <span className="truncate underline decoration-[#D8D4CA] underline-offset-4 group-hover:decoration-[#D94A1E]">
                      {displayPath}
                    </span>
                  </a>
                </li>
              );
            }

            return (
              <li
                key={`${item.artifact_label}-${idx}`}
                className="font-mono text-xs text-[#636059]"
              >
                {displayPath}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
