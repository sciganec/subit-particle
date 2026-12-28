// Корисні задачі серед шумних. node enum11.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32, rint } from './vm.mjs';
import { synth, apply, key, rich, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';

export const NOISE = [0, 4, 16, 64];
const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
// випадкові вирази з 5 базових операцій, без жодних прихованих блоків
export function noise(seed, n, size = 5) {
  const rng = mulberry32(seed), seen = new Set(), out = [];
  const tree = (s) => {
    if (!s) return rng() < 0.5 ? A : B;
    const op = baseOps[rint(rng, baseOps.length)];
    if (op.unary) return apply(op, tree(s - 1));
    const i = rint(rng, s);
    return apply(op, tree(i), tree(s - 1 - i));
  };
  while (out.length < n) { const t = tree(size), k = key(t); if (rich(t) && !seen.has(k)) { seen.add(k); out.push(t); } }
  return out;
}

export function runSeed(seed, budget = 5e5, K = 3, k = 4) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const flat = solve([], m1.concat(m2, t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, k);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, k);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
  const n2 = noise(seed ^ 0x401E, 64), n3 = noise(seed ^ 0x501E, 64);
  const score = (lib) => found(lib, test).length / test.length;
  const row = { seed, nTest: test.length, oracle: score(H.concat(G, F)) };
  for (const m of NOISE) {
    const s2 = solve(c1, mid.concat(n2.slice(0, m)));
    const c2x = compress(s2.filter(Boolean), mulberry32(seed ^ 0xF03), 2 * K, c1);
    const two = fill(c1.concat(c2x.slice(0, K)), 2 * K);
    const s3 = solve(two, mid2.concat(n3.slice(0, m)));
    const c3 = compress(s3.filter(Boolean), mulberry32(seed ^ 0xF05), K, two);
    const libs = { twoMore: fill(c1.concat(c2x), 3 * K), three: fill(two.concat(c3), 3 * K) };
    for (const [name, lib] of Object.entries(libs)) { row[name + m] = score(lib); row[name + 'Size' + m] = lib.length; }
    row['useful3_' + m] = s3.slice(0, mid2.length).filter(Boolean).length;
    row['noise2_' + m] = s2.slice(mid.length).filter(Boolean).length;
    row['noise3_' + m] = s3.slice(mid2.length).filter(Boolean).length;
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
