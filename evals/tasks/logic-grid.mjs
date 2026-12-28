import { PEOPLE } from "../lib/random.mjs";

const SIZES = [
  { seats: 4, traits: 2 },
  { seats: 5, traits: 3 },
  { seats: 6, traits: 4 },
];

const TRAITS = [
  { name: "drink", values: ["tea", "cocoa", "cider", "milk", "coffee", "water", "juice"], as: (v) => `the person drinking ${v}` },
  { name: "pet", values: ["heron", "ferret", "gecko", "badger", "otter", "magpie", "tortoise"], as: (v) => `the ${v}'s owner` },
  { name: "coat", values: ["amber", "indigo", "scarlet", "olive", "ivory", "teal", "plum"], as: (v) => `the person in the ${v} coat` },
  { name: "tool", values: ["chisel", "lathe", "trowel", "bellows", "caliper", "anvil", "awl"], as: (v) => `the person with the ${v}` },
];

/** Clue kinds: whether two seats fit the clue, and how the clue reads. */
const CLUES = {
  same: { holds: (x, y) => x === y, text: (a, b) => `${a} is also ${b}.` },
  different: { holds: (x, y) => x !== y, text: (a, b) => `${a} is not ${b}.` },
  directlyLeft: { holds: (x, y) => x + 1 === y, text: (a, b) => `${a} sits directly to the left of ${b}.` },
  leftOf: { holds: (x, y) => x < y, text: (a, b) => `${a} sits somewhere to the left of ${b}.` },
  nextTo: { holds: (x, y) => Math.abs(x - y) === 1, text: (a, b) => `${a} sits next to ${b}.` },
  oneBetween: { holds: (x, y) => Math.abs(x - y) === 2, text: (a, b) => `Exactly one person sits between ${a} and ${b}.` },
};

/**
 * Count the seatings that fit every clue, stopping at `limit`. Items in one group
 * all take different seats. Always places the item with the fewest seats left.
 */
function countSolutions(groups, seats, clues, limit = 2) {
  const groupOf = groups.flatMap((g, i) => g.map(() => i));
  const cluesOf = groupOf.map(() => []);
  for (const c of clues) {
    cluesOf[c.a].push(c);
    cluesOf[c.b].push(c);
  }
  const all = Array.from({ length: seats }, (_, i) => i);
  let found = 0;

  const search = (options) => {
    let item = -1;
    for (let i = 0; i < options.length; i++) {
      if (options[i].length === 0) return;
      if (options[i].length > 1 && (item < 0 || options[i].length < options[item].length)) item = i;
    }
    if (item < 0) {
      found++;
      return;
    }
    for (const seat of options[item]) {
      const next = narrow(options, item, seat);
      if (next) search(next);
      if (found >= limit) return;
    }
  };

  /** Seat one item and remove every option that rules out, or null if stuck. */
  const narrow = (options, item, seat) => {
    const next = [...options];
    next[item] = [seat];
    const queue = [item];
    while (queue.length) {
      const i = queue.pop();
      const keep = (j, ok) => {
        const left = next[j].filter(ok);
        if (left.length === next[j].length) return true;
        next[j] = left;
        if (left.length) queue.push(j);
        return left.length > 0;
      };
      if (next[i].length === 1) {
        for (let j = 0; j < next.length; j++) {
          if (j !== i && groupOf[j] === groupOf[i] && !keep(j, (s) => s !== next[i][0])) return null;
        }
      }
      for (const c of cluesOf[i]) {
        const { holds } = CLUES[c.kind];
        const ok =
          c.a === i
            ? keep(c.b, (y) => next[i].some((x) => holds(x, y)))
            : keep(c.a, (x) => next[i].some((y) => holds(x, y)));
        if (!ok) return null;
      }
    }
    return next;
  };

  search(groupOf.map(() => all));
  return found;
}

const capital = (s) => s[0].toUpperCase() + s.slice(1);

/** A seating puzzle with exactly one solution and no clue to spare. */
export const logicGrid = {
  id: "logic-grid",
  title: "Logic puzzles",
  about: "Work out who sits where from clues, with exactly one valid arrangement",
  build(r, level) {
    const { seats, traits } = SIZES[level];
    const chosen = r.sample(TRAITS, traits);
    // Each group is listed in seat order: position i is what's true of seat i.
    const groups = [r.sample(PEOPLE, seats), ...chosen.map((t) => r.sample(t.values, seats))];
    const label = (item) => {
      const g = Math.floor(item / seats);
      const value = groups[g][item % seats];
      return g === 0 ? value : chosen[g - 1].as(value);
    };

    const candidates = [];
    const items = groups.length * seats;
    for (let a = 0; a < items; a++) {
      for (let b = 0; b < items; b++) {
        if (a === b) continue;
        const sameGroup = Math.floor(a / seats) === Math.floor(b / seats);
        for (const [kind, { holds }] of Object.entries(CLUES)) {
          const symmetric = kind !== "directlyLeft" && kind !== "leftOf";
          if ((symmetric && a > b) || (sameGroup && (kind === "same" || kind === "different"))) continue;
          if (holds(a % seats, b % seats)) candidates.push({ kind, a, b });
        }
      }
    }
    // Start from a mixed handful that pins one solution, then drop every clue
    // that isn't needed.
    const unique = (list) => countSolutions(groups, seats, list) === 1;
    const pool = r.shuffle(candidates);
    let clues = [];
    for (const kind of Object.keys(CLUES)) clues.push(...pool.filter((c) => c.kind === kind).slice(0, items));
    while (!unique(clues)) clues.push(...pool.splice(0, items));
    for (const clue of r.shuffle(clues)) {
      const without = clues.filter((c) => c !== clue);
      if (unique(without)) clues = without;
    }

    const asked = chosen[0];
    const answer = [...groups[0], ...groups[1]];
    return {
      prompt:
        `${seats} people sit in a row of ${seats} seats, numbered 1 to ${seats} from left to right.\n` +
        `The people are ${r.shuffle(groups[0]).join(", ")}. Each has one of each of these, all different:\n` +
        chosen.map((t, i) => `- ${capital(t.name)}: ${r.shuffle(groups[i + 1]).join(", ")}`).join("\n") +
        `\n\nClues:\n` +
        r.shuffle(clues).map((c, i) => `${i + 1}. ${capital(CLUES[c.kind].text(label(c.a), label(c.b)))}`).join("\n") +
        `\n\nWork out the only arrangement that fits every clue. Finish with one line listing the people from ` +
        `seat 1 to seat ${seats}, then each seat's ${asked.name} in the same order, in exactly this form:\n` +
        `ANSWER: ${groups[0].map((_, i) => `person${i + 1}`).join(", ")} | ${groups[0].map((_, i) => `${asked.name}${i + 1}`).join(", ")}`,
      grader: { type: "list", answer },
      reference: `ANSWER: ${groups[0].join(", ")} | ${groups[1].join(", ")}`,
    };
  },
};
