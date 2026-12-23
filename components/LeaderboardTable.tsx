import Link from "next/link";
import { formatListPrice } from "@/lib/formatListPrice";
import {
  formatContext,
  formatPrice,
  type LeaderboardQuery,
  type LeaderboardRow,
  type SortDir,
  type SortKey,
} from "@/lib/leaderboard";
import { ProviderChip } from "./ProviderChip";
import { ProviderLogo } from "./ProviderLogo";

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

const CELL = "border-b border-zinc-100 px-3 py-2.5 dark:border-zinc-900";

/** Column headings stay in view, just below the site header, on wide screens. */
const HEAD =
  "border-b border-zinc-200 bg-white px-3 py-3 align-top text-xs font-medium text-zinc-500 lg:sticky lg:top-[61px] lg:z-10 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400";

/**
 * On narrower screens the table scrolls sideways instead, and the rank and model
 * stay put. They need a solid background so the other cells pass behind them.
 */
const PINNED =
  "max-lg:sticky max-lg:z-[1] max-lg:bg-white max-lg:dark:bg-zinc-950";
const PINNED_RANK = `${PINNED} w-[3.25rem] min-w-[3.25rem] pl-6 max-lg:left-0 lg:pl-3`;
const PINNED_MODEL = `${PINNED} max-lg:left-[3.25rem] max-lg:shadow-[1px_0_0_var(--hairline)]`;

function Blank({ why }: { why: string }) {
  return (
    <span title={why} className="text-zinc-400 dark:text-zinc-600">
      <span aria-hidden>—</span>
      <span className="sr-only">{why}</span>
    </span>
  );
}

function SortArrow({ dir }: { dir: SortDir | null }) {
  return (
    <svg
      viewBox="0 0 10 14"
      width="8"
      height="11"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="shrink-0"
    >
      <path d="M2 5l3-3 3 3" opacity={dir === "asc" ? 1 : dir ? 0 : 0.35} />
      <path d="M2 9l3 3 3-3" opacity={dir === "desc" ? 1 : dir ? 0 : 0.35} />
    </svg>
  );
}

