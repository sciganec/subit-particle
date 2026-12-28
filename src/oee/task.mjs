// SUBIT-64 із задачами: кожен субіт є інструкцією, енергія надходить за розв'язані задачі.
import { mulberry32, hashBytes } from './core.mjs';

const W = 256, CAP = 600, MAXLEN = 256, CELL = 8, G = W / CELL;
const rot = (x) => ((x << 1) | (x >> 5)) & 63;

// старші 3 біти: операція; молодші 3: операнд
export function execute(seq, a, b) {
  let acc = 0, s = 0;
  for (let i = 0; i < seq.length; i++) {
    const op = seq[i] >> 3, k = seq[i] & 7;
    const x = k === 0 ? a : k === 1 ? b : k === 2 ? s : k === 3 ? acc : k === 4 ? 0 : k === 5 ? 1 : k === 6 ? 63 : 21;
    if (op === 0) acc = x;
    else if (op === 1) acc &= x;
    else if (op === 2) acc |= x;
    else if (op === 3) acc ^= x;
    else if (op === 4) acc = (acc + x) & 63;
    else if (op === 5) acc = ~(acc & x) & 63;
    else if (op === 6) acc = rot(x);
    else s = acc;
  }
  return acc;
}

export const TASKS = [
  ['NOT a', (a) => ~a & 63], ['ROL a', (a) => rot(a)], ['a AND b', (a, b) => a & b], ['a OR b', (a, b) => a | b],
  ['a XOR b', (a, b) => a ^ b], ['a + b', (a, b) => (a + b) & 63], ['a AND NOT b', (a, b) => a & ~b & 63], ['a - b', (a, b) => (a - b) & 63],
];
const SAMPLES = (() => { const r = mulberry32(5), out = []; for (let i = 0; i < 48; i++) out.push([(r() * 64) | 0, (r() * 64) | 0]); return out; })();
// складні задачі, складені з простих (крок 2)
export const HARD = [
  ['NOT (a + b)', (a, b) => ~(a + b) & 63], ['a - b', (a, b) => (a - b) & 63],
  ['ROL(a + b) XOR a', (a, b) => rot((a + b) & 63) ^ a], ['(a AND b) XOR ROL a', (a, b) => (a & b) ^ rot(a)],
];
export const SIMPLE = TASKS.slice(0, 6);
const WANTED = new Map();
const want = (f) => WANTED.get(f) || WANTED.set(f, SAMPLES.map(([a, b]) => f(a, b))).get(f);
const bits = (x) => { let n = 0; for (; x; x &= x - 1) n++; return n; };

// якість 0..1 за найкращою задачею та чи розв'язано її повністю (усі 4096 пар)
export function evaluate(seq, tasks = TASKS) {
  const out = SAMPLES.map(([a, b]) => execute(seq, a, b));
  let task = -1, q = 0;
  for (let t = 0; t < tasks.length; t++) {
    const w = want(tasks[t][1]);
    let wrong = 0;
    for (let i = 0; i < out.length; i++) wrong += bits(out[i] ^ w[i]);
    const v = Math.max(0, 1 - (2 * wrong) / (6 * out.length)) ** 4;
    if (v > q) { q = v; task = t; }
  }
  let solved = q === 1;
  if (solved) for (let p = 0; p < 4096 && solved; p++) solved = execute(seq, p >> 6, p & 63) === tasks[task][1](p >> 6, p & 63);
  return { task, q, solved };
}

