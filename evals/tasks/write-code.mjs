import { GOODS } from "../lib/random.mjs";

// Each spec holds its rules in order. `make` builds the function from the rules
// that are switched on, so the tests can prove that every rule matters: leaving any
// one out fails at least two of them. `make` can't use anything outside itself,
// because its source doubles as the reference answer.

const checkout = {
  entry: "price",
  signature: "price(order)",
  levels: [
    ["bulk", "spend"],
    ["free", "excluded", "bulk", "spend", "member"],
    ["free", "excluded", "bulk", "coupon", "spend", "member", "shipping", "minimum"],
  ],
  config: (r) => {
    const [excluded, light] = r.sample(GOODS, 2);
    return {
      goods: GOODS,
      freeFrom: r.int(3, 4),
      bulkQty: r.int(5, 8),
      bulkPercent: r.pick([7, 11, 13, 17]),
      excluded,
      spend: r.int(60, 90) * 100,
      spendOff: r.int(5, 12) * 100,
      memberPercent: r.pick([3, 6, 9]),
      shipping: r.int(4, 7) * 100 + 50,
      freeShipping: r.int(100, 130) * 100,
      light,
      minimum: r.int(8, 15) * 100,
    };
  },
  about: (c) => {
    const [member, coupon] = ["member", "coupon"].map((rule) => c.rules.includes(rule));
    return (
      `\`order\` looks like { lines: [{ item: "morrix", qty: 3, cents: 450 }]${member ? ", member: true" : ""}${coupon ? `, coupon: "vantrel"` : ""} }. ` +
      `\`cents\` is the price of one unit${coupon ? ", and `coupon` is an item name or null" : ""}. ` +
      `Return the final price in cents. Before any rule, the price of a line is qty × cents.`
    );
  },
  rules: {
    free: (c) => `If there are ${c.freeFrom} or more lines, the line with the lowest price is free: its price becomes 0. If several lines tie for lowest, only the last of them is free.`,
    excluded: (c) => `Lines for "${c.excluded}" never get the discount in the next rule.`,
    bulk: (c) => `A line with a qty of ${c.bulkQty} or more gets ${c.bulkPercent}% off its price. Round the new line price down to a whole cent.`,
    coupon: () => `If \`coupon\` names an item, take the price of one unit (its \`cents\`) off the first line for that item whose price isn't 0. A line price can't go below 0. If there is no such line, nothing happens.`,
    spend: (c) => `Add up the line prices. If the total is ${c.spend} cents or more, subtract ${c.spendOff} cents.`,
    member: (c) => `If \`member\` is true, subtract ${c.memberPercent}% of the total so far. Round the amount you subtract up to a whole cent.`,
    shipping: (c) => `Add ${c.shipping} cents for shipping if the total so far is below ${c.freeShipping} cents. Orders in which every line is for "${c.light}" ship free.`,
    minimum: (c) => `If the result is below ${c.minimum} cents, it becomes ${c.minimum}. An order with no lines always costs 0.`,
  },
  make: (config) => {
    const on = (rule) => config.rules.includes(rule);
    return function price(order) {
      const lines = order.lines.map((line) => ({ ...line, price: line.qty * line.cents }));
      if (on("minimum") && lines.length === 0) return 0;
      if (on("free") && lines.length >= config.freeFrom) {
        const lowest = Math.min(...lines.map((line) => line.price));
        lines.findLast((line) => line.price === lowest).price = 0;
      }
      for (const line of on("bulk") ? lines : []) {
        if (line.qty < config.bulkQty || (on("excluded") && line.item === config.excluded)) continue;
        line.price = Math.floor((line.price * (100 - config.bulkPercent)) / 100);
      }
      const match = on("coupon") && lines.find((line) => line.item === order.coupon && line.price > 0);
      if (match) match.price = Math.max(0, match.price - match.cents);
      let total = lines.reduce((sum, line) => sum + line.price, 0);
      if (on("spend") && total >= config.spend) total -= config.spendOff;
      if (on("member") && order.member) total -= Math.ceil((total * config.memberPercent) / 100);
      if (on("shipping") && total < config.freeShipping && !(lines.length && lines.every((line) => line.item === config.light))) {
        total += config.shipping;
      }
      return on("minimum") ? Math.max(total, config.minimum) : total;
    };
  },
  input: (r, c) => {
    const only = r.chance(0.2) ? c.light : null;
    const lines = Array.from({ length: r.chance(0.1) ? 0 : r.int(1, 5) }, () => ({
      item: only ?? r.pick(c.goods),
      qty: r.int(1, 10),
      cents: r.pick([r.int(20, 180), r.int(200, 900), 250, 500]),
    }));
    const order = { lines };
    if (c.rules.includes("member")) order.member = r.chance(0.5);
    if (c.rules.includes("coupon")) order.coupon = r.chance(0.6) ? r.pick(lines.length ? lines.map((l) => l.item) : c.goods) : null;
    return [order];
  },
};

