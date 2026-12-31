"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageSquare } from "lucide-react";
import type { IntroNote } from "@/lib/schema";

interface IntroNotesPanelProps {
  notes: IntroNote[];
}

const TONE_META: Record<
  IntroNote["tone"],
  { label: string; hint: string }
> = {
  founder: {
    label: "Founder",
    hint: "Direct, builder-to-builder outreach focused on shipped hardware or code.",
  },
  recruiter: {
    label: "Recruiter",
    hint: "Concise, respectful technical note referencing concrete proof-of-work.",
  },
  peer_builder: {
    label: "Peer Builder",
    hint: "Casual technical note referencing a specific repo, file, or design tradeoff.",
  },
};

export function IntroNotesPanel({ notes }: IntroNotesPanelProps) {
  const [selectedTone, setSelectedTone] = useState<IntroNote["tone"]>(
    notes[0]?.tone ?? "founder"
  );
  const [copied, setCopied] = useState(false);

  const activeNote =
    notes.find((n) => n.tone === selectedTone) ?? notes[0];

  if (!activeNote) return null;

  const hasValidUrl =
    activeNote.referenced_artifact_url.startsWith("http://") ||
    activeNote.referenced_artifact_url.startsWith("https://");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeNote.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback omitted for simplicity
    }
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0e121a] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">Intro Note Drafts</h3>
        </div>

        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
          {notes.map((note) => {
            const active = note.tone === activeNote.tone;
            return (
              <button
                key={note.tone}
                type="button"
                onClick={() => {
                  setSelectedTone(note.tone);
                  setCopied(false);
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {TONE_META[note.tone]?.label ?? note.tone}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-2 text-xs text-slate-400">
        {TONE_META[activeNote.tone]?.hint}
      </p>

      <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/80 p-4">
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
          {activeNote.message}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
          {hasValidUrl ? (
            <a
              href={activeNote.referenced_artifact_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-xs text-emerald-400 hover:text-emerald-300"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{activeNote.referenced_artifact_url}</span>
            </a>
          ) : (
            <span className="text-xs text-slate-500">
              Grounded in pasted project description
            </span>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy draft
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
