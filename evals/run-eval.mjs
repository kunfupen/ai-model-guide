#!/usr/bin/env node
// Scores models on AMG Eval, our own test.
//
//   node evals/run-eval.mjs --self-test                            check the test itself; free, no key
//   node evals/run-eval.mjs --dry-run --all                        what a run would cost; free, no key
//   node evals/run-eval.mjs --model <slug> --pilot --budget 2      a taste: 30 of the 150 tasks
//   node evals/run-eval.mjs --model <slug> --budget 10             all 150 tasks
//   node evals/run-eval.mjs --model <slug> --budget 10 --record    and put the score on the site
//
// A real run needs OPENROUTER_API_KEY and never spends more than --budget (in USD).
// Replies are kept in evals/.cache, so running again only pays for what's missing.

import { promises as fs } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { REPO_ROOT } from "../scripts/lib/catalog.mjs";
import { highestCost, lookUp, MAX_TOKENS } from "./openrouter.mjs";
import { Budget, runModel, sum, summarize, usd } from "./runner.mjs";
import { buildSuite, CATEGORIES, SEED } from "./suite.mjs";

function stop(message) {
  console.error(message);
  process.exit(2);
}

/** What a run would cost, from today's prices. */
function printCosts(targets, tasks) {
  // Usual output per task, thinking included, for a brief and a thorough model.
  const [brief, thorough] = [3_000, 8_000];
  const input = sum(tasks, (t) => t.prompt.length) / 3;
  const cost = ({ price }, output) => input * price.input + tasks.length * output * price.output;
  const row = (...cells) => console.log(cells.map((c, i) => (i < 3 ? c.padEnd([32, 18, 9][i]) : c.padStart([18, 11][i - 3]))).join(""));

  console.log(`${tasks.length} tasks, about ${Math.round(input / 1000)}K tokens to read\n`);
  row("Model", "Host", "Effort", "Expected", "At most");
  for (const t of targets) {
    const most = sum(tasks, (task) => highestCost(t, task.prompt));
    row(t.slug, t.host, t.effort ?? "-", `${usd(cost(t, brief))} to ${usd(cost(t, thorough))}`, usd(most));
  }
  const all = (output) => usd(sum(targets, (t) => cost(t, output)));
  if (targets.length > 1) console.log(`\nTogether: ${all(brief)} to ${all(thorough)}`);
}

function report({ target, results, problem }, tasks) {
  if (problem) {
    console.log(`Stopped at ${problem.task}: ${problem.message}`);
    console.log(`Got ${results.length} of ${tasks.length} replies, ${results.filter((r) => r.right).length} right. Run this again to go on from here.`);
    return;
  }
  const s = summarize({ target, results });
  console.log(`Score ${s.score} ± ${s.margin}. All replies together: ${usd(s.costUsd)}, ${Math.round(s.outputTokens / results.length)} output tokens each.`);
  for (const c of CATEGORIES) console.log(`  ${c.title.padEnd(24)}${String(s.right[c.id]).padStart(3)} of ${tasks.length / CATEGORIES.length}`);
  if (s.cutOff.length) console.log(`  Ran out of room at ${MAX_TOKENS} tokens, so counted as wrong: ${s.cutOff.join(", ")}`);
}

const { values: flags } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    "self-test": { type: "boolean" },
    "dry-run": { type: "boolean" },
    model: { type: "string" },
    all: { type: "boolean" },
    pilot: { type: "boolean" },
    record: { type: "boolean" },
    budget: { type: "string" },
    seed: { type: "string", default: String(SEED) },
  },
});

if (flags["self-test"]) {
  const { selfTest } = await import("./self-test.mjs");
  process.exit((await selfTest()) ? 0 : 1);
}

const { models } = JSON.parse(await fs.readFile(path.join(REPO_ROOT, "evals", "models.json"), "utf8"));
const slugs = flags.all ? Object.keys(models) : (flags.model ?? "").split(",").filter(Boolean);
const unknown = slugs.filter((slug) => !models[slug]);
const seed = Number(flags.seed);
if (!slugs.length) stop("Choose --self-test, --model <slug> or --all.");
if (unknown.length) stop(`Not in evals/models.json: ${unknown.join(", ")}`);
if (flags.record && (seed !== SEED || flags.pilot)) stop("Only a full run of the standard tasks can be recorded.");

// The pilot takes the first task of each level in each category.
const tasks = buildSuite(seed).filter((task) => !flags.pilot || task.id.endsWith("-1"));
const targets = await lookUp(slugs.map((slug) => ({ slug, ...models[slug] }))).catch((error) => stop(error.message));

if (flags["dry-run"]) {
  printCosts(targets, tasks);
} else {
  if (!(Number(flags.budget) > 0)) stop("Say how much this run may spend, for example --budget 5. --dry-run shows what to expect.");
  if (!process.env.OPENROUTER_API_KEY) stop("Set OPENROUTER_API_KEY first.");
  const budget = new Budget(Number(flags.budget));
  for (const target of targets) {
    console.log(`\n${target.slug}: ${target.id} at ${target.host}, ${target.effort ?? "standard"} effort`);
    const run = await runModel(target, tasks, {
      budget,
      cacheDir: path.join(REPO_ROOT, "evals", ".cache"),
      onResult: (right, cutOff) => process.stdout.write(right ? "." : cutOff ? "c" : "x"),
    });
    console.log("");
    report(run, tasks);
    if (run.problem) process.exitCode = 1;
    else if (flags.record) await (await import("./record-result.mjs")).record(target.slug, summarize(run));
    if (run.problem?.stops === "run") break;
  }
  console.log(`\nThis run spent ${usd(budget.spent)} of ${usd(budget.limit)}.`);
}