const calculator = {
  entry: "evaluate",
  signature: "evaluate(text)",
  levels: [
    ["brackets", "larger"],
    ["brackets", "larger", "priority", "negative"],
    ["brackets", "larger", "priority", "negative", "join", "divide", "invalid"],
  ],
  config: (r) => ({ base: r.int(6, 9), times: r.int(2, 5) }),
  about: (c) =>
    `\`text\` is a calculation with whole numbers, the operators below, and possibly spaces. Return its value as a number. ` +
    (c.rules.includes("priority")
      ? `The operators are + (add), - (subtract) and * (multiply), plus any that the rules add.`
      : `The operators are + (add), - (subtract) and * (multiply), plus any that the rules add. No operator goes before another: work strictly from left to right, so 2 + 3 * 4 is 20.`),
  rules: {
    brackets: () => `Anything in round brackets is worked out first. Brackets can be nested.`,
    larger: () => `a # b gives the larger of a and b.`,
    priority: (c) =>
      `Operators don't have their usual order. From first to last: ` +
      [c.rules.includes("join") && "@", c.rules.includes("divide") ? "+, - and /" : "+ and -", "*", "#"].filter(Boolean).join(", then ") +
      `. So 2 * 3 + 4 is 14. Operators in the same group run from left to right.`,
    negative: () => `A - at the start of the text, straight after an opening bracket, or straight after another operator (spaces don't matter) changes the sign of the number or bracket that follows it. This happens before any other operator is applied. There can be several in a row, so - -3 is 3.`,
    join: (c) => `a @ b gives a × ${c.base} + b × ${c.times}. Unlike the others, several @ in a row run from right to left, so 1 @ 2 @ 3 means 1 @ (2 @ 3).`,
    divide: () => `a / b divides and rounds down to a whole number, so -7 / 2 is -4.`,
    invalid: () => `Return null if the text isn't a complete, valid calculation (for example: empty text, a missing number, unmatched or empty brackets, two numbers with no operator between them, or a character that has no meaning here) or if it divides by 0 anywhere.`,
  },
  make: (config) => {
    const on = (rule) => config.rules.includes(rule);
    return function evaluate(text) {
      const tokens = text.match(/\d+|\S/g) ?? [];
      const order = on("priority")
        ? [["#"], ["*"], ["+", "-", "/"], ["@"]]
        : [["#", "*", "+", "-", "/", "@"]];
      let at = 0;
      const fail = () => {
        throw new Error("invalid");
      };
      const compute = (a, op, b) => {
        if (op === "+") return a + b;
        if (op === "-") return a - b;
        if (op === "*") return a * b;
        if (op === "#" && on("larger")) return Math.max(a, b);
        if (op === "@" && on("join")) return a * config.base + b * config.times;
        if (op === "/" && on("divide") && b !== 0) return Math.floor(a / b);
        return fail();
      };
      const value = () => {
        const token = tokens[at++];
        if (token === "-" && on("negative")) return -value();
        if (token === "(" && on("brackets")) {
          const inside = level(0);
          return tokens[at++] === ")" ? inside : fail();
        }
        return /^\d+$/.test(token ?? "") ? Number(token) : fail();
      };
      const level = (n) => {
        if (n === order.length) return value();
        const values = [level(n + 1)];
        const used = [];
        while (order[n].includes(tokens[at])) {
          used.push(tokens[at++]);
          values.push(level(n + 1));
        }
        if (used[0] === "@" && order[n].length === 1) {
          return values.reduceRight((right, left) => compute(left, "@", right));
        }
        return values.reduce((left, right, i) => compute(left, used[i - 1], right));
      };
      try {
        const result = level(0);
        return (at === tokens.length ? result : fail()) + 0;
      } catch {
        return on("invalid") ? null : undefined;
      }
    };
  },
  input: (r, c) => {
    const on = (rule) => c.rules.includes(rule);
    const operators = ["+", "-", "*", "#", ...(on("join") ? ["@", "@"] : []), ...(on("divide") ? ["/"] : [])];
    const space = () => (r.chance(0.6) ? " " : "");
    const part = (depth) => {
      if (on("negative") && r.chance(0.15)) return `-${space()}${part(depth)}`;
      return depth > 0 && r.chance(0.3) ? `(${chain(depth - 1)})` : String(r.int(0, 12));
    };
    const chain = (depth) =>
      Array.from({ length: r.int(1, 4) }, () => part(depth)).reduce((a, b) => `${a}${space()}${r.pick(operators)}${space()}${b}`);
    const text = `${chain(2)}${space()}${r.pick(operators)} ${chain(1)}`;
    if (!on("invalid") || r.chance(0.8)) return [text];
    const cut = r.int(0, text.length - 1);
    return [r.pick([text.slice(0, cut), text.slice(0, cut) + r.pick(["(", ")", "%", " 4 5 ", "()"]) + text.slice(cut), `${text} / 0`])];
  },
};

