const sum = (x) => x.reduce((a, b) => a + b, 0);
const numbered = (from, to, make) => Array.from({ length: to - from + 1 }, (_, i) => make(from + i));

/** The steps a hidden rule is made from. */
const STEPS = [
  { name: "reverse", run: (x) => x.toReversed() },
  { name: "sort up", run: (x) => x.toSorted((a, b) => a - b) },
  { name: "sort down", run: (x) => x.toSorted((a, b) => b - a) },
  { name: "drop first", run: (x) => x.slice(1) },
  { name: "drop last", run: (x) => x.slice(0, -1) },
  { name: "swap ends", run: (x) => (x.length > 1 ? [x.at(-1), ...x.slice(1, -1), x[0]] : x) },
  { name: "first to end", run: (x) => [...x.slice(1), ...x.slice(0, 1)] },
  { name: "last to front", run: (x) => [...x.slice(-1), ...x.slice(0, -1)] },
  { name: "remove repeats", run: (x) => [...new Set(x)] },
  { name: "every other", run: (x) => x.filter((_, i) => i % 2 === 0) },
  { name: "keep even", run: (x) => x.filter((v) => v % 2 === 0) },
  { name: "keep odd", run: (x) => x.filter((v) => v % 2 !== 0) },
  { name: "keep over 5", run: (x) => x.filter((v) => v > 5) },
  { name: "keep over 10", run: (x) => x.filter((v) => v > 10) },
  { name: "running totals", run: (x) => x.map((_, i) => sum(x.slice(0, i + 1))) },
  { name: "gaps", run: (x) => x.slice(1).map((v, i) => v - x[i]) },
  { name: "append total", run: (x) => [...x, sum(x)] },
  { name: "prepend count", run: (x) => [x.length, ...x] },
  { name: "add position", run: (x) => x.map((v, i) => v + i + 1) },
  ...numbered(1, 10, (k) => ({ name: `add ${k}`, run: (x) => x.map((v) => v + k) })),
  ...numbered(2, 4, (k) => ({ name: `times ${k}`, run: (x) => x.map((v) => v * k) })),
];

/** What decides between the two chains of a hard rule. */
const CONDITIONS = [
  { name: "first > last", test: (x) => x[0] > x.at(-1) },
  { name: "first > second", test: (x) => x[0] > x[1] },
  { name: "even count", test: (x) => x.length % 2 === 0 },
  { name: "count over 6", test: (x) => x.length > 6 },
  { name: "even total", test: (x) => sum(x) % 2 === 0 },
  { name: "has a repeat", test: (x) => new Set(x).size < x.length },
  { name: "first is even", test: (x) => x[0] % 2 === 0 },
  { name: "last is even", test: (x) => x.at(-1) % 2 === 0 },
  { name: "first over 10", test: (x) => x[0] > 10 },
  { name: "last over 10", test: (x) => x.at(-1) > 10 },
];

