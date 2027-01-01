import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import {
  BuilderScorecardSchema,
  type BuilderScorecard,
  type SourceType,
} from "@/lib/schema";
import {
  extractGitHubRepoRef,
  GitHubNotFoundError,
  GitHubRateLimitError,
  inspectGitHubProfile,
  inspectSingleGitHubRepo,
  type GitHubInspectionResult,
} from "@/lib/github";
import { fetchProjectUrl } from "@/lib/fetch-project";
import { matchTextSignals, type DetectedStack } from "@/lib/signals";

export const runtime = "nodejs";
export const maxDuration = 60;

const AnalyzeRequestSchema = z.object({
  mode: z.enum(["github", "project_url", "pasted_text"]),
  input: z.string().min(1, "Please provide input to analyze."),
  label: z.string().optional(),
  sourceUrl: z.string().optional(),
  problemStatement: z.string().optional(),
});

const problemStatementFitGeminiSchema = {
  type: Type.OBJECT,
  required: ["fit_score", "fit_verdict", "summary", "requirements_checklist"],
  properties: {
    fit_score: { type: Type.INTEGER },
    fit_verdict: {
      type: Type.STRING,
      enum: ["Strong Fit", "Partial Fit", "Weak Fit"],
    },
    summary: { type: Type.STRING },
    requirements_checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["requirement", "status", "evidence_note"],
        properties: {
          requirement: { type: Type.STRING },
          status: {
            type: Type.STRING,
            enum: ["Met", "Partial", "Missing"],
          },
          evidence_note: { type: Type.STRING },
          evidence_url: { type: Type.STRING },
        },
      },
    },
  },
};

