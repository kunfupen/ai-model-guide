import { DEPOTS, GOODS } from "../lib/random.mjs";

const SIZES = [
  { depots: 3, events: 18 },
  { depots: 4, events: 45 },
  { depots: 6, events: 110 },
];

/** Every kind of event: how it reads, and what it does to the stock. */
const EVENTS = {
  receive: {
    make: (r, d) => ({ a: r.pick(d), n: r.int(4, 39) }),
    text: (e) => `${e.a} receives ${e.n}.`,
    apply: (s, e) => (s[e.a] += e.n),
  },
  move: {
    make: (r, d) => {
      const [a, b] = r.sample(d, 2);
      return { a, b, n: r.int(5, 45) };
    },
    text: (e) => `Move ${e.n} from ${e.a} to ${e.b}.`,
    apply: (s, e) => {
      if (s[e.a] < e.n) return;
      s[e.a] -= e.n;
      s[e.b] += e.n;
    },
  },
  swap: {
    make: (r, d) => {
      const [a, b] = r.sample(d, 2);
      return { a, b };
    },
    text: (e) => `${e.a} and ${e.b} swap their entire stock.`,
    apply: (s, e) => ([s[e.a], s[e.b]] = [s[e.b], s[e.a]]),
  },
  halve: {
    make: (r, d) => ({ a: r.pick(d), n: r.int(3, 11) }),
    text: (e) => `If ${e.a} holds an even number, halve it. Otherwise, ${e.a} receives ${e.n}.`,
    apply: (s, e) => (s[e.a] = s[e.a] % 2 === 0 ? s[e.a] / 2 : s[e.a] + e.n),
  },
  compare: {
    make: (r, d) => {
      const [a, b, c] = r.sample(d, 3);
      return { a, b, c, n: r.int(6, 30) };
    },
    text: (e) => `If ${e.a} holds more than ${e.b}, ${e.c} receives ${e.n}. Otherwise ${e.a} receives ${e.n}.`,
    apply: (s, e) => (s[s[e.a] > s[e.b] ? e.c : e.a] += e.n),
  },
  remainder: {
    make: (r, d) => ({ a: r.pick(d), n: r.int(17, 60) }),
    text: (e) => `${e.a} ships out as many full loads of ${e.n} as it can and keeps the rest.`,
    apply: (s, e) => (s[e.a] %= e.n),
  },
};
const MIX = ["receive", "receive", "move", "move", "move", "swap", "halve", "compare", "compare", "remainder"];

/** Follow a long list of stock movements and report the final numbers. */
export const ledger = {
  id: "ledger",
  title: "Tracking changes",
  about: "Follow up to 110 stock movements and report the final numbers",
  build(r, level) {
    const size = SIZES[level];
    const depots = r.sample(DEPOTS, size.depots);
    const good = r.pick(GOODS);
    const start = Object.fromEntries(depots.map((d) => [d, r.int(20, 95)]));
    const stock = { ...start };
    const events = [];
    const lines = [];
    for (let i = 0; i < size.events; i++) {
      const originals = events.filter((e) => e.kind !== "repeat");
      if (originals.length > 6 && r.chance(0.12)) {
        const e = r.pick(originals);
        events.push({ kind: "repeat" });
        lines.push(`Do event ${e.number} again, using the stock as it is now.`);
        EVENTS[e.kind].apply(stock, e);
        continue;
      }
      const kind = r.pick(MIX);
      const e = { kind, number: i + 1, ...EVENTS[kind].make(r, depots) };
      events.push(e);
      lines.push(EVENTS[kind].text(e));
      EVENTS[kind].apply(stock, e);
    }
    const answer = depots.map((d) => stock[d]);
    return {
      prompt:
        `${depots.length} depots store ${good}s. Their opening stock:\n` +
        depots.map((d) => `- ${d}: ${start[d]}`).join("\n") +
        `\n\nThe events below happen in order. If a depot doesn't hold enough for a move, that move doesn't happen at all.\n\n` +
        lines.map((l, i) => `${i + 1}. ${l}`).join("\n") +
        `\n\nHow much does each depot hold at the end?\n` +
        `Finish with one line in exactly this form, in the order ${depots.join(", ")}:\n` +
        `ANSWER: ${depots.map((_, i) => `n${i + 1}`).join(", ")}`,
      grader: { type: "list", answer },
      reference: `ANSWER: ${answer.join(", ")}`,
    };
  },
};
