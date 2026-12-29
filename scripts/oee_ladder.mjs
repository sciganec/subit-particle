// Крок 3: драбина винагород (docs/OEE_LADDER_PROTOCOL.md). node scripts/oee_ladder.mjs <from> <to> <out.json>
import { writeFileSync } from 'node:fs';
import { create, SIMPLE, HARD } from '../src/oee/task.mjs';

const BUDGET = 32, ALL = SIMPLE.concat(HARD), names = new Set(HARD.map((t) => t[0]));
const WEIGHT = [1, 1, 2, 2, 2, 2, 8, 8, 8, 8]; // NOT a, ROL a, AND, OR, XOR, a+b, чотири складні
const sum = WEIGHT.reduce((a, b) => a + b, 0);
const ARMS = {
  ladder: { tasks: ALL, pools: WEIGHT.map((w) => (BUDGET * w) / sum) },
  flat: { tasks: ALL, pool: BUDGET / ALL.length },
  only: { tasks: HARD, pool: BUDGET / HARD.length },
};
function run(seed, options) {
  const e = create(seed, options), { tasks } = options;
  let held = 0, n = 0;
  for (let t = 1; t <= 20000; t++) {
    e.step();
    if (t > 16000 && t % 100 === 0) { const s = e.stats(); held += tasks.filter((x, i) => names.has(x[0]) && s.solvers[i] >= 0.05 * s.count).length; n++; }
  }
  const s = e.stats(), found = s.found.map((i) => tasks[i][0]).filter((x) => names.has(x));
  return { found: found.length, tasks: found, held: held / n, count: s.count, births: s.births };
}
const [from, to, out] = process.argv.slice(2), rows = [];
for (let seed = +from; seed <= +to; seed++) {
  rows.push({ seed, ...Object.fromEntries(Object.entries(ARMS).map(([k, o]) => [k, run(seed, o)])) });
  writeFileSync(out, JSON.stringify(rows));
}