const geminiResponseSchema = {
  type: Type.OBJECT,
  required: [
    "profile",
    "overall_score",
    "signal_tier",
    "one_line_summary",
    "detected_stack",
    "dimensions",
    "gaps_or_caveats",
    "intro_notes",
  ],
  properties: {
    profile: {
      type: Type.OBJECT,
      required: ["handle_or_name", "source_type", "analyzed_at"],
      properties: {
        handle_or_name: { type: Type.STRING },
        source_type: {
          type: Type.STRING,
          enum: ["github", "project_url", "pasted_text"],
        },
        profile_url: { type: Type.STRING },
        analyzed_at: { type: Type.STRING },
      },
    },
    overall_score: { type: Type.INTEGER },
    signal_tier: {
      type: Type.STRING,
      enum: [
        "High Signal Builder",
        "Promising Hardware/AI Builder",
        "Early / Simulation-Only",
        "Low Physical AI Signal",
      ],
    },
    one_line_summary: { type: Type.STRING },
    detected_stack: {
      type: Type.OBJECT,
      required: [
        "robotics_middleware_and_sim",
        "autonomy_and_control",
        "embedded_and_hardware",
        "teleop_vision_and_edge_ai",
      ],
      properties: {
        robotics_middleware_and_sim: { type: Type.ARRAY, items: { type: Type.STRING } },
        autonomy_and_control: { type: Type.ARRAY, items: { type: Type.STRING } },
        embedded_and_hardware: { type: Type.ARRAY, items: { type: Type.STRING } },
        teleop_vision_and_edge_ai: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
    dimensions: {
      type: Type.OBJECT,
      required: [
        "hardware_and_robotics_depth",
        "shipped_proof_of_work",
        "stack_relevance",
        "builder_velocity",
      ],
      properties: {
        hardware_and_robotics_depth: {
          type: Type.OBJECT,
          required: ["score", "rationale", "evidence"],
          properties: {
            score: { type: Type.INTEGER },
            rationale: { type: Type.STRING },
            evidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["repo_name", "artifact_label", "url", "signal_matched"],
                properties: {
                  repo_name: { type: Type.STRING },
                  artifact_label: { type: Type.STRING },
                  url: { type: Type.STRING },
                  signal_matched: { type: Type.STRING },
                },
              },
            },
          },
        },
        shipped_proof_of_work: {
          type: Type.OBJECT,
          required: ["score", "rationale", "evidence"],
          properties: {
            score: { type: Type.INTEGER },
            rationale: { type: Type.STRING },
            evidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["repo_name", "artifact_label", "url", "signal_matched"],
                properties: {
                  repo_name: { type: Type.STRING },
                  artifact_label: { type: Type.STRING },
                  url: { type: Type.STRING },
                  signal_matched: { type: Type.STRING },
                },
              },
            },
          },
        },
        stack_relevance: {
          type: Type.OBJECT,
          required: ["score", "rationale", "evidence"],
          properties: {
            score: { type: Type.INTEGER },
            rationale: { type: Type.STRING },
            evidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["repo_name", "artifact_label", "url", "signal_matched"],
                properties: {
                  repo_name: { type: Type.STRING },
                  artifact_label: { type: Type.STRING },
                  url: { type: Type.STRING },
                  signal_matched: { type: Type.STRING },
                },
              },
            },
          },
        },
        builder_velocity: {
          type: Type.OBJECT,
          required: ["score", "rationale", "evidence"],
          properties: {
            score: { type: Type.INTEGER },
            rationale: { type: Type.STRING },
            evidence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["repo_name", "artifact_label", "url", "signal_matched"],
                properties: {
                  repo_name: { type: Type.STRING },
                  artifact_label: { type: Type.STRING },
                  url: { type: Type.STRING },
                  signal_matched: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    },
    gaps_or_caveats: { type: Type.ARRAY, items: { type: Type.STRING } },
    intro_notes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["tone", "message", "referenced_artifact_url"],
        properties: {
          tone: {
            type: Type.STRING,
            enum: ["founder", "recruiter", "peer_builder"],
          },
          message: { type: Type.STRING },
          referenced_artifact_url: { type: Type.STRING },
        },
      },
    },
  },
};

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeUrlList(
  scorecard: BuilderScorecard,
  allowedUrls: string[],
  fallbackUrl: string
): BuilderScorecard {
  const allowed = new Set(allowedUrls.filter(Boolean));
  const sanitize = (url: string) => {
    if (url && allowed.has(url)) return url;
    if (url) {
      // Allow exact prefix match only if trailing slash differs
      const stripped = url.replace(/\/$/, "");
      for (const candidate of allowed) {
        if (candidate.replace(/\/$/, "") === stripped) return candidate;
      }
    }
    return fallbackUrl;
  };

  const dimKeys = [
    "hardware_and_robotics_depth",
    "shipped_proof_of_work",
    "stack_relevance",
    "builder_velocity",
  ] as const;

  const nextDimensions = { ...scorecard.dimensions };
  for (const key of dimKeys) {
    nextDimensions[key] = {
      ...nextDimensions[key],
      score: clampInt(nextDimensions[key].score, 0, 25),
      evidence: nextDimensions[key].evidence
        .map((item) => ({
          ...item,
          url: sanitize(item.url),
        }))
        .filter((item) => Boolean(item.url) || scorecard.profile.source_type === "pasted_text"),
    };
  }

  const nextNotes = scorecard.intro_notes.map((note) => ({
    ...note,
    referenced_artifact_url: sanitize(note.referenced_artifact_url),
  }));

  let nextProblemFit = scorecard.problem_statement_fit;
  if (nextProblemFit) {
    nextProblemFit = {
      ...nextProblemFit,
      fit_score: clampInt(nextProblemFit.fit_score, 0, 100),
      summary:
        nextProblemFit.summary.length > 200
          ? `${nextProblemFit.summary.slice(0, 197).trimEnd()}...`
          : nextProblemFit.summary,
      requirements_checklist: nextProblemFit.requirements_checklist
        .slice(0, 6)
        .map((item) => {
          const rawUrl = item.evidence_url?.trim() ?? "";
          let validUrl: string | undefined;
          if (rawUrl && allowed.has(rawUrl)) {
            validUrl = rawUrl;
          } else if (rawUrl) {
            const stripped = rawUrl.replace(/\/$/, "");
            for (const candidate of allowed) {
              if (candidate.replace(/\/$/, "") === stripped) {
                validUrl = candidate;
                break;
              }
            }
          }
          if (validUrl && !/^https?:\/\//i.test(validUrl)) {
            validUrl = undefined;
          }
          return {
            requirement: item.requirement,
            status: item.status,
            evidence_note: item.evidence_note,
            ...(validUrl ? { evidence_url: validUrl } : {}),
          };
        }),
    };
  }

  const overallScore = clampInt(
    nextDimensions.hardware_and_robotics_depth.score +
    nextDimensions.shipped_proof_of_work.score +
    nextDimensions.stack_relevance.score +
    nextDimensions.builder_velocity.score,
    0,
    100
  );

  const summary =
    scorecard.one_line_summary.length > 160
      ? `${scorecard.one_line_summary.slice(0, 157).trimEnd()}...`
      : scorecard.one_line_summary;

  return {
    ...scorecard,
    overall_score: overallScore,
    one_line_summary: summary,
    dimensions: nextDimensions,
    gaps_or_caveats: scorecard.gaps_or_caveats.slice(0, 4),
    intro_notes: nextNotes,
    ...(nextProblemFit ? { problem_statement_fit: nextProblemFit } : {}),
  };
}

