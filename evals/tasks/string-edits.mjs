const SIZES = [
  { length: 12, steps: 4 },
  { length: 15, steps: 7 },
  { length: 18, steps: 11 },
];

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const VOWELS = "aeiou";
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** Two positions, counted from 1, at least `gap` apart. */
function span(r, s, gap = 2) {
  const from = r.int(1, s.length - gap);
  return [from, r.int(from + gap, Math.min(s.length, from + 8))];
}

const EDITS = [
  (r, s) => {
    const [p, q] = span(r, s);
    const out = [...s];
    [out[p - 1], out[q - 1]] = [out[q - 1], out[p - 1]];
    return [`Swap the ${nth(p)} and ${nth(q)} characters.`, out.join("")];
  },
  (r, s) => {
    const [p, q] = span(r, s, 3);
    return [
      `Reverse the order of the characters from the ${nth(p)} to the ${nth(q)}, both included.`,
      s.slice(0, p - 1) + [...s.slice(p - 1, q)].reverse().join("") + s.slice(q),
    ];
  },
  (r, s) => {
    const n = r.int(2, 5);
    return [`Move the last ${n} characters to the front, keeping their order.`, s.slice(-n) + s.slice(0, -n)];
  },
  (r, s) => {
    const n = r.int(2, 5);
    return [`Move the first ${n} characters to the end, keeping their order.`, s.slice(n) + s.slice(0, n)];
  },
  (r, s) => {
    const n = r.int(4, 6);
    const examples = [n, n * 2].map(nth).join(", ");
    return [
      `Delete every ${nth(n)} character (the ${examples} and so on, counted before anything is deleted).`,
      [...s].filter((_, i) => (i + 1) % n !== 0).join(""),
    ];
  },
  (r, s) => {
    const p = r.int(1, s.length);
    return [`Delete the ${nth(p)} character.`, s.slice(0, p - 1) + s.slice(p)];
  },
  (r, s) => {
    const x = r.pick([...LETTERS].filter((c) => !VOWELS.includes(c)));
    return [
      `Insert "${x}" straight after every vowel (a, e, i, o or u, in either case).`,
      [...s].map((c) => (VOWELS.includes(c.toLowerCase()) ? c + x : c)).join(""),
    ];
  },
  (r, s) => {
    const from = r.pick([...s]);
    const to = r.pick([...LETTERS].filter((c) => c !== from));
    return [`Replace every "${from}" with "${to}". Capital and small letters count as different.`, s.replaceAll(from, to)];
  },
  (r, s) => {
    const [p, q] = span(r, s);
    return [
      `Change every letter from the ${nth(p)} to the ${nth(q)} character, both included, to a capital.`,
      s.slice(0, p - 1) + s.slice(p - 1, q).toUpperCase() + s.slice(q),
    ];
  },
  (r, s) => {
    const [p, q] = span(r, s);
    const next = (c) => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 1) % 26) + base);
    };
    return [
      `Replace each character from the ${nth(p)} to the ${nth(q)}, both included, with the next letter of the alphabet ` +
        `(z becomes a), keeping it capital or small.`,
      s.slice(0, p - 1) + [...s.slice(p - 1, q)].map(next).join("") + s.slice(q),
    ];
  },
  (r, s) => {
    const p = r.int(1, s.length);
    return [`Write the ${nth(p)} character twice in a row instead of once.`, s.slice(0, p) + s.slice(p - 1)];
  },
];

/** Precise edits to a string of random letters, one after another. */
export const stringEdits = {
  id: "string-edits",
  title: "Exact text edits",
  about: "Apply up to 11 edits to a string, letter by letter",
  build(r, level) {
    const size = SIZES[level];
    const start = Array.from({ length: size.length }, () => r.pick([...LETTERS])).join("");
    let text = start;
    const steps = [];
    let last = -1;
    while (steps.length < size.steps) {
      const kind = r.int(0, EDITS.length - 1);
      const [step, result] = EDITS[kind](r, text);
      if (kind === last || result === text || result.length < 9 || result.length > 26) continue;
      steps.push(step);
      text = result;
      last = kind;
    }
    return {
      prompt:
        `Start with this string of ${start.length} letters:\n\n${start}\n\n` +
        `Apply these edits in order, each to the result of the one before. Positions count from 1 at the left.\n\n` +
        steps.map((step, i) => `${i + 1}. ${step}`).join("\n") +
        `\n\nFinish with one line that gives the final string, in exactly this form:\nANSWER: string`,
      grader: { type: "text", answer: text },
      reference: `ANSWER: ${text}`,
    };
  },
};
