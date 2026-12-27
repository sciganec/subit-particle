// Композиція проти нових даних. node enum4.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32 } from './vm.mjs';
import { synth, baseOps, asOp } from './enum.mjs';
import { family2 } from './enum2.mjs';
import { compress } from './enum3.mjs';

export function runSeed(seed, budget = 5e5, K = 3) {
  const { train, mid, test } = family2(seed);
  const solve = (lib, targets, b = budget) => synth(baseOps.concat(lib.map(asOp)), targets, b).filter(Boolean);
  const c6 = compress(solve([], train), mulberry32(seed ^ 0xF02), 2 * K), c1 = c6.slice(0, K);
  const row = { seed }, libs = {};
  for (const [name, lib, b] of [['compTwo', c1, budget], ['flatTwo', [], budget], ['flat4', [], 4 * budget]]) {
    const s = solve(lib, mid, b), add = compress(s, mulberry32(seed ^ 0xF03), K, c1);
    row[name + 'Mid'] = s.length; row[name + 'Add'] = add.length;
    libs[name] = c1.concat(add, c6.slice(K, K + (K - add.length)));
  }
  for (const [name, lib] of Object.entries(libs)) { row[name] = solve(lib, test).length / test.length; row[name + 'Size'] = lib.length; }
  return row;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
