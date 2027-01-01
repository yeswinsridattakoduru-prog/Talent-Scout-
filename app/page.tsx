"use client";

import { useEffect, useState } from "react";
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
  placeholder: string;
}> = [
  {
    id: "github",
    label: "GitHub Profile",
    placeholder: "github.com/username or username",
  },
  {
    id: "project_url",
    label: "Project Link",
    placeholder: "https://devfolio.co/projects/...",
  },
  {
    id: "pasted_text",
    label: "Paste Text",
    placeholder:
      "Paste a project description, README excerpt, build log, or hackathon writeup…",
  },
];

const EXAMPLES: Array<{
  id: string;
  display: string;
  mode: SourceType;
  value: string;
  label?: string;
}> = [
  {
    id: "joshnewans",
    display: "joshnewans",
    mode: "github",
    value: "joshnewans",
  },
  {
    id: "SteveMacenski",
    display: "SteveMacenski",
    mode: "github",
    value: "SteveMacenski",
  },
  {
    id: "shadcn",
    display: "shadcn",
    mode: "github",
    value: "shadcn",
  },
  {
    id: "sample-rover",
    display: "Sample Rover",
    mode: "pasted_text",
    label: "Sample Rover",
    value:
      "Built an autonomous mobile rover using ROS 2 Humble, Nav2, Gazebo simulation, custom URDF/Xacro files, ros2_control diff-drive hardware interface, a custom STM32 motor controller board (KiCad PCB + firmware over CAN bus), and a Jetson Orin Nano running TensorRT object detection with WebRTC teleoperation.",
  },
];

const SAMPLE_PROBLEM_PRESET = {
  display: "Sample Problem + Repo",
  mode: "project_url" as SourceType,
  value: "https://github.com/SteveMacenski/slam_toolbox",
  problemStatement:
    "Build a ROS 2 2D SLAM and mapping package suitable for real-world mobile robots. Must include CMake/package.xml ROS 2 build configuration, launch files for deployment, serialization or pose-graph optimization support, and clear documentation for hardware integration. Bonus: active maintenance and Docker or Nav2 integration.",
};