const rooms = {
  entry: "assign",
  signature: "assign(requests)",
  levels: [
    ["touching", "none"],
    ["cleaning", "none", "seats"],
    ["cleaning", "none", "seats", "cancel", "vip"],
  ],
  config: (r) => ({ seats: r.shuffle([4, 4, 6, 8, 12]).slice(0, 4), cleaning: r.pick([10, 15, 20]) }),
  about: (c) => {
    const on = (rule) => c.rules.includes(rule);
    const parts = [on("seats") && `people: 5`, on("vip") && `vip: false`].filter(Boolean);
    return (
      `There are ${c.seats.length} rooms, numbered from 1. Each request looks like ` +
      `{ start: 540, end: 600${parts.map((p) => `, ${p}`).join("")} }, with times in minutes. Handle the requests in the given order. ` +
      `Give each one ${on("seats") ? "a" : "the lowest-numbered"} room that is free from its start to its end. ` +
      `Return an array with one room number per request, as things stand after the last request.`
    );
  },
  rules: {
    touching: () => `A room is free for a request that starts at the very minute another booking in that room ends, or that ends at the very minute another starts.`,
    cleaning: (c) => `A room needs ${c.cleaning} minutes of cleaning after every booking, so there must be at least ${c.cleaning} minutes between the end of one booking and the start of the next in the same room.`,
    none: () => `If no room is free, the request gets 0 and isn't booked.`,
    seats: (c) => `Rooms 1 to ${c.seats.length} have ${c.seats.join(", ")} seats. A request can only get a room with at least \`people\` seats. If several are free, it gets the one with the fewest seats, and among equals the lowest-numbered.`,
    cancel: () => `A request can also look like { cancel: 3 }, which cancels the 3rd request in the list (counting from 1): that request's result becomes 0 and its room is free again from then on. A cancel request's own result is 0. It always refers to an earlier booking request, which may already have a result of 0.`,
    vip: () => `If no room is free for a request with \`vip: true\`, find the rooms with enough seats in which exactly one booking is in the way (counting cleaning time) and that booking isn't VIP. Take the lowest-numbered of them. The booking that was in the way loses its room and its result becomes 0. If there is no such room, the request gets 0.`,
  },
  make: (config) => {
    const on = (rule) => config.rules.includes(rule);
    return function assign(requests) {
      const gap = on("cleaning") ? config.cleaning : on("touching") ? 0 : 1;
      const result = [];
      requests.forEach((request, i) => {
        result.push(0);
        if (request.cancel) {
          if (on("cancel")) result[request.cancel - 1] = 0;
          return;
        }
        const fits = config.seats
          .map((seats, n) => ({ room: n + 1, seats }))
          .filter(({ seats }) => !on("seats") || seats >= request.people)
          .map(({ room, seats }) => ({
            room,
            seats,
            inTheWay: result.flatMap((given, j) =>
              given === room && requests[j].start < request.end + gap && request.start < requests[j].end + gap ? [j] : [],
            ),
          }));
        const free = fits.filter(({ inTheWay }) => inTheWay.length === 0);
        if (on("seats")) free.sort((a, b) => a.seats - b.seats || a.room - b.room);
        if (free.length) result[i] = free[0].room;
        else if (!on("none")) result[i] = 1;
        else if (on("vip") && request.vip) {
          const bump = fits.find(({ inTheWay }) => inTheWay.length === 1 && !requests[inTheWay[0]].vip);
          if (bump) {
            result[bump.inTheWay[0]] = 0;
            result[i] = bump.room;
          }
        }
      });
      return result;
    };
  },
  input: (r, c) => {
    const on = (rule) => c.rules.includes(rule);
    const requests = [];
    const count = r.int(5, 14);
    for (let i = 0; i < count; i++) {
      const bookings = requests.flatMap((q, j) => (q.cancel ? [] : [j + 1]));
      if (on("cancel") && bookings.length > 2 && r.chance(0.15)) {
        requests.push({ cancel: r.pick(bookings) });
        continue;
      }
      const start = 540 + 5 * r.int(0, 30);
      const request = { start, end: start + 5 * r.int(4, 18) };
      if (on("seats")) request.people = r.int(1, 12);
      if (on("vip")) request.vip = r.chance(0.35);
      requests.push(request);
    }
    return [requests];
  },
};

