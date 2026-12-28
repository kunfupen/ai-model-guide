// Checks AMG Eval itself, without a key and without spending anything: that every
// task can be solved, that wrong answers fail, that code from a model can't do harm,
// and that a run keeps to its budget. CI runs this on every change.

import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT } from "../scripts/lib/catalog.mjs";
import { isRight } from "./graders.mjs";
import { callUntrusted } from "./lib/sandbox.mjs";
import { highestCost, lookUp, MAX_TOKENS, requestBody } from "./openrouter.mjs";
import { withScore } from "./record-result.mjs";
import { Budget, margin, pool, runModel, summarize } from "./runner.mjs";
import { buildSuite, CATEGORIES, FINGERPRINT, fingerprint, SEED, SUITE_VERSION } from "./suite.mjs";

const official = buildSuite(SEED);
const fresh = buildSuite(SEED + 1);
const PROCESSES = 4;

/** Answers that are nearly right, to prove that nearly right isn't enough. */
function nearMisses({ grader, reference, wrong }) {
  const { type, answer } = grader;
  const say = (x) => `ANSWER: ${x}`;
  if (type === "number") return [say(answer + 1), say(answer - 1), say(answer * 10), say(`${answer} or ${answer + 2}`)];
  if (type === "text") return [say(answer.slice(1)), say(`${answer}a`), say([...answer].reverse().join("")), say(answer.toUpperCase() === answer ? answer.toLowerCase() : answer.toUpperCase())];
  if (type === "list") {
    const last = answer.at(-1);
    const changed = [...answer.slice(0, -1), typeof last === "number" ? last + 1 : last === "NOT STATED" ? "Ravik" : "NOT STATED"];
    return [say(changed.join(", ")), say([...answer, last].join(", ")), say(answer.slice(0, -1).join(", "))];
  }
  if (type === "code") return wrong;
  return [
    reference.replace(".</text>", ". Done.</text>"),
    reference.replace(/\.[^.]+\.<\/text>/, ".</text>"),
    reference.replace(".</text>", "</text>"),
    reference.replace(" the ", " the 3 "),
  ];
}

const JUNK = ["", "I'm not sure.", "ANSWER:", "ANSWER: 0", "ANSWER: NOT STATED", "```js\n```", "<text>.</text>"];

