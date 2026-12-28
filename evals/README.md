# AMG Eval

AMG Eval is this site's own test for language models. Public leaderboards can take
weeks to score a new model. This test can run the day a model comes out, and anyone can
repeat it, check every answer and see exactly how a score came about.

A score is the share of 150 tasks a model gets right, from 0 to 100. **It is one test,
not a measure of overall intelligence.**

## Run it

```bash
pnpm eval:self-test                                        # check the test itself: free, no key
pnpm eval --dry-run --all                                  # what a run would cost: free, no key
pnpm eval --model <slug> --pilot --budget 2                # a taste: 30 of the 150 tasks
pnpm eval --model <slug> --budget 10 --record              # all 150, and put the score on the site
```

A real run needs an [OpenRouter](https://openrouter.ai) key in `OPENROUTER_API_KEY`. One
key covers every lab.

`--budget` is a hard limit in US dollars, and nothing runs without it. Before each request
the runner sets aside the most that request could cost, so a run stops before it can go
over. Replies are kept in `evals/.cache`: run the same command again and you only pay for
what's missing.

## What it tests

Ten categories, 15 tasks each: five easy, five medium, five hard.

| Category | The task |
|---|---|
| `ledger` | Follow up to 110 stock movements and report the final numbers |
| `logic-grid` | Work out who sits where from clues, with exactly one valid arrangement |
| `counting` | Count every arrangement that follows the rules |
| `optimization` | Find the best route, schedule or load under several limits |
| `code-output` | Work out what a program prints without running it |
| `write-code` | Write a function that follows every rule of a spec |
| `find-the-rule` | Work out a hidden rule from examples and apply it to a new list |
| `string-edits` | Apply up to 11 edits to a string, letter by letter |
| `long-log` | Answer questions about a log of up to 850 entries, where later entries change earlier ones |
| `instructions` | Write a short text that follows up to 14 rules at once |

## Why you can trust a score

- **Nothing to learn by heart.** Every task is made by code from a seed, with invented
  names. `--seed 7` gives 150 new tasks of the same kind.
- **No AI marks another AI.** Code checks every answer, so the same answer always gets the
  same mark. A task is right or wrong; there are no part marks.
- **The answers are proven.** The code that makes a task also solves it exactly. Logic
  puzzles have one solution. Hidden rules have no competing explanation among thousands of
  simple ones. Every rule in a coding spec is covered by tests that fail without it.
- **Everyone gets the same exam.** The same 150 prompts, once each, with 32,000 tokens for
  thinking and answer together. Each model runs at the settings its lab chose as default.
  A reply that runs out of room counts as wrong, and the result says so.
- **We know what answered.** `models.json` pins each model to one host, the lab's own where
  there is one, because hosts can run the same model at different quality.
- **Model code can't do harm.** It runs in a locked-down process without files, network or
  keys, and the results are compared outside it.
- **Only complete runs count.** `--record` refuses anything else.

## Limits

- **Close scores are too close to call.** Every result has a margin, usually 4 to 8 points:
  how far the score could move with a different set of tasks.
- **Default settings differ.** One lab's default may be "medium" effort and another's "max".
  The effort is shown with the score. A model can do better at a higher setting.
- **It doesn't test everything.** There's nothing here about facts, writing style, images,
  tools, other languages or long projects.

## Files

| File | What it does |
|---|---|
| `tasks/` | One file per category: makes the tasks and works out the answers |
| `suite.mjs` | Puts the 150 tasks together and guards them against accidental changes |
| `graders.mjs` | Checks answers |
| `lib/sandbox.mjs` | Runs code written by a model, locked down |
| `models.json` | The OpenRouter model and host for each page in the catalog |
| `openrouter.mjs`, `runner.mjs` | Send the prompts and keep to the budget |
| `run-eval.mjs` | The command line |
| `record-result.mjs` | Writes `results/<slug>.json` and the score on the model's page |
| `self-test.mjs` | Checks all of the above. CI runs it on every change |

## Adding a model

Add its OpenRouter ID and host to `models.json`. `pnpm eval --dry-run --model <slug>` then
shows whether that host offers it with enough room, and what a run would cost.

## Changing the tasks

Scores can only be compared if every model got the same tasks, so the self-test fails when
a task changes. If you do want to change one, raise `SUITE_VERSION` in `suite.mjs`, set the
new `FINGERPRINT` that the self-test reports, update the version in
`components/BenchmarksComparison.tsx`, and run every model again.

## Ranking the leaderboard

`/leaderboard` can rank by these scores: set `RANKED_BY` to `"amg-eval"` in
`app/leaderboard/ranking.tsx`. Models without a result show a dash.
