// Кілька розв'язків на задачу. node enum15.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32, rint } from './vm.mjs';
import { synth, apply, full, key, rich, sizeOf, subexprs, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';
import { decoys } from './enum13.mjs';

export const NOISE = [0, 16];
const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
const PTS = (() => { const r = mulberry32(77), s = new Set(); while (s.size < 128) s.add(rint(r, 4096)); return [...s]; })();
const sample = (t) => Uint8Array.from(PTS, (p) => t[p]);

// як synth, але для кожної цілі збирає до R різних виразів
export function synthMany(ops, targets, budget, R) {
  const want = new Map(); targets.forEach((t, i) => { const k = key(sample(t)); (want.get(k) || want.set(k, []).get(k)).push(i); });
  const sols = targets.map(() => []), seen = new Set(), bank = [[]];
  let n = 0, open = targets.length;
  const offer = (v, expr, size) => {
    const k = key(v);
    for (const i of want.get(k) || []) if (sols[i].length < R && full(expr).every((x, j) => x === targets[i][j])) { sols[i].push({ expr }); if (sols[i].length === R) open--; }
    if (seen.has(k)) return;
    seen.add(k); bank[size].push({ v, e: expr });
  };
  offer(sample(A), { leaf: 'a' }, 0); offer(sample(B), { leaf: 'b' }, 0);
  for (let size = 1; open && n < budget; size++) {
    bank.push([]);
    for (const op of ops) {
      if (op.unary) {
        for (const x of bank[size - 1]) { if (!open || ++n > budget) return sols; offer(apply(op, x.v), { op, x: x.e }, size); }
      } else {
        for (let i = 0; i < size; i++) for (const x of bank[i]) for (const y of bank[size - 1 - i]) {
          if (!open || ++n > budget) return sols;
          offer(apply(op, x.v, y.v), { op, x: x.e, y: y.e }, size);
        }
      }
    }
  }
  return sols;
}

// compress із enum3, де в задачі може бути кілька розв'язків
export function compressMany(tasks, rng, K, skip = []) {
  const have = new Set(skip.map(key)), cand = new Map();
  tasks.filter((s) => s.length).forEach((sols, i) => sols.forEach((s, j) => {
    for (const e of subexprs(s.expr)) {
      const size = sizeOf(e);
      if (e === s.expr || size < 2 || size > 5) continue;
      const t = full(e), k = key(t);
      if (!rich(t) || have.has(k)) continue;
      const c = cand.get(k) || cand.set(k, { t, size, occ: [], tie: rng() }).get(k);
      c.size = Math.min(c.size, size); c.occ.push({ i, j, e });
    }
  }));
  const covered = new Map(), chosen = new Map(), out = [], left = new Set(cand.values());
  const free = (o) => (!chosen.has(o.i) || chosen.get(o.i) === o.j) && subexprs(o.e).every((x) => !covered.get(o.i)?.has(x));
  while (out.length < K && left.size) {
    let best = null, bestU = -1, bestN = 0;
    for (const c of left) {
      const n = new Set(c.occ.filter(free).map((o) => o.i)).size;
      const u = (n >= 2 ? 1000 : 0) + n * (c.size - 1) + c.tie / 2;
      if (u > bestU) { best = c; bestU = u; bestN = n; }
    }
    left.delete(best); out.push(best.t);
    if (bestN) for (const o of best.occ) if (free(o)) {
      chosen.set(o.i, o.j);
      const set = covered.get(o.i) || covered.set(o.i, new Set()).get(o.i);
      for (const node of subexprs(o.e)) set.add(node);
    }
  }
  return out;
}

export function runSeed(seed, budget = 5e5, K = 3, k = 4, R = 8) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const { d2, d3 } = decoys(seed, H, G, F, train.concat(m1, m2, t0));
  const flat = solve([], m1.concat(m2, t0, d2, d3)), o2 = m1.length + m2.length + t0.length;
  const mid = m1.filter((_, i) => !flat[i]).slice(0, k);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, k);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const n2 = d2.filter((_, i) => !flat[o2 + i]).slice(0, 16), n3 = d3.filter((_, i) => !flat[o2 + d2.length + i]).slice(0, 16);
  const score = (lib) => solve(lib, test).filter(Boolean).length / test.length;
  const inH = new Set(H.map(key)), inG = new Set(G.map(key)), count = (lib, set) => lib.filter((t) => set.has(key(t))).length;
  const row = { seed, nTest: test.length, nNoise2: n2.length, nNoise3: n3.length, oracle: score(H.concat(G, F)) };
  for (const [tag, r] of [['s', 1], ['r', R]]) {
    const many = (lib, targets) => synthMany(baseOps.concat(lib.map(asOp)), targets, budget, r);
    const c9 = compressMany(many([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
    const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
    row['H1' + tag] = count(c1, inH); row['H9' + tag] = count(c9, inH);
    for (const m of NOISE) {
      const cand = compressMany(many(c1, mid.concat(n2.slice(0, m))), mulberry32(seed ^ 0xF03), 3 * K, c1);
      const two = fill(c1.concat(cand.slice(0, K)), 2 * K);
      const c3 = compressMany(many(two, mid2.concat(n3.slice(0, m))), mulberry32(seed ^ 0xF05), K, two);
      const libs = { twoMore: fill(c1.concat(cand.slice(0, 2 * K)), 3 * K), three: fill(two.concat(c3), 3 * K) };
      for (const [name, lib] of Object.entries(libs)) { row[name + tag + m] = score(lib); row[name + tag + 'Size' + m] = lib.length; }
      row['candG' + tag + m] = count(cand, inG); row['firstG' + tag + m] = count(cand.slice(0, K), inG);
    }
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
