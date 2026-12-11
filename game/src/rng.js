// rng.js — deterministic seeded randomness. Every run of When the Mountain Calls
// is generated from one numeric seed: the same seed always builds the same pass,
// the same quest and the same clue, so a run can be shared and replayed exactly.

/** Hash a string or number into a 32-bit unsigned integer (FNV-1a style). */
export function hashSeed(value) {
  const text = String(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Make a mulberry32 generator from a seed. Returns an object whose methods are
 * the only source of randomness the game uses: nothing calls Math.random.
 */
export function makeRng(seed) {
  let state = hashSeed(seed) || 1;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** Integer in [min, max], both ends included. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    /** One element of a non-empty array. */
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    /** A shuffled copy of the list (Fisher-Yates). */
    shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
  };
}

/** A generator specialised for one region of one run, so regions are stable. */
export function regionRng(seed, regionIndex) {
  return makeRng(`${seed}:region:${regionIndex}`);
}
