"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Cpu,
  FileText,
  GitBranch,
  Link2,
  RotateCcw,
} from "lucide-react";
import type { BuilderScorecard, SourceType } from "@/lib/schema";
import { LoadingSteps } from "@/components/LoadingSteps";
import { ScorecardView } from "@/components/ScorecardView";

interface AnalyzeMeta {
  repos_inspected?: number;
  skipped_forks?: number;
  rate_limit_remaining?: number | null;
}

interface ManualFallbackState {
  url: string;
  title?: string;
  reason?: string;
  extracted_github_urls?: string[];
}

const MODES: Array<{
  id: SourceType;
  label: string;
  icon: typeof GitBranch;
  placeholder: string;
  helper: string;
}> = [
  {
    id: "github",
    label: "GitHub Profile",
    icon: GitBranch,
    placeholder: "github.com/username or username",
    helper:
      "Skips forks, inspects up to 8 original repos, file trees, READMEs, and recent commits.",
  },
  {
    id: "project_url",
    label: "Project Link",
    icon: Link2,
    placeholder: "https://devfolio.co/projects/...",
    helper:
      "Fetches a hackathon or project writeup server-side. Falls back to paste if client-rendered.",
  },
  {
    id: "pasted_text",
    label: "Paste Text",
    icon: FileText,
    placeholder:
      "Paste a project description, README excerpt, build log, or hackathon submission…",
    helper:
      "Paste hardware specs, software stack, repos, or build notes to score directly.",
  },
];

export default function HomePage() {
  const [mode, setMode] = useState<SourceType>("github");
  const [inputValue, setInputValue] = useState("");
  const [projectLabel, setProjectLabel] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [manualFallback, setManualFallback] = useState<ManualFallbackState | null>(null);

  const [scorecard, setScorecard] = useState<BuilderScorecard | null>(null);
  const [meta, setMeta] = useState<AnalyzeMeta | undefined>(undefined);

  // Advance multi-step loading indicator smoothly while request is in flight
  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    setLoadingStep(0);
    const t1 = setTimeout(() => setLoadingStep(1), 1600);
    const t2 = setTimeout(() => setLoadingStep(2), 4200);
    const t3 = setTimeout(() => setLoadingStep(3), 7000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [loading]);

  const activeModeConfig = MODES.find((m) => m.id === mode) ?? MODES[0];

  const handleModeChange = (nextMode: SourceType) => {
    setMode(nextMode);
    setError(null);
    setManualFallback(null);
    if (nextMode !== "pasted_text") {
      setProjectLabel("");
      setSourceUrl("");
    }
  };

  const handleReset = () => {
    setScorecard(null);
    setMeta(undefined);
    setError(null);
    setManualFallback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setError(
        mode === "github"
          ? "Enter a GitHub username or profile URL."
          : mode === "project_url"
            ? "Enter a hackathon or project URL."
            : "Paste a project description to analyze."
      );
      return;
    }

    setError(null);
    setManualFallback(null);
    setScorecard(null);
    setMeta(undefined);
    setLoading(true);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          input: trimmed,
          label: mode === "pasted_text" ? projectLabel.trim() || undefined : undefined,
          sourceUrl: mode === "pasted_text" ? sourceUrl.trim() || undefined : undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(
          typeof data?.error === "string"
            ? data.error
            : `Analysis failed (HTTP ${res.status}).`
        );
        return;
      }

      if (data?.needsManualPaste) {
        setManualFallback({
          url: data.url ?? trimmed,
          title: data.title,
          reason: data.reason,
          extracted_github_urls: data.extracted_github_urls,
        });
        // Pre-fill paste mode cleanly so user can paste immediately
        setSourceUrl(data.url ?? trimmed);
        setProjectLabel(data.title ?? "");
        setMode("pasted_text");
        setInputValue("");
        return;
      }

      if (data?.scorecard) {
        setScorecard(data.scorecard as BuilderScorecard);
        setMeta(data.meta as AnalyzeMeta | undefined);
      } else {
        setError("Unexpected response format from server.");
      }
    } catch {
      setError("Network error while contacting the analysis endpoint.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-emerald-300">
            <Cpu className="h-3 w-3" />
            Robotics &amp; Embodied AI
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Physical AI Builder Scout
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-slate-400">
            Proof-of-work scorecards and grounded intro notes from GitHub repos,
            hackathon links, or pasted build writeups.
          </p>
        </div>

        {scorecard && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New review
          </button>
        )}
      </header>

      {/* Input Panel */}
      <section className="mb-8 rounded-xl border border-slate-800/90 bg-[#0e121a] p-5">
        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Input mode"
          className="mb-4 inline-flex w-full rounded-lg border border-slate-800 bg-slate-950 p-1 sm:w-auto"
        >
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleModeChange(m.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors sm:flex-initial ${
                  active
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Manual Paste Fallback Notice */}
        {manualFallback && (
          <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <p className="font-medium text-amber-100">
              Could not extract enough text from{" "}
              <span className="font-mono">{manualFallback.url}</span>
            </p>
            <p className="mt-1 text-amber-200/90">
              {manualFallback.reason ??
                "Paste the project description below so we can score it directly."}
            </p>
            {manualFallback.extracted_github_urls &&
              manualFallback.extracted_github_urls.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-amber-300/90">Found GitHub link:</span>
                  {manualFallback.extracted_github_urls.slice(0, 2).map((ghUrl) => (
                    <button
                      key={ghUrl}
                      type="button"
                      onClick={() => {
                        setManualFallback(null);
                        setMode("github");
                        setInputValue(ghUrl);
                      }}
                      className="rounded border border-amber-400/30 bg-slate-950/60 px-2 py-0.5 font-mono text-[11px] text-amber-200 hover:bg-slate-900"
                    >
                      Review {ghUrl.replace(/^https?:\/\/(www\.)?/, "")}
                    </button>
                  ))}
                </div>
              )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "pasted_text" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={projectLabel}
                  onChange={(e) => setProjectLabel(e.target.value)}
                  placeholder="Builder or project name (optional)"
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
                />
                <input
                  type="text"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="Source URL (optional)"
                  disabled={loading}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
                />
              </div>
              <textarea
                rows={5}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={activeModeConfig.placeholder}
                disabled={loading}
                className="w-full resize-y rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
              />
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-xs text-slate-500">{activeModeConfig.helper}</p>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Analyzing…" : "Analyze Build"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={activeModeConfig.placeholder}
                  disabled={loading}
                  className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-medium text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Scouting…" : "Scout Builder"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">{activeModeConfig.helper}</p>
            </>
          )}
        </form>

        {/* Error Message */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}
      </section>

      {/* Loading Indicator */}
      {loading && <LoadingSteps mode={mode} activeStep={loadingStep} />}

      {/* Scorecard Output */}
      {!loading && scorecard && <ScorecardView scorecard={scorecard} meta={meta} />}
    </main>
  );
}
