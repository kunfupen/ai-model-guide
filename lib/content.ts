import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import {
  AmgEvalResultSchema,
  IntelligenceIndexSchema,
  ModelFrontmatterSchema,
  ToolFrontmatterSchema,
  type AmgEvalResult,
  type IntelligenceIndex,
  type ModelFrontmatter,
  type ToolFrontmatter,
} from "./schemas";

const MODELS_DIR = path.join(process.cwd(), "content", "models");
const TOOLS_DIR = path.join(process.cwd(), "content", "tools");
const INDEX_FILE = path.join(process.cwd(), "content", "intelligence-index.json");
const AMG_EVAL_DIR = path.join(process.cwd(), "evals", "results");

export type Model = {
  frontmatter: ModelFrontmatter;
  body: string;
};

export type Tool = {
  frontmatter: ToolFrontmatter;
  body: string;
};

export async function getAllModelSlugs(): Promise<string[]> {
  const files = await fs.readdir(MODELS_DIR);
  return files
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => f.replace(/\.mdx$/, ""))
    .sort();
}

export async function getModelBySlug(slug: string): Promise<Model> {
  const filePath = path.join(MODELS_DIR, `${slug}.mdx`);
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = matter(raw);
  const result = ModelFrontmatterSchema.safeParse(parsed.data);
  if (!result.success) {
    throw new Error(
      `Invalid frontmatter in ${slug}.mdx:\n${result.error.issues
        .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n")}`,
    );
  }
  if (result.data.slug !== slug) {
    throw new Error(
      `Slug mismatch in ${slug}.mdx: frontmatter says "${result.data.slug}"`,
    );
  }
  return { frontmatter: result.data, body: parsed.content };
}

export async function getAllModels(): Promise<Model[]> {
  const slugs = await getAllModelSlugs();
  const models = await Promise.all(slugs.map(getModelBySlug));
  validateSupersession(models);
  return models;
}

/**
 * Fail the build on a broken "superseded by" chain: the target must exist, must
 * not be the model itself, and must be current (not legacy) — so a legacy page
 * always points readers straight at the model to use instead.
 */
function validateSupersession(models: Model[]): void {
  const bySlug = new Map(models.map((m) => [m.frontmatter.slug, m.frontmatter]));
  const problems: string[] = [];
  for (const { frontmatter: m } of models) {
    const target = m.supersededBy;
    if (!target) continue;
    const t = bySlug.get(target);
    if (target === m.slug) problems.push(`${m.slug}: supersededBy points at itself`);
    else if (!t) problems.push(`${m.slug}: supersededBy "${target}" is not a model in the catalog`);
    else if (t.supersededBy)
      problems.push(`${m.slug}: supersededBy "${target}" is itself legacy (→ ${t.supersededBy}); point at the current model`);
  }
  if (problems.length) throw new Error(`Invalid supersededBy:\n  - ${problems.join("\n  - ")}`);
}

/** Leaderboard scores. Fails the build on bad data or a slug with no model page. */
export async function getIntelligenceIndex(): Promise<IntelligenceIndex> {
  const result = IntelligenceIndexSchema.safeParse(
    JSON.parse(await fs.readFile(INDEX_FILE, "utf8")),
  );
  if (!result.success) {
    throw new Error(
      `Invalid intelligence-index.json:\n${result.error.issues
        .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n")}`,
    );
  }
  const slugs = new Set(await getAllModelSlugs());
  const unknown = Object.keys(result.data.scores).filter((s) => !slugs.has(s));
  if (unknown.length) {
    throw new Error(
      `intelligence-index.json scores models that are not in the catalog: ${unknown.join(", ")}`,
    );
  }
  return result.data;
}

/**
 * Scores on our own test, by model slug. Fails the build on bad data, a slug with no
 * model page, or scores on different tasks, which can't be ranked together.
 */
export async function getAmgEval(): Promise<Record<string, AmgEvalResult>> {
  const files = await fs.readdir(AMG_EVAL_DIR).catch(() => []);
  const slugs = new Set(await getAllModelSlugs());
  const results: Record<string, AmgEvalResult> = {};
  for (const file of files.filter((f) => f.endsWith(".json"))) {
    const slug = file.replace(/\.json$/, "");
    const result = AmgEvalResultSchema.safeParse(
      JSON.parse(await fs.readFile(path.join(AMG_EVAL_DIR, file), "utf8")),
    );
    if (!result.success) throw new Error(`Invalid evals/results/${file}: ${result.error.message}`);
    if (!slugs.has(slug)) throw new Error(`evals/results/${file} is for a model that is not in the catalog`);
    results[slug] = result.data;
  }
  if (new Set(Object.values(results).map((r) => r.tasks)).size > 1) {
    throw new Error("evals/results mixes scores on different tasks. Run the older ones again.");
  }
  return results;
}

export async function getAllToolSlugs(): Promise<string[]> {
  try {
    const files = await fs.readdir(TOOLS_DIR);
    return files
      .filter((f) => f.endsWith(".mdx"))
      .map((f) => f.replace(/\.mdx$/, ""))
      .sort();
  } catch {
    return [];
  }
}

export async function getToolBySlug(slug: string): Promise<Tool> {
  const filePath = path.join(TOOLS_DIR, `${slug}.mdx`);
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = matter(raw);
  const result = ToolFrontmatterSchema.safeParse(parsed.data);
  if (!result.success) {
    throw new Error(
      `Invalid frontmatter in tools/${slug}.mdx:\n${result.error.issues
        .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n")}`,
    );
  }
  if (result.data.slug !== slug) {
    throw new Error(
      `Slug mismatch in tools/${slug}.mdx: frontmatter says "${result.data.slug}"`,
    );
  }
  return { frontmatter: result.data, body: parsed.content };
}

export async function getAllTools(): Promise<Tool[]> {
  const slugs = await getAllToolSlugs();
  return Promise.all(slugs.map(getToolBySlug));
}