export default function HomePage() {
  const [mode, setMode] = useState<SourceType>("github");
  const [inputValue, setInputValue] = useState("");
  const [projectLabel, setProjectLabel] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [problemOpen, setProblemOpen] = useState(false);
  const [problemStatement, setProblemStatement] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [manualFallback, setManualFallback] = useState<ManualFallbackState | null>(
    null
  );

  const [scorecard, setScorecard] = useState<BuilderScorecard | null>(null);
  const [meta, setMeta] = useState<AnalyzeMeta | undefined>(undefined);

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

  const handleExampleClick = (ex: (typeof EXAMPLES)[number]) => {
    setMode(ex.mode);
    setInputValue(ex.value);
    setProjectLabel(ex.label ?? "");
    setSourceUrl("");
    setError(null);
    setManualFallback(null);
  };

  const handleSampleProblemClick = () => {
    setMode(SAMPLE_PROBLEM_PRESET.mode);
    setInputValue(SAMPLE_PROBLEM_PRESET.value);
    setProjectLabel("");
    setSourceUrl("");
    setProblemStatement(SAMPLE_PROBLEM_PRESET.problemStatement);
    setProblemOpen(true);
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
          label:
            mode === "pasted_text" ? projectLabel.trim() || undefined : undefined,
          sourceUrl:
            mode === "pasted_text" ? sourceUrl.trim() || undefined : undefined,
          problemStatement: problemStatement.trim() || undefined,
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
    <main className="mx-auto min-h-screen max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
      {/* Header */}
      <header className="mb-10 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-[#141413] sm:text-[32px]">
            Physical AI Builder Scout
          </h1>
          <p className="mt-1.5 text-sm text-[#636059]">
            Proof-of-work datasheet for robotics, embedded, and embodied AI builders.
          </p>
        </div>

        {scorecard && (
          <button
            type="button"
            onClick={() => {
              setScorecard(null);
              setMeta(undefined);
              setError(null);
              setManualFallback(null);
            }}
            className="shrink-0 font-mono text-xs text-[#636059] underline decoration-[#D8D4CA] underline-offset-4 transition-colors hover:text-[#141413]"
          >
            Clear
          </button>
        )}
      </header>

      {/* Input Section */}
      <section className="mb-12">
        {/* Underline Mode Tabs */}
        <div
          role="tablist"
          aria-label="Input mode"
          className="mb-5 flex items-center gap-6 border-b border-[#E4E1D9]"
        >
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleModeChange(m.id)}
                className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-[#D94A1E] text-[#141413]"
                    : "border-transparent text-[#636059] hover:text-[#141413]"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Manual Paste Fallback Notice */}
        {manualFallback && (
          <div className="mb-4 border-t border-r border-b border-[#E4E1D9] border-l-2 border-l-[#D94A1E] bg-[#FFFFFF] px-4 py-3 text-xs text-[#141413]">
            <p className="font-medium">
              Could not read enough text from{" "}
              <span className="font-mono">{manualFallback.url}</span>
            </p>
            <p className="mt-1 text-[#636059]">
              {manualFallback.reason ??
                "Paste the project description below to analyze it directly."}
            </p>
            {manualFallback.extracted_github_urls &&
              manualFallback.extracted_github_urls.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[#636059]">
                    Found repo:
                  </span>
                  {manualFallback.extracted_github_urls.slice(0, 2).map((ghUrl) => (
                    <button
                      key={ghUrl}
                      type="button"
                      onClick={() => {
                        setManualFallback(null);
                        setMode("github");
                        setInputValue(ghUrl);
                      }}
                      className="font-mono text-[11px] text-[#D94A1E] underline decoration-[#D94A1E]/40 underline-offset-4 hover:decoration-[#D94A1E]"
                    >
                      {ghUrl.replace(/^https?:\/\/(www\.)?/, "")}
                    </button>
                  ))}
                </div>
              )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "pasted_text" ? (
            <div className="space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={projectLabel}
                  onChange={(e) => setProjectLabel(e.target.value)}
                  placeholder="Builder or project name (optional)"
                  disabled={loading}
                  className="w-full rounded-sm border border-[#D8D4CA] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#141413] placeholder:text-[#96928A] focus:border-[#141413] focus:outline-none disabled:opacity-60"
                />
                <input
                  type="text"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="Source URL (optional)"
                  disabled={loading}
                  className="w-full rounded-sm border border-[#D8D4CA] bg-[#FFFFFF] px-3.5 py-2 font-mono text-xs text-[#141413] placeholder:font-sans placeholder:text-sm placeholder:text-[#96928A] focus:border-[#141413] focus:outline-none disabled:opacity-60"
                />
              </div>
              <textarea
                rows={4}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={activeModeConfig.placeholder}
                disabled={loading}
                className="w-full resize-y rounded-sm border border-[#D8D4CA] bg-[#FFFFFF] px-3.5 py-3 text-sm leading-relaxed text-[#141413] placeholder:text-[#96928A] focus:border-[#141413] focus:outline-none disabled:opacity-60"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-sm bg-[#D94A1E] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#BE3E17] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Analyzing" : "Analyze"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={activeModeConfig.placeholder}
                disabled={loading}
                className="min-w-0 flex-1 rounded-sm border border-[#D8D4CA] bg-[#FFFFFF] px-4 py-2.5 font-mono text-sm text-[#141413] placeholder:font-sans placeholder:text-[#96928A] focus:border-[#141413] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={loading}
                className="shrink-0 rounded-sm bg-[#D94A1E] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#BE3E17] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Analyzing" : "Analyze"}
              </button>
            </div>
          )}

          {/* Optional Collapsible Problem Statement / Rubric */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setProblemOpen((prev) => !prev)}
              aria-expanded={problemOpen}
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#636059] transition-colors hover:text-[#141413]"
            >
              <span>{problemOpen ? "−" : "+"}</span>
              <span>Problem Statement / Rubric (Optional)</span>
              {!problemOpen && problemStatement.trim().length > 0 && (
                <span className="rounded-sm border border-[#D94A1E] px-1.5 py-0 text-[10px] text-[#D94A1E]">
                  Set
                </span>
              )}
            </button>

            {problemOpen && (
              <div className="mt-2">
                <textarea
                  rows={3}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  placeholder="Paste a hackathon problem statement or role requirement to score solution fit..."
                  disabled={loading}
                  className="w-full resize-y rounded-sm border border-[#D8D4CA] bg-[#FFFFFF] px-3.5 py-2.5 text-sm leading-relaxed text-[#141413] placeholder:text-[#96928A] focus:border-[#141413] focus:outline-none disabled:opacity-60"
                />
              </div>
            )}
          </div>
        </form>

        {/* Quiet Inline Examples */}
        <p className="mt-3.5 text-xs text-[#636059]">
          <span className="mr-1.5">Examples:</span>
          {EXAMPLES.map((ex, idx) => (
            <span key={ex.id}>
              {idx > 0 && <span className="mx-1.5 text-[#C5C1B7]">·</span>}
              <button
                type="button"
                onClick={() => handleExampleClick(ex)}
                className="font-mono text-xs text-[#636059] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#141413] hover:decoration-[#D8D4CA]"
              >
                {ex.display}
              </button>
            </span>
          ))}
          <span className="mx-1.5 text-[#C5C1B7]">·</span>
          <button
            type="button"
            onClick={handleSampleProblemClick}
            className="font-mono text-xs text-[#D94A1E] underline decoration-[#D94A1E]/40 underline-offset-4 transition-colors hover:decoration-[#D94A1E]"
          >
            {SAMPLE_PROBLEM_PRESET.display}
          </button>
        </p>

        {/* Error Line */}
        {error && (
          <div className="mt-5 border-t border-r border-b border-[#E4E1D9] border-l-2 border-l-[#D94A1E] bg-[#FFFFFF] px-4 py-3 text-xs leading-relaxed text-[#141413]">
            {error}
          </div>
        )}
      </section>

      {/* Minimal Loading State */}
      {loading && <LoadingSteps mode={mode} activeStep={loadingStep} />}

      {/* Scorecard Dossier */}
      {!loading && scorecard && <ScorecardView scorecard={scorecard} meta={meta} />}
    </main>
  );
}