const machine = {
  entry: "run",
  signature: "run(program)",
  levels: [
    ["wrap", "short"],
    ["wrap", "short", "jump", "limit"],
    ["wrap", "short", "jump", "limit", "memory", "call"],
  ],
  config: (r) => ({ size: r.pick([64, 100, 128, 200]), limit: r.pick([60, 80, 100]) }),
  about: () =>
    `\`program\` is an array of instructions (strings) for a machine that keeps a stack of numbers, empty at first. ` +
    `Carry them out in order and return the final stack as an array, bottom first.\n` +
    `- "push 5" puts 5 on top of the stack (any whole number, possibly negative).\n` +
    `- "add", "sub" and "mul" remove the top value b and then the value a below it, and put a + b, a - b or a × b on top.\n` +
    `- "dup" puts a copy of the top value on top. "drop" removes the top value. "swap" swaps the top two values.`,
  rules: {
    wrap: (c) => `Every value put on the stack is brought into the range 0 to ${c.size - 1} by adding or subtracting ${c.size} as often as needed. So "push -1" puts ${c.size - 1} on the stack.`,
    short: () => `If the stack holds fewer values than an instruction needs, that instruction does nothing at all, and the machine goes on with the next one.`,
    jump: () => `"jump 4" continues at the 4th instruction of the program, counting from 1. "zero 4" removes the top value and, only if it was 0, continues at the 4th instruction. If there is no instruction with that number, the program ends.`,
    limit: (c) => `The program ends after ${c.limit} instructions have been carried out. Instructions that do nothing count too.`,
    memory: () => `"store x" removes the top value and saves it under the name x. "load x" puts the value saved under x on top, or 0 if there is none. Names are single small letters.`,
    call: () => `"call 4" continues at the 4th instruction, like "jump 4". "return" goes back to the instruction after the most recent "call" that hasn't been returned from yet. If there is none, "return" ends the program.`,
  },
  make: (config) => {
    const on = (rule) => config.rules.includes(rule);
    return function run(program) {
      const needs = { add: 2, sub: 2, mul: 2, swap: 2, dup: 1, drop: 1, zero: 1, store: 1 };
      const stack = [];
      const memory = {};
      const calls = [];
      const push = (n) => stack.push(on("wrap") ? ((n % config.size) + config.size) % config.size : n);
      let at = 0;
      for (let count = 0; at >= 0 && at < program.length && count < (on("limit") ? config.limit : 1000); count++) {
        const [name, argument] = program[at++].split(" ");
        if (stack.length < (needs[name] ?? 0)) {
          if (on("short")) continue;
          return [];
        }
        if (name === "push") push(Number(argument));
        else if (name === "dup") push(stack.at(-1));
        else if (name === "drop") stack.pop();
        else if (name === "swap") stack.push(stack.pop(), stack.pop());
        else if (name === "jump" && on("jump")) at = argument - 1;
        else if (name === "zero" && on("jump")) at = stack.pop() === 0 ? argument - 1 : at;
        else if (name === "store" && on("memory")) memory[argument] = stack.pop();
        else if (name === "load" && on("memory")) push(memory[argument] ?? 0);
        else if (name === "call" && on("call")) at = (calls.push(at), argument - 1);
        else if (name === "return" && on("call")) {
          if (!calls.length) break;
          at = calls.pop();
        } else if (["add", "sub", "mul"].includes(name)) {
          const b = stack.pop();
          const a = stack.pop();
          push(name === "add" ? a + b : name === "sub" ? a - b : a * b);
        }
      }
      return stack;
    };
  },
  input: (r, c) => {
    const on = (rule) => c.rules.includes(rule);
    const length = r.int(6, 16);
    const target = () => r.int(1, length + 1);
    const choices = [
      ...Array.from({ length: 6 }, () => () => `push ${r.int(-20, 90)}`),
      ...["add", "sub", "mul", "dup", "drop", "swap"].map((name) => () => name),
      ...(on("jump") ? [() => `jump ${target()}`, () => `zero ${target()}`, () => `zero ${target()}`, () => "push 0"] : []),
      ...(on("memory") ? [() => `store ${r.pick(["x", "y"])}`, () => `load ${r.pick(["x", "y"])}`, () => `load ${r.pick(["x", "y"])}`] : []),
      ...(on("call") ? [() => `call ${target()}`, () => `call ${target()}`, () => "return", () => "return"] : []),
    ];
    return [Array.from({ length }, () => r.pick(choices)())];
  },
};

