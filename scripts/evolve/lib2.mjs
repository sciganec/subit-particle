// Роадмап 2, кроки 1 (повтор) і 2. node lib2.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { makeOps } from './vm.mjs';
import { TRAIN } from './tasks.mjs';
import { probes } from './colonies.mjs';
import { learned, randomProgs, build, compile, addOp, solve, assayLib } from './lib.mjs';

// Розв'язати пробні задачі інструментами T; повернути таблиці знайдених підпрограм.
const tables = (T, targets, seed) => targets.map((t, i) => solve(T, t, seed * 104729 + i, 20000).prog)
  .filter(Boolean).map((p) => compile(T, p));

const [from, to, out] = process.argv.slice(2), rows = [], base = makeOps('subit');
for (let seed = +from; seed <= +to; seed++) {
  const progs = learned(base, TRAIN, seed), lib1 = build(base, progs);
  const targets = probes(seed, 20);
  const hier = tables(lib1, targets, seed), flat = tables(base, targets, seed);
  const k = Math.min(hier.length, flat.length);
  const conds = { none: base, random: build(base, randomProgs(base, progs.map((p) => p.length), seed)),
    learned: lib1, hier: hier.slice(0, k).reduce((T, t) => addOp(T, t), lib1), flat: flat.slice(0, k).reduce((T, t) => addOp(T, t), lib1) };
  const row = { seed, size: progs.length, solvedHier: hier.length, solvedFlat: flat.length, added: k };
  for (const [name, T] of Object.entries(conds)) row[name] = assayLib(T, seed);
  rows.push(row);
  writeFileSync(out, JSON.stringify(rows));
}
