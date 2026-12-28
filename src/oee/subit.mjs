// oee.subit64-hash: агенти з послідовностями субітів (алфавіт із 64 станів).
import { mulberry32, hashBytes, hashArrays, entropy, noveltyTracker } from './core.mjs';

const W = 256, CAP = 600, MAXLEN = 256, CELL = 8, G = W / CELL;
export const decode = (s) => [s & 3, (s >> 2) & 3, (s >> 4) & 3];

export function create(seed, p = {}) {
  // neutral: null означає відбір за хешем; число p означає контроль, де злиття приймається з імовірністю p
  const params = { delta: 0.05, mutation: 0.02, food: 6, salt: 0, neutral: null, ...p };
  const rng = mulberry32(seed);
  const salted = (seq) => hashBytes(seq, (2166136261 ^ params.salt) >>> 0);
  const sym = () => (rng() * 64) | 0;
  const food = new Uint8Array(W * W);
  let attempts = 0, merges = 0;
  let agents = [], tick = 0, changed = 0, events = 0, maxLen = 0, maxOrder = 0;
  const nov = noveltyTracker();
  function make(x, y, seq, energy, order) {
    const hash = salted(seq);
    nov.add(tick, hash);
    maxLen = Math.max(maxLen, seq.length); maxOrder = Math.max(maxOrder, order);
    return { x, y, seq, energy, order, hash, score: hash / 4294967296, dead: false };
  }
  for (let i = 0; i < 160; i++) agents.push(make(rng() * W, rng() * W, Uint8Array.from({ length: 2 + ((rng() * 3) | 0) }, sym), 60, 0));
  const drop = (n) => { for (let i = 0; i < n; i++) food[(rng() * W * W) | 0] = 1; };
  drop(1500);

  function mutate(seq) {
    const s = [...seq];
    if (rng() < params.mutation * 8) s[(rng() * s.length) | 0] = sym();
    if (rng() < params.mutation * 4 && s.length < MAXLEN) s.splice((rng() * (s.length + 1)) | 0, 0, sym());
    if (rng() < params.mutation * 3 && s.length > 1) s.splice((rng() * s.length) | 0, 1);
    return Uint8Array.from(s);
  }
  function step() {
    tick++; changed = 0; events = 0;
    drop(params.food);
    const grid = new Map(), born = [];
    for (const a of agents) {
      const angle = (2 * Math.PI * a.seq[0]) / 64, speed = 0.4 + (a.seq[1 % a.seq.length] / 64) * 1.2;
      a.x = (a.x + speed * Math.cos(angle) + (rng() - 0.5) * 0.8 + W) % W;
      a.y = (a.y + speed * Math.sin(angle) + (rng() - 0.5) * 0.8 + W) % W;
      a.energy -= 0.25 + 0.002 * a.seq.length + 0.05 * speed;
      // їжа в околі 5×5
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const j = (((a.y | 0) + dy + W) % W) * W + (((a.x | 0) + dx + W) % W);
        if (food[j]) { food[j] = 0; a.energy += 9; }
      }
      if (a.energy <= 0) { a.dead = true; changed++; continue; }
      if (a.energy > 90 && agents.length + born.length < CAP) {
        const child = make(a.x, a.y, mutate(a.seq), a.energy / 2, a.order);
        a.energy /= 2; born.push(child); changed++; events++;
      }
      const key = ((a.y / CELL) | 0) * G + ((a.x / CELL) | 0);
      (grid.get(key) || grid.set(key, []).get(key)).push(a);
    }
    for (const bucket of grid.values()) for (let i = 0; i + 1 < bucket.length; i += 2) {
      const a = bucket[i], b = bucket[i + 1];
      if (a.dead || b.dead || Math.hypot(a.x - b.x, a.y - b.y) > 4 || a.seq.length + b.seq.length > MAXLEN) continue;
      events++;
      const seq = new Uint8Array(a.seq.length + b.seq.length);
      seq.set(a.seq); seq.set(b.seq, a.seq.length);
      attempts++;
      const accept = params.neutral === null ? salted(seq) / 4294967296 > Math.max(a.score, b.score) + params.delta : rng() < params.neutral;
      if (!accept) continue;
      merges++;
      const child = make(a.x, a.y, seq, a.energy + b.energy, Math.max(a.order, b.order) + 1);
      a.dead = b.dead = true; born.push(child); changed += 2;
    }
    agents = agents.filter((a) => !a.dead).concat(born);
  }
  function render(rgba) {
    for (let i = 0; i < W * W; i++) { rgba[4 * i] = 4; rgba[4 * i + 1] = food[i] ? 70 : 6; rgba[4 * i + 2] = food[i] ? 40 : 10; rgba[4 * i + 3] = 255; }
    for (const a of agents) {
      const [x, y, z] = decode(a.seq[0]), r = Math.min(4, 1 + ((Math.log2(a.seq.length) / 2) | 0));
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const j = 4 * ((((a.y | 0) + dy + W) % W) * W + (((a.x | 0) + dx + W) % W));
        rgba[j] = 60 + 65 * x; rgba[j + 1] = 60 + 65 * y; rgba[j + 2] = 60 + 65 * z;
      }
    }
  }
  return {
    width: W, height: W, step, render, params,
    get tick() { return tick; },
    agents: () => agents,
    touch(x, y) { for (let k = 0; k < 40; k++) food[((((y | 0) + ((rng() * 17) | 0) - 8 + W) % W) * W) + (((x | 0) + ((rng() * 17) | 0) - 8 + W) % W)] = 1; },
    stats() {
      const kinds = new Map(); let longest = 0, top = 0;
      for (const a of agents) { kinds.set(a.hash, (kinds.get(a.hash) || 0) + 1); longest = Math.max(longest, a.seq.length); top = Math.max(top, a.order); }
      return {
        change: changed / Math.max(1, agents.length), novelty: nov.value(tick), complexity: longest, ecology: entropy(kinds.values()),
        interactions: events, fill: agents.length / CAP, unique: nov.total, count: agents.length, order: top, maxLen, maxOrder, attempts, merges,
      };
    },
    hash: () => hashArrays(food, Float32Array.from(agents.flatMap((a) => [a.x, a.y, a.energy, a.hash % 65536, a.order]))),
  };
}