const wrapping = {
  entry: "wrap",
  signature: "wrap(text, width)",
  levels: [
    ["spaces", "long"],
    ["spaces", "long", "hyphen", "paragraphs"],
    ["spaces", "long", "hyphen", "paragraphs", "quote", "justify"],
  ],
  config: (r) => ({ mark: r.pick(["> ", "| ", ": "]) }),
  about: () =>
    `Break \`text\` into lines of at most \`width\` characters and return them as an array of strings. ` +
    `Put as many words on each line as fit, with one space between them. Lines never start or end with a space.`,
  rules: {
    spaces: () => `Words are separated by one or more spaces. Extra spaces, also at the start or end of the text, are ignored. Text without any words gives one empty line.`,
    long: () =>
      `A word longer than \`width\` always starts on a new line and is cut into pieces that each fill a line completely, except the last piece, which holds what's left. The last piece is then treated like a normal word: the next word goes on the same line if it fits.`,
    hyphen: () => `When a word is cut, every piece except the last ends with a "-" that is part of the \`width\`. So with a width of 5, "abcdefghij" becomes "abcd-", "efgh-" and "ij". Cut only while what's left is longer than \`width\`.`,
    paragraphs: () => `A "\\n" in the text starts a new paragraph. Each paragraph is broken into lines separately, and a paragraph without any words gives one empty line.`,
    quote: (c) => `If a paragraph starts with "${c.mark}", remove those two characters, apply the other rules to the rest with \`width\` - 2 in place of \`width\`, and put "${c.mark}" in front of every resulting line. This is the one case in which a line may end with a space.`,
    justify: () => `Every line except the last line of its paragraph is stretched to the full width by widening the gaps between its words as evenly as possible. If the extra spaces don't divide evenly, the gaps furthest to the right each get one more. A line with only one word stays as it is.`,
  },
  make: (config) => {
    const on = (rule) => config.rules.includes(rule);
    return function wrap(text, width) {
      const fill = (paragraph, room) => {
        const words = on("spaces") ? paragraph.split(" ").filter(Boolean) : paragraph.split(" ");
        const lines = [[]];
        const used = () => lines.at(-1).join(" ").length;
        for (let word of words) {
          if (word.length > room && on("long")) {
            if (lines.at(-1).length) lines.push([]);
            const size = on("hyphen") ? room - 1 : room;
            while (word.length > room) {
              lines.at(-1).push(word.slice(0, size) + (on("hyphen") ? "-" : ""));
              lines.push([]);
              word = word.slice(size);
            }
          } else if (lines.at(-1).length && used() + 1 + word.length > room) lines.push([]);
          lines.at(-1).push(word);
        }
        return lines.map((line, i) => {
          const gaps = line.length - 1;
          if (!on("justify") || i === lines.length - 1 || gaps === 0) return line.join(" ");
          const extra = room - line.join(" ").length;
          return line.reduce((out, word, j) => {
            const more = Math.floor(extra / gaps) + (j > gaps - (extra % gaps) ? 1 : 0);
            return out + " ".repeat(1 + more) + word;
          });
        });
      };
      return (on("paragraphs") ? text.split("\n") : [text]).flatMap((paragraph) =>
        on("quote") && paragraph.startsWith(config.mark)
          ? fill(paragraph.slice(2), width - 2).map((line) => config.mark + line)
          : fill(paragraph, width),
      );
    };
  },
  input: (r, c) => {
    const on = (rule) => c.rules.includes(rule);
    const word = () => Array.from({ length: r.chance(0.12) ? r.int(13, 30) : r.int(1, 9) }, () => r.pick([..."abcdeimnorst"])).join("");
    const paragraph = () => {
      if (r.chance(0.08)) return "";
      const words = Array.from({ length: r.int(2, 12) }, word).reduce((a, b) => a + " ".repeat(r.chance(0.12) ? r.int(2, 3) : 1) + b);
      return (on("quote") && r.chance(0.35) ? c.mark : r.chance(0.1) ? " " : "") + words;
    };
    const count = on("paragraphs") ? r.int(1, 4) : 1;
    return [Array.from({ length: count }, paragraph).join("\n"), r.int(9, 20)];
  },
};

