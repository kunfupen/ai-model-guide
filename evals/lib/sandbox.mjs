// Runs code written by a model. Treat that code as hostile: it gets no files, no
// network, no environment variables (so no API key), little memory and little time.
//
// It runs in a separate process that Node's permission model has cut off from the
// file system and from starting other processes. Inside that process it runs in an
// empty context: plain JavaScript with no `process`, `require`, `import` or `fetch`.
// Only strings cross the boundary, and answers are compared out here, so the code
// can't pass by redefining how results are compared.

import { spawn } from "node:child_process";

const CASE_TIMEOUT_MS = 2_000;
const TOTAL_TIMEOUT_MS = 20_000;

const PERMISSION_FLAG = process.allowedNodeEnvironmentFlags.has("--permission")
  ? "--permission"
  : "--experimental-permission"; // Node 22.0 to 22.12

const WORKER = `
import vm from "node:vm";
let input = "";
for await (const chunk of process.stdin) input += chunk;
const { code, calls } = JSON.parse(input);
const context = vm.createContext(Object.create(null));
const run = (source) => vm.runInContext(source, context, { timeout: ${CASE_TIMEOUT_MS} });
const results = [];
try {
  run("var console = { log() {}, warn() {}, error() {}, info() {}, debug() {} }; var module = { exports: {} }; var exports = module.exports;");
  run(code);
  for (const call of calls) {
    try {
      const result = run(call);
      results.push(typeof result === "string" ? result : null);
    } catch {
      results.push(null);
    }
  }
} catch {}
process.stdout.write(JSON.stringify(results), () => process.exit(0));
`;

/** Models are asked for a plain function, but many add module syntax. */
const withoutModuleSyntax = (code) =>
  code
    .replace(/^[ \t]*export[ \t]+(?:default[ \t]+)?(?=(?:async[ \t]+)?function\b|const\b|let\b|var\b|class\b)/gm, "")
    .replace(/^[ \t]*export[ \t]*(?:default\b[^\n]*|\{[^}]*\})[ \t]*;?[ \t]*$/gm, "");

/**
 * Call `entry` once per argument list. Returns what each call returned, as JSON
 * text, or null where the call threw, timed out or returned nothing.
 */
export function callUntrusted(code, entry, argumentLists) {
  const calls = argumentLists.map(
    (args) => `JSON.stringify(${entry}(...JSON.parse(${JSON.stringify(JSON.stringify(args))})))`,
  );
  return new Promise((resolve) => {
    const failed = argumentLists.map(() => null);
    const child = spawn(
      process.execPath,
      [PERMISSION_FLAG, "--no-warnings", "--max-old-space-size=256", "--input-type=module", "-e", WORKER],
      { env: {}, stdio: ["pipe", "pipe", "ignore"] },
    );
    const timer = setTimeout(() => child.kill("SIGKILL"), TOTAL_TIMEOUT_MS);
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stdin.on("error", () => {});
    child.on("error", () => resolve(failed));
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const results = JSON.parse(output);
        resolve(argumentLists.map((_, i) => results[i] ?? null));
      } catch {
        resolve(failed);
      }
    });
    child.stdin.end(JSON.stringify({ code: withoutModuleSyntax(code), calls }));
  });
}
