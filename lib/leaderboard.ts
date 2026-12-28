import { modelCategory } from "./modelCategory";
import type { ModelFrontmatter, Provider } from "./schemas";

/** What a model is ranked by: 0 to 100, how it was earned, and where to see it. */
export type Score = { score: number; config?: string; source: string };

/** How the score column introduces itself. */
export type ScoreColumn = { label: string; unit: string; linkTitle: string };

export type LeaderboardRow = {
  slug: string;
  name: string;
  provider: Provider;
  releaseDate: string;
  contextWindow: number;
  openWeights: boolean;
  /** Place by intelligence, 1 = highest. Ties share a place. Null if unscored. */
  rank: number | null;
  intelligence: Score | null;
  /** USD per 1M tokens, at the lab's standard rate. */
  price: { input: number; output: number; blended: number } | null;
};

export type SortKey =
  | "name"
  | "intelligence"
  | "price"
  | "input"
  | "output"
  | "context"
  | "released";
export type SortDir = "asc" | "desc";
export type Weights = "open" | "proprietary";

export type LeaderboardQuery = {
  sort: SortKey;
  dir: SortDir;
  provider: Provider[];
  weights: Weights[];
};

/** The direction each column sorts first: the end a reader usually wants. */
const FIRST_DIR: Record<SortKey, SortDir> = {
  name: "asc",
  intelligence: "desc",
  price: "asc",
  input: "asc",
  output: "asc",
  context: "desc",
  released: "desc",
};

export const DEFAULT_QUERY: LeaderboardQuery = {
  sort: "intelligence",
  dir: FIRST_DIR.intelligence,
  provider: [],
  weights: [],
};

/**
 * Most requests send far more input than output, so weight input 3 to 1. Rounded
 * to a tenth of a cent so float error can't tip a price like $0.525 down to $0.52.
 */
function blendedPrice(input: number, output: number): number {
  return Math.round(((input * 3 + output) / 4) * 1000) / 1000;
}

/**
 * Every current language model, ranked by intelligence. Superseded models are
 * left out, as they are from the benchmark rankings, and so are image, audio
 * and video generators, which these scores don't cover.
 */
export function buildLeaderboard(
  models: ModelFrontmatter[],
  scoreOf: Record<string, Score>,
): LeaderboardRow[] {
  const listed = models.filter((m) => {
    const kind = modelCategory(m)?.label;
    return !m.supersededBy && (!kind || kind === "Coding");
  });
  const scores = listed.flatMap((m) => scoreOf[m.slug]?.score ?? []);

  const rows = listed.map((m): LeaderboardRow => {
    const intelligence = scoreOf[m.slug] ?? null;
    return {
      slug: m.slug,
      name: m.name.replace(/\s*\(preview\)/i, ""),
      provider: m.provider,
      releaseDate: m.releaseDate,
      contextWindow: m.contextWindow,
      openWeights: m.availability.includes("open-weights"),
      rank: intelligence && 1 + scores.filter((s) => s > intelligence.score).length,
      intelligence,
      price: m.pricing
        ? {
            input: m.pricing.inputPer1M,
            output: m.pricing.outputPer1M,
            blended: blendedPrice(m.pricing.inputPer1M, m.pricing.outputPer1M),
          }
        : null,
    };
  });
  return queryLeaderboard(rows, DEFAULT_QUERY);
}

function sortValue(row: LeaderboardRow, key: SortKey): number | string | null {
  switch (key) {
    case "name":
      return row.name;
    case "intelligence":
      return row.intelligence?.score ?? null;
    case "price":
      return row.price?.blended ?? null;
    case "input":
      return row.price?.input ?? null;
    case "output":
      return row.price?.output ?? null;
    case "context":
      return row.contextWindow;
    case "released":
      return row.releaseDate;
  }
}

/** Compare on one column. Blanks go last whichever way the column is sorted. */
function compareOn(
  a: LeaderboardRow,
  b: LeaderboardRow,
  key: SortKey,
  dir: SortDir,
): number {
  const x = sortValue(a, key);
  const y = sortValue(b, key);
  if (x === null || y === null) return Number(x === null) - Number(y === null);
  const order =
    typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);
  return dir === "asc" ? order : -order;
}

export function queryLeaderboard(
  rows: LeaderboardRow[],
  { sort, dir, provider, weights }: LeaderboardQuery,
): LeaderboardRow[] {
  return rows
    .filter(
      (r) =>
        (!provider.length || provider.includes(r.provider)) &&
        (!weights.length ||
          weights.includes(r.openWeights ? "open" : "proprietary")),
    )
    .sort(
      (a, b) =>
        compareOn(a, b, sort, dir) ||
        // Equal so far: smarter first, then cheaper, then newer.
        compareOn(a, b, "intelligence", "desc") ||
        compareOn(a, b, "price", "asc") ||
        compareOn(a, b, "released", "desc") ||
        compareOn(a, b, "name", "asc"),
    );
}

/** The query after clicking a column: sort by it, or flip it if already sorted. */
export function sortBy(query: LeaderboardQuery, key: SortKey): LeaderboardQuery {
  const dir =
    query.sort !== key ? FIRST_DIR[key] : query.dir === "asc" ? "desc" : "asc";
  return { ...query, sort: key, dir };
}

/** Read a query from the URL. An unknown sort falls back to the default. */
export function parseLeaderboardQuery(params: URLSearchParams): LeaderboardQuery {
  const list = (key: string) => params.get(key)?.split(",").filter(Boolean) ?? [];
  const rawSort = params.get("sort") ?? "";
  const sort = Object.hasOwn(FIRST_DIR, rawSort)
    ? (rawSort as SortKey)
    : DEFAULT_QUERY.sort;
  const rawDir = params.get("dir");
  return {
    sort,
    dir: rawDir === "asc" || rawDir === "desc" ? rawDir : FIRST_DIR[sort],
    provider: list("provider") as Provider[],
    weights: list("weights") as Weights[],
  };
}

/** The URL query string for a query, "" when everything is at its default. */
export function leaderboardSearch(query: LeaderboardQuery): string {
  const params = new URLSearchParams();
  if (query.sort !== DEFAULT_QUERY.sort) params.set("sort", query.sort);
  if (query.dir !== FIRST_DIR[query.sort]) params.set("dir", query.dir);
  if (query.provider.length) params.set("provider", query.provider.join(","));
  if (query.weights.length) params.set("weights", query.weights.join(","));
  // Commas are legal in a query string; keep shared links readable.
  return params.toString().replaceAll("%2C", ",");
}

/** 1,050,000 → "1.05M", 256,000 → "256K". */
export function formatContext(tokens: number): string {
  if (tokens >= 1_000_000) return `${Number((tokens / 1_000_000).toFixed(2))}M`;
  return `${Math.round(tokens / 1_000)}K`;
}

/** A blended price, to the cent. List prices use formatListPrice instead. */
export function formatPrice(usd: number): string {
  return `$${usd.toFixed(2)}`;
}
