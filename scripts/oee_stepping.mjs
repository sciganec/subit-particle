// Крок 2: чи допомагає винагорода за прості задачі опанувати складні (docs/OEE_STEPPING_PROTOCOL.md).
import { writeFileSync } from 'node:fs';
import { create, SIMPLE, HARD } from '../src/oee/task.mjs';

const BUDGET = 32; // сумарний ресурс задач за тік однаковий в обох гілках
function run(seed, tasks) {
  const e = create(seed, { tasks, pool: BUDGET / tasks.length }), names = new Set(HARD.map((t) => t[0]));
  let held = 0, n = 0;
  for (let t = 1; t <= 20000; t++) {
    e.step();
    if (t > 16000 && t % 100 === 0) { const s = e.stats(), all = s.solvers; held += tasks.filter((x, i) => names.has(x[0]) && all[i] >= 0.05 * s.count).length; n++; }
  }
  const s = e.stats(), found = s.found.map((i) => tasks[i][0]).filter((x) => names.has(x));
  return { found: found.length, tasks: found, held: held / n, count: s.count, births: s.births, length: s.length };
}
const rows = [];
for (let seed = 201; seed <= 260; seed++) rows.push({ seed, full: run(seed, SIMPLE.concat(HARD)), only: run(seed, HARD) });
writeFileSync('scripts/oee_stepping_results.json', JSON.stringify(rows));
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r *= (n - k + i) / i; return r; };
const sign = (w, l) => { let p = 0; for (let i = 0; i <= Math.min(w, l); i++) p += choose(w + l, i); return Math.min(1, 2 * p / 2 ** (w + l)); };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
for (const k of ['found', 'held', 'count', 'births', 'length']) {
  const w = rows.filter((r) => r.full[k] > r.only[k]).length, l = rows.filter((r) => r.full[k] < r.only[k]).length;
  console.log(k, mean(rows.map((r) => r.full[k])).toFixed(2), mean(rows.map((r) => r.only[k])).toFixed(2), `${w}/${rows.length - w - l}/${l}`, sign(w, l).toExponential(1));
}
for (const [name] of HARD) console.log(name, rows.filter((r) => r.full.tasks.includes(name)).length, rows.filter((r) => r.only.tasks.includes(name)).length);
