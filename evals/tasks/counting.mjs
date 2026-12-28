import { PEOPLE } from "../lib/random.mjs";

export function* permutations(list, start = 0) {
  if (start >= list.length - 1) {
    yield list;
    return;
  }
  for (let i = start; i < list.length; i++) {
    [list[start], list[i]] = [list[i], list[start]];
    yield* permutations(list, start + 1);
    [list[start], list[i]] = [list[i], list[start]];
  }
}

const KINDS = [
  function paths(r, level) {
    const [w, h] = [[5, 4], [7, 6], [9, 8]][level];
    const maxRun = [3, 3, 4][level];
    const blocked = new Set();
    while (blocked.size < [2, 4, 7][level]) {
      const [x, y] = [r.int(0, w), r.int(0, h)];
      if (x + y > 1 && x + y < w + h - 1) blocked.add(`${x},${y}`);
    }
    const memo = new Map();
    const count = (x, y, dir, run) => {
      if (x > w || y > h || blocked.has(`${x},${y}`) || run > maxRun) return 0;
      if (x === w && y === h) return 1;
      const key = `${x},${y},${dir},${run}`;
      if (!memo.has(key)) {
        memo.set(key, count(x + 1, y, "R", dir === "R" ? run + 1 : 1) + count(x, y + 1, "U", dir === "U" ? run + 1 : 1));
      }
      return memo.get(key);
    };
    return {
      text:
        `A robot starts at (0, 0) and must reach (${w}, ${h}). Each step goes one unit right or one unit up. ` +
        `It may not step on these points: ${[...blocked].map((p) => `(${p.replace(",", ", ")})`).join(", ")}. ` +
        `It may not make more than ${maxRun} steps in a row in the same direction.\n\nHow many different routes are there?`,
      answer: count(0, 0, "", 0),
    };
  },

  function codes(r, level) {
    const length = [6, 9, 13][level];
    const letters = ["A", "B", "C", "D"].slice(0, [3, 3, 4][level]);
    const [solo, counted] = r.sample(letters, 2);
    const every = r.int(2, 3);
    // State: how many of the counted letter so far (mod `every`), and the last letter.
    let states = new Map([["0,", 1]]);
    for (let i = 0; i < length; i++) {
      const next = new Map();
      for (const [key, ways] of states) {
        const [seen, last] = key.split(",");
        for (const letter of letters) {
          if (letter === solo && last === solo) continue;
          const k = `${(Number(seen) + (letter === counted ? 1 : 0)) % every},${letter}`;
          next.set(k, (next.get(k) ?? 0) + ways);
        }
      }
      states = next;
    }
    const answer = [...states].reduce((sum, [key, ways]) => sum + (key.startsWith("0,") ? ways : 0), 0);
    return {
      text:
        `A code is ${length} characters long and uses only the letters ${letters.join(", ")}. ` +
        `Two ${solo}s may never be next to each other, and the number of ${counted}s must be a multiple of ${every} ` +
        `(zero counts).\n\nHow many different codes are there?`,
      answer,
    };
  },

  function seating(r, level) {
    const n = [6, 7, 9][level];
    const people = r.sample(PEOPLE, n);
    const [a, b, c, d, e, f] = people;
    const rules = [
      { text: `${a} and ${b} may not sit next to each other.`, ok: (at) => Math.abs(at[a] - at[b]) !== 1 },
      { text: `${c} must sit somewhere to the left of ${d}.`, ok: (at) => at[c] < at[d] },
      { text: `${e} may not sit at either end.`, ok: (at) => at[e] !== 0 && at[e] !== n - 1 },
      { text: `Exactly one person sits between ${b} and ${f}.`, ok: (at) => Math.abs(at[b] - at[f]) === 2 },
      { text: `${f} must sit in an odd-numbered seat.`, ok: (at) => at[f] % 2 === 0 },
    ].slice(0, [3, 4, 5][level]);
    let answer = 0;
    for (const order of permutations([...people])) {
      const at = {};
      order.forEach((p, i) => (at[p] = i));
      if (rules.every((rule) => rule.ok(at))) answer++;
    }
    return {
      text:
        `${n} people sit in a row of ${n} seats, numbered 1 to ${n} from left to right: ${r.shuffle(people).join(", ")}.\n` +
        rules.map((rule) => `- ${rule.text}`).join("\n") +
        `\n\nHow many different seatings follow every rule?`,
      answer,
    };
  },

  function change(r, level) {
    const coins = r.sample([2, 3, 5, 7, 11, 13, 17, 19], [4, 5, 6][level]).sort((x, y) => x - y);
    const limits = coins.map(() => r.int(2, [4, 6, 9][level]));
    const most = coins.reduce((s, c, i) => s + c * limits[i], 0);
    const target = Math.floor(most * 0.45);
    let ways = new Array(target + 1).fill(0);
    ways[0] = 1;
    coins.forEach((coin, i) => {
      const next = new Array(target + 1).fill(0);
      for (let t = 0; t <= target; t++) {
        for (let k = 0; k <= limits[i] && k * coin <= t; k++) next[t] += ways[t - k * coin];
      }
      ways = next;
    });
    return {
      text:
        `A till holds these coins:\n` +
        coins.map((c, i) => `- ${limits[i]} coins worth ${c}`).join("\n") +
        `\n\nCoins of the same value are identical. In how many different ways can you pay exactly ${target}?`,
      answer: ways[target],
    };
  },

  function digits(r, level) {
    const hi = [999, 9_999, 99_999][level];
    const lo = r.int(Math.floor(hi / 90), Math.floor(hi / 27));
    const banned = r.int(1, 9);
    const sum = r.int([9, 14, 18][level], [14, 20, 26][level]);
    const factor = r.int(2, 4);
    let answer = 0;
    for (let n = lo; n <= hi; n++) {
      const d = [...String(n)].map(Number);
      if (!d.includes(banned) && d.reduce((x, y) => x + y, 0) === sum && n % factor === 0) answer++;
    }
    return {
      text:
        `How many whole numbers from ${lo} to ${hi}, both included, meet all three conditions?\n` +
        `- The digits add up to ${sum}.\n- The digit ${banned} doesn't appear.\n- The number is divisible by ${factor}.`,
      answer,
    };
  },
];

/** Counting problems, too large to list by hand, with exact answers. */
export const counting = {
  id: "counting",
  title: "Counting",
  about: "Count every arrangement that follows the rules",
  build(r, level, index) {
    const { text, answer } = KINDS[index % KINDS.length](r, level);
    return {
      prompt: `${text}\n\nFinish with one line in exactly this form:\nANSWER: number`,
      grader: { type: "number", answer },
      reference: `ANSWER: ${answer}`,
    };
  },
};
