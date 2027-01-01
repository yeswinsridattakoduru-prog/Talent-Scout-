import {
  emptyDetectedStack,
  matchFilePathSignals,
  matchTextSignals,
  mergeDetectedStacks,
  SIGNAL_CATEGORY_LIST,
  type DetectedStack,
} from "./signals";

export interface VerifiedArtifact {
  repo_name: string;
  artifact_label: string;
  url: string;
  signal_matched: string;
  kind: "repo" | "file" | "commit";
}

export interface InspectedRepo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stargazers_count: number;
  forks_count: number;
  default_branch: string;
  pushed_at: string;
  created_at: string;
  updated_at: string;
  recent_commits_count: number;
  latest_commit_dates: string[];
  commit_samples: Array<{ sha: string; message: string; date: string; url: string }>;
  matched_files: Array<{ path: string; url: string; signals: string[] }>;
  detected_stack: DetectedStack;
  relevance_score: number;
  readme_excerpt: string;
}

export interface GitHubInspectionResult {
  username: string;
  display_name: string;
  profile_url: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  public_repos: number;
  followers: number;
  total_original_repos_checked: number;
  skipped_forks: number;
  repos: InspectedRepo[];
  detected_stack: DetectedStack;
  verified_artifacts: VerifiedArtifact[];
  allowed_urls: string[];
  rate_limit_remaining: number | null;
}

export class GitHubRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubRateLimitError";
  }
}

export class GitHubNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubNotFoundError";
  }
}

interface RawGitHubUser {
  login: string;
  name: string | null;
  html_url: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  public_repos: number;
  followers: number;
}

interface RawGitHubRepo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  topics?: string[];
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
  default_branch: string;
  pushed_at: string;
  created_at: string;
  updated_at: string;
  size: number;
}

interface RawTreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
}

interface RawCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { date?: string };
    committer?: { date?: string };
  };
}

/**
 * Accepts a bare GitHub username (e.g. "octocat") or a GitHub profile/repo URL
 * and returns the normalized username.
 */
export function extractGitHubUsername(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Please enter a GitHub username or profile URL.");
  }

  // Handle URLs like https://github.com/username or github.com/username/repo
  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]+)(?:\/.*)?$/i);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  // Handle @username
  const cleaned = trimmed.replace(/^@/, "");
  if (/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(cleaned)) {
    return cleaned;
  }

  throw new Error(
    "Invalid GitHub username or URL. Try something like 'ros2' or 'https://github.com/ros2'."
  );
}

function getGitHubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "physical-ai-builder-scout",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function githubFetch<T>(url: string): Promise<{ data: T; remaining: number | null }> {
  const res = await fetch(url, {
    headers: getGitHubHeaders(),
    cache: "no-store",
  });

  const remainingHeader = res.headers.get("x-ratelimit-remaining");
  const remaining = remainingHeader !== null ? Number.parseInt(remainingHeader, 10) : null;

  if (res.status === 403 || res.status === 429) {
    const hasToken = Boolean(process.env.GITHUB_TOKEN?.trim());
    if (remaining === 0 || res.status === 429) {
      throw new GitHubRateLimitError(
        hasToken
          ? "GitHub API rate limit reached for your GITHUB_TOKEN. Wait a few minutes and retry."
          : "GitHub unauthenticated API rate limit reached (60 requests/hour). Set GITHUB_TOKEN in .env.local for 5,000 requests/hour, or try again later."
      );
    }
    const text = await res.text().catch(() => "");
    if (text.toLowerCase().includes("rate limit")) {
      throw new GitHubRateLimitError(
        hasToken
          ? "GitHub API rate limit exceeded. Wait briefly and retry."
          : "GitHub unauthenticated API rate limit reached. Add GITHUB_TOKEN to .env.local to continue."
      );
    }
  }

  if (res.status === 404) {
    throw new GitHubNotFoundError("GitHub user or repository was not found.");
  }

  if (!res.ok) {
    throw new Error(`GitHub API error (${res.status}) while fetching ${url}`);
  }

  const data = (await res.json()) as T;
  return { data, remaining };
}

