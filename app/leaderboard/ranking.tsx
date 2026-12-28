import type { ReactNode } from "react";
import { getAmgEval, getIntelligenceIndex } from "@/lib/content";
import type { Score, ScoreColumn } from "@/lib/leaderboard";

/**
 * What the leaderboard ranks by. Change this to "amg-eval" to rank by our own test
 * instead. Models without a result in evals/results then show a dash.
 */
const RANKED_BY = "artificial-analysis" as "artificial-analysis" | "amg-eval";

type Note = { term: string; detail: ReactNode };

/** The scores behind the ranking, and how the page talks about them. */
export type Ranking = {
  scores: Record<string, Score>;
  column: ScoreColumn;
  /** "Ranked by …" and "side by side: …". */
  rankedBy: string;
  capability: string;
  /** Heads the card with the best three. */
  best: string;
  notes: { score: Note[]; price: string; blank: string };
};

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-zinc-900 underline decoration-zinc-300 underline-offset-4 transition-colors hover:decoration-zinc-900 dark:text-zinc-100 dark:decoration-zinc-700 dark:hover:decoration-zinc-100"
    >
      {children}
    </a>
  );
}

async function byArtificialAnalysis(): Promise<Ranking> {
  const index = await getIntelligenceIndex();
  const checkedOn = new Date(`${index.checkedOn}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  return {
    scores: index.scores,
    column: {
      label: "Intelligence",
      unit: `Index v${index.version}`,
      linkTitle: "See this score at Artificial Analysis",
    },
    rankedBy: "intelligence",
    capability: "how capable it is",
    best: "Highest intelligence",
    notes: {
      score: [
        {
          term: "Intelligence",
          detail: (
            <>
              The <SourceLink href={index.url}>Artificial Analysis Intelligence Index</SourceLink>{" "}
              v{index.version}, a 0–100 score that combines tests of knowledge work, coding,
              science and general reasoning. Each model is shown at its best-scoring
              setting, named under the score. Checked {checkedOn}.
            </>
          ),
        },
      ],
      price: " Artificial Analysis also counts cached input, so its figures are lower.",
      blank: `We couldn’t confirm a v${index.version} score, or a price from the lab itself.`,
    },
  };
}

async function byAmgEval(): Promise<Ranking> {
  const results = await getAmgEval();
  return {
    scores: Object.fromEntries(
      Object.entries(results).map(([slug, r]) => [
        slug,
        {
          score: r.score,
          config: [`± ${r.margin}`, r.effort && `${r.effort} effort`].filter(Boolean).join(", "),
          source: `https://github.com/kunfupen/ai-model-guide/blob/main/evals/results/${slug}.json`,
        },
      ]),
    ),
    column: {
      label: "AMG Eval",
      unit: "our own test, % right",
      linkTitle: "See the full result",
    },
    rankedBy: "our own test",
    capability: "how it does on our own test",
    best: "Highest score",
    notes: {
      score: [
        {
          term: "AMG Eval",
          detail: (
            <>
              <SourceLink href="https://github.com/kunfupen/ai-model-guide/tree/main/evals">Our own test</SourceLink>
              : the share of 150 tasks a model got right. They cover logic, counting, code, long
              documents and exact instructions, and a program marks every answer. Each model
              runs at its default setting. It’s one test, not a measure of overall intelligence.
            </>
          ),
        },
        {
          term: "Close scores",
          detail:
            "The ± shows how far a score could move with a different set of tasks. Models that are closer than that are too close to call.",
        },
      ],
      price: "",
      blank: "We haven’t tested the model, or couldn’t confirm a price from the lab itself.",
    },
  };
}

export const getRanking = RANKED_BY === "amg-eval" ? byAmgEval : byArtificialAnalysis;
