import assert from 'node:assert/strict';
import { BITS, step, cycDist, routes, createWorld, tick, tritOf } from '../../src/trit/core.mjs';
const Q = { T: 0, B: 1, F: 2, N: 3 };
for (const [q, m, p] of [['T', 'N', 'B'], ['B', 'T', 'F'], ['F', 'B', 'N'], ['N', 'F', 'T']]) {
  assert.equal(step(Q[q], -1), Q[m]); assert.equal(step(Q[q], 0), Q[q]); assert.equal(step(Q[q], 1), Q[p]);
}
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
  assert.equal(cycDist(i, j), [...BITS[i]].filter((c, k) => c !== BITS[j][k]).length, 'код Грея');
// кратності маршрутів перебором усіх 729 пар тритів
const D = [-1, 0, 1], T = D.flatMap((a) => D.flatMap((b) => D.map((c) => [a, b, c]))), A = [0, 1, 2];
const seen = new Map();
for (const x of T) for (const y of T) { const B = A.map((q, k) => step(step(q, x[k]), y[k])).join(); seen.set(B, (seen.get(B) || 0) + 1); }
assert.equal(seen.size, 64);
for (const [B, c] of seen) assert.equal(c, routes(A, B.split(',').map(Number)));
// детермінованість і узгодженість A → M → B з історією світу
const p = { r: 2, moore: false, threshold: 1, back: 3, gate: 1, dir: [1, -1, 1] };
const a = createWorld(48, 7), b = createWorld(48, 7), hist = [];
for (let t = 0; t < 40; t++) { tick(a, p); tick(b, p); hist.push(a.s.map((x) => x.slice())); }
assert.deepEqual(a.s, b.s);
for (let i = 0; i < 48 * 48; i += 37) {
  const x = tritOf(a, i);
  assert.deepEqual(x.A, hist[37].map((v) => v[i])); assert.deepEqual(x.M, hist[38].map((v) => v[i]));
}
console.log('TRIT: усі перевірки пройдено');