// Steps and conditions that are never used, but that somebody could think of. A task
// is only kept if no rule made from any of these gives a different answer.
const ALL_STEPS = [
  ...STEPS,
  { name: "drop both ends", run: (x) => x.slice(1, -1) },
  { name: "rotate 2", run: (x) => [...x.slice(2), ...x.slice(0, 2)] },
  { name: "rotate -2", run: (x) => [...x.slice(-2), ...x.slice(0, -2)] },
  { name: "swap neighbours", run: (x) => x.map((v, i) => x[i % 2 === 0 ? i + 1 : i - 1] ?? v) },
  { name: "remove earlier repeats", run: (x) => x.filter((v, i) => x.lastIndexOf(v) === i) },
  { name: "even places", run: (x) => x.filter((_, i) => i % 2 === 1) },
  { name: "running maximum", run: (x) => x.map((_, i) => Math.max(...x.slice(0, i + 1))) },
  { name: "gap sizes", run: (x) => x.slice(1).map((v, i) => Math.abs(v - x[i])) },
  { name: "gaps backwards", run: (x) => x.slice(1).map((v, i) => x[i] - v) },
  { name: "sums of neighbours", run: (x) => x.slice(1).map((v, i) => v + x[i]) },
  { name: "prepend total", run: (x) => [sum(x), ...x] },
  { name: "append count", run: (x) => [...x, x.length] },
  { name: "append first", run: (x) => [...x, ...x.slice(0, 1)] },
  { name: "prepend last", run: (x) => [...x.slice(-1), ...x] },
  { name: "append largest", run: (x) => (x.length ? [...x, Math.max(...x)] : x) },
  { name: "prepend largest", run: (x) => (x.length ? [Math.max(...x), ...x] : x) },
  { name: "append smallest", run: (x) => (x.length ? [...x, Math.min(...x)] : x) },
  { name: "remove smallest", run: (x) => x.filter((v) => v !== Math.min(...x)) },
  { name: "remove largest", run: (x) => x.filter((v) => v !== Math.max(...x)) },
  { name: "add places from 0", run: (x) => x.map((v, i) => v + i) },
  { name: "subtract position", run: (x) => x.map((v, i) => v - i - 1) },
  { name: "times position", run: (x) => x.map((v, i) => v * (i + 1)) },
  { name: "add count", run: (x) => x.map((v) => v + x.length) },
  { name: "add first", run: (x) => x.map((v) => v + x[0]) },
  { name: "add last", run: (x) => x.map((v) => v + x.at(-1)) },
  { name: "subtract smallest", run: (x) => x.map((v) => v - Math.min(...x)) },
  { name: "negate", run: (x) => x.map((v) => 0 - v) },
  { name: "drop signs", run: (x) => x.map(Math.abs) },
  { name: "square", run: (x) => x.map((v) => v * v) },
  { name: "halve", run: (x) => x.map((v) => Math.floor(v / 2)) },
  { name: "digit sums", run: (x) => x.map((v) => sum([...String(Math.abs(v))].map(Number))) },
  ...numbered(11, 20, (k) => ({ name: `add ${k}`, run: (x) => x.map((v) => v + k) })),
  ...numbered(1, 10, (k) => ({ name: `subtract ${k}`, run: (x) => x.map((v) => v - k) })),
  ...numbered(5, 12, (k) => ({ name: `times ${k}`, run: (x) => x.map((v) => v * k) })),
  ...numbered(1, 19, (k) => ({ name: `keep above ${k}`, run: (x) => x.filter((v) => v > k) })),
  ...numbered(3, 19, (k) => ({ name: `keep below ${k}`, run: (x) => x.filter((v) => v < k) })),
  ...numbered(3, 7, (k) => ({ name: `first ${k}`, run: (x) => x.slice(0, k) })),
  ...numbered(2, 7, (k) => ({ name: `last ${k}`, run: (x) => x.slice(-k) })),
  ...numbered(2, 3, (k) => ({ name: `without the first ${k}`, run: (x) => x.slice(k) })),
  ...numbered(2, 3, (k) => ({ name: `without the last ${k}`, run: (x) => x.slice(0, -k) })),
];
const ALL_CONDITIONS = [
  ...CONDITIONS,
  { name: "ends rising", test: (x) => x.at(-1) > x.at(-2) },
  { name: "second is even", test: (x) => x[1] % 2 === 0 },
  { name: "first = last", test: (x) => x[0] === x.at(-1) },
  { name: "largest in first half", test: (x) => x.indexOf(Math.max(...x)) < x.length / 2 },
  { name: "even ends", test: (x) => (x[0] + x.at(-1)) % 2 === 0 },
  { name: "mostly even", test: (x) => x.filter((v) => v % 2 === 0).length > x.length / 2 },
  { name: "largest is even", test: (x) => Math.max(...x) % 2 === 0 },
  { name: "smallest is even", test: (x) => Math.min(...x) % 2 === 0 },
  ...[5, 7].map((k) => ({ name: `count over ${k}`, test: (x) => x.length > k })),
  ...numbered(3, 17, (k) => ({ name: `first over ${k}`, test: (x) => x[0] > k })),
  ...numbered(3, 17, (k) => ({ name: `last over ${k}`, test: (x) => x.at(-1) > k })),
  ...numbered(8, 18, (k) => ({ name: `total over ${k * 5}`, test: (x) => sum(x) > k * 5 })),
  ...numbered(15, 19, (k) => ({ name: `largest over ${k}`, test: (x) => Math.max(...x) > k })),
  ...numbered(1, 5, (k) => ({ name: `smallest over ${k}`, test: (x) => Math.min(...x) > k })),
];

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const apply = (rule, x) => rule.reduce((v, step) => step.run(v), x);
/** Two steps of one kind often come down to a single step: "add 8" then "add 10". */
const varied = (rule) => new Set(rule.map((step) => step.name.split(" ")[0])).size === rule.length;