function encodePathForUrl(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function scoreRepoForSelection(repo: RawGitHubRepo): { score: number; stack: DetectedStack } {
  const combinedText = [repo.name, repo.description ?? "", ...(repo.topics ?? [])].join(" ");
  const stack = matchTextSignals(combinedText);

  let score = 0;
  for (const category of SIGNAL_CATEGORY_LIST) {
    score += stack[category.key].length * 12;
  }

  const lang = (repo.language ?? "").toLowerCase();
  if (["c++", "c", "python", "rust", "cuda"].includes(lang)) score += 6;
  if (["makefile", "cmake", "shell"].includes(lang)) score += 4;

  // Favor recent activity and non-trivial repos
  const pushedMs = new Date(repo.pushed_at).getTime();
  const daysSincePush = Math.max(0, (Date.now() - pushedMs) / (1000 * 60 * 60 * 24));
  if (daysSincePush < 90) score += 8;
  else if (daysSincePush < 365) score += 4;

  if (repo.stargazers_count > 0) score += Math.min(8, Math.log2(repo.stargazers_count + 1) * 2);
  if (repo.description && repo.description.trim().length > 10) score += 2;
  if (repo.size > 50) score += 1;

  return { score, stack };
}

export async function inspectGitHubProfile(input: string): Promise<GitHubInspectionResult> {
  const username = extractGitHubUsername(input);

  const userRes = await githubFetch<RawGitHubUser>(
    `https://api.github.com/users/${encodeURIComponent(username)}`
  );
  const user = userRes.data;
  let rateRemaining = userRes.remaining;

  // Fetch up to 60 recently updated public repos
  const reposRes = await githubFetch<RawGitHubRepo[]>(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=pushed&per_page=60&type=owner`
  );
  rateRemaining = reposRes.remaining ?? rateRemaining;

  const allRepos = reposRes.data;
  const originalRepos = allRepos.filter((repo) => !repo.fork);
  const skippedForks = allRepos.length - originalRepos.length;

  // Rank and select up to 8 relevant original repos
  const ranked = originalRepos
    .map((repo) => {
      const { score, stack } = scoreRepoForSelection(repo);
      return { repo, score, initialStack: stack };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.repo.pushed_at).getTime() - new Date(a.repo.pushed_at).getTime();
    })
    .slice(0, 8);

  const inspectedRepos: InspectedRepo[] = [];
  const verifiedArtifacts: VerifiedArtifact[] = [];
  const allowedUrlsSet = new Set<string>([user.html_url]);

  for (const { repo, initialStack, score: initialScore } of ranked) {
    allowedUrlsSet.add(repo.html_url);

    let repoStack: DetectedStack = initialStack;
    const matchedFilesMap = new Map<string, { path: string; url: string; signals: Set<string> }>();
    const commitSamples: Array<{ sha: string; message: string; date: string; url: string }> = [];
    let recentCommitsCount = 0;
    let latestCommitDates: string[] = [];
    let readmeExcerpt = "";

    // Fetch recursive git tree (fallback non-recursive handled silently)
    try {
      const treeRes = await githubFetch<{ tree: RawTreeEntry[]; truncated?: boolean }>(
        `https://api.github.com/repos/${repo.full_name}/git/trees/${encodeURIComponent(
          repo.default_branch
        )}?recursive=1`
      );
      rateRemaining = treeRes.remaining ?? rateRemaining;

      const treeEntries = treeRes.data.tree ?? [];
      const treeStack = emptyDetectedStack();
      const treeSet: Record<string, Set<string>> = {
        robotics_middleware_and_sim: new Set(),
        autonomy_and_control: new Set(),
        embedded_and_hardware: new Set(),
        teleop_vision_and_edge_ai: new Set(),
      };

      for (const entry of treeEntries) {
        if (entry.type !== "blob") continue;
        const matches = matchFilePathSignals(entry.path);
        if (matches.length === 0) continue;

        const fileUrl = `${repo.html_url}/blob/${encodeURIComponent(
          repo.default_branch
        )}/${encodePathForUrl(entry.path)}`;

        for (const m of matches) {
          treeSet[m.category].add(m.signal);
          const existing = matchedFilesMap.get(entry.path);
          if (existing) {
            existing.signals.add(m.signal);
          } else {
            matchedFilesMap.set(entry.path, {
              path: entry.path,
              url: fileUrl,
              signals: new Set([m.signal]),
            });
          }
        }
      }

      treeStack.robotics_middleware_and_sim = Array.from(treeSet.robotics_middleware_and_sim);
      treeStack.autonomy_and_control = Array.from(treeSet.autonomy_and_control);
      treeStack.embedded_and_hardware = Array.from(treeSet.embedded_and_hardware);
      treeStack.teleop_vision_and_edge_ai = Array.from(treeSet.teleop_vision_and_edge_ai);

      repoStack = mergeDetectedStacks(repoStack, treeStack);
    } catch (err) {
      if (err instanceof GitHubRateLimitError) throw err;
      // Repo may be empty or branch unavailable; continue gracefully.
    }

    // Fetch recent commits (up to 10)
    try {
      const commitsRes = await githubFetch<RawCommit[]>(
        `https://api.github.com/repos/${repo.full_name}/commits?per_page=10`
      );
      rateRemaining = commitsRes.remaining ?? rateRemaining;

      const commits = commitsRes.data ?? [];
      recentCommitsCount = commits.length;
      latestCommitDates = commits
        .map((c) => c.commit.author?.date ?? c.commit.committer?.date ?? "")
        .filter(Boolean);

      for (const c of commits.slice(0, 5)) {
        const firstLine = (c.commit.message ?? "").split("\n")[0].slice(0, 110);
        const shortSha = c.sha.slice(0, 7);
        const date = c.commit.author?.date ?? c.commit.committer?.date ?? "";
        commitSamples.push({ sha: shortSha, message: firstLine, date, url: c.html_url });
        allowedUrlsSet.add(c.html_url);

        const commitStack = matchTextSignals(firstLine);
        repoStack = mergeDetectedStacks(repoStack, commitStack);
      }
    } catch (err) {
      if (err instanceof GitHubRateLimitError) throw err;
      // Empty repo or inaccessible commit list.
    }

    // Fetch README excerpt if available (best-effort)
    try {
      const readmeRes = await githubFetch<{ content?: string; encoding?: string; html_url?: string }>(
        `https://api.github.com/repos/${repo.full_name}/readme`
      );
      rateRemaining = readmeRes.remaining ?? rateRemaining;
      if (readmeRes.data.content && readmeRes.data.encoding === "base64") {
        const decoded = Buffer.from(readmeRes.data.content, "base64").toString("utf-8");
        readmeExcerpt = decoded.replace(/\s+/g, " ").trim().slice(0, 900);
        const readmeStack = matchTextSignals(decoded.slice(0, 6000));
        repoStack = mergeDetectedStacks(repoStack, readmeStack);
        if (readmeRes.data.html_url) {
          allowedUrlsSet.add(readmeRes.data.html_url);
        }
      }
    } catch (err) {
      if (err instanceof GitHubRateLimitError) throw err;
    }

    // Pick highest-signal files to keep context compact and crisp
    const matchedFiles = Array.from(matchedFilesMap.values())
      .map((f) => ({
        path: f.path,
        url: f.url,
        signals: Array.from(f.signals),
      }))
      .sort((a, b) => b.signals.length - a.signals.length || a.path.length - b.path.length)
      .slice(0, 12);

    for (const file of matchedFiles) {
      allowedUrlsSet.add(file.url);
      verifiedArtifacts.push({
        repo_name: repo.name,
        artifact_label: file.path,
        url: file.url,
        signal_matched: file.signals[0] ?? "artifact",
        kind: "file",
      });
    }

    if (commitSamples[0]) {
      verifiedArtifacts.push({
        repo_name: repo.name,
        artifact_label: `commit ${commitSamples[0].sha}: ${commitSamples[0].message}`,
        url: commitSamples[0].url,
        signal_matched: "recent commit",
        kind: "commit",
      });
    }

    const totalSignalsInRepo = SIGNAL_CATEGORY_LIST.reduce(
      (sum, cat) => sum + repoStack[cat.key].length,
      0
    );

    if (totalSignalsInRepo > 0) {
      const firstCategory = SIGNAL_CATEGORY_LIST.find((c) => repoStack[c.key].length > 0);
      verifiedArtifacts.push({
        repo_name: repo.name,
        artifact_label: repo.full_name,
        url: repo.html_url,
        signal_matched: firstCategory ? repoStack[firstCategory.key][0] : "repo",
        kind: "repo",
      });
    }

    inspectedRepos.push({
      name: repo.name,
      full_name: repo.full_name,
      html_url: repo.html_url,
      description: repo.description,
      language: repo.language,
      topics: repo.topics ?? [],
      stargazers_count: repo.stargazers_count,
      forks_count: repo.forks_count,
      default_branch: repo.default_branch,
      pushed_at: repo.pushed_at,
      created_at: repo.created_at,
      updated_at: repo.updated_at,
      recent_commits_count: recentCommitsCount,
      latest_commit_dates: latestCommitDates,
      commit_samples: commitSamples,
      matched_files: matchedFiles,
      detected_stack: repoStack,
      relevance_score: initialScore + totalSignalsInRepo * 8,
      readme_excerpt: readmeExcerpt,
    });
  }

  // Re-sort inspected repos by total signal relevance
  inspectedRepos.sort((a, b) => b.relevance_score - a.relevance_score);

  const combinedStack = mergeDetectedStacks(...inspectedRepos.map((r) => r.detected_stack));

  return {
    username: user.login,
    display_name: user.name?.trim() || user.login,
    profile_url: user.html_url,
    bio: user.bio,
    company: user.company,
    location: user.location,
    public_repos: user.public_repos,
    followers: user.followers,
    total_original_repos_checked: originalRepos.length,
    skipped_forks: skippedForks,
    repos: inspectedRepos,
    detected_stack: combinedStack,
    verified_artifacts: verifiedArtifacts.slice(0, 60),
    allowed_urls: Array.from(allowedUrlsSet),
    rate_limit_remaining: rateRemaining,
  };
}