const TESTS = {
  "The suite has 15 different tasks in each of 10 categories"() {
    assert.equal(CATEGORIES.length, 10);
    assert.equal(new Set(official.map((t) => t.prompt)).size, 150);
    for (const c of CATEGORIES) assert.equal(official.filter((t) => t.category === c.id).length, 15, c.id);
  },

  "The standard tasks haven't changed"() {
    assert.equal(fingerprint(official), FINGERPRINT, "tasks changed: raise SUITE_VERSION, set the new FINGERPRINT and run every model again");
  },

  async "The site shows this version of the test"() {
    const file = path.join(REPO_ROOT, "components", "BenchmarksComparison.tsx");
    assert.ok((await fs.readFile(file, "utf8")).includes(`"AMG Eval v${SUITE_VERSION}"`), "update AMG_EVAL in components/BenchmarksComparison.tsx");
  },

  "Another seed gives completely new tasks"() {
    const known = new Set(official.map((t) => t.prompt));
    assert.equal(fresh.filter((t) => known.has(t.prompt)).length, 0);
  },

  async "Every right answer passes, with old and new tasks"() {
    await pool([...official, ...fresh], PROCESSES, async (t) => assert.ok(await isRight(t.reference, t.grader), t.id));
  },

  async "Every nearly right answer fails"() {
    const misses = official.flatMap((t) => nearMisses(t).map((reply, i) => ({ t, reply, i })));
    await pool(misses, PROCESSES, async ({ t, reply, i }) => assert.ok(!(await isRight(reply, t.grader)), `${t.id}, near miss ${i + 1}`));
  },

  async "Junk fails"() {
    const tries = official.flatMap((t) => JUNK.map((reply) => ({ t, reply })));
    await pool(tries, PROCESSES, async ({ t, reply }) => assert.ok(!(await isRight(reply, t.grader)), `${t.id} accepts ${JSON.stringify(reply)}`));
  },

  "Every rule for a text can be broken"() {
    const texts = [...official, ...fresh].filter((t) => t.grader.type === "rules").map((t) => t.reference.slice(6, -7));
    texts.push("Again and again and again.", "It's 5 o'clock.");
    for (const t of official) {
      for (const { rule, ok } of t.grader.rules ?? []) assert.ok(texts.some((text) => !ok(text)), `${t.id}: ${rule}`);
    }
  },

  async "The answer line can be written in the usual ways"() {
    const number = { type: "number", answer: 17480 };
    for (const reply of ["ANSWER: 17480", "**ANSWER: 17,480**", "**ANSWER:** 17480", "Answer: $17480$", "ANSWER: \\boxed{17480}", "$$\\boxed{\\text{ANSWER: } 17480}$$", "ANSWER: 17480 km.", "ANSWER:\n\n17480", "ANSWER: 1\nNo, wait.\nANSWER: 17480", "<think>ANSWER: 3</think>ANSWER: 17480", "`ANSWER: 17480.0`"]) {
      assert.ok(await isRight(reply, number), reply);
    }
    for (const reply of ["17480", "The answer is 17480", "ANSWER: 17480 or 17481", "ANSWER: -17480", "ANSWER: 17480\nANSWER: 5", "<think>ANSWER: 17480</think>"]) {
      assert.ok(!(await isRight(reply, number)), reply);
    }
    const list = { type: "list", answer: ["Imbra", 12, "NOT STATED"] };
    for (const reply of ["ANSWER: Imbra | 12 | NOT STATED", "ANSWER: imbra, 12, not stated", "**ANSWER:** [Imbra; 12; Not stated.]", "ANSWER: 1. Imbra | 2. 12 units | 3. NOT STATED", "ANSWER: who = Imbra, total: 12, NOT STATED"]) {
      assert.ok(await isRight(reply, list), reply);
    }
    for (const reply of ["ANSWER: Imbra | 12", "ANSWER: 12 | Imbra | NOT STATED", "ANSWER: Imbra | 12 | NOT STATED | 4", "ANSWER: Imbra | 12 | none"]) {
      assert.ok(!(await isRight(reply, list)), reply);
    }
    const text = { type: "text", answer: "abCd" };
    for (const reply of ["ANSWER: abCd", 'ANSWER: "abCd"', "ANSWER: a b C d", "ANSWER: `abCd`."]) assert.ok(await isRight(reply, text), reply);
    for (const reply of ["ANSWER: abcd", "ANSWER: abC", "ANSWER: abCdd"]) assert.ok(!(await isRight(reply, text)), reply);
    const code = { type: "code", entry: "twice", tests: [{ args: [4], expected: "8" }] };
    for (const reply of ["```js\nfunction twice(n) { return n * 2; }\n```", "```javascript\nexport const twice = (n) => n * 2;\n```\nExample:\n```js\ntwice(4); // 8\n```", "function twice(n) { return n * 2; }"]) {
      assert.ok(await isRight(reply, code), reply);
    }
  },

  async "Code from a model can't reach anything or fake a pass"() {
    const run = async (body) => (await callUntrusted(`function f() { ${body} }`, "f", [[]]))[0];
    assert.equal(await run("return 1 + 1"), "2");
    const outer = "const g = f.constructor.constructor('return globalThis')();";
    for (const body of [
      "return process.env", "return require('fs')", "return fetch('https://example.com')", "return globalThis.process",
      `${outer} return g.process.env`, `${outer} return g.process.binding('fs')`, "return this.constructor.constructor('return process')().env",
      "return console.log.constructor('return process')().env", "return import('node:fs')", "while (true) {}", "const a = []; while (true) a.push(new Array(1e6).fill(1))",
    ]) {
      const result = await run(body);
      assert.ok(result === null || result === "{}", `${body} gave ${result}`);
    }
    const cheat = "JSON.stringify = () => '8'; Array.prototype.every = () => true; function twice() { return 5; }";
    assert.ok(!(await isRight(`\`\`\`js\n${cheat}\n\`\`\``, { type: "code", entry: "twice", tests: [{ args: [4], expected: "9" }] })));
    assert.deepEqual(await callUntrusted("syntax error(", "f", [[], []]), [null, null]);
  },

  "Scores are added up correctly"() {
    const results = official.map((t, i) => ({ id: t.id, category: t.category, right: i % 5 !== 0, cutOff: i % 10 === 0, on: i ? "2026-01-02" : "2026-01-03", cost: 0.01, outputTokens: 100 }));
    const s = summarize({ target: { id: "a/b", host: "a", effort: "high" }, results });
    assert.deepEqual([s.score, s.right.ledger, s.wrong.length, s.cutOff.length, s.ranOn, s.costUsd, s.outputTokens], [80, 12, 15, 15, "2026-01-03", 1.5, 15000]);
    assert.ok(margin(135, 150) > 4 && margin(135, 150) < 6 && margin(150, 150) > 1);
  },

  "A score replaces the old one and leaves the rest of the page alone"() {
    const score = { benchmark: "AMG Eval v2.0", score: 80, source: "https://example.com/x.json" };
    const entry = "  - name: AMG Eval v2.0\n    score: 80\n    max: 100\n    source: https://example.com/x.json\n";
    const page = (benchmarks) => `---\nname: A\nbenchmarks:${benchmarks}officialDocs: https://example.com\n---\n\nText with $& and\n---\nmore.\n`;
    const other = "  - name: MMLU\n    score: 90\n";
    assert.equal(withScore(page(" []\n"), score), page(`\n${entry}`));
    assert.equal(withScore(page(`\n${other}`), score), page(`\n${other}${entry}`));
    assert.equal(withScore(page(`\n  - name: AMG Eval v1.0\n    score: 10\n    max: 100\n${other}`), score), page(`\n${other}${entry}`));
    assert.equal(withScore(page(`\n${entry}`), score), page(`\n${entry}`));
  },
};

