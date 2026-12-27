// Скільки зовнішніх задач другого рівня потрібно для нового щабля. node enum9.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { family2 } from './enum2.mjs';
import { compress } from './enum3.mjs';

export const DOSES = [0, 1, 2, 4, 8, 24];
export function runSeed(seed, budget = 5e5, K = 3) {
  const { train, mid: m1, test: t0 } = family2(seed, { nMid: 400, nTest: 60 });
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const flat = solve([], m1.concat(t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, 24);
  const test = t0.filter((_, i) => !flat[m1.length + i]).slice(0, 20);
  const c9 = compress(solve([], train).filter(Boolean), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  // перебір не залежить від набору цілей, тому розв'язки для перших k задач беруться з одного проходу
  const found = solve(c1, mid);
  const row = { seed, nMid: mid.length, nTest: test.length };
  for (const k of DOSES) {
    const add = compress(found.slice(0, k).filter(Boolean), mulberry32(seed ^ 0xF03), K, c1);
    const have = new Set(c1.concat(add).map(key));
    const lib = c1.concat(add, c9.filter((t) => !have.has(key(t)))).slice(0, 2 * K);
    row['k' + k] = solve(lib, test).filter(Boolean).length / test.length;
    row['size' + k] = lib.length; row['add' + k] = add.length;
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