/**
 * Parse a URL pointing to a single GitHub repository (github.com/<owner>/<repo>).
 * Returns null for profile URLs, non-GitHub URLs, or reserved GitHub routes.
 */
export function extractGitHubRepoRef(
  rawUrl: string
): { owner: string; repo: string } | null {
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "github.com") return null;

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const rawRepo = segments[1].replace(/\.git$/i, "");
  if (!owner || !rawRepo) return null;

  const reserved = new Set([
    "features",
    "pricing",
    "about",
    "enterprise",
    "login",
    "signup",
    "security",
    "topics",
    "explore",
    "sponsors",
    "settings",
    "orgs",
  ]);
  if (reserved.has(owner.toLowerCase())) return null;

  return { owner, repo: rawRepo };
}

export interface SingleRepoInspectionResult {
  repo: InspectedRepo;
  detected_stack: DetectedStack;
  verified_artifacts: VerifiedArtifact[];
  allowed_urls: string[];
  rate_limit_remaining: number | null;
}

/**
 * Deeply inspect a single public GitHub repository (metadata, file tree,
 * recent commits, and README) via the GitHub REST API.
 */
export async function inspectSingleGitHubRepo(
  owner: string,
  repoName: string
): Promise<SingleRepoInspectionResult> {
  const repoRes = await githubFetch<RawGitHubRepo>(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`
  );
  const repo = repoRes.data;
  let rateRemaining = repoRes.remaining;

  const { score: initialScore, stack: initialStack } = scoreRepoForSelection(repo);
  let repoStack: DetectedStack = initialStack;
  const matchedFilesMap = new Map<string, { path: string; url: string; signals: Set<string> }>();
  const commitSamples: Array<{ sha: string; message: string; date: string; url: string }> = [];
  let recentCommitsCount = 0;
  let latestCommitDates: string[] = [];
  let readmeExcerpt = "";
  const allowedUrlsSet = new Set<string>([repo.html_url]);
  const verifiedArtifacts: VerifiedArtifact[] = [
    {
      repo_name: repo.name,
      artifact_label: repo.full_name,
      url: repo.html_url,
      signal_matched: "repo",
      kind: "repo",
    },
  ];

  // Fetch recursive git tree
  try {
    const treeRes = await githubFetch<{ tree: RawTreeEntry[]; truncated?: boolean }>(
      `https://api.github.com/repos/${repo.full_name}/git/trees/${encodeURIComponent(
        repo.default_branch
      )}?recursive=1`
    );
    rateRemaining = treeRes.remaining ?? rateRemaining;

    const treeEntries = treeRes.data.tree ?? [];
    const treeSet: Record<string, Set<string>> = {
      robotics_middleware_and_sim: new Set(),
      autonomy_and_control: new Set(),
      embedded_and_hardware: new Set(),
      teleop_vision_and_edge_ai: new Set(),
    };

    for (const entry of treeEntries) {
      if (entry.type !== "blob") continue;
      const matches = matchFilePathSignals(entry.path);
      if (matches.length === 0) continue;

      const fileUrl = `${repo.html_url}/blob/${encodeURIComponent(
        repo.default_branch
      )}/${encodePathForUrl(entry.path)}`;

      for (const m of matches) {
        treeSet[m.category].add(m.signal);
        const existing = matchedFilesMap.get(entry.path);
        if (existing) {
          existing.signals.add(m.signal);
        } else {
          matchedFilesMap.set(entry.path, {
            path: entry.path,
            url: fileUrl,
            signals: new Set([m.signal]),
          });
        }
      }
    }

    const treeStack = emptyDetectedStack();
    treeStack.robotics_middleware_and_sim = Array.from(treeSet.robotics_middleware_and_sim);
    treeStack.autonomy_and_control = Array.from(treeSet.autonomy_and_control);
    treeStack.embedded_and_hardware = Array.from(treeSet.embedded_and_hardware);
    treeStack.teleop_vision_and_edge_ai = Array.from(treeSet.teleop_vision_and_edge_ai);
    repoStack = mergeDetectedStacks(repoStack, treeStack);
  } catch (err) {
    if (err instanceof GitHubRateLimitError) throw err;
  }

  // Fetch recent commits (up to 15 for single-repo mode)
  try {
    const commitsRes = await githubFetch<RawCommit[]>(
      `https://api.github.com/repos/${repo.full_name}/commits?per_page=15`
    );
    rateRemaining = commitsRes.remaining ?? rateRemaining;

    const commits = commitsRes.data ?? [];
    recentCommitsCount = commits.length;
    latestCommitDates = commits
      .map((c) => c.commit.author?.date ?? c.commit.committer?.date ?? "")
      .filter(Boolean);

    for (const c of commits.slice(0, 8)) {
      const firstLine = (c.commit.message ?? "").split("\n")[0].slice(0, 110);
      const shortSha = c.sha.slice(0, 7);
      const date = c.commit.author?.date ?? c.commit.committer?.date ?? "";
      commitSamples.push({ sha: shortSha, message: firstLine, date, url: c.html_url });
      allowedUrlsSet.add(c.html_url);

      const commitStack = matchTextSignals(firstLine);
      repoStack = mergeDetectedStacks(repoStack, commitStack);
      verifiedArtifacts.push({
        repo_name: repo.name,
        artifact_label: `commit ${shortSha}: ${firstLine}`,
        url: c.html_url,
        signal_matched: "recent commit",
        kind: "commit",
      });
    }
  } catch (err) {
    if (err instanceof GitHubRateLimitError) throw err;
  }

  // Fetch README (larger excerpt for single-repo evaluation)
  try {
    const readmeRes = await githubFetch<{
      content?: string;
      encoding?: string;
      html_url?: string;
    }>(`https://api.github.com/repos/${repo.full_name}/readme`);
    rateRemaining = readmeRes.remaining ?? rateRemaining;
    if (readmeRes.data.content && readmeRes.data.encoding === "base64") {
      const decoded = Buffer.from(readmeRes.data.content, "base64").toString("utf-8");
      readmeExcerpt = decoded.replace(/\s+/g, " ").trim().slice(0, 3500);
      const readmeStack = matchTextSignals(decoded.slice(0, 12000));
      repoStack = mergeDetectedStacks(repoStack, readmeStack);
      if (readmeRes.data.html_url) {
        allowedUrlsSet.add(readmeRes.data.html_url);
      }
    }
  } catch (err) {
    if (err instanceof GitHubRateLimitError) throw err;
  }

  const matchedFiles = Array.from(matchedFilesMap.values())
    .map((f) => ({
      path: f.path,
      url: f.url,
      signals: Array.from(f.signals),
    }))
    .sort((a, b) => b.signals.length - a.signals.length || a.path.length - b.path.length)
    .slice(0, 24);

  for (const file of matchedFiles) {
    allowedUrlsSet.add(file.url);
    verifiedArtifacts.push({
      repo_name: repo.name,
      artifact_label: file.path,
      url: file.url,
      signal_matched: file.signals[0] ?? "artifact",
      kind: "file",
    });
  }

  const totalSignalsInRepo = SIGNAL_CATEGORY_LIST.reduce(
    (sum, cat) => sum + repoStack[cat.key].length,
    0
  );

  const inspectedRepo: InspectedRepo = {
    name: repo.name,
    full_name: repo.full_name,
    html_url: repo.html_url,
    description: repo.description,
    language: repo.language,
    topics: repo.topics ?? [],
    stargazers_count: repo.stargazers_count,
    forks_count: repo.forks_count,
    default_branch: repo.default_branch,
    pushed_at: repo.pushed_at,
    created_at: repo.created_at,
    updated_at: repo.updated_at,
    recent_commits_count: recentCommitsCount,
    latest_commit_dates: latestCommitDates,
    commit_samples: commitSamples,
    matched_files: matchedFiles,
    detected_stack: repoStack,
    relevance_score: initialScore + totalSignalsInRepo * 8,
    readme_excerpt: readmeExcerpt,
  };

  return {
    repo: inspectedRepo,
    detected_stack: repoStack,
    verified_artifacts: verifiedArtifacts,
    allowed_urls: Array.from(allowedUrlsSet),
    rate_limit_remaining: rateRemaining,
  };
}
