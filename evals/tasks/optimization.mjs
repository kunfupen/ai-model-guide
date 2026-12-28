import { DEPOTS } from "../lib/random.mjs";
import { permutations } from "./counting.mjs";

const letters = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/** Draw again until `make` returns something, so the obvious shortcut is wrong. */
function draw(make) {
  for (;;) {
    const result = make();
    if (result) return result;
  }
}

const KINDS = [
  function packing(r, level) {
    return draw(() => {
      const items = letters([7, 11, 16][level]).map((name) => ({ name, kg: r.int(4, 24), value: r.int(10, 70) }));
      const pairs = r.shuffle(items.flatMap((_, i) => items.slice(i + 1).map((_, j) => r.shuffle([i, i + 1 + j]))));
      const apart = pairs.splice(0, [2, 4, 7][level]);
      const needs = pairs.splice(0, [0, 1, 3][level]);
      const limit = Math.floor(items.reduce((s, x) => s + x.kg, 0) * 0.45);
      const has = (mask, i) => (mask >> i) & 1;
      const allowed = (mask) =>
        items.reduce((s, x, i) => s + (has(mask, i) ? x.kg : 0), 0) <= limit &&
        apart.every(([a, b]) => !(has(mask, a) && has(mask, b))) &&
        needs.every(([a, b]) => !has(mask, a) || has(mask, b));
      const worth = (mask) => items.reduce((s, x, i) => s + (has(mask, i) ? x.value : 0), 0);
      let best = 0;
      for (let mask = 0; mask < 1 << items.length; mask++) {
        const value = worth(mask);
        if (value > best && allowed(mask)) best = value;
      }
      let greedy = 0;
      for (const i of items.map((_, i) => i).sort((a, b) => items[b].value / items[b].kg - items[a].value / items[a].kg)) {
        if (allowed(greedy | (1 << i))) greedy |= 1 << i;
      }
      if (worth(greedy) === best) return null;
      return {
        text:
          `A van can carry at most ${limit} kg. These items are available, one of each:\n` +
          items.map((x) => `- ${x.name}: ${x.kg} kg, worth ${x.value}`).join("\n") +
          `\n\nRules:\n` +
          apart.map(([a, b]) => `- ${items[a].name} and ${items[b].name} can't both be taken.`).join("\n") +
          needs.map(([a, b]) => `\n- ${items[a].name} can only be taken if ${items[b].name} is taken too.`).join("") +
          `\n\nWhat is the highest total worth the van can carry?`,
        answer: best,
      };
    });
  },

  function tour(r, level) {
    return draw(() => {
      const stops = r.sample(DEPOTS, [5, 6, 8][level]);
      const [home, ...others] = stops;
      const km = {};
      stops.forEach((a, i) => stops.slice(i + 1).forEach((b) => (km[a + b] = km[b + a] = r.int(5, 60))));
      const order = r.sample(others, 4).slice(0, [0, 2, 4][level]);
      const before = [order.slice(0, 2), order.slice(2)].filter((pair) => pair.length);
      const fits = (route) => before.every(([a, b]) => route.indexOf(a) < route.indexOf(b));
      const length = (route) => [...route, home].reduce((s, stop, i) => s + km[(route[i - 1] ?? home) + stop], 0);
      let best = Infinity;
      for (const route of permutations([...others])) if (fits(route)) best = Math.min(best, length(route));
      // Always driving to the nearest place that's still allowed.
      const nearest = [];
      while (nearest.length < others.length) {
        const from = nearest.at(-1) ?? home;
        const open = others.filter((s) => !nearest.includes(s) && before.every(([a, b]) => b !== s || nearest.includes(a)));
        nearest.push(open.reduce((a, b) => (km[from + b] < km[from + a] ? b : a)));
      }
      if (length(nearest) === best) return null;
      return {
        text:
          `A driver starts at ${home}, visits ${list(others)} once each, and returns to ${home}. The driver can choose the order` +
          (before.length ? `, except that ${before.map(([a, b]) => `${a} must come before ${b}`).join(" and ")}` : "") +
          `. Distances in km, the same in both directions:\n` +
          stops.flatMap((a, i) => stops.slice(i + 1).map((b) => `- ${a} to ${b}: ${km[a + b]}`)).join("\n") +
          `\n\nHow long is the shortest possible trip, in km?`,
        answer: best,
      };
    });
  },

  function schedule(r, level) {
    return draw(() => {
      const names = letters([5, 7, 9][level]);
      const jobs = names.map((name) => ({ name, hours: r.int(2, 9), after: [] }));
      const links = r.shuffle(jobs.flatMap((_, i) => jobs.slice(i + 1).map((_, j) => [i, i + 1 + j])));
      for (const [i, j] of links.slice(0, [3, 5, 8][level])) jobs[j].after.push(names[i]);
      // Longest chain of jobs that still has to follow each job.
      const tail = {};
      for (const job of [...jobs].reverse()) {
        tail[job.name] = Math.max(0, ...jobs.filter((j) => j.after.includes(job.name)).map((j) => j.hours + tail[j.name]));
      }
      const work = jobs.reduce((s, j) => s + j.hours, 0);
      const bound = Math.max(Math.ceil(work / 2), ...jobs.map((j) => j.hours + tail[j.name]));
      let best = work + 1;
      const search = (done, free, left, hoursLeft) => {
        if (!left.length) {
          best = Math.min(best, Math.max(...free));
          return;
        }
        if ((free[0] + free[1] + hoursLeft) / 2 >= best) return;
        for (const job of left) {
          if (job.after.some((a) => !(a in done))) continue;
          const ready = Math.max(0, ...job.after.map((a) => done[a]));
          for (const m of free[0] === free[1] ? [0] : [0, 1]) {
            const end = Math.max(ready, free[m]) + job.hours;
            if (end + tail[job.name] >= best) continue;
            search({ ...done, [job.name]: end }, free.with(m, end), left.filter((j) => j !== job), hoursLeft - job.hours);
          }
        }
      };
      search({}, [0, 0], jobs, work);
      if (best === bound) return null;
      return {
        text:
          `A workshop has two identical machines. Each runs one job at a time, and a job can't be paused, split or ` +
          `moved once it starts.\n` +
          r.shuffle(jobs).map((j) => `- Job ${j.name} takes ${j.hours} hours${j.after.length ? ` and can only start once ${list(j.after)} ${j.after.length > 1 ? "are" : "is"} finished` : ""}.`).join("\n") +
          `\n\nWhat is the shortest time, in hours, in which all the jobs can be finished?`,
        answer: best,
      };
    });
  },

  function route(r, level) {
    return draw(() => {
      const towns = letters([6, 9, 13][level]);
      const roads = [];
      towns.forEach((from, i) =>
        towns.forEach((to, j) => {
          if (j > i ? j - i <= 4 && r.chance(0.7) : j < i && r.chance(0.08)) roads.push({ from, to, toll: r.int(2, 25), hours: r.int(1, 9) });
        }),
      );
      const last = towns.at(-1);
      /** Lowest toll for each number of hours a trip to `last` can take. */
      const cheapest = new Map();
      const seen = new Map();
      const walk = (town, toll, hours) => {
        if (hours > 60 || (seen.get(`${town}${hours}`) ?? Infinity) <= toll) return;
        seen.set(`${town}${hours}`, toll);
        if (town === last) cheapest.set(hours, toll);
        else for (const road of roads) if (road.from === town) walk(road.to, toll + road.toll, hours + road.hours);
      };
      walk("A", 0, 0);
      if (!cheapest.size) return null;
      const within = (limit) => Math.min(...[...cheapest].filter(([hours]) => hours <= limit).map(([, toll]) => toll));
      const quickest = Math.min(...cheapest.keys());
      const free = Math.min(...[...cheapest].filter(([, toll]) => toll === within(60)).map(([hours]) => hours));
      if (free - quickest < 3) return null;
      const limit = r.int(quickest + 1, free - 1);
      if (within(limit) === cheapest.get(quickest)) return null;
      return {
        text:
          `These roads are one-way. Each has a toll and a driving time:\n` +
          r.shuffle(roads).map((x) => `- ${x.from} to ${x.to}: toll ${x.toll}, ${x.hours} ${x.hours === 1 ? "hour" : "hours"}`).join("\n") +
          `\n\nWhat is the lowest total toll for a trip from A to ${last} that takes at most ${limit} hours?`,
        answer: within(limit),
      };
    });
  },

  function jugs(r, level) {
    return draw(() => {
      const [low, high] = [[4, 6], [7, 9], [11, 15]][level];
      const b = r.int([5, 7, 9][level], [15, 15, 17][level]);
      const c = r.int(3, b - 1);
      const sizes = [b + c + r.int(0, 4), b, c];
      // Fewest pours to reach each state, breadth first.
      const moves = new Map([[`${sizes[0]},0,0`, 0]]);
      const first = new Map();
      for (const [state, count] of moves) {
        const now = state.split(",").map(Number);
        for (const amount of now) if (!first.has(amount)) first.set(amount, count);
        for (const from of [0, 1, 2]) {
          for (const to of [0, 1, 2]) {
            const poured = Math.min(now[from], sizes[to] - now[to]);
            if (from === to || poured === 0) continue;
            const next = now.with(from, now[from] - poured).with(to, now[to] + poured).join(",");
            if (!moves.has(next)) moves.set(next, count + 1);
          }
        }
      }
      const targets = [...first].filter(([, count]) => count >= low && count <= high);
      if (!targets.length) return null;
      const [litres, answer] = r.pick(targets);
      return {
        text:
          `Three jugs hold ${sizes[0]}, ${sizes[1]} and ${sizes[2]} litres when full. The ${sizes[0]}-litre jug is full ` +
          `of water and the other two are empty. The jugs have no markings. In one move you pour from one jug into ` +
          `another until the first is empty or the second is full. Water is never added or thrown away.\n\n` +
          `What is the smallest number of moves after which some jug holds exactly ${litres} litres?`,
        answer,
      };
    });
  },
];

/** Find the best plan. The obvious shortcut always gives a worse one. */
export const optimization = {
  id: "optimization",
  title: "Best plan",
  about: "Find the best route, schedule or load under several limits",
  build(r, level, index) {
    const { text, answer } = KINDS[index % KINDS.length](r, level);
    return {
      prompt: `${text}\n\nFinish with one line in exactly this form:\nANSWER: number`,
      grader: { type: "number", answer },
      reference: `ANSWER: ${answer}`,
    };
  },
};
