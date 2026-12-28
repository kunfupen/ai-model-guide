"use client";

import { useSearchParams } from "next/navigation";
import {
  DEFAULT_QUERY,
  leaderboardSearch,
  parseLeaderboardQuery,
  queryLeaderboard,
  sortBy,
  type LeaderboardQuery,
  type LeaderboardRow,
  type ScoreColumn,
  type Weights,
} from "@/lib/leaderboard";
import { PROVIDER_OPTIONS } from "./FilterBar";
import { ChipButton } from "./FilterChip";
import { LeaderboardTable } from "./LeaderboardTable";

const WEIGHTS_OPTIONS: { value: Weights; label: string }[] = [
  { value: "open", label: "Open weights" },
  { value: "proprietary", label: "Proprietary" },
];

type Props = { rows: LeaderboardRow[]; column: ScoreColumn };

/** The leaderboard with its sort and filters kept in the URL, so views can be shared. */
export function LeaderboardClient({ rows, column }: Props) {
  const searchParams = useSearchParams();
  const query = parseLeaderboardQuery(new URLSearchParams(searchParams.toString()));

  const setQuery = (next: LeaderboardQuery) => {
    const search = leaderboardSearch(next);
    window.history.replaceState(
      null,
      "",
      search ? `?${search}` : window.location.pathname,
    );
  };

  return (
    <LeaderboardView rows={rows} column={column} query={query} onChange={setQuery} />
  );
}

/**
 * The leaderboard for one query. Without `onChange` the controls do nothing: the
 * page is prerendered that way, so the full table is there before scripts load.
 */
export function LeaderboardView({
  rows,
  column,
  query = DEFAULT_QUERY,
  onChange,
}: Props & {
  query?: LeaderboardQuery;
  onChange?: (query: LeaderboardQuery) => void;
}) {
  const shown = queryLeaderboard(rows, query);
  const isFiltered = query.provider.length > 0 || query.weights.length > 0;
  const clear = () => onChange?.({ ...query, provider: [], weights: [] });

  const toggle = <K extends "provider" | "weights">(
    key: K,
    value: LeaderboardQuery[K][number],
  ) => {
    const current: string[] = query[key];
    onChange?.({
      ...query,
      [key]: current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value],
    });
  };

  return (
    <section aria-labelledby="ranking">
      <div
        role="group"
        aria-label="Filter models"
        className="-mx-6 flex gap-2 overflow-x-auto px-6 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {WEIGHTS_OPTIONS.map((o) => (
          <ChipButton
            key={o.value}
            label={o.label}
            active={query.weights.includes(o.value)}
            onClick={() => toggle("weights", o.value)}
          />
        ))}
        <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-zinc-200 dark:bg-zinc-800" />
        {PROVIDER_OPTIONS.filter((o) => rows.some((r) => r.provider === o.value)).map(
          (o) => (
            <ChipButton
              key={o.value}
              label={o.label}
              dotClass={o.dot}
              active={query.provider.includes(o.value)}
              onClick={() => toggle("provider", o.value)}
            />
          ),
        )}
      </div>

      <div className="mt-8 flex items-baseline justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <h2
          id="ranking"
          className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400"
        >
          Ranking
        </h2>
        <div className="flex items-center gap-4">
          {isFiltered && (
            <button
              type="button"
              onClick={clear}
              className="text-xs font-medium text-zinc-500 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:decoration-zinc-700 dark:hover:text-zinc-100"
            >
              Clear filters
            </button>
          )}
          <p
            aria-live="polite"
            className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
          >
            {isFiltered ? `${shown.length} of ${rows.length}` : rows.length} models
          </p>
        </div>
      </div>

      {shown.length > 0 ? (
        <LeaderboardTable
          rows={shown}
          query={query}
          column={column}
          onSort={(key) => onChange?.(sortBy(query, key))}
        />
      ) : (
        <p className="mt-16 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No models match these filters.
        </p>
      )}
    </section>
  );
}
