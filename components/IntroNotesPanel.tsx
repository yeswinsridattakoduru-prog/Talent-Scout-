"use client";

import { useState } from "react";
import type { IntroNote } from "@/lib/schema";

interface IntroNotesPanelProps {
  notes: IntroNote[];
}

const TONE_LABELS: Record<IntroNote["tone"], string> = {
  founder: "Founder",
  recruiter: "Recruiter",
  peer_builder: "Peer Builder",
};

export function IntroNotesPanel({ notes }: IntroNotesPanelProps) {
  const [selectedTone, setSelectedTone] = useState<IntroNote["tone"]>(
    notes[0]?.tone ?? "founder"
  );
  const [copied, setCopied] = useState(false);

  const activeNote = notes.find((n) => n.tone === selectedTone) ?? notes[0];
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
      // Clipboard API unavailable
    }
  };

  return (
    <section className="border border-[#E4E1D9] bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E1D9] px-6 pt-5">
        <h3 className="pb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-[#636059]">
          Intro Note
        </h3>

        <div className="flex items-center gap-6" role="tablist" aria-label="Intro note tone">
          {notes.map((note) => {
            const active = note.tone === activeNote.tone;
            return (
              <button
                key={note.tone}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setSelectedTone(note.tone);
                  setCopied(false);
                }}
                className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
                  active
                    ? "border-[#D94A1E] text-[#141413]"
                    : "border-transparent text-[#636059] hover:text-[#141413]"
                }`}
              >
                {TONE_LABELS[note.tone] ?? note.tone}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-6 py-7">
        <p className="max-w-2xl text-[15px] leading-7 text-[#141413]">
          {activeNote.message}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E1D9] px-6 py-3.5">
        {hasValidUrl ? (
          <a
            href={activeNote.referenced_artifact_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-0 max-w-full items-baseline gap-1.5 font-mono text-xs text-[#636059] transition-colors hover:text-[#D94A1E]"
          >
            <span className="shrink-0">↗</span>
            <span className="truncate underline decoration-[#D8D4CA] underline-offset-4 hover:decoration-[#D94A1E]">
              {activeNote.referenced_artifact_url.replace(/^https?:\/\//, "")}
            </span>
          </a>
        ) : (
          <span className="font-mono text-xs text-[#636059]">
            Source: pasted build writeup
          </span>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className={`shrink-0 rounded-sm border px-3 py-1.5 font-mono text-xs transition-colors ${
            copied
              ? "border-[#D94A1E] text-[#D94A1E]"
              : "border-[#D8D4CA] bg-[#FFFFFF] text-[#141413] hover:border-[#141413]"
          }`}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </section>
  );
}