const SPECS = [checkout, calculator, rooms, machine, wrapping];
const TESTS = 20;

const attempt = (fn, args) => {
  try {
    return JSON.stringify(fn(...structuredClone(args)));
  } catch {
    return undefined;
  }
};
const source = (spec, config) => `const ${spec.entry} = (${spec.make})(${JSON.stringify(config)});`;

/** Write a function from a detailed spec. Hidden tests decide. */
export const writeCode = {
  id: "write-code",
  title: "Writing code",
  about: "Write a function that follows every rule of a spec, checked by hidden tests",
  build(r, level, index) {
    const spec = SPECS[index % SPECS.length];
    const config = { ...spec.config(r), rules: spec.levels[level] };
    const full = spec.make(config);
    const without = config.rules.map((rule) => ({ ...config, rules: config.rules.filter((x) => x !== rule) }));

    const inputs = [];
    for (const variant of without.map(spec.make)) {
      let found = 0;
      for (let tries = 0; found < 2; tries++) {
        if (tries === 20_000) throw new Error(`${spec.entry}: a rule never changes the result`);
        const args = spec.input(r, config);
        if (attempt(full, args) === attempt(variant, args)) continue;
        inputs.push(args);
        found++;
      }
    }
    while (inputs.length < TESTS) inputs.push(spec.input(r, config));
    const examples = [];
    while (examples.length < 2) {
      const args = spec.input(r, config);
      if (!["0", "null", "[]", '[""]'].includes(attempt(full, args))) examples.push(args);
    }

    return {
      prompt:
        `Write a JavaScript function \`${spec.signature}\` that follows this spec exactly.\n\n${spec.about(config)}\n\n` +
        `Rules${spec === checkout ? ", to apply in this order" : ""}:\n` +
        config.rules.map((rule, i) => `${i + 1}. ${spec.rules[rule](config)}`).join("\n") +
        `\n\nExamples:\n` +
        examples.map((args) => `${spec.entry}(${args.map((a) => JSON.stringify(a)).join(", ")}) returns ${attempt(full, args)}`).join("\n") +
        `\n\nHidden tests will call the function, and all of them must pass. Use plain JavaScript without imports. ` +
        `Finish with the complete code in one \`\`\`js code block.`,
      grader: { type: "code", entry: spec.entry, tests: inputs.map((args) => ({ args, expected: attempt(full, args) })) },
      reference: `\`\`\`js\n${source(spec, config)}\n\`\`\``,
      // Answers that follow every rule but one. Each has to fail.
      wrong: without.map((config) => `\`\`\`js\n${source(spec, config)}\n\`\`\``),
    };
  },
};
