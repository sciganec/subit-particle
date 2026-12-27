// Задачі, недосяжні без блоків. node enum5.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { family2, extract } from './enum2.mjs';
import { compress } from './enum3.mjs';

export function runSeed(seed, budget = 5e5, K = 3) {
  const { H, G, train, mid: midAll, test: testAll } = family2(seed, { nMid: 400, nTest: 60 });
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  // відсів: задачі, які базові операції розв'язують за той самий бюджет, вилучаються
  const flat = solve([], midAll.concat(testAll));
  const mid = midAll.filter((_, i) => !flat[i]).slice(0, 24);
  const test = testAll.filter((_, i) => !flat[midAll.length + i]).slice(0, 20);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const c6 = compress(found([], train), mulberry32(seed ^ 0xF02), 2 * K), c1 = c6.slice(0, K);
  const s2 = found(c1, mid);
  const top = compress(s2, mulberry32(seed ^ 0xF03), K, c1);
  const have = new Set(c1.map(key));
  const rnd = extract(s2, mulberry32(seed ^ 0xF04), c1).rand.filter((t) => !have.has(key(t))).slice(0, top.length);
  const pad = (add) => c1.concat(add, c6.slice(K, K + (K - add.length)));
  const libs = { none: [], compMore1: c6, randTwo: pad(rnd), compTwo: pad(top), oracle: H.concat(G) };
  const row = { seed, nMid: mid.length, nTest: test.length, midSolved: s2.length, add: top.length };
  for (const [name, lib] of Object.entries(libs)) { row[name] = found(lib, test).length / test.length; row[name + 'Size'] = lib.length; }
  return row;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