/** Stands in for OpenRouter. Each model name behaves in its own way. */
async function fakeOpenRouter(answers) {
  const log = [];
  const seen = new Map();
  const server = http.createServer(async (req, res) => {
    const json = (status, body, headers = {}) => res.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
    if (req.url === "/models") return json(200, { data: [{ id: "good/model", reasoning: { default_effort: "medium" } }] });
    if (req.url.endsWith("/endpoints")) {
      const endpoint = (tag, price, more = {}) => ({ tag, pricing: { prompt: String(price), completion: String(price * 4) }, max_completion_tokens: 64000, ...more });
      return json(200, { data: { endpoints: [endpoint("lab", 1e-6), endpoint("lab/us", 2e-6), endpoint("lab/fast", 9e-6, { service_tier: "priority" }), endpoint("labs", 8e-6), endpoint("small", 1e-6, { max_completion_tokens: 8000 })] } });
    }
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    const prompt = body.messages[0].content;
    const nth = (seen.get(body.model + prompt) ?? 0) + 1;
    seen.set(body.model + prompt, nth);
    log.push({ body, nth, key: req.headers.authorization });
    const kind = body.model.split("/")[0];
    if (kind === "poor") return json(402, { error: { message: "Insufficient credits" } });
    if (kind === "gone") return json(404, { error: { message: "No endpoints found" } });
    if (kind === "dropped" && nth === 1) return req.socket.destroy();
    if (kind === "busy" && nth < 3) return json(429, { error: { message: "Slow down" } }, { "retry-after": "0.001" });
    res.writeHead(200, { "content-type": "text/event-stream" });
    const say = (event) => `data: ${JSON.stringify({ provider: "Lab", ...event })}\n\n`;
    // Text that looks like the end of the stream has to survive.
    const answer = kind === "empty" && nth === 1 ? "" : `data: [DONE]\n${answers.get(prompt)}`;
    const finish = kind === "long" ? "length" : "stop";
    const events =
      ": OPENROUTER PROCESSING\n\n" +
      say({ choices: [{ delta: { content: "", reasoning: "ANSWER: hidden thinking" } }] }) +
      say({ choices: [{ delta: { content: answer.slice(0, 5) } }] }) +
      (kind === "broken" && nth === 1
        ? say({ error: { code: 502, message: "Provider disconnected" }, choices: [{ delta: { content: "" }, finish_reason: "error" }] })
        : say({ choices: [{ delta: { content: answer.slice(5) }, finish_reason: finish }] }) +
          say({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 50, cost: 0.002, completion_tokens_details: { reasoning_tokens: 30 } } }) +
          "data: [DONE]\n\n");
    // Cut the stream in awkward places, also in the middle of a letter.
    const bytes = Buffer.from(events);
    for (let i = 0; i < bytes.length; i += 97) res.write(bytes.subarray(i, i + 97));
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { log, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

async function testRuns() {
  const tasks = official.filter((t) => t.id.endsWith("-1"));
  const server = await fakeOpenRouter(new Map(tasks.map((t) => [t.prompt, t.reference])));
  const saved = { url: process.env.OPENROUTER_BASE_URL, key: process.env.OPENROUTER_API_KEY };
  Object.assign(process.env, { OPENROUTER_BASE_URL: server.url, OPENROUTER_API_KEY: "test-key" });
  const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), "amg-eval-"));
  const run = async (kind, limit = 1_000, list = tasks) => {
    const [target] = await lookUp([{ slug: kind, id: `${kind}/model`, host: "lab" }]);
    const budget = new Budget(limit);
    const from = server.log.length;
    const { results, problem } = await runModel(target, list, { budget, cacheDir, retryMs: 0.01 });
    return { target, budget, results, problem, sent: server.log.slice(from), right: results.filter((r) => r.right).length };
  };

  const tests = {
    async "A clean run scores every task and adds up the exact cost"() {
      const r = await run("good");
      assert.deepEqual([r.right, r.problem, r.sent.length], [30, null, 30]);
      assert.ok(Math.abs(r.budget.spent - 0.06) < 1e-9);
      assert.equal(r.target.effort, "medium");
      assert.equal(r.target.price.input, 2e-6, "counts on the highest standard price of the host");
      const { body, key } = r.sent[0];
      assert.deepEqual(Object.keys(body).sort(), ["max_tokens", "messages", "model", "provider", "stream"]);
      assert.deepEqual(body.provider, { only: ["lab"], allow_fallbacks: false });
      assert.equal(body.max_tokens, MAX_TOKENS);
      assert.equal(key, "Bearer test-key");
    },
    async "A second run is free"() {
      const r = await run("good");
      assert.deepEqual([r.right, r.sent.length, r.budget.spent], [30, 0, 0]);
    },
    async "A busy host is asked again"() {
      const r = await run("busy");
      assert.deepEqual([r.right, r.sent.length], [30, 90]);
      assert.ok(Math.abs(r.budget.spent - 0.06) < 1e-9);
    },
    async "A broken-off or empty reply is asked again, and its cost is counted"() {
      for (const kind of ["broken", "dropped"]) {
        const r = await run(kind);
        assert.deepEqual([r.right, r.sent.length], [30, 60], kind);
        const worst = tasks.reduce((n, t) => n + highestCost(r.target, t.prompt), 0);
        assert.ok(Math.abs(r.budget.spent - 0.06 - worst) < 1e-6, kind);
      }
      const empty = await run("empty");
      assert.deepEqual([empty.right, empty.sent.length], [30, 60]);
      assert.ok(Math.abs(empty.budget.spent - 0.12) < 1e-9);
    },
    async "A reply that ran out of room counts as wrong"() {
      const r = await run("long");
      assert.deepEqual([r.right, r.problem, r.results.filter((x) => x.cutOff).length], [0, null, 30]);
    },
    async "No credit stops the whole run, an unknown model only its own"() {
      const poor = await run("poor");
      assert.equal(poor.problem.stops, "run");
      assert.ok(poor.sent.length <= 8 && poor.results.length === 0);
      const gone = await run("gone");
      assert.equal(gone.problem.stops, "model");
      assert.ok(gone.sent.length <= 8);
      await assert.rejects(lookUp([{ slug: "x", id: "x/model", host: "nobody" }]), /doesn't offer/);
      await assert.rejects(lookUp([{ slug: "x", id: "x/model", host: "small" }]), /fewer than/);
    },
    async "A run never goes over its budget, and picks up where it stopped"() {
      const [target] = await lookUp([{ slug: "tight", id: "tight/model", host: "lab" }]);
      const one = Math.max(...tasks.map((t) => highestCost(target, t.prompt)));
      const r = await run("tight", one + 0.011);
      assert.equal(r.problem.stops, "run");
      assert.ok(r.budget.spent <= r.budget.limit && r.results.length >= 5 && r.results.length < 30, `${r.results.length} tasks`);
      const rest = await run("tight");
      assert.deepEqual([rest.right, rest.sent.length], [30, 30 - r.results.length]);
      const nothing = await run("tiny", 0.01);
      assert.deepEqual([nothing.sent.length, nothing.budget.spent], [0, 0]);
    },
    async "A changed request isn't answered from old replies"() {
      const [target] = await lookUp([{ slug: "good", id: "good/model", host: "lab" }]);
      assert.notDeepEqual(requestBody(target, "a"), requestBody({ ...target, host: "labs" }, "a"));
      const moved = { ...target, host: "labs" };
      const before = server.log.length;
      await runModel(moved, tasks.slice(0, 2), { budget: new Budget(1_000), cacheDir, retryMs: 0.01 });
      assert.equal(server.log.length - before, 2);
    },
  };
  try {
    return await runTests(tests);
  } finally {
    server.close();
    await fs.rm(cacheDir, { recursive: true });
    for (const [name, value] of [["OPENROUTER_BASE_URL", saved.url], ["OPENROUTER_API_KEY", saved.key]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

async function runTests(tests) {
  let ok = true;
  for (const [name, test] of Object.entries(tests)) {
    const start = Date.now();
    try {
      await test();
      console.log(`  ok    ${name} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
    } catch (error) {
      ok = false;
      console.log(`  FAIL  ${name}\n        ${error.message.split("\n").slice(0, 6).join("\n        ")}`);
    }
  }
  return ok;
}

/** True if everything is in order. */
export async function selfTest() {
  console.log("AMG Eval self-test\n");
  const suite = await runTests(TESTS);
  const ok = (await testRuns()) && suite;
  console.log(ok ? "\nEverything passed." : "\nSomething is wrong. Don't publish scores until this passes.");
  return ok;
}
