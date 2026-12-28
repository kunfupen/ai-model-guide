import { z } from "zod";

export const Provider = z.enum([
  "openai",
  "anthropic",
  "google",
  "microsoft",
  "meta",
  "moonshot",
  "zhipu",
  "nvidia",
  "xai",
  "alibaba",
  "deepseek",
  "mistral",
]);
export type Provider = z.infer<typeof Provider>;

export const Modality = z.enum(["text", "vision", "audio", "video"]);
export type Modality = z.infer<typeof Modality>;

export const Availability = z.enum([
  "api",
  "claude-ai",
  "chatgpt",
  "gemini-app",
  "bedrock",
  "vertex",
  "azure",
  "open-weights",
]);
export type Availability = z.infer<typeof Availability>;

const dateString = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "releaseDate must be YYYY-MM-DD"),
);

export const ModelFrontmatterSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, "slug must be kebab-case"),
  name: z.string().min(1),
  provider: Provider,
  releaseDate: dateString,
  contextWindow: z.number().int().positive(),
  modalities: z.array(Modality).min(1),
  pricing: z
    .object({
      inputPer1M: z.number().nonnegative(),
      outputPer1M: z.number().nonnegative(),
    })
    .optional(),
  availability: z.array(Availability).min(1),
  strengths: z.array(z.string()).default([]),
  officialDocs: z.string().url(),
  /**
   * Slug of the current model that replaces this one. Set => the model is
   * legacy: badged, hidden from the catalog by default, and excluded from
   * benchmark rankings. Must name an existing model that is not itself legacy.
   */
  supersededBy: z.string().regex(/^[a-z0-9-]+$/, "supersededBy must be a model slug").optional(),
  tweetIds: z.array(z.string().regex(/^\d+$/, "tweet IDs are numeric")).default([]),
  benchmarks: z
    .array(
      z.object({
        name: z.string().min(1),
        score: z.number().nonnegative(),
        max: z.number().positive().default(100),
        source: z.string().url().optional(),
        /**
         * False when the number is an illustrative placeholder rather than a
         * figure traceable to an official announcement, a provider's own docs,
         * or a corroborated leaderboard. Unverified scores are shown, but marked
         * as provisional and excluded from "best on this benchmark" ranking, so
         * a placeholder can never masquerade as a verified result.
         */
        verified: z.boolean().default(true),
        /**
         * Who produced the number. "vendor": the model's own lab (its docs,
         * launch table or README, including articles that relay that table).
         * "independent": a third party that ran the benchmark itself (e.g. Vals
         * AI, Artificial Analysis). Left unset when the source is an aggregator
         * or blog whose provenance isn't clear — the UI shows no tag rather than
         * a guess.
         */
        reportedBy: z.enum(["vendor", "independent"]).optional(),
      }),
    )
    .default([]),
});
export type ModelFrontmatter = z.infer<typeof ModelFrontmatterSchema>;

/**
 * Artificial Analysis Intelligence Index scores, which rank the leaderboard.
 *
 * They live in one file rather than in each model's frontmatter because scores
 * are only comparable within a single index version. When a new version ships,
 * `version` and every score change together; never mix versions.
 */
export const IntelligenceIndexSchema = z.object({
  version: z.string().regex(/^\d+(\.\d+)*$/, 'version must look like "5.1"'),
  checkedOn: dateString,
  url: z.string().url(),
  /** Keyed by model slug. Leave a model out if its score can't be confirmed. */
  scores: z.record(
    z.string(),
    z.object({
      score: z.number().min(0).max(100),
      /** Which setup earned the score, e.g. "max effort". */
      config: z.string().min(1).optional(),
      source: z.string().url(),
    }),
  ),
});
export type IntelligenceIndex = z.infer<typeof IntelligenceIndexSchema>;

/** The parts the site uses of a finished AMG Eval run (evals/results/<slug>.json). */
export const AmgEvalResultSchema = z.object({
  benchmark: z.string().startsWith("AMG Eval v"),
  /** Stands for the exact tasks. Scores on different tasks can't be compared. */
  tasks: z.string().min(1),
  effort: z.string().nullable(),
  score: z.number().min(0).max(100),
  /** How far the score could move with other tasks, in points. */
  margin: z.number().nonnegative(),
});
export type AmgEvalResult = z.infer<typeof AmgEvalResultSchema>;

export const ToolCategory = z.enum([
  "ide",
  "runner",
  "agent-cli",
  "autonomous-agent",
  "framework",
  "hosting",
]);
export type ToolCategory = z.infer<typeof ToolCategory>;

export const ToolPlatform = z.enum([
  "mac",
  "linux",
  "windows",
  "web",
  "ios",
  "android",
  "vscode-extension",
  "jetbrains-plugin",
  "terminal",
]);
export type ToolPlatform = z.infer<typeof ToolPlatform>;

export const ToolPricing = z.enum(["free", "freemium", "paid", "open-source"]);
export type ToolPricing = z.infer<typeof ToolPricing>;

export const ToolFrontmatterSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, "slug must be kebab-case"),
  name: z.string().min(1),
  category: ToolCategory,
  releaseDate: dateString.optional(),
  license: z.string().min(1),
  pricingModel: ToolPricing,
  platforms: z.array(ToolPlatform).min(1),
  supportedModels: z.array(z.string()).default([]),
  strengths: z.array(z.string()).default([]),
  officialDocs: z.string().url(),
  repository: z.string().url().optional(),
  tweetIds: z.array(z.string().regex(/^\d+$/, "tweet IDs are numeric")).default([]),
});
export type ToolFrontmatter = z.infer<typeof ToolFrontmatterSchema>;
