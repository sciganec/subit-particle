// Бібліотека підпрограм: кожна підпрограма стає новою двомісною операцією.
// node lib.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run, NOPS } from './vm.mjs';
import { TRAIN, HELD } from './tasks.mjs';
import { MU0, RHO0, POINT, INSERT, DELETE, DUP, MAX_PROG } from './mutator.mjs';
import { score } from './transfer.mjs';

export const nops = (T) => T.length >> 12;

export function addOp(T, table) {
  const out = new Uint8Array(T.length + 4096);
  out.set(T); out.set(table, T.length);
  return out;
}
// Таблиця підпрограми: r0 = a, r1 = b, результат у r3.
export function compile(T, prog) {
  const out = new Uint8Array(4096);
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) {
    const r = [a, b, 0, 0];
    for (const c of prog) r[(c >> 4) & 3] = T[((c >> 6) << 12) | (r[(c >> 2) & 3] << 6) | r[c & 3]];
    out[(a << 6) | b] = r[3];
  }
  return out;
}
// Ті самі редагування, що в μ0, але з довільною кількістю операцій.
export function mutate(rng, prog, ni, mu = MU0) {
  let p = Array.from(prog);
  for (const g of mu) {
    if (rng() * 32 >= g.w) continue;
    const i = rint(rng, p.length);
    if (g.kind === POINT) {
      const c = p[i], n = rint(rng, ni), f = rint(rng, 5);
      if (f === 0) p[i] = (n >> 6) * 64 + (c & 63);
      else if (f === 4) p[i] = n;
      else { const m = [0, 0x30, 0x0C, 0x03][f]; p[i] = (c & ~m) | (n & m); }
    } else if (g.kind === INSERT) { if (p.length < MAX_PROG) p.splice(rint(rng, p.length + 1), 0, rint(rng, ni)); }
    else if (g.kind === DELETE) { if (p.length > 1) p.splice(i, 1); }
    else if (g.kind === DUP) { const seg = p.slice(i, i + g.len); p.splice(rint(rng, p.length + 1), 0, ...seg); p = p.slice(0, MAX_PROG); }
  }
  return Uint16Array.from(p);
}
export function solve(T, target, seed, budget) {
  const rng = mulberry32(seed), out = new Uint8Array(64), ni = nops(T) * 64;
  let prog = RHO0, best = score(run(T, prog, out), target);
  for (let e = 1; e <= budget; e++) {
    const child = mutate(rng, prog, ni), s = score(run(T, child, out), target);
    if (s === 384) return { evals: e, prog: child };
    if (s >= best) { best = s; prog = child; }
  }
  return { evals: budget, prog: null };
}
export function assayLib(T, seed, trials = 40, budget = 3000) {
  let sum = 0, solved = 0, n = 0;
  HELD.forEach((task, ti) => {
    for (let k = 0; k < trials; k++) {
      const r = solve(T, task.target, seed * 100000 + ti * 1000 + k, budget);
      sum += r.evals; solved += r.prog ? 1 : 0; n++;
    }
  });
  return { T: sum / n, solved: solved / n };
}
export function learned(base, tasks, seed, budget = 20000) {
  return tasks.map((t, i) => solve(base, t.target, seed * 7919 + i, budget).prog).filter(Boolean);
}
export function randomProgs(base, lengths, seed) {
  const rng = mulberry32(seed ^ 0x5EED), ni = nops(base) * 64;
  return lengths.map((len) => {
    for (;;) {
      const p = Uint16Array.from({ length: len }, () => rint(rng, ni));
      if (new Set(compile(base, p)).size >= 4) return p;
    }
  });
}
export const build = (base, progs) => progs.reduce((T, p) => addOp(T, compile(base, p)), base);
export function oracle(base) {
  // ідеальні двомісні таблиці задач TRAIN, задані тими самими формулами
  return TRAIN.reduce((T, task) => {
    const t = new Uint8Array(4096);
    for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) t[(a << 6) | b] = task.f(a, b) & 63;
    return addOp(T, t);
  }, base);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [], base = makeOps('subit');
  for (let seed = +from; seed <= +to; seed++) {
    const progs = learned(base, TRAIN, seed);
    const conds = { none: base, oracle: oracle(base), learned: build(base, progs),
      random: build(base, randomProgs(base, progs.map((p) => p.length), seed)) };
    const row = { seed, size: progs.length, lengths: progs.map((p) => p.length) };
    for (const [name, T] of Object.entries(conds)) row[name] = assayLib(T, seed);
    rows.push(row);
    writeFileSync(out, JSON.stringify(rows));
  }
}