function buildGitHubContext(gh: GitHubInspectionResult): string {
  const repoSummaries = gh.repos.map((r) => ({
    name: r.name,
    url: r.html_url,
    description: r.description,
    language: r.language,
    topics: r.topics,
    stars: r.stargazers_count,
    pushed_at: r.pushed_at,
    created_at: r.created_at,
    recent_commits_count: r.recent_commits_count,
    latest_commit_dates: r.latest_commit_dates.slice(0, 5),
    commit_samples: r.commit_samples.slice(0, 4),
    matched_files: r.matched_files.slice(0, 10),
    detected_stack: r.detected_stack,
    readme_excerpt: r.readme_excerpt.slice(0, 500),
  }));

  return JSON.stringify(
    {
      profile: {
        username: gh.username,
        display_name: gh.display_name,
        profile_url: gh.profile_url,
        bio: gh.bio,
        company: gh.company,
        location: gh.location,
        public_repos: gh.public_repos,
        followers: gh.followers,
        original_repos_checked: gh.total_original_repos_checked,
        skipped_forks: gh.skipped_forks,
      },
      detected_stack_summary: gh.detected_stack,
      inspected_repositories: repoSummaries,
      allowed_urls: gh.allowed_urls,
    },
    null,
    2
  );
}

function buildSystemInstruction(
  sourceType: SourceType,
  analyzedAt: string,
  hasProblemStatement: boolean
): string {
  const problemInstruction = hasProblemStatement
    ? `

PROBLEM STATEMENT / RUBRIC EVALUATION:
11. A problem statement or rubric is provided. Extract 3-6 concrete, verifiable requirements from it.
12. Populate "problem_statement_fit" with:
    - fit_score (0-100 integer reflecting how completely the project satisfies the rubric based strictly on verified evidence)
    - fit_verdict: "Strong Fit" (75-100), "Partial Fit" (40-74), or "Weak Fit" (0-39)
    - summary: factual 1-2 sentence synthesis (max 200 characters)
    - requirements_checklist: 3-6 items, each with:
      * requirement: concise requirement extracted from the problem statement
      * status: "Met", "Partial", or "Missing" (grade strictly against fetched artifacts; if there is no evidence, mark "Missing")
      * evidence_note: short factual explanation referencing exact files, commits, or details present in the data
      * evidence_url: ONLY set if a verbatim URL from allowed_urls directly backs this requirement (omit otherwise — never invent URLs or file paths)
13. Tailor all 3 "intro_notes" to reference how the project addresses (or partially addresses) the problem statement while keeping the tone understated and buzzword-free.`
    : "";

  return `You are a sharp, pragmatic technical scout evaluating robotics, embedded systems, and Physical AI builders.

STRICT EVIDENCE RULES:
1. NEVER invent repositories, file paths, commits, hardware builds, metrics, or URLs.
2. ONLY cite URLs that appear verbatim in the provided "allowed_urls" list. If there are no URLs in the provided data (e.g. pasted text), set referenced_artifact_url to "" and only include evidence items that clearly come from the text (with url "" or the provided source URL).
3. Base every dimension score (0-25 integer) strictly on verifiable proof-of-work in the provided data:
   - hardware_and_robotics_depth: real hardware/firmware/PCB/CAD/middleware/sim artifacts vs toy tutorials.
   - shipped_proof_of_work: complete repos, clear READMEs, runnable Dockerfiles/launch files, working demos, real builds.
   - stack_relevance: alignment with ROS 2, Gazebo/Isaac/MuJoCo, PX4/SLAM/control, STM32/ESP32/KiCad/CAN, WebRTC/Jetson/TensorRT/LeRobot/VLA.
   - builder_velocity: recency, commit cadence, number of original projects, consistent shipping.
4. overall_score MUST equal the exact sum of the 4 dimension scores (0-100).
5. signal_tier mapping guide:
   - 75-100: "High Signal Builder"
   - 50-74: "Promising Hardware/AI Builder"
   - 25-49: "Early / Simulation-Only"
   - 0-24: "Low Physical AI Signal"
6. one_line_summary: concise, factual, max 160 characters, no hype.
7. gaps_or_caveats: up to 4 grounded, honest gaps (e.g. simulation-only, few commits, unmaintained repos, missing README/tests).
8. intro_notes: EXACTLY 3 objects with tones "founder", "recruiter", and "peer_builder".
   - Each message must be 2-3 understated, human sentences.
   - Zero buzzwords (never write "passionate", "impressed", "rockstar", "cutting-edge", "synergy", "revolutionary", "keen", "delve", "game-changer", "excited to connect").
   - Reference a specific repo, file, commit, or hardware detail from the provided data.
   - Set referenced_artifact_url to a verbatim URL from allowed_urls (or "" if none exist).
9. Use source_type="${sourceType}" and analyzed_at="${analyzedAt}".
10. Keep detected_stack populated with the matched tags from the provided signal data (you may include any additional exact tags from the 4 configured categories that clearly appear in the data, never hallucinate ones that aren't there).${problemInstruction}`;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsedReq = AnalyzeRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      { error: parsedReq.error.issues[0]?.message ?? "Invalid request payload." },
      { status: 400 }
    );
  }

  const { mode, input, label, sourceUrl, problemStatement } = parsedReq.data;
  const trimmedProblem = problemStatement?.trim().slice(0, 4000) || "";
  const hasProblemStatement = trimmedProblem.length > 0;
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Missing GEMINI_API_KEY. Copy .env.example to .env.local, add your Gemini API key, and restart the dev server.",
      },
      { status: 500 }
    );
  }

  const analyzedAt = new Date().toISOString();
  let promptContext = "";
  let allowedUrls: string[] = [];
  let fallbackUrl = "";
  let detectedStack: DetectedStack = {
    robotics_middleware_and_sim: [],
    autonomy_and_control: [],
    embedded_and_hardware: [],
    teleop_vision_and_edge_ai: [],
  };
  let meta: Record<string, unknown> = {};

  try {
    if (mode === "github") {
      const gh = await inspectGitHubProfile(input);
      promptContext = buildGitHubContext(gh);
      allowedUrls = gh.allowed_urls;
      fallbackUrl = gh.profile_url;
      detectedStack = gh.detected_stack;
      meta = {
        repos_inspected: gh.repos.length,
        skipped_forks: gh.skipped_forks,
        rate_limit_remaining: gh.rate_limit_remaining,
      };
    } else if (mode === "project_url") {
      const ghRepoRef = extractGitHubRepoRef(input);
      if (ghRepoRef) {
        const single = await inspectSingleGitHubRepo(ghRepoRef.owner, ghRepoRef.repo);
        allowedUrls = single.allowed_urls;
        fallbackUrl = single.repo.html_url;
        detectedStack = single.detected_stack;
        promptContext = JSON.stringify(
          {
            source_kind: "github_single_repository",
            repository: {
              name: single.repo.name,
              full_name: single.repo.full_name,
              url: single.repo.html_url,
              description: single.repo.description,
              language: single.repo.language,
              topics: single.repo.topics,
              stars: single.repo.stargazers_count,
              forks: single.repo.forks_count,
              default_branch: single.repo.default_branch,
              pushed_at: single.repo.pushed_at,
              created_at: single.repo.created_at,
              recent_commits_count: single.repo.recent_commits_count,
              latest_commit_dates: single.repo.latest_commit_dates.slice(0, 8),
              commit_samples: single.repo.commit_samples,
              matched_files: single.repo.matched_files,
              detected_stack: single.repo.detected_stack,
              readme_excerpt: single.repo.readme_excerpt,
            },
            detected_stack_summary: single.detected_stack,
            allowed_urls: single.allowed_urls,
          },
          null,
          2
        );
        meta = {
          repos_inspected: 1,
          project_url: single.repo.html_url,
          rate_limit_remaining: single.rate_limit_remaining,
        };
      } else {
        const project = await fetchProjectUrl(input);
        if (project.needsManualPaste) {
          return NextResponse.json({
            needsManualPaste: true,
            url: project.url,
            title: project.title,
            reason: project.reason,
            extracted_github_urls: project.extracted_github_urls,
          });
        }

        allowedUrls = [project.url, ...project.extracted_github_urls];
        fallbackUrl = project.url;
        detectedStack = project.detected_stack;
        promptContext = JSON.stringify(
          {
            project_url: project.url,
            page_title: project.title,
            detected_stack_summary: project.detected_stack,
            extracted_github_links: project.extracted_github_urls,
            allowed_urls: allowedUrls,
            page_text: project.text,
          },
          null,
          2
        );
        meta = {
          project_url: project.url,
          extracted_github_urls: project.extracted_github_urls,
        };
      }
    } else {
      const trimmedText = input.trim().slice(0, 16000);
      if (trimmedText.length < 30) {
        return NextResponse.json(
          { error: "Please paste at least a short paragraph describing the project or build." },
          { status: 400 }
        );
      }

      const inlineGithubMatches = Array.from(
        new Set(
          (
            trimmedText.match(
              /https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?/gi
            ) ?? []
          ).map((u) => u.replace(/[),.;'"]+$/, ""))
        )
      ).slice(0, 10);

      allowedUrls = [
        ...(sourceUrl?.trim() ? [sourceUrl.trim()] : []),
        ...inlineGithubMatches,
      ];
      fallbackUrl = allowedUrls[0] ?? "";
      detectedStack = matchTextSignals(trimmedText);

      promptContext = JSON.stringify(
        {
          project_label: label?.trim() || "Pasted Project Writeup",
          source_url: sourceUrl?.trim() || null,
          detected_stack_summary: detectedStack,
          allowed_urls: allowedUrls,
          project_text: trimmedText,
        },
        null,
        2
      );
    }
  } catch (err) {
    if (err instanceof GitHubRateLimitError) {
      return NextResponse.json({ error: err.message, rateLimited: true }, { status: 429 });
    }
    if (err instanceof GitHubNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    const msg = err instanceof Error ? err.message : "Failed to inspect source data.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Synthesize scorecard via Gemini (default: gemini-3.5-flash-lite)
  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const activeSchema = hasProblemStatement
      ? {
          ...geminiResponseSchema,
          required: [...geminiResponseSchema.required, "problem_statement_fit"],
          properties: {
            ...geminiResponseSchema.properties,
            problem_statement_fit: problemStatementFitGeminiSchema,
          },
        }
      : geminiResponseSchema;

    const userPrompt = hasProblemStatement
      ? `Analyze this builder / project evidence against the provided problem statement and return a strictly grounded BuilderScorecard JSON object including problem_statement_fit.\n\nPROBLEM STATEMENT / RUBRIC:\n${trimmedProblem}\n\nEVIDENCE DATA:\n${promptContext}`
      : `Analyze this builder / project evidence and return a strictly grounded BuilderScorecard JSON object.\n\nEVIDENCE DATA:\n${promptContext}`;

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction: buildSystemInstruction(mode, analyzedAt, hasProblemStatement),
        responseMimeType: "application/json",
        responseSchema: activeSchema,
        temperature: 0.25,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: "Gemini returned an empty response. Please retry." },
        { status: 502 }
      );
    }

    let parsedJson: unknown;
    try {
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      parsedJson = JSON.parse(cleaned);
    } catch {
      return NextResponse.json(
        { error: "Gemini returned invalid JSON. Please retry." },
        { status: 502 }
      );
    }

    // Clamp minor length/range slips before strict Zod validation
    if (parsedJson && typeof parsedJson === "object") {
      const draft = parsedJson as Record<string, unknown>;
      if (typeof draft.one_line_summary === "string" && draft.one_line_summary.length > 160) {
        draft.one_line_summary = `${draft.one_line_summary.slice(0, 157).trimEnd()}...`;
      }
      if (Array.isArray(draft.gaps_or_caveats) && draft.gaps_or_caveats.length > 4) {
        draft.gaps_or_caveats = draft.gaps_or_caveats.slice(0, 4);
      }
      if (draft.dimensions && typeof draft.dimensions === "object") {
        const dims = draft.dimensions as Record<string, unknown>;
        for (const k of [
          "hardware_and_robotics_depth",
          "shipped_proof_of_work",
          "stack_relevance",
          "builder_velocity",
        ]) {
          const d = dims[k];
          if (d && typeof d === "object") {
            const dimObj = d as Record<string, unknown>;
            if (typeof dimObj.score === "number") {
              dimObj.score = clampInt(dimObj.score, 0, 25);
            }
          }
        }
      }
      if (!hasProblemStatement) {
        delete draft.problem_statement_fit;
      } else if (
        draft.problem_statement_fit &&
        typeof draft.problem_statement_fit === "object"
      ) {
        const fit = draft.problem_statement_fit as Record<string, unknown>;
        if (typeof fit.fit_score === "number") {
          fit.fit_score = clampInt(fit.fit_score, 0, 100);
        }
        if (typeof fit.summary === "string" && fit.summary.length > 200) {
          fit.summary = `${fit.summary.slice(0, 197).trimEnd()}...`;
        }
        if (Array.isArray(fit.requirements_checklist)) {
          fit.requirements_checklist = fit.requirements_checklist
            .slice(0, 6)
            .map((rawItem) => {
              if (!rawItem || typeof rawItem !== "object") return rawItem;
              const item = { ...(rawItem as Record<string, unknown>) };
              const urlVal =
                typeof item.evidence_url === "string" ? item.evidence_url.trim() : "";
              if (!urlVal || !/^https?:\/\//i.test(urlVal)) {
                delete item.evidence_url;
              } else {
                try {
                  new URL(urlVal);
                  item.evidence_url = urlVal;
                } catch {
                  delete item.evidence_url;
                }
              }
              return item;
            });
        }
      }
    }

    const validated = BuilderScorecardSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.error("Scorecard Zod validation errors:", validated.error.flatten());
      return NextResponse.json(
        {
          error: "Generated scorecard failed schema validation. Please retry.",
          details: validated.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`),
        },
        { status: 502 }
      );
    }

    // Merge deterministically detected stack so no real matched signals are dropped
    const merged: BuilderScorecard = {
      ...validated.data,
      profile: {
        ...validated.data.profile,
        source_type: mode,
        analyzed_at: analyzedAt,
        profile_url:
          validated.data.profile.profile_url || (fallbackUrl ? fallbackUrl : undefined),
      },
      detected_stack: {
        robotics_middleware_and_sim: Array.from(
          new Set([
            ...detectedStack.robotics_middleware_and_sim,
            ...validated.data.detected_stack.robotics_middleware_and_sim,
          ])
        ),
        autonomy_and_control: Array.from(
          new Set([
            ...detectedStack.autonomy_and_control,
            ...validated.data.detected_stack.autonomy_and_control,
          ])
        ),
        embedded_and_hardware: Array.from(
          new Set([
            ...detectedStack.embedded_and_hardware,
            ...validated.data.detected_stack.embedded_and_hardware,
          ])
        ),
        teleop_vision_and_edge_ai: Array.from(
          new Set([
            ...detectedStack.teleop_vision_and_edge_ai,
            ...validated.data.detected_stack.teleop_vision_and_edge_ai,
          ])
        ),
      },
    };

    const sanitized = sanitizeUrlList(merged, allowedUrls, fallbackUrl);
    const finalCheck = BuilderScorecardSchema.safeParse(sanitized);
    if (!finalCheck.success) {
      return NextResponse.json(
        { error: "Post-processed scorecard failed validation." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      scorecard: finalCheck.data,
      meta,
    });
  } catch (err) {
    console.error("Gemini synthesis error:", err);
    const msg =
      err instanceof Error ? err.message : "Failed to synthesize scorecard with Gemini.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
