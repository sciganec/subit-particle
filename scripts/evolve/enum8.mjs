// Система сама породжує проміжні цілі з власних блоків. node enum8.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32, rint } from './vm.mjs';
import { synth, apply, key, rich, baseOps, BINARY, asOp } from './enum.mjs';
import { family2 } from './enum2.mjs';
import { compress } from './enum3.mjs';

const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
// n випадкових композицій p(b(·,·), b'(·,·)) з власних блоків
export function invent(lib, n, rng) {
  const pick = (xs) => xs[rint(rng, xs.length)], leaf = () => (rng() < 0.5 ? A : B);
  const use = (h) => { const x = leaf(), y = leaf(); return Uint8Array.from(x, (v, i) => h[(v << 6) | y[i]]); };
  const out = [], seen = new Set(lib.map(key));
  for (let t = 0; lib.length && out.length < n && t < 20000; t++) { const v = apply(pick(BINARY), use(pick(lib)), use(pick(lib))), k = key(v); if (rich(v) && !seen.has(k)) { seen.add(k); out.push(v); } }
  return out;
}

export function runSeed(seed, budget = 5e5, K = 3, on) {
  const { H, G, train, mid: m1, test: t0 } = family2(seed, { nMid: 400, nTest: 60 });
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const flat = solve([], m1.concat(t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, 24);
  const test = t0.filter((_, i) => !flat[m1.length + i]).slice(0, 20);
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const inv = invent(c1, 2 * K, mulberry32(seed ^ 0xF30));
  const ext = compress(found(c1, mid), mulberry32(seed ^ 0xF03), 2 * K, c1);
  const libs = {
    more: c9, self: c1.concat(inv),
    external: c1.concat(ext, c9.slice(K).filter((t) => !ext.some((e) => key(e) === key(t)))).slice(0, 3 * K),
    oracle: H.concat(G),
  };
  on?.({ type: 'libs', nTest: test.length, more: c9, self: libs.self, external: libs.external });
  const got = (lib, set) => set.filter((h) => lib.some((t) => key(h) === key(t))).length;
  const row = { seed, nTest: test.length, gSelf: got(inv, G), gExt: got(ext, G) };
  for (const [name, lib] of Object.entries(libs)) { const ok = solve(lib, test).map(Boolean); row[name] = ok.filter(Boolean).length / test.length; row[name + 'Size'] = lib.length; on?.({ type: 'test', name, ok }); }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
