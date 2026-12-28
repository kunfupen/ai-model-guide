// Puts a finished run on the site: the details go to evals/results/<slug>.json and
// the score into the model's page. The page is edited as text, so nothing else in
// its hand-written frontmatter moves.

import { promises as fs } from "node:fs";
import path from "node:path";
import { MODELS_DIR, REPO_ROOT } from "../scripts/lib/catalog.mjs";

const RESULTS_URL = "https://github.com/kunfupen/ai-model-guide/blob/main/evals/results";

/** Set a page's AMG Eval score, replacing one from any earlier version of the test. */
export function withScore(page, { benchmark, score, source }) {
  const match = page.match(/^---\n([\s\S]*?\n)---\n/);
  if (!match) throw new Error("The page has no frontmatter");
  const entry = `  - name: ${benchmark}\n    score: ${score}\n    max: 100\n    source: ${source}\n`;
  const others = match[1].replace(/^  - name: "?AMG Eval v.*\n(?:    .*\n)*/gm, "");
  if (!/^benchmarks:/m.test(others)) throw new Error("The page has no benchmarks field");
  const frontmatter = others.replace(/^benchmarks:.*\n(?:  .*\n)*/m, (block) => `${block.replace(/^benchmarks:.*\n/, "benchmarks:\n")}${entry}`);
  return page.replace(match[0], () => `---\n${frontmatter}---\n`);
}

export async function record(slug, summary) {
  const page = path.join(MODELS_DIR, `${slug}.mdx`);
  const results = path.join(REPO_ROOT, "evals", "results", `${slug}.json`);
  const source = `${RESULTS_URL}/${slug}.json`;
  await fs.writeFile(page, withScore(await fs.readFile(page, "utf8"), { ...summary, source }));
  await fs.mkdir(path.dirname(results), { recursive: true });
  await fs.writeFile(results, `${JSON.stringify(summary, null, 2)}\n`);
  console.log(`Recorded ${summary.benchmark}: ${summary.score} for ${slug}`);
}
