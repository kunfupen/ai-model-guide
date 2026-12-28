import Link from "next/link";
import {
  DEFAULT_QUERY,
  formatPrice,
  queryLeaderboard,
  type LeaderboardRow,
} from "@/lib/leaderboard";
import { ProviderLogo } from "./ProviderLogo";

const TOP_N = 3;

/** Three short answers to "which one?", taken straight from the table below. */
export function LeaderboardHighlights({ rows, best }: { rows: LeaderboardRow[]; best: string }) {
  const score = (r: LeaderboardRow) => r.intelligence && String(r.intelligence.score);
  const cards = [
    { title: best, rows, value: score },
    {
      title: "Best open weights",
      rows: queryLeaderboard(rows, { ...DEFAULT_QUERY, weights: ["open"] }),
      value: score,
    },
    {
      title: "Lowest price",
      note: "per 1M tokens",
      rows: queryLeaderboard(rows, { ...DEFAULT_QUERY, sort: "price", dir: "asc" }),
      value: (r: LeaderboardRow) => r.price && formatPrice(r.price.blended),
    },
  ];

  return (
    <div className="grid gap-px overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200 sm:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-800">
      {cards.map((card) => (
        <section key={card.title} className="bg-white px-5 py-4 sm:py-5 dark:bg-zinc-950">
          <h2 className="flex flex-wrap items-baseline gap-x-2 text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {card.title}
            {card.note && (
              <span className="text-[11px] font-normal normal-case tracking-normal">
                {card.note}
              </span>
            )}
          </h2>
          <ol className="mt-2.5 space-y-2.5 sm:mt-4">
            {card.rows.slice(0, TOP_N).map((r, i) => (
              <li key={r.slug} className={i > 0 ? "max-sm:hidden" : undefined}>
                <Link
                  href={`/models/${r.slug}`}
                  className="group flex items-center gap-2.5 text-sm"
                >
                  <ProviderLogo provider={r.provider} className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-900 group-hover:underline group-hover:decoration-zinc-300 group-hover:underline-offset-4 dark:text-zinc-100">
                    {r.name}
                  </span>
                  <span className="font-mono text-[13px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {card.value(r)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
