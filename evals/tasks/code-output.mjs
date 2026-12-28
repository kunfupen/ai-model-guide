import vm from "node:vm";

const SIZES = [
  { steps: 4, rounds: 5, numbers: 5 },
  { steps: 6, rounds: 10, numbers: 6 },
  { steps: 9, rounds: 18, numbers: 8 },
];

/** Lines for the loop body. Every value stays a whole number of at least 0. */
const STEPS = [
  (r) => `a = (a * ${r.int(3, 9)} + i) % ${r.int(41, 97)};`,
  (r) => `b = Math.abs(b - a) + ${r.int(1, 9)};`,
  (r) => `b = (b + xs[${r.int(0, 3)}]) % ${r.int(50, 120)};`,
  (r) => `if (a % ${r.int(2, 4)} === ${r.int(0, 1)}) xs.reverse();`,
  (r) => `xs.push(xs.shift() + ${r.int(1, 9)});`,
  (r) => `xs[i % xs.length] += a % ${r.int(5, 12)};`,
  () => `if (xs[0] > xs[xs.length - 1]) [xs[0], xs[1]] = [xs[1], xs[0]];`,
  (r) => `xs[b % xs.length] = (xs[b % xs.length] * ${r.int(2, 3)}) % ${r.int(31, 71)};`,
  (r) => `xs.splice(a % xs.length, 1, b % ${r.int(20, 60)});`,
  (r) => `for (let j = 1; j < xs.length; j += ${r.int(2, 3)}) xs[j] = Math.abs(xs[j] - xs[j - 1]);`,
  () => `if (a > b) [a, b] = [b, a];`,
  (r) => `if (xs.includes(a % ${r.int(6, 12)})) b += ${r.int(3, 20)};`,
  (r) => `a = a % 2 === 0 ? a / 2 : a + ${r.int(3, 15)};`,
  (r) => {
    const n = r.int(3, 7);
    return `xs.sort((p, q) => (p % ${n}) - (q % ${n}) || p - q);`;
  },
];

function outputOf(program) {
  let output = "";
  vm.runInNewContext(program, { console: { log: (text) => (output = text) } }, { timeout: 1_000 });
  return output;
}

/** Read a short program and say what it prints, without running it. */
export const codeOutput = {
  id: "code-output",
  title: "Reading code",
  about: "Work out what a program prints without running it",
  build(r, level) {
    const { steps, rounds, numbers } = SIZES[level];
    for (;;) {
      const xs = Array.from({ length: numbers }, () => r.int(2, 40));
      const body = r.sample(STEPS, steps).map((step) => step(r));
      const write = (lines) =>
        `let a = ${xs[0] + 3};\nlet b = ${xs[1] + 8};\nconst xs = [${xs.join(", ")}];\n` +
        `for (let i = 1; i <= ${rounds}; i++) {\n${lines.map((line) => `  ${line}`).join("\n")}\n}\n` +
        `console.log([a, b, ...xs].join(", "));`;
      const program = write(body);
      const output = outputOf(program);
      // Every line has to matter: leaving one out must change what's printed.
      if (body.some((_, i) => outputOf(write(body.toSpliced(i, 1))) === output)) continue;
      return {
        prompt:
          `What does this JavaScript program print? Work it out by hand.\n\n\`\`\`js\n${program}\n\`\`\`\n\n` +
          `Finish with one line that gives the printed numbers in order, in exactly this form:\n` +
          `ANSWER: n1, n2, n3, …`,
        grader: { type: "list", answer: output.split(", ").map(Number) },
        reference: `ANSWER: ${output}`,
      };
    }
  },
};
