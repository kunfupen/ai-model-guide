import { Suspense } from "react";
import type { Metadata } from "next";
import { LeaderboardClient, LeaderboardView } from "@/components/LeaderboardClient";
import { LeaderboardHighlights } from "@/components/LeaderboardHighlights";
import { getAllModels } from "@/lib/content";
import { buildLeaderboard } from "@/lib/leaderboard";
import { getRanking } from "./ranking";

export async function generateMetadata(): Promise<Metadata> {
  const { rankedBy } = await getRanking();
  return {
    title: "Leaderboard",
    description: `Current AI models ranked by ${rankedBy}, with price, context window, open weights and release date side by side.`,
  };
}

export default async function LeaderboardPage() {
  const [models, ranking] = await Promise.all([getAllModels(), getRanking()]);
  const rows = buildLeaderboard(
    models.map((m) => m.frontmatter),
    ranking.scores,
  );

  const notes = [
    ...ranking.notes.score,
    {
      term: "Blended price",
      detail: `Three parts input to one part output, at the lab’s standard rate.${ranking.notes.price} This isn’t the cost of a task: a model that thinks for longer uses more tokens.`,
    },
    {
      term: "Context",
      detail: "The most text a model can take in at once, in tokens.",
    },
    {
      term: "Weights",
      detail:
        "Open means you can download the model and run it yourself. Licenses vary, and some limit commercial use.",
    },
    {
      term: "Dashes",
      detail: `${ranking.notes.blank} We leave it blank rather than guess.`,
    },
    {
      term: "Not listed",
      detail:
        "Models their lab has since replaced, and image and video generators. Speed isn’t shown because it changes daily and we don’t measure it.",
    },
  ];

  return (
    <main className="mx-auto max-w-5xl px-6 py-20">
      <section className="max-w-2xl">
        <p className="eyebrow-rule text-xs font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
          Leaderboard
        </p>
        <h1 className="mt-4 text-5xl font-semibold tracking-tight text-zinc-900 sm:text-6xl dark:text-zinc-50">
          Models, ranked.
        </h1>
        <p className="mt-6 text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          Every current language model in the catalog, side by side: {ranking.capability},
          what it costs, and how much it can read at once. Select a column to sort by it.
        </p>
      </section>

      <div className="mt-12">
        <LeaderboardHighlights rows={rows} best={ranking.best} />
      </div>

      <div className="mt-12">
        <Suspense fallback={<LeaderboardView rows={rows} column={ranking.column} />}>
          <LeaderboardClient rows={rows} column={ranking.column} />
        </Suspense>
      </div>

      <section className="mt-16">
        <h2 className="border-b border-zinc-200 pb-3 text-xs font-medium uppercase tracking-[0.2em] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          How to read this
        </h2>
        <dl className="mt-6 grid gap-x-12 gap-y-6 text-sm leading-6 sm:grid-cols-2">
          {notes.map((n) => (
            <div key={n.term}>
              <dt className="font-medium text-zinc-900 dark:text-zinc-100">{n.term}</dt>
              <dd className="mt-1 text-zinc-600 dark:text-zinc-400">{n.detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
