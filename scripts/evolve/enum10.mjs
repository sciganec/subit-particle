// Чи тримається драбина, коли на кожен щабель є лише k зовнішніх задач. node enum10.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';

export const DOSES = [1, 2, 4, 24];
export function runSeed(seed, budget = 5e5, K = 3) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const flat = solve([], m1.concat(m2, t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, 24);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, 24);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
  const s2 = solve(c1, mid); // розв'язки перших k задач беруться з одного проходу
  const score = (lib) => found(lib, test).length / test.length;
  const row = { seed, nMid: mid.length, nMid2: mid2.length, nTest: test.length, oracle: score(H.concat(G, F)) };
  for (const k of DOSES) {
    const c2x = compress(s2.slice(0, k).filter(Boolean), mulberry32(seed ^ 0xF03), 2 * K, c1);
    const two = fill(c1.concat(c2x.slice(0, K)), 2 * K);
    const s3 = found(two, mid2.slice(0, k));
    const c3 = compress(s3, mulberry32(seed ^ 0xF05), K, two);
    const libs = { twoMore: fill(c1.concat(c2x), 3 * K), three: fill(two.concat(c3), 3 * K) };
    for (const [name, lib] of Object.entries(libs)) { row[name + k] = score(lib); row[name + 'Size' + k] = lib.length; }
    row['solved3_' + k] = s3.length; row['add3_' + k] = c3.length;
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
