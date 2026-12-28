// Відбір блоків за пізнішим успіхом. node enum14.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32 } from './vm.mjs';
import { synth, key, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';
import { decoys } from './enum13.mjs';

export const NOISE = [0, 4, 16];
// у скількох розв'язках трапляється кожен кандидат
export function uses(solutions, blocks) {
  const n = new Map(blocks.map((t) => [t, 0]));
  for (const s of solutions) {
    const mine = new Set(), walk = (e) => { if (e.leaf) return; if (n.has(e.op.t)) mine.add(e.op.t); walk(e.x); if (e.y) walk(e.y); };
    walk(s.expr);
    for (const t of mine) n.set(t, n.get(t) + 1);
  }
  return blocks.map((t) => n.get(t));
}

export function runSeed(seed, budget = 5e5, K = 3, k = 4) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const { d2, d3 } = decoys(seed, H, G, F, train.concat(m1, m2, t0));
  const flat = solve([], m1.concat(m2, t0, d2, d3)), o2 = m1.length + m2.length + t0.length;
  const mid = m1.filter((_, i) => !flat[i]).slice(0, k);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, k);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const n2 = d2.filter((_, i) => !flat[o2 + i]).slice(0, 16), n3 = d3.filter((_, i) => !flat[o2 + d2.length + i]).slice(0, 16);
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
  const score = (lib) => found(lib, test).length / test.length;
  const inG = new Set(G.map(key)), hits = (lib) => lib.filter((t) => inG.has(key(t))).length;
  const row = { seed, nTest: test.length, nNoise2: n2.length, nNoise3: n3.length, oracle: score(H.concat(G, F)) };
  for (const m of NOISE) {
    const cand = compress(found(c1, mid.concat(n2.slice(0, m))), mulberry32(seed ^ 0xF03), 3 * K, c1);
    const targets = mid2.concat(n3.slice(0, m));
    const two = fill(c1.concat(cand.slice(0, K)), 2 * K);
    const three = fill(two.concat(compress(found(two, targets), mulberry32(seed ^ 0xF05), K, two)), 3 * K);
    const s3 = found(c1.concat(cand), targets), n = uses(s3, cand);
    // стабільне сортування: за однакової кількості використань лишається порядок стиснення
    const kept = cand.map((t, i) => [t, n[i]]).sort((a, b) => b[1] - a[1]).slice(0, K).map((p) => p[0]);
    const twoL = fill(c1.concat(kept), 2 * K);
    const threeL = fill(twoL.concat(compress(s3, mulberry32(seed ^ 0xF05), K, twoL)), 3 * K);
    const libs = { twoMore: fill(c1.concat(cand.slice(0, 2 * K)), 3 * K), three, threeL };
    for (const [name, lib] of Object.entries(libs)) { row[name + m] = score(lib); row[name + 'Size' + m] = lib.length; }
    row['cand' + m] = cand.length; row['candG' + m] = hits(cand);
    row['keptG' + m] = hits(kept); row['firstG' + m] = hits(cand.slice(0, K));
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