/** Every chain of at most `depth` steps that turns each input into its output. */
function* rulesThatFit(examples, depth) {
  const [input, output] = examples[0];
  const lastSteps = new Map();
  const search = function* (rule, value) {
    if (same(value, output) && examples.every(([x, y]) => same(apply(rule, x), y))) yield rule;
    if (rule.length === depth) return;
    let steps = ALL_STEPS;
    if (rule.length === depth - 1) {
      // Many chains reach the same list, so remember which last steps complete it.
      const key = value.join();
      if (!lastSteps.has(key)) lastSteps.set(key, steps.filter((step) => same(step.run(value), output)));
      steps = lastSteps.get(key);
    }
    for (const step of steps) yield* search([...rule, step], step.run(value));
  };
  yield* search([], input);
}

/** Whether every rule this simple that fits the examples gives the same answer. */
function hasOneAnswer(examples, query, answer, depth, conditional) {
  const agrees = (group) => {
    for (const rule of rulesThatFit(group, depth)) if (!same(apply(rule, query), answer)) return false;
    return true;
  };
  if (!agrees(examples)) return false;
  return (conditional ? ALL_CONDITIONS : []).every(({ test }) => {
    const like = examples.filter(([x]) => test(x) === test(query));
    const unlike = examples.filter(([x]) => test(x) !== test(query));
    // The two groups each need a chain of their own, or this condition explains nothing.
    return !like.length || !unlike.length || rulesThatFit(unlike, depth).next().done || agrees(like);
  });
}

/** Work out a hidden rule from examples and use it on a new list. */
export const findTheRule = {
  id: "find-the-rule",
  title: "Finding the rule",
  about: "Work out a hidden rule from examples and apply it to a new list",
  build(r, level) {
    const numbers = () => {
      const x = Array.from({ length: r.int(5, 8) }, () => r.int(1, 20));
      if (r.chance(0.5)) x[r.int(1, x.length - 1)] = x[0];
      return x;
    };
    const depth = level === 1 ? 3 : 2;
    for (;;) {
      // A hard rule picks one of two chains, depending on the input.
      const chains = Array.from({ length: level === 2 ? 2 : 1 }, () => r.sample(STEPS, depth));
      const condition = level === 2 ? r.pick(CONDITIONS) : null;
      const chainFor = (x) => chains[condition && !condition.test(x) ? 1 : 0];
      const inputs = [];
      while (inputs.length < [6, 7, 12][level]) {
        const x = numbers();
        // Alternate the two cases, so both get the same number of examples.
        if (condition && condition.test(x) !== (inputs.length % 2 === 0)) continue;
        inputs.push(x);
      }
      const examples = r.shuffle(inputs).map((x) => [x, apply(chainFor(x), x)]);
      const query = numbers();
      const answer = apply(chainFor(query), query);
      const outputs = [...examples.map(([, y]) => y), answer];
      if (!chains.every(varied) || outputs.some((y) => y.length < 2) || same(query, answer)) continue;
      // A shorter chain would make the task easier than its level.
      const short = chains.some((chain) => !rulesThatFit(examples.filter(([x]) => chainFor(x) === chain), depth - 1).next().done);
      if (short || !hasOneAnswer(examples, query, answer, depth, level === 2)) continue;

      const show = (x) => `[${x.join(", ")}]`;
      return {
        prompt:
          `One hidden rule turns each input list into its output list. The rule is a chain of ${depth} simple steps, such as ` +
          `reordering the list, removing some numbers, adding a number to the list, or changing every number the same way. ` +
          (condition
            ? `Which of two chains is used depends on one simple property of the input list.\n\n`
            : `The same chain is used for every input.\n\n`) +
          examples.map(([x, y]) => `${show(x)} → ${show(y)}`).join("\n") +
          `\n\nWhat does the rule turn ${show(query)} into?\n` +
          `Finish with one line in exactly this form:\nANSWER: n1, n2, n3, …`,
        grader: { type: "list", answer },
        reference: `ANSWER: ${answer.join(", ")}`,
      };
    }
  },
};
