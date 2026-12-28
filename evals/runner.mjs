// Asks a model every task, within a budget, and works out its score.

import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isRight } from "./graders.mjs";
import { highestCost, MAX_TOKENS, requestBody, RequestError, send } from "./openrouter.mjs";
import { CATEGORIES, FINGERPRINT, SUITE_VERSION } from "./suite.mjs";

const ATTEMPTS = 6;
export const usd = (n) => `$${n.toFixed(2)}`;
export const sum = (list, of) => list.reduce((total, x) => total + of(x), 0);

/** Do `work` for every item, `size` at a time. */
export async function pool(items, size, work) {
  const queue = [...items];
  const worker = async () => {
    while (queue.length) await work(queue.shift());
  };
  await Promise.all(Array.from({ length: size }, worker));
}

/** A hard limit: holds the most each request can cost until its real cost is known. */
export class Budget {
  spent = 0;
  #held = 0;
  #open = 0;
  #waiting = [];

  constructor(limit) {
    this.limit = limit;
  }

  /** Set money aside. False if it wouldn't fit even with nothing else going on. */
  async hold(amount) {
    while (this.spent + this.#held + amount > this.limit) {
      if (this.#open === 0) return false;
      await new Promise((resolve) => this.#waiting.push(resolve));
    }
    this.#held += amount;
    this.#open++;
    return true;
  }

  settle(held, cost) {
    this.#held -= held;
    this.#open--;
    this.spent += cost;
    for (const wake of this.#waiting.splice(0)) wake();
  }
}

/** Send a prompt, trying again when the host is busy or breaks off. */
async function ask(target, prompt, { budget, retryMs }) {
  const most = highestCost(target, prompt);
  for (let attempt = 1; ; attempt++) {
    if (!(await budget.hold(most))) {
      throw new RequestError(`The next request could go over the budget of ${usd(budget.limit)}.`, { stops: "run" });
    }
    let cost = 0;
    let waitMs = null;
    try {
      const reply = await send(target, prompt);
      cost = reply.cost;
      // Now and then a host returns nothing at all.
      if (reply.text.trim() || reply.finish === "length" || attempt === ATTEMPTS) return reply;
    } catch (error) {
      if (error.billed) cost = most;
      if (error.stops || attempt === ATTEMPTS) throw error;
      waitMs = error.waitMs;
    } finally {
      budget.settle(most, cost);
    }
    await new Promise((resolve) => setTimeout(resolve, waitMs ?? retryMs * 2 ** attempt));
  }
}

/** A reply is kept under the exact request, so any change to that asks again. */
function cacheFile(dir, target, prompt) {
  const key = createHash("sha256").update(JSON.stringify(requestBody(target, prompt))).digest("hex").slice(0, 32);
  return path.join(dir, target.slug, `${key}.json`);
}

/**
 * Ask one model every task. A problem that trying again can't solve ends the run
 * early: `problem` then says why, and what was already answered is kept.
 */
export async function runModel(target, tasks, { budget, cacheDir, concurrency = 8, retryMs = 2_000, onResult = () => {} }) {
  const results = [];
  let problem = null;
  await pool(tasks, concurrency, async (task) => {
    if (problem) return;
    const file = cacheFile(cacheDir, target, task.prompt);
    try {
      let reply = await fs.readFile(file, "utf8").then(JSON.parse, () => null);
      if (!reply) {
        reply = await ask(target, task.prompt, { budget, retryMs });
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, JSON.stringify(reply));
      }
      const cutOff = reply.finish === "length";
      const right = !cutOff && (await isRight(reply.text, task.grader));
      results.push({ id: task.id, category: task.category, right, cutOff, on: reply.on, cost: reply.cost, outputTokens: reply.outputTokens });
      onResult(right, cutOff);
    } catch (error) {
      problem ??= { task: task.id, message: error.message, stops: error.stops ?? "model" };
    }
  });
  return { target, results, problem };
}

/**
 * How far a score could move with a new set of tasks: a 95% range, in points. The
 * added 2 right and 2 wrong answers keep it honest for very high and very low scores.
 */
export function margin(right, tasks) {
  const p = (right + 2) / (tasks + 4);
  return 196 * Math.sqrt((p * (1 - p)) / (tasks + 4));
}

/** What gets published. A task that ran out of room counts as wrong. */
export function summarize({ target, results }) {
  const right = results.filter((r) => r.right);
  const ids = (list) => list.map((r) => r.id).sort();
  return {
    benchmark: `AMG Eval v${SUITE_VERSION}`,
    tasks: FINGERPRINT,
    model: target.id,
    host: target.host,
    effort: target.effort,
    maxOutputTokens: MAX_TOKENS,
    ranOn: results.map((r) => r.on).sort().at(-1),
    score: Math.round((right.length / results.length) * 100),
    margin: Math.round(margin(right.length, results.length)),
    right: Object.fromEntries(CATEGORIES.map((c) => [c.id, right.filter((r) => r.category === c.id).length])),
    wrong: ids(results.filter((r) => !r.right && !r.cutOff)),
    cutOff: ids(results.filter((r) => r.cutOff)),
    outputTokens: sum(results, (r) => r.outputTokens),
    costUsd: Number(sum(results, (r) => r.cost).toFixed(4)),
  };
}
