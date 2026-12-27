// Задачі, не породжені генератором ієрархії: звичайні арифметичні й бітові функції. node natural.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';

const table = (f) => Uint8Array.from({ length: 4096 }, (_, i) => f(i >> 6, i & 63) & 63);
const rotl = (x, k) => ((x << k) | (x >> (6 - k))) & 63;
export const T = {
  id: (x) => x, not: (x) => ~x & 63, neg: (x) => -x & 63, inc: (x) => (x + 1) & 63, shl: (x) => (x << 1) & 63, shr: (x) => x >> 1,
  rot1: (x) => rotl(x, 1), rot3: (x) => rotl(x, 3), gray: (x) => x ^ (x >> 1), rev: (x) => [0, 1, 2, 3, 4, 5].reduce((r, i) => r | (((x >> i) & 1) << (5 - i)), 0),
};
export const P = {
  and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b,
  max: Math.max, min: Math.min, avg: (a, b) => (a + b) >> 1, diff: (a, b) => Math.abs(a - b), gt: (a, b) => (a > b ? 63 : 0), andn: (a, b) => a & ~b,
};
// три форми: T(a) p b;  T(a p b);  T(a) p T(b)
export function pool() {
  const seen = new Set(), out = [];
  for (const [pn, p] of Object.entries(P)) for (const [tn, t] of Object.entries(T))
    for (const [form, f] of [['Ta.b', (a, b) => p(t(a), b)], ['T(a.b)', (a, b) => t(p(a, b) & 63)], ['Ta.Tb', (a, b) => p(t(a), t(b))]]) {
      const v = table(f), k = key(v);
      if (!seen.has(k)) { seen.add(k); out.push({ name: `${form} ${pn} ${tn}`, v }); }
    }
  return out;
}

export function run(tie, budget = 5e5, K = 3, R = 3) {
  const P0 = pool(), solve = (lib, ts, b = budget) => synth(baseOps.concat(lib.map(asOp)), ts, b);
  let lib = [], open = P0.map((_, i) => i);
  const rounds = [], names = [];
  for (let r = 0; r <= R; r++) {
    const found = solve(lib, open.map((i) => P0[i].v));
    names.push(open.filter((_, j) => found[j]).map((i) => P0[i].name));
    rounds.push(found.filter(Boolean).length);
    open = open.filter((_, j) => !found[j]);
    if (r < R) lib = lib.concat(compress(found.filter(Boolean), mulberry32(tie ^ (0xF10 + r)), K, lib));
  }
  // контроль: один прохід тим самим сумарним бюджетом
  const once = solve([], P0.map((x) => x.v), (R + 1) * budget).filter(Boolean).length;
  return { tie, nPool: P0.length, rounds, loop: rounds.reduce((a, b) => a + b, 0), once, libSize: lib.length, names };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = [];
  for (let tie = 1; tie <= 5; tie++) { rows.push(run(tie)); writeFileSync(process.argv[2], JSON.stringify(rows)); }
}
