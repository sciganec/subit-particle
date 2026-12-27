// Перебірний синтез знизу вгору з бібліотекою. node enum.mjs <seedFrom> <seedTo> <out.json> [budget]
import { mulberry32, rint, makeOps } from './vm.mjs';

const BASE = makeOps('subit');
// номери операцій у VM: 4 (~a), 8, 9 є одномісними; 5 (тотожність) не потрібна
const UNARY = new Set([4, 8, 9]);
export const baseOps = [0, 1, 2, 3, 4, 6, 7, 8, 9].map((o) => ({ unary: UNARY.has(o), t: BASE.subarray(o << 12, (o + 1) << 12) }));
export const BINARY = baseOps.filter((o) => !o.unary);
const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
// 128 фіксованих пар для швидкого порівняння поведінки; збіг перевіряється на всіх 4096
const PTS = (() => { const r = mulberry32(77), s = new Set(); while (s.size < 128) s.add(rint(r, 4096)); return [...s]; })();

export function apply(op, x, y) {
  const out = new Uint8Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = op.t[(x[i] << 6) | (y ? y[i] : 0)];
  return out;
}
export const full = (e) => (e.leaf ? (e.leaf === 'a' ? A : B) : apply(e.op, full(e.x), e.y && full(e.y)));
export const key = (v) => String.fromCharCode.apply(null, v);
const sample = (t) => Uint8Array.from(PTS, (p) => t[p]);

// Перебирає вирази за зростанням розміру; шукає всі цілі одним проходом. budget — кількість кандидатів.
export function synth(ops, targets, budget) {
  const want = new Map(); targets.forEach((t, i) => { const k = key(sample(t)); (want.get(k) || want.set(k, []).get(k)).push(i); });
  const found = targets.map(() => null), seen = new Set(), bank = [[]];
  let n = 0, left = targets.length;
  const offer = (v, expr, size) => {
    const k = key(v);
    if (seen.has(k)) return;
    seen.add(k); bank[size].push({ v, e: expr });
    for (const i of want.get(k) || []) if (!found[i] && full(expr).every((x, j) => x === targets[i][j])) { found[i] = { expr, cost: n }; left--; }
  };
  offer(sample(A), { leaf: 'a' }, 0); offer(sample(B), { leaf: 'b' }, 0);
  for (let size = 1; left && n < budget; size++) {
    bank.push([]);
    for (const op of ops) {
      if (op.unary) {
        for (const x of bank[size - 1]) { if (!left || ++n > budget) return found; offer(apply(op, x.v), { op, x: x.e }, size); }
      } else {
        for (let i = 0; i < size; i++) for (const x of bank[i]) for (const y of bank[size - 1 - i]) {
          if (!left || ++n > budget) return found;
          offer(apply(op, x.v, y.v), { op, x: x.e, y: y.e }, size);
        }
      }
    }
  }
  return found;
}

export const sizeOf = (e) => (e.leaf ? 0 : 1 + sizeOf(e.x) + (e.y ? sizeOf(e.y) : 0));
export const subexprs = (e, out = []) => { if (e.leaf) return out; out.push(e); subexprs(e.x, out); if (e.y) subexprs(e.y, out); return out; };

export function rich(t) {
  if (new Set(t).size < 16) return false;
  let da = false, db = false;
  for (let i = 0; i < 4096 && !(da && db); i++) { if (t[i] !== t[i & 63]) da = true; if (t[i] !== t[i & ~63]) db = true; }
  return da && db;
}
// Прихована родина: 3 блоки розміру 3; навчальні задачі op(h(x,y), z); тестові p(h(x,y), h'(z,w)).
export function family(seed, { nBlocks = 3, nTrain = 24, nTest = 20 } = {}) {
  const rng = mulberry32(seed ^ 0xE11), pick = (xs) => xs[rint(rng, xs.length)];
  const seen = new Set(), fresh = (t) => { const k = key(t); if (!rich(t) || seen.has(k)) return false; seen.add(k); return true; };
  const leaf = () => (rng() < 0.5 ? A : B);
  const use = (h, x, y) => Uint8Array.from(x, (v, i) => h[(v << 6) | y[i]]);
  const blocks = [];
  while (blocks.length < nBlocks) {
    const node = (x) => { const q = pick(baseOps), y = q.unary ? null : leaf(); return rng() < 0.5 || q.unary ? apply(q, x, y) : apply(q, y, x); };
    const t = node(node(node(leaf())));
    if (fresh(t)) blocks.push(t);
  }
  const make = (n, gen) => { const out = []; for (let tries = 0; out.length < n && tries < 20000; tries++) { const t = gen(); if (fresh(t)) out.push(t); } return out; };
  const train = make(nTrain, () => apply(pick(BINARY), use(pick(blocks), leaf(), leaf()), leaf()));
  const test = make(nTest, () => apply(pick(BINARY), use(pick(blocks), leaf(), leaf()), use(pick(blocks), leaf(), leaf())));
  return { blocks, train, test };
}
export const asOp = (t) => ({ unary: false, t });

export function runSeed(seed, budget) {
  const { blocks, train, test } = family(seed);
  const solved = synth(baseOps, train, budget).filter(Boolean);
  // кандидати в бібліотеку: підвирази розміру 3 зі знайдених розв'язків; частота = у скількох задачах
  const pool = new Map();
  for (const s of solved) {
    const mine = new Map();
    for (const e of subexprs(s.expr)) if (sizeOf(e) === 3) { const t = full(e); if (rich(t)) mine.set(key(t), t); }
    for (const [k, t] of mine) { const c = pool.get(k) || pool.set(k, { t, n: 0 }).get(k); c.n++; }
  }
  const rng = mulberry32(seed ^ 0xF00), all = [...pool.values()].map((c) => ({ ...c, tie: rng() }));
  const K = blocks.length;
  const freq = all.slice().sort((a, b) => b.n - a.n || a.tie - b.tie).slice(0, K);
  const rand = all.slice().sort((a, b) => a.tie - b.tie).slice(0, K);
  const hit = (lib) => lib.filter((c) => blocks.some((h) => key(h) === key(c.t))).length;
  const row = { seed, nTrain: train.length, nTest: test.length, trainSolved: solved.length, pool: all.length, hitFreq: hit(freq), hitRand: hit(rand) };
  const libs = { none: [], random: rand.map((c) => c.t), freq: freq.map((c) => c.t), oracle: blocks };
  for (const [name, lib] of Object.entries(libs))
    row[name] = synth(baseOps.concat(lib.map(asOp)), test, budget).filter(Boolean).length / test.length;
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out, budget = 2e6] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed, +budget)); writeFileSync(out, JSON.stringify(rows)); }
}
