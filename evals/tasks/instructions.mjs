const SIZES = [
  { sentences: 3, rules: 5 },
  { sentences: 4, rules: 8 },
  { sentences: 6, rules: 12 },
];

const OPENERS =
  "Afterwards Briefly Carefully Downstairs Eventually Finally Gradually However Indoors Jokingly Kindly Later Meanwhile Nearby Often Perhaps Quietly Recently Slowly Today Upstairs Voluntarily Weekly Yesterday";
const ADJECTIVES = "old small heavy quiet green broken empty narrow yellow wooden careful tired young polite huge fresh dusty bright plain sturdy";
const PEOPLE = "clerk driver porter guard manager visitor neighbour cook painter farmer sailor nurse teacher plumber";
const VERBS = "moved counted opened checked carried found cleaned painted packed borrowed measured returned sorted weighed";
const THINGS = "crate ladder basket lantern bucket parcel trolley drawer blanket kettle barrel cabinet wagon bottle notebook";
const PLACES = "gate yard office stairs kitchen harbour bridge garden station market window corridor workshop fence";
const LINKS = "near behind beside under past before after without";

/** Everything a rule may need to know about a text. */
export function readText(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  const sentences = clean.split(".").map((s) => s.trim()).filter(Boolean);
  const wordsIn = sentences.map((s) => s.match(/[A-Za-z]+/g) ?? []);
  const words = wordsIn.flat();
  return { clean, sentences, wordsIn, words, lower: words.map((w) => w.toLowerCase()) };
}

const count = (list, test) => list.filter(test).length;
const times = (n) => (n === 1 ? "exactly once" : n === 2 ? "exactly twice" : `exactly ${n} times`);
const nth = (n) => ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"][n - 1];

// Each rule is taken from a finished text, so the rules can always be met together.
// `make` returns the rule as the model reads it and the check that goes with it.
const RULES = [
  (r, t) => {
    const k = r.int(0, t.sentences.length - 1);
    const n = t.wordsIn[k].length;
    return { key: `length${k}`, text: `The ${nth(k + 1)} sentence has exactly ${n} words.`, ok: (x) => x.wordsIn[k]?.length === n };
  },
  (r, t) => {
    const k = r.int(0, t.sentences.length - 1);
    const word = t.wordsIn[k].at(-1).toLowerCase();
    return { key: `end${k}`, text: `The last word of the ${nth(k + 1)} sentence is "${word}".`, ok: (x) => x.wordsIn[k]?.at(-1)?.toLowerCase() === word };
  },
  (r, t) => {
    const k = r.int(0, t.sentences.length - 1);
    const n = r.int(2, Math.min(9, t.wordsIn[k].length - 1));
    const word = t.wordsIn[k][n - 1].toLowerCase();
    if (word === "the") return null;
    return { key: `place${k}`, text: `The ${nth(n)} word of the ${nth(k + 1)} sentence is "${word}".`, ok: (x) => x.wordsIn[k]?.[n - 1]?.toLowerCase() === word };
  },
  (r, t) => {
    const starts = t.wordsIn.map((w) => w[0][0]);
    return {
      key: "starts",
      text: `The sentences start with these letters, in this order: ${starts.join(", ")}.`,
      ok: (x) => x.wordsIn.length === starts.length && x.wordsIn.every((w, i) => w[0]?.[0] === starts[i]),
    };
  },
  (r, t) => {
    const missing = [..."bcdfghkmpwy"].filter((c) => !t.clean.toLowerCase().includes(c));
    if (!missing.length) return null;
    const letter = r.pick(missing);
    return { key: "missing", text: `The letter "${letter}" doesn't appear anywhere, small or capital.`, ok: (x) => !x.clean.toLowerCase().includes(letter) };
  },
  (r, t) => {
    const letter = r.pick([..."bcdfghkmpwy"].filter((c) => t.clean.toLowerCase().includes(c)));
    const n = count([...t.clean.toLowerCase()], (c) => c === letter);
    if (n > 7) return null;
    return { key: "letter", text: `The letter "${letter}" appears ${times(n)} in the whole text, counting small and capital.`, ok: (x) => count([...x.clean.toLowerCase()], (c) => c === letter) === n };
  },
  (r, t) => {
    const n = count(t.lower, (w) => w === "the");
    return { key: "the", text: `The word "the" appears ${times(n)} in the whole text.`, ok: (x) => count(x.lower, (w) => w === "the") === n };
  },
  (r, t) => {
    const n = count([...t.clean], (c) => c === ",");
    return { key: "commas", text: n ? `There ${n === 1 ? "is exactly 1 comma" : `are exactly ${n} commas`} in the whole text.` : `There are no commas.`, ok: (x) => count([...x.clean], (c) => c === ",") === n };
  },
  (r, t) => {
    const n = Math.max(...t.words.map((w) => w.length));
    return { key: "longest", text: `No word is longer than ${n} letters, and at least one has exactly ${n}.`, ok: (x) => Math.max(...x.words.map((w) => w.length)) === n };
  },
  (r, t) => {
    const size = r.int(7, 8);
    const n = count(t.words, (w) => w.length >= size);
    if (n === 0) return null;
    return { key: "long", text: `Exactly ${n} ${n === 1 ? "word has" : "words have"} ${size} or more letters.`, ok: (x) => count(x.words, (w) => w.length >= size) === n };
  },
  (r, t) => {
    const others = t.lower.filter((w) => w !== "the");
    if (new Set(others).size < others.length) return null;
    return {
      key: "repeats",
      text: `Apart from "the", no word is used more than once, small or capital.`,
      ok: (x) => new Set(x.lower.filter((w) => w !== "the")).size === count(x.lower, (w) => w !== "the"),
    };
  },
  (r, t) => {
    const n = t.words.length;
    return { key: "total", text: `The whole text has exactly ${n} words.`, ok: (x) => x.words.length === n };
  },
  (r, t) => {
    const word = r.pick(t.lower.filter((w) => w.length > 4));
    const k = t.wordsIn.findIndex((s) => s.some((w) => w.toLowerCase() === word));
    return { key: "word", text: `The word "${word}" appears in the ${nth(k + 1)} sentence and nowhere else.`, ok: (x) => x.wordsIn.every((s, i) => s.some((w) => w.toLowerCase() === word) === (i === k)) };
  },
];

