import { z } from "zod";

export const SourceTypeSchema = z.enum(["github", "project_url", "pasted_text"]);

export const SignalTierSchema = z.enum([
  "High Signal Builder",
  "Promising Hardware/AI Builder",
  "Early / Simulation-Only",
  "Low Physical AI Signal",
]);

export const EvidenceItemSchema = z.object({
  repo_name: z.string().min(1),
  artifact_label: z.string().min(1),
  url: z.string(),
  signal_matched: z.string().min(1),
});

export const DimensionScoreSchema = z.object({
  score: z.number().int().min(0).max(25),
  rationale: z.string().min(1),
  evidence: z.array(EvidenceItemSchema),
});

export const IntroNoteSchema = z.object({
  tone: z.enum(["founder", "recruiter", "peer_builder"]),
  message: z.string().min(1),
  referenced_artifact_url: z.string(),
});

export const RequirementStatusSchema = z.enum(["Met", "Partial", "Missing"]);

export const RequirementChecklistItemSchema = z.object({
  requirement: z.string().min(1),
  status: RequirementStatusSchema,
  evidence_note: z.string().min(1),
  evidence_url: z.string().url().optional(),
});

export const ProblemStatementFitSchema = z.object({
  fit_score: z.number().int().min(0).max(100),
  fit_verdict: z.enum(["Strong Fit", "Partial Fit", "Weak Fit"]),
  summary: z.string().min(1).max(200),
  requirements_checklist: z.array(RequirementChecklistItemSchema).max(6),
});

export const BuilderScorecardSchema = z.object({
  profile: z.object({
    handle_or_name: z.string().min(1),
    source_type: SourceTypeSchema,
    profile_url: z.string().optional(),
    analyzed_at: z.string().min(1),
  }),
  overall_score: z.number().int().min(0).max(100),
  signal_tier: SignalTierSchema,
  one_line_summary: z.string().min(1).max(160),
  detected_stack: z.object({
    robotics_middleware_and_sim: z.array(z.string()),
    autonomy_and_control: z.array(z.string()),
    embedded_and_hardware: z.array(z.string()),
    teleop_vision_and_edge_ai: z.array(z.string()),
  }),
  dimensions: z.object({
    hardware_and_robotics_depth: DimensionScoreSchema,
    shipped_proof_of_work: DimensionScoreSchema,
    stack_relevance: DimensionScoreSchema,
    builder_velocity: DimensionScoreSchema,
  }),
  gaps_or_caveats: z.array(z.string()).max(4),
  intro_notes: z.array(IntroNoteSchema).length(3),
  problem_statement_fit: ProblemStatementFitSchema.optional(),
});

export type BuilderScorecard = z.infer<typeof BuilderScorecardSchema>;
export type SignalTier = z.infer<typeof SignalTierSchema>;
export type SourceType = z.infer<typeof SourceTypeSchema>;
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;
export type DimensionScore = z.infer<typeof DimensionScoreSchema>;
export type IntroNote = z.infer<typeof IntroNoteSchema>;
export type RequirementStatus = z.infer<typeof RequirementStatusSchema>;
export type RequirementChecklistItem = z.infer<typeof RequirementChecklistItemSchema>;
export type ProblemStatementFit = z.infer<typeof ProblemStatementFitSchema>;