// neutral: null означає відбір; число p означає контроль: дохід роздається випадковим агентам,
// а злиття приймається з імовірністю p
export function create(seed, options = {}) {
  const params = { mutation: 0.02, food: 3, pool: 4, neutral: null, tasks: TASKS, ...options };
  const tasks = params.tasks;
  const rng = mulberry32(seed), sym = () => (rng() * 64) | 0;
  const food = new Uint8Array(W * W), cache = new Map(), found = new Set();
  let agents = [], tick = 0, attempts = 0, merges = 0, births = 0;
  const judge = (seq) => {
    const key = String.fromCharCode(...seq);
    let r = cache.get(key);
    if (!r) { r = evaluate(seq, tasks); cache.set(key, r); }
    return r;
  };
  // found рахує лише агентів, які справді народилися, а не відхилені кандидати на злиття
  const make = (x, y, seq, energy) => {
    const r = judge(seq);
    if (r.solved) found.add(r.task);
    return { x, y, seq, energy, ...r, dead: false };
  };
  for (let i = 0; i < 160; i++) agents.push(make(rng() * W, rng() * W, Uint8Array.from({ length: 2 + ((rng() * 3) | 0) }, sym), 60));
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
    tick++;
    drop(params.food);
    // ресурс кожної задачі ділиться між тими, хто її виконує, пропорційно якості
    const total = new Float64Array(tasks.length);
    for (const a of agents) if (a.task >= 0) total[a.task] += a.q;
    const income = agents.map((a) => (a.task >= 0 ? (params.pools ? params.pools[a.task] : params.pool) * a.q / Math.max(1, total[a.task]) : 0));
    if (params.neutral !== null) for (let i = income.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [income[i], income[j]] = [income[j], income[i]]; }
    const grid = new Map(), born = [];
    agents.forEach((a, n) => {
      const angle = (2 * Math.PI * a.seq[0]) / 64, speed = 0.4 + (a.seq[1 % a.seq.length] / 64) * 1.2;
      a.x = (a.x + speed * Math.cos(angle) + (rng() - 0.5) * 0.8 + W) % W;
      a.y = (a.y + speed * Math.sin(angle) + (rng() - 0.5) * 0.8 + W) % W;
      a.energy += income[n] - (0.25 + 0.002 * a.seq.length + 0.05 * speed);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const j = (((a.y | 0) + dy + W) % W) * W + (((a.x | 0) + dx + W) % W);
        if (food[j]) { food[j] = 0; a.energy += 9; }
      }
      if (a.energy <= 0) { a.dead = true; return; }
      if (a.energy > 90 && agents.length + born.length < CAP) { born.push(make(a.x, a.y, mutate(a.seq), a.energy / 2)); a.energy /= 2; births++; }
      const key = ((a.y / CELL) | 0) * G + ((a.x / CELL) | 0);
      (grid.get(key) || grid.set(key, []).get(key)).push(a);
    });
    for (const bucket of grid.values()) for (let i = 0; i + 1 < bucket.length; i += 2) {
      const a = bucket[i], b = bucket[i + 1];
      if (a.dead || b.dead || Math.hypot(a.x - b.x, a.y - b.y) > 4 || a.seq.length + b.seq.length > MAXLEN) continue;
      attempts++;
      const seq = new Uint8Array(a.seq.length + b.seq.length);
      seq.set(a.seq); seq.set(b.seq, a.seq.length);
      const accept = params.neutral === null ? judge(seq).q > Math.max(a.q, b.q) : rng() < params.neutral;
      if (!accept) continue;
      merges++;
      born.push(make(a.x, a.y, seq, a.energy + b.energy));
      a.dead = b.dead = true;
    }
    agents = agents.filter((a) => !a.dead).concat(born);
  }
  return {
    step, params,
    stats() {
      const solvers = new Array(tasks.length).fill(0);
      for (const a of agents) if (a.solved) solvers[a.task]++;
      const n = agents.length || 1;
      return {
        tick, count: agents.length, attempts, merges, births, found: [...found], solvers,
        held: solvers.filter((s) => s >= 0.05 * n).length, share: solvers.reduce((x, y) => x + y, 0) / n,
        length: agents.reduce((x, a) => x + a.seq.length, 0) / n,
      };
    },
    hash: () => hashBytes(Uint8Array.from(agents.flatMap((a) => [...a.seq]))),
  };
}