/** A short text that has to follow many small rules at the same time. */
export const instructions = {
  id: "instructions",
  title: "Following instructions",
  about: "Write a short text that follows up to 14 rules at once",
  build(r, level) {
    const size = SIZES[level];
    for (;;) {
      // Leave one letter out from the start, so that rule can be used.
      const banned = r.pick([..."bcfgkmpwy"]);
      const from = (words) => r.shuffle(words.split(" ").filter((w) => !w.toLowerCase().includes(banned)));
      const lists = { openers: from(OPENERS), adjectives: from(ADJECTIVES), people: from(PEOPLE), verbs: from(VERBS), things: from(THINGS), places: from(PLACES), links: from(LINKS) };
      const take = (list) => lists[list].pop();
      const sentences = Array.from({ length: size.sentences }, () =>
        [
          `${take("openers")}${r.chance(0.5) ? "," : ""} the`,
          r.chance(0.6) && take("adjectives"),
          `${take("people")} ${take("verbs")} the`,
          r.chance(0.6) && take("adjectives"),
          take("things"),
          r.chance(0.6) && `${take("links")} the ${take("places")}`,
        ].filter(Boolean).join(" "),
      );
      if (sentences.some((s) => s.includes("undefined"))) continue;
      const text = `${sentences.join(". ")}.`;
      const known = readText(text);

      const n = size.sentences;
      const rules = [
        {
          key: "sentences",
          text: `The text has exactly ${n} sentences. Each ends with a full stop, and there are no other full stops.`,
          ok: (x) => x.sentences.length === n && x.clean.endsWith(".") && count([...x.clean], (c) => c === ".") === n,
        },
        {
          key: "characters",
          text: `Use only letters, spaces, commas and full stops: no digits, hyphens, apostrophes, quotation marks or other signs.`,
          ok: (x) => /^[A-Za-z ,.]+$/.test(x.clean),
        },
      ];
      while (rules.length < size.rules + 2) {
        const rule = r.pick(RULES)(r, known);
        if (rule && !rules.some((x) => x.key === rule.key)) rules.push(rule);
      }
      const [first, second, ...rest] = rules;
      const ordered = [first, second, ...r.shuffle(rest)];
      return {
        prompt:
          `Write a short text about a day at a warehouse, in English and with real words. It has to follow all of these rules:\n\n` +
          ordered.map((rule, i) => `${i + 1}. ${rule.text}`).join("\n") +
          `\n\nA program checks every rule, and all of them must be met. Check your text against each one before you finish. ` +
          `Finish with the text between <text> and </text>.`,
        grader: { type: "rules", rules: ordered.map(({ text: rule, ok }) => ({ rule, ok: (answer) => ok(readText(answer)) })) },
        reference: `<text>${text}</text>`,
      };
    }
  },
};
