import { readFileSync } from 'node:fs';
const R = new URL('../', import.meta.url).href;
const { create, SIMPLE, HARD } = await import(R+'src/oee/task.mjs');
const prev = JSON.parse(readFileSync(new URL('oee_stepping_results.json', import.meta.url)));
const names = new Set(HARD.map((t) => t[0])), tasks = SIMPLE.concat(HARD);
const rows = prev.map((p) => {
  const e = create(p.seed, { tasks, pools: tasks.map((t) => (names.has(t[0]) ? 8 : 3.2)) });
  let held = 0, n = 0;
  for (let t = 1; t <= 20000; t++) { e.step(); if (t > 16000 && t % 100 === 0) { const s = e.stats(); held += tasks.filter((x, i) => names.has(x[0]) && s.solvers[i] >= 0.05 * s.count).length; n++; } }
  const f = e.stats().found.map((i) => tasks[i][0]).filter((x) => names.has(x));
  return { post: { found: f.length, held: held / n, tasks: f }, only: p.only };
});
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r *= (n - k + i) / i; return r; };
const sign = (w, l) => { let p = 0; for (let i = 0; i <= Math.min(w, l); i++) p += choose(w + l, i); return Math.min(1, 2 * p / 2 ** (w + l)); };
for (const k of ['found', 'held']) {
  const w = rows.filter((r) => r.post[k] > r.only[k]).length, l = rows.filter((r) => r.post[k] < r.only[k]).length;
  console.log(k, (rows.reduce((a, r) => a + r.post[k], 0) / 60).toFixed(2), (rows.reduce((a, r) => a + r.only[k], 0) / 60).toFixed(2), `${w}/${60 - w - l}/${l}`, sign(w, l).toExponential(1));
}
for (const [name] of HARD) console.log(name, rows.filter((r) => r.post.tasks.includes(name)).length);
