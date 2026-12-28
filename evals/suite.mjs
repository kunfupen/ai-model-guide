// AMG Eval: 150 tasks in 10 categories. Every task is made from a seed by the files
// in tasks/, which also work out the right answer. A new seed gives new tasks, so
// nothing here can be learned by heart.
//
// Scores can only be compared if every model got the same tasks. FINGERPRINT stands
// for the exact tasks and answers, and the self-test fails when they change. To change
// them, raise SUITE_VERSION, set the new FINGERPRINT and run every model again.

import { createHash } from "node:crypto";
import { createRandom } from "./lib/random.mjs";
import { ledger } from "./tasks/ledger.mjs";
import { logicGrid } from "./tasks/logic-grid.mjs";
import { counting } from "./tasks/counting.mjs";
import { optimization } from "./tasks/optimization.mjs";
import { codeOutput } from "./tasks/code-output.mjs";
import { writeCode } from "./tasks/write-code.mjs";
import { findTheRule } from "./tasks/find-the-rule.mjs";
import { stringEdits } from "./tasks/string-edits.mjs";
import { longLog } from "./tasks/long-log.mjs";
import { instructions } from "./tasks/instructions.mjs";

export const SUITE_VERSION = "2.0";
export const SEED = 2026;
export const FINGERPRINT = "f204ee229945";

export const CATEGORIES = [ledger, logicGrid, counting, optimization, codeOutput, writeCode, findTheRule, stringEdits, longLog, instructions];
export const LEVELS = ["easy", "medium", "hard"];
export const PER_LEVEL = 5;

/** All 150 tasks for a seed. */
export function buildSuite(seed = SEED) {
  return CATEGORIES.flatMap((category) =>
    LEVELS.flatMap((level, l) =>
      Array.from({ length: PER_LEVEL }, (_, i) => {
        const id = `${category.id}-${level}-${i + 1}`;
        return { id, category: category.id, level, ...category.build(createRandom(seed, id), l, i) };
      }),
    ),
  );
}

/** A short code for the exact set of tasks and answers. */
export function fingerprint(tasks) {
  const parts = tasks.map(({ id, prompt, grader }) => [id, prompt, grader.answer ?? grader.tests ?? null]);
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
}
