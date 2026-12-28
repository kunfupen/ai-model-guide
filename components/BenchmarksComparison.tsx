import Link from "next/link";
import type { ModelFrontmatter } from "@/lib/schemas";
import { BenchmarkSection, type BenchmarkRow } from "./BenchmarkSection";
import { ProviderChip } from "./ProviderChip";

/** Our own test. Keep the version in step with evals/suite.mjs. */
const AMG_EVAL = "AMG Eval v2.0";

// Preferred display order; anything else falls to the end, alphabetically.
// Live benchmarks first, then saturated ones. MMLU and HumanEval are kept for
// historical context but no longer separate frontier models — top scores cluster
// in the high 80s/90s — so they rank last and are labelled as legacy.
const BENCHMARK_ORDER = [
  AMG_EVAL,
  "SWE-bench Verified",
  "GPQA Diamond",
  "Terminal-Bench 2.1",
  "τ²-bench Telecom",
  "MMLU",
  "HumanEval",
];

const LEGACY = new Set(["MMLU", "HumanEval"]);

const BENCHMARK_BLURB: Record<string, string> = {
  [AMG_EVAL]: "Our own test: logic, code, long documents and exact instructions",
  MMLU: "Broad multitask knowledge — saturated, no longer differentiating",
  HumanEval: "Python code generation — saturated, no longer differentiating",
  "SWE-bench Verified": "Resolving real GitHub issues",
  "GPQA Diamond": "Graduate-level science reasoning",
  "Terminal-Bench 2.1": "Agentic coding in a live terminal",
  "τ²-bench Telecom": "Agentic tool-use workflows (customer service)",
};

/** Benchmarks we run ourselves get a "first-party" marker on the tab. */
const FIRST_PARTY = new Set([AMG_EVAL]);

function orderBenchmarks(names: string[]): string[] {
  return names.slice().sort((a, b) => {
    const ia = BENCHMARK_ORDER.indexOf(a);
    const ib = BENCHMARK_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export function BenchmarksComparison({ models }: { models: ModelFrontmatter[] }) {
  // Group every model's score under each benchmark (task).
  // Superseded models are kept out of the rankings (and ★ Best) — a retired model
  // "winning" only because its successor doesn't publish that benchmark is
  // misleading. They stay one click away in each section.
  const groups = new Map<string, BenchmarkRow[]>();
  const legacyGroups = new Map<string, BenchmarkRow[]>();
  const currentCount = models.filter((m) => !m.supersededBy).length;
  for (const m of models) {
    const target = m.supersededBy ? legacyGroups : groups;
    for (const b of m.benchmarks) {
      const max = b.max ?? 100;
      const rows = target.get(b.name) ?? [];
      rows.push({
        slug: m.slug,
        model: m.name,
        provider: m.provider,
        score: b.score,
        max,
        pct: Math.min(100, Math.max(0, (b.score / max) * 100)),
        verified: b.verified !== false,
        reportedBy: b.reportedBy,
      });
      target.set(b.name, rows);
    }
  }

  const names = orderBenchmarks(
    Array.from(new Set([...groups.keys(), ...legacyGroups.keys()])),
  );
  const unbenchmarked = models
    .filter((m) => m.benchmarks.length === 0 && !m.supersededBy)
    .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));

  if (names.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        No benchmark data available yet.
      </p>
    );
  }

  return (
    <div className="stagger space-y-16">
      {names.map((name, i) => {
        // Verified scores rank above unverified placeholders at equal value, so
        // the top of each list is trustworthy.
        const byScore = (a: BenchmarkRow, b: BenchmarkRow) =>
          b.pct - a.pct || Number(b.verified) - Number(a.verified);
        const rows = (groups.get(name) ?? []).slice().sort(byScore);
        const legacyRows = (legacyGroups.get(name) ?? []).slice().sort(byScore);

        return (
          <div key={name} style={{ "--i": i * 2 } as React.CSSProperties}>
            <BenchmarkSection
              name={name}
              blurb={BENCHMARK_BLURB[name]}
              rows={rows}
              legacyRows={legacyRows}
              totalModels={currentCount}
              firstParty={FIRST_PARTY.has(name)}
              legacy={LEGACY.has(name)}
            />
          </div>
        );
      })}

      {unbenchmarked.length > 0 && (
        <section style={{ "--i": names.length * 2 } as React.CSSProperties}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Awaiting published scores
            </h2>
            <span className="text-xs text-zinc-400 dark:text-zinc-500">
              No credible published figures yet — we don&apos;t guess
            </span>
          </div>
          <ul className="mt-6 flex flex-wrap gap-2.5">
            {unbenchmarked.map((m) => (
              <li key={m.slug}>
                <Link
                  href={`/models/${m.slug}`}
                  className="group inline-flex items-center gap-2.5 rounded-full border border-zinc-200 bg-white py-1.5 pl-3 pr-4 text-sm transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600"
                >
                  <ProviderChip provider={m.provider} />
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {m.name.replace(/\s*\(preview\)/i, "")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-6 text-zinc-400 dark:text-zinc-500">
            These are mostly specialized (image/video) models where text benchmarks
            don&apos;t apply, or releases whose providers haven&apos;t published stable
            figures on our tracked benchmarks. Each model page explains the specific
            reason.
          </p>
        </section>
      )}
    </div>
  );
}
