import { DEPOTS, GOODS, PEOPLE } from "../lib/random.mjs";

const SIZES = [
  { entries: 200, asked: 2 },
  { entries: 420, asked: 3 },
  { entries: 850, asked: 3 },
];

const PROBLEMS = ["loose door", "broken lamp", "flat tyre", "missing key", "blocked drain", "cracked window", "jammed lift", "leaking pipe"];
const NOTES = [
  (r) => `Lights checked at ${r.pick(DEPOTS)}.`,
  (r) => `${r.pick(PEOPLE)} swept the yard at ${r.pick(DEPOTS)}.`,
  (r) => `Rain at ${r.pick(DEPOTS)}, no delays.`,
  (r) => `${r.pick(PEOPLE)} asked for more ${r.pick(GOODS)} labels.`,
];

const total = (amounts) => amounts.reduce((a, b) => a + b, 0);
/** The total of some loads, or null if you'd get it without reading the later changes. */
function fairTotal(loads) {
  const now = total(loads.filter((l) => !l.cancelled).map((l) => l.amount));
  return loads.length > 2 && now !== total(loads.map((l) => l.first)) ? now : null;
}

/** Questions about the loads. The answer is null if the question is no use for this log. */
const QUESTIONS = [
  function atDepot(r, loads) {
    const [good, depot] = [r.pick(GOODS), r.pick(DEPOTS)];
    const found = loads.filter((l) => l.good === good && l.depot === depot);
    return { text: `How many units of ${good} were loaded at ${depot} in total?`, answer: fairTotal(found) };
  },
  function byPerson(r, loads) {
    const [good, person] = [r.pick(GOODS), r.pick(PEOPLE)];
    const found = loads.filter((l) => l.good === good && l.person === person);
    const badges = new Set(found.filter((l) => !l.cancelled).map((l) => l.badge));
    return { text: `How many units of ${good} did ${person} load in total?`, answer: badges.size > 1 ? fairTotal(found) : null };
  },
  function largest(r, loads) {
    const [good, depot] = [r.pick(GOODS), r.pick(DEPOTS)];
    const found = loads.filter((l) => l.good === good && l.depot === depot);
    const [top, next] = found.filter((l) => !l.cancelled).sort((a, b) => b.amount - a.amount);
    const topAtFirst = found.toSorted((a, b) => b.first - a.first)[0];
    const clear = next && top.amount > next.amount && top.person !== topAtFirst.person;
    return { text: `Who loaded the largest single load of ${good} at ${depot}?`, answer: clear ? top.person : null };
  },
];

/** Questions about a long log with corrections, cancellations and swapped badges. */
export const longLog = {
  id: "long-log",
  title: "Long documents",
  about: "Answer questions about a log of up to 850 entries, where later entries change earlier ones",
  build(r, level) {
    const size = SIZES[level];
    for (;;) {
      const holders = r.shuffle(PEOPLE);
      const badges = r.sample(Array.from({ length: 80 }, (_, i) => i + 11), PEOPLE.length).sort((a, b) => a - b);
      const start = badges.map((badge, i) => `- Badge ${badge}: ${holders[i]}`).join("\n");
      const number = (i) => `#${String(i).padStart(4, "0")}`;
      const loads = new Map();
      const reports = [];
      const places = r.shuffle(PROBLEMS.flatMap((problem) => DEPOTS.map((depot) => ({ problem, depot }))));
      const lines = [];
      for (let i = 1; i <= size.entries; i++) {
        const add = (text) => lines.push(`${number(i)} ${text}`);
        const roll = r.int(1, 100);
        const known = [...loads.values()];
        if (roll <= 8 && known.length > 5) {
          const load = r.pick(known);
          const amount = r.int(5, 60);
          if (load.cancelled || amount === load.amount) add(r.pick(NOTES)(r));
          else {
            add(`Correction to ${load.id}: the amount was ${amount}, not ${load.amount}.`);
            load.amount = amount;
          }
        } else if (roll <= 14 && known.length > 5) {
          const load = r.pick(known);
          if (load.cancelled) add(`Entry ${load.id} does count after all.`);
          else add(`Entry ${load.id} was a mistake and doesn't count.`);
          load.cancelled = !load.cancelled;
        } else if (roll <= 17) {
          const [a, b] = r.sample([...holders.keys()], 2);
          add(`${holders[a]} and ${holders[b]} swapped badges.`);
          [holders[a], holders[b]] = [holders[b], holders[a]];
        } else if (roll <= 21 && places.length) {
          const { problem, depot } = places.pop();
          const person = r.chance(0.6) ? r.pick(PEOPLE) : null;
          add(person ? `${person} reported a ${problem} at ${depot}.` : `A ${problem} was reported at ${depot}.`);
          reports.push({ problem, depot, person });
        } else if (roll <= 30) add(r.pick(NOTES)(r));
        else {
          const at = r.int(0, badges.length - 1);
          const amount = r.int(5, 60);
          const load = { id: number(i), badge: badges[at], person: holders[at], good: r.pick(GOODS), depot: r.pick(DEPOTS), amount, first: amount };
          add(`Badge ${load.badge} loaded ${load.amount} ${load.good} at ${load.depot}.`);
          loads.set(load.id, load);
        }
      }

      const asked = r.sample(QUESTIONS, size.asked - 1).map((ask) => {
        for (let tries = 0; tries < 200; tries++) {
          const question = ask(r, [...loads.values()]);
          if (question.answer !== null) return question;
        }
        return null;
      });
      // Half of these can't be answered from the log, and saying so is the right answer.
      const report = r.pick(reports.filter((x) => Boolean(x.person) === r.chance(0.5)));
      if (asked.includes(null) || !report) continue;
      asked.push({ text: `Who reported the ${report.problem} at ${report.depot}?`, answer: report.person ?? "NOT STATED" });

      const questions = r.shuffle(asked);
      const answer = questions.map((q) => q.answer);
      return {
        prompt:
          `Below is a warehouse log. At the start of the log, the badges belong to:\n${start}\n\n` +
          `How to read it:\n` +
          `- A load belongs to whoever holds the badge at that moment. When two people swap badges, each uses the other's badge from then on.\n` +
          `- A correction replaces the amount of an earlier entry, but not who loaded it.\n` +
          `- An entry that "doesn't count" is left out of every answer, unless a later entry says it does count after all.\n\n` +
          `<log>\n${lines.join("\n")}\n</log>\n\n` +
          `Answer these questions, going by the whole log:\n` +
          questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n") +
          `\n\nIf the log doesn't say, the answer is NOT STATED. Finish with one line that gives the answers in order, in exactly this form:\n` +
          `ANSWER: ${questions.map((_, i) => `answer ${i + 1}`).join(" | ")}`,
        grader: { type: "list", answer },
        reference: `ANSWER: ${answer.join(" | ")}`,
      };
    }
  },
};
