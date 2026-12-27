// Частковий успіх: ціль = (номер біта, значення цього біта на всіх 4096 входах). node bits.mjs <from> <to> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint } from './vm.mjs';
import { apply, full, baseOps, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { pool } from './natural.mjs';

const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
const PTS = (() => { const r = mulberry32(77), s = new Set(); while (s.size < 128) s.add(rint(r, 4096)); return [...s]; })();
const str = (a) => String.fromCharCode.apply(null, a);
const sample = (t) => Uint8Array.from(PTS, (p) => t[p]);

// Унікальні несталі бітові цілі, згруповані за функцією-джерелом
export function bitTargets(fns) {
  const seen = new Set(), out = [];
  fns.forEach((f, fi) => {
    for (let k = 0; k < 6; k++) {
      const v = Uint8Array.from(f.v, (x) => (x >> k) & 1), id = k + str(v);
      if (seen.has(id) || v.every((x) => x === v[0])) continue;
      seen.add(id); out.push({ fi, k, v, id });
    }
  });
  return out;
}

export function synthBits(ops, targets, budget) {
  const want = Array.from({ length: 6 }, () => new Map());
  targets.forEach((t, i) => { const s = str(Uint8Array.from(PTS, (p) => t.v[p])); (want[t.k].get(s) || want[t.k].set(s, []).get(s)).push(i); });
  const found = targets.map(() => null), seen = new Set(), bank = [[]];
  let n = 0, left = targets.length;
  const offer = (v, expr, size) => {
    const key = str(v);
    if (seen.has(key)) return;
    seen.add(key); bank[size].push({ v, e: expr });
    const at = v;
    let whole = null;
    for (let k = 0; k < 6; k++) {
      const hit = want[k].get(str(at.map((x) => (x >> k) & 1)));
      if (!hit) continue;
      for (const i of hit) {
        if (found[i]) continue;
        whole ||= full(expr);
        if (whole.every((x, j) => ((x >> k) & 1) === targets[i].v[j])) { found[i] = { expr }; left--; }
      }
    }
  };
  offer(sample(A), { leaf: 'a' }, 0); offer(sample(B), { leaf: 'b' }, 0);
  for (let size = 1; left && n < budget; size++) {
    bank.push([]);
    for (const op of ops) {
      if (op.unary) {
        for (const x of bank[size - 1]) { if (!left || ++n > budget) return found; offer(apply(op, x.v), { op, x: x.e }, size); }
      } else {
        for (let i = 0; i < size; i++) for (const x of bank[i]) for (const y of bank[size - 1 - i]) {
          if (!left || ++n > budget) return found;
          offer(apply(op, x.v, y.v), { op, x: x.e, y: y.e }, size);
        }
      }
    }
  }
  return found;
}

// Набір функцій ділиться навпіл: на першій половині накопичують бібліотеку, на другій перевіряють.
export function run(split, budget = 5e5, K = 3, R = 3) {
  const fns = pool(), rng = mulberry32(split ^ 0x5B17);
  const order = fns.map((f) => ({ f, r: rng() })).sort((x, y) => x.r - y.r).map((x) => x.f), half = order.length >> 1;
  const train = bitTargets(order.slice(0, half)), trainIds = new Set(train.map((t) => t.id));
  const test = bitTargets(order.slice(half)).filter((t) => !trainIds.has(t.id));
  const solve = (lib, ts, b = budget) => synthBits(baseOps.concat(lib.map(asOp)), ts, b);

  let lib = [], open = train;
  const rounds = [];
  for (let r = 0; r <= R; r++) {
    const found = solve(lib, open);
    rounds.push(found.filter(Boolean).length);
    open = open.filter((_, j) => !found[j]);
    if (r < R) lib = lib.concat(compress(found.filter(Boolean), mulberry32(split ^ (0xF10 + r)), K, lib));
  }
  const once = solve([], train, (R + 1) * budget).filter(Boolean);
  const onceLib = compress(once, mulberry32(split ^ 0xF20), R * K);
  const count = (l) => solve(l, test).filter(Boolean).length;
  return {
    split, nTrain: train.length, nTest: test.length, rounds, trainLoop: rounds.reduce((a, b) => a + b, 0), trainOnce: once.length,
    loopSize: lib.length, onceSize: onceLib.length, none: count([]), loop: count(lib), once: count(onceLib),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let s = +from; s <= +to; s++) { rows.push(run(s)); writeFileSync(out, JSON.stringify(rows)); }
}