export function LeaderboardTable({
  rows,
  query,
  version,
  onSort,
}: {
  rows: LeaderboardRow[];
  query: LeaderboardQuery;
  /** Intelligence Index version, shown under the column name. */
  version: string;
  onSort?: (key: SortKey) => void;
}) {
  const sortHeader = (
    key: SortKey,
    label: string,
    unit?: string,
    { right = false, className = "" }: { right?: boolean; className?: string } = {},
  ) => {
    const active = query.sort === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (query.dir === "asc" ? "ascending" : "descending") : undefined}
        className={`${HEAD} ${right ? "text-right" : "text-left"} ${className}`}
      >
        <button
          type="button"
          onClick={() => onSort?.(key)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-zinc-900 dark:hover:text-zinc-100 ${
            active ? "text-zinc-900 dark:text-zinc-100" : ""
          }`}
        >
          {label}
          <SortArrow dir={active ? query.dir : null} />
        </button>
        {unit && (
          <span className="block whitespace-nowrap text-[11px] font-normal">{unit}</span>
        )}
      </th>
    );
  };

  /** Numbers in the sorted column read darker, so the eye follows the order. */
  const number = (key: SortKey) =>
    `${CELL} text-right font-mono text-[13px] tabular-nums ${
      query.sort === key
        ? "text-zinc-900 dark:text-zinc-100"
        : "text-zinc-600 dark:text-zinc-400"
    }`;

  return (
    // `relative` so the hidden screen-reader text is clipped here too; without it,
    // that text escapes the scroll area and makes the whole page scroll sideways.
    <div className="relative -mx-6 overflow-x-auto lg:mx-0 lg:overflow-visible">
      <table className="w-full min-w-[58rem] border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          Current AI models with their intelligence score, price, context window,
          weights and release date
        </caption>
        <thead>
          <tr>
            <th scope="col" className={`${HEAD} ${PINNED_RANK} text-left`}>
              <span aria-hidden>#</span>
              <span className="sr-only">Rank by intelligence</span>
            </th>
            {sortHeader("name", "Model", undefined, { className: PINNED_MODEL })}
            {sortHeader("intelligence", "Intelligence", `Index v${version}`)}
            {sortHeader("price", "Blended price", "$ per 1M tokens", { right: true })}
            {sortHeader("input", "Input", "$ per 1M", { right: true })}
            {sortHeader("output", "Output", "$ per 1M", { right: true })}
            {sortHeader("context", "Context", "tokens", { right: true })}
            <th scope="col" className={`${HEAD} text-left`}>
              Weights
            </th>
            {sortHeader("released", "Released", undefined, {
              className: "pr-6 lg:pr-3",
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.slug}>
              <td
                className={`${CELL} ${PINNED_RANK} font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400`}
              >
                {row.rank ?? <Blank why="Not ranked" />}
              </td>
              <th
                scope="row"
                className={`${CELL} ${PINNED_MODEL} text-left font-normal`}
              >
                <Link
                  href={`/models/${row.slug}`}
                  className="group flex w-36 items-center gap-3 sm:w-48"
                >
                  <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-900 sm:grid dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                    <ProviderLogo provider={row.provider} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium leading-5 text-zinc-900 group-hover:underline group-hover:decoration-zinc-300 group-hover:underline-offset-4 dark:text-zinc-100">
                      {row.name}
                    </span>
                    <ProviderChip provider={row.provider} />
                  </span>
                </Link>
              </th>
              <td className={CELL}>
                {row.intelligence ? (
                  <a
                    href={row.intelligence.source}
                    target="_blank"
                    rel="noreferrer"
                    title="See this score at Artificial Analysis"
                    className="group block w-24 sm:w-36"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`w-5 font-mono text-[13px] tabular-nums ${
                          query.sort === "intelligence"
                            ? "font-semibold text-zinc-900 dark:text-zinc-100"
                            : "text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {row.intelligence.score}
                        <span className="sr-only"> out of 100</span>
                      </span>
                      <span
                        aria-hidden
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-900"
                      >
                        <span
                          className={`block h-full rounded-full ${
                            row.rank === 1
                              ? "bg-zinc-900 dark:bg-zinc-100"
                              : "bg-zinc-300 dark:bg-zinc-700"
                          }`}
                          style={{ width: `${row.intelligence.score}%` }}
                        />
                      </span>
                    </span>
                    {row.intelligence.config && (
                      <span className="mt-0.5 block text-[11px] text-zinc-500 group-hover:underline dark:text-zinc-400">
                        {row.intelligence.config}
                      </span>
                    )}
                  </a>
                ) : (
                  <Blank why="No confirmed score" />
                )}
              </td>
              {(["price", "input", "output"] as const).map((key) => (
                <td key={key} className={number(key)}>
                  {row.price ? (
                    key === "price" ? (
                      formatPrice(row.price.blended)
                    ) : (
                      formatListPrice(row.price[key])
                    )
                  ) : (
                    <Blank why="No confirmed price" />
                  )}
                </td>
              ))}
              <td className={number("context")}>{formatContext(row.contextWindow)}</td>
              <td className={`${CELL} whitespace-nowrap text-[13px]`}>
                {row.openWeights ? (
                  <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-400">
                    Open
                  </span>
                ) : (
                  <span className="text-zinc-500 dark:text-zinc-400">Proprietary</span>
                )}
              </td>
              <td
                className={`${CELL} whitespace-nowrap pr-6 text-[13px] tabular-nums lg:pr-3 ${
                  query.sort === "released"
                    ? "text-zinc-900 dark:text-zinc-100"
                    : "text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <time dateTime={row.releaseDate}>{formatDate(row.releaseDate)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
