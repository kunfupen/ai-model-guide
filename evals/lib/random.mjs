/** 32-bit FNV-1a, to turn a seed and a name into a starting number. */
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A repeatable random source (mulberry32). Each task gets its own, named after the
 * task, so editing one task never changes the others.
 */
export function createRandom(seed, name) {
  let a = hash(`${seed}/${name}`);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  const shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return {
    int,
    pick,
    shuffle,
    sample: (list, n) => shuffle(list).slice(0, n),
    chance: (p) => next() < p,
  };
}

// Invented names, so nothing here can be recalled from training data.
export const DEPOTS = ["Kessreth", "Volarn", "Trennik", "Pelidor", "Xanquay", "Ormbeck", "Dravine", "Sothwell"];
export const PEOPLE = ["Ravik", "Solenne", "Tarquist", "Imbra", "Cordwen", "Nyalla", "Beskar", "Ophira", "Lindqar", "Wystan"];
export const GOODS = ["vantrel", "morrix", "quillet", "brimsel", "dactyl", "yorrin"];
