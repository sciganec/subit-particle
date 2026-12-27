// Система сама добирає задачі з невпорядкованого пулу. node enum7.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';

// on(подія) — необов'язковий спостерігач для візуалізації; на обчислення не впливає
export function runSeed(seed, budget = 5e5, K = 3, R = 3, on) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets, b = budget) => synth(baseOps.concat(lib.map(asOp)), targets, b);
  const flat = solve([], m1.concat(m2, t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, 24);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, 24);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const pool = train.concat(mid, mid2); // рівні системі не повідомляються
  const level = pool.map((_, i) => (i < train.length ? 1 : i < train.length + mid.length ? 2 : 3));
  const fill = (lib, extra, n) => { const have = new Set(lib.map(key)); return lib.concat(extra.filter((t) => !have.has(key(t)))).slice(0, n); };

  on?.({ type: 'pool', level, nTest: test.length });
  // цикл: спробувати нерозв'язане, стиснути нові розв'язки в K блоків, повторити
  let lib = [], open = pool.map((_, i) => i), first = [];
  const byRound = [];
  for (let r = 0; r < R; r++) {
    const found = solve(lib, open.map((i) => pool[i]));
    const sols = found.filter(Boolean), won = open.filter((_, j) => found[j]);
    byRound.push([1, 2, 3].map((l) => won.filter((i) => level[i] === l).length));
    open = open.filter((_, j) => !found[j]);
    const c = compress(sols, mulberry32(seed ^ (0xF10 + r)), r ? K : R * K, lib);
    if (!r) first = c;
    lib = lib.concat(c.slice(0, K));
    on?.({ type: 'round', r, won, blocks: c.slice(0, K) });
  }
  lib = fill(lib, first, R * K);
  // контроль: один прохід тим самим сумарним бюджетом
  const once = solve([], pool, R * budget).filter(Boolean);
  const oneShot = compress(once, mulberry32(seed ^ 0xF20), R * K);

  on?.({ type: 'once', solved: once.length, blocks: oneShot });
  const libs = { oneShot, loop: lib, oracle: H.concat(G, F) };
  const row = { seed, nPool: pool.length, nTest: test.length, byRound, onceSolved: once.length };
  for (const [name, l] of Object.entries(libs)) { const ok = solve(l, test).map(Boolean); row[name] = ok.filter(Boolean).length / test.length; row[name + 'Size'] = l.length; on?.({ type: 'test', name, ok }); }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
