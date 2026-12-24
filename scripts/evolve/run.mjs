// Серія: node scripts/evolve/run.mjs --seeds 1-20 --steps 20000 [--shift 1000] --out results.json
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { evolve, VARIANTS, DEFAULTS } from './world.mjs';
import { assay } from './transfer.mjs';
import { MU0 } from './mutator.mjs';

export function runSeed(seed, cfg, opt) {
  const runs = {};
  const M = evolve('M', seed, cfg), cache = new Map(); // однакові набори μ (напр. F) оцінюються один раз
  for (const name of opt.variants || Object.keys(VARIANTS)) {
    const r = name === 'M' ? M : evolve(name, seed, cfg, name === 'S' ? M.births : null);
    const ops = VARIANTS[name].ops;
    runs[name] = {
      extinct: r.extinct, log: r.log,
      births: r.births.reduce((a, b) => a + b, 0),
      transfer: r.snaps.map((s) => {
        const key = ops + JSON.stringify(s.mus);
        if (!cache.has(key)) cache.set(key, assay(ops, s.mus, { trials: opt.trials, budget: opt.budget, seed }));
        return { step: s.step, ...cache.get(key) };
      }),
    };
  }
  runs.mu0 = assay('subit', [MU0], { trials: opt.trials, budget: opt.budget, seed });
  return { seed, runs };
}

// Заздалегідь задані критерії (частка seed, де виконано).
export function verdict(results) {
  const last = (r, v, g) => r.runs[v]?.transfer.at(-1)[g].T;
  const first = (r, v, g) => r.runs[v]?.transfer[0][g].T;
  const share = (f) => `${results.filter(f).length}/${results.length}`;
  const all = {
    'покращення M: пізні < ранніх': share((r) => last(r, 'M', 'all') < first(r, 'M', 'all')),
    'покращення M: пізні < тіні': share((r) => last(r, 'M', 'all') < last(r, 'S', 'all')),
    'рекурсія: M < H (пізні)': share((r) => last(r, 'M', 'all') < last(r, 'H', 'all')),
    'рекурсія: розрив H−M росте': share((r) => last(r, 'H', 'all') - last(r, 'M', 'all') > first(r, 'H', 'all') - first(r, 'M', 'all')),
    'M < F (пізні)': share((r) => last(r, 'M', 'all') < last(r, 'F', 'all')),
    'M0 < F (пізні)': share((r) => last(r, 'M0', 'all') < last(r, 'F', 'all')),
    'M0: пізні < ранніх': share((r) => last(r, 'M0', 'all') < first(r, 'M0', 'all')),
    'SUBIT: M < M-plain (лише logic)': share((r) => last(r, 'M', 'logic') < last(r, 'M-plain', 'logic')),
    'SUBIT: M < M-perm (лише logic)': share((r) => last(r, 'M', 'logic') < last(r, 'M-perm', 'logic')),
  };
  // порівняння з варіантами, яких не запускали, пропускаються
  const have = new Set(Object.keys(results[0].runs));
  const need = { 'M < F (пізні)': ['F'], 'M0 < F (пізні)': ['M0', 'F'], 'M0: пізні < ранніх': ['M0'], 'SUBIT: M < M-plain (лише logic)': ['M-plain'], 'SUBIT: M < M-perm (лише logic)': ['M-perm'] };
  return Object.fromEntries(Object.entries(all).filter(([k]) => (need[k] || []).every((n) => have.has(n))).map(([k, f]) => [k, f]));
}

function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function main() {
  const a = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => s.trim().split(/\s+/)));
  const [lo, hi] = (a.seeds || '1-4').split('-').map(Number);
  const seeds = Array.from({ length: (hi || lo) - lo + 1 }, (_, i) => lo + i);
  const cfg = { ...DEFAULTS, steps: +(a.steps || DEFAULTS.steps), shift: +(a.shift || 0), stream: +(a.stream || 0) };
  const opt = { trials: +(a.trials || 40), budget: +(a.budget || 3000) };
  if (a.variants) opt.variants = a.variants.split(',');
  const results = [], queue = seeds.slice();
  const jobs = Math.min(+(a.jobs || availableParallelism()), seeds.length);
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const seed = queue.shift();
      results.push(await new Promise((ok, fail) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { seed, cfg, opt } });
        w.once('message', ok); w.once('error', fail);
      }));
      console.error(`seed ${seed} готово (${results.length}/${seeds.length})`);
    }
  }));
  results.sort((x, y) => x.seed - y.seed);
  const report = { cfg, opt, verdict: verdict(results), results };
  report.reportHash = fnv1a(JSON.stringify(report));
  writeFileSync(a.out || 'evolve-report.json', JSON.stringify(report));
  console.log(report.verdict, report.reportHash);
}

if (!isMainThread) parentPort.postMessage(runSeed(workerData.seed, workerData.cfg, workerData.opt));
else if (import.meta.url === `file://${process.argv[1]}`) await main();
