// Крок 1: чи розв'язують агенти задачі завдяки відбору (docs/OEE_TASK_PROTOCOL.md). node scripts/oee_task.mjs
import { writeFileSync } from 'node:fs';
import { create } from '../src/oee/task.mjs';

function run(seed, neutral) {
  const e = create(seed, { neutral });
  let held = 0, share = 0, n = 0;
  for (let t = 1; t <= 5000; t++) {
    e.step();
    if (t > 4000 && t % 50 === 0) { const s = e.stats(); held += s.held; share += s.share; n++; }
  }
  const s = e.stats();
  return { found: s.found.length, tasks: s.found, held: held / n, share: share / n, count: s.count, births: s.births, merges: s.merges, attempts: s.attempts, length: s.length };
}
const rows = [];
for (let seed = 101; seed <= 160; seed++) {
  const sel = run(seed, null);
  rows.push({ seed, sel, neu: run(seed, sel.merges / Math.max(1, sel.attempts)) });
}
writeFileSync('scripts/oee_task_results.json', JSON.stringify(rows));
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r *= (n - k + i) / i; return r; };
const sign = (w, l) => { let p = 0; for (let i = 0; i <= Math.min(w, l); i++) p += choose(w + l, i); return Math.min(1, 2 * p / 2 ** (w + l)); };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
for (const k of ['held', 'found', 'share', 'count', 'births', 'merges', 'length']) {
  const w = rows.filter((r) => r.sel[k] > r.neu[k]).length, l = rows.filter((r) => r.sel[k] < r.neu[k]).length;
  console.log(k, mean(rows.map((r) => r.sel[k])).toFixed(2), mean(rows.map((r) => r.neu[k])).toFixed(2), `${w}/${rows.length - w - l}/${l}`, sign(w, l).toExponential(1));
}
for (let t = 0; t < 8; t++) console.log('task', t, rows.filter((r) => r.sel.tasks.includes(t)).length, rows.filter((r) => r.neu.tasks.includes(t)).length);
