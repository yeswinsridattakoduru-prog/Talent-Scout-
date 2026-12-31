import { matchTextSignals, type DetectedStack } from "./signals";

export interface FetchedProjectResult {
  url: string;
  title: string;
  text: string;
  detected_stack: DetectedStack;
  extracted_github_urls: string[];
  needsManualPaste: boolean;
  reason?: string;
}

const MIN_USEFUL_TEXT_LENGTH = 220;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    });
}

export function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";

  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const decoded = decodeHtmlEntities(cleaned)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

  return { title, text: decoded };
}

function extractGithubUrls(rawHtml: string, fallbackBase?: string): string[] {
  const matches = new Set<string>();
  const regex = /https?:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawHtml)) !== null) {
    const url = m[0].replace(/[),.;'"]+$/, "");
    // Ignore generic github footer links
    if (/github\.com\/(features|pricing|about|enterprise|login|signup|security|topics|explore|sponsors)/i.test(url)) {
      continue;
    }
    matches.add(url);
    if (matches.size >= 12) break;
  }
  if (fallbackBase && /github\.com/i.test(fallbackBase)) {
    matches.add(fallbackBase);
  }
  return Array.from(matches);
}

export async function fetchProjectUrl(rawUrl: string): Promise<FetchedProjectResult> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Please enter a valid project URL (e.g. https://devfolio.co/projects/...).");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const normalizedUrl = parsed.toString();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    const res = await fetch(normalizedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PhysicalAIBuilderScout/1.0; +https://localhost:3000)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      return {
        url: normalizedUrl,
        title: parsed.hostname,
        text: "",
        detected_stack: matchTextSignals(""),
        extracted_github_urls: [],
        needsManualPaste: true,
        reason: `The site returned HTTP ${res.status} and could not be read automatically. Paste the project description below to analyze it.`,
      };
    }

    const contentType = res.headers.get("content-type") ?? "";
    const body = await res.text();
    const { title, text } = contentType.includes("text/plain")
      ? { title: parsed.hostname, text: body.trim() }
      : stripHtmlToText(body);

    const githubUrls = extractGithubUrls(body, normalizedUrl);

    if (text.length < MIN_USEFUL_TEXT_LENGTH) {
      return {
        url: normalizedUrl,
        title: title || parsed.hostname,
        text,
        detected_stack: matchTextSignals(text),
        extracted_github_urls: githubUrls,
        needsManualPaste: true,
        reason:
          "This page appears to be heavily client-rendered or returned very little readable text. Paste the project description below so we can score it accurately.",
      };
    }

    const truncated = text.slice(0, 14000);
    return {
      url: normalizedUrl,
      title: title || parsed.hostname,
      text: truncated,
      detected_stack: matchTextSignals(truncated),
      extracted_github_urls: githubUrls,
      needsManualPaste: false,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Fetching the page timed out."
        : "The site blocked automated fetching or could not be reached.";

    return {
      url: normalizedUrl,
      title: parsed.hostname,
      text: "",
      detected_stack: matchTextSignals(""),
      extracted_github_urls: [],
      needsManualPaste: true,
      reason: `${message} Paste the project description below to continue.`,
    };
  }
}
