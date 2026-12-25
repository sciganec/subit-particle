// Тест перенесення: як швидко мутатор знаходить ВІДКЛАДЕНУ задачу з однакового ρ0.
// (1+1)-пошук: нащадок замінює батька, якщо частка правильних бітів не гірша. μ під час тесту заморожений.
import { mulberry32, rint, makeOps, run } from './vm.mjs';
import { HELD } from './tasks.mjs';
import { RHO0, mutateProg } from './mutator.mjs';

const POP = new Uint8Array(64).map((_, i) => { let n = 0; for (let x = i; x; x >>= 1) n += x & 1; return n; });
export function score(out, target) {
  let wrong = 0;
  for (let k = 0; k < 64; k++) wrong += POP[out[k] ^ target[k]];
  return 384 - wrong;
}

export function search(T, mu, target, seed, budget, start = RHO0) {
  const rng = mulberry32(seed), out = new Uint8Array(64);
  let prog = start, best = score(run(T, prog, out), target);
  for (let e = 1; e <= budget; e++) {
    const child = mutateProg(rng, mu, prog);
    const s = score(run(T, child, out), target);
    if (s === 384) return e;
    if (s >= best) { best = s; prog = child; }
  }
  return budget; // цензуроване спостереження
}

// Середня кількість оцінювань (обмежена budget) і частка розв'язаних, по групах задач.
export function assay(ops, mus, { trials = 40, budget = 3000, seed = 1 } = {}) {
  const T = makeOps(ops), res = {};
  HELD.forEach((task, ti) => {
    const pick = mulberry32(seed * 1000 + ti);
    for (let k = 0; k < trials; k++) {
      // спільні випадкові числа: той самий seed пошуку для всіх порівнюваних наборів μ
      const mu = mus[rint(pick, mus.length)];
      const e = search(T, mu, task.target, seed * 100000 + ti * 1000 + k, budget);
      for (const g of [task.group, 'all']) {
        const r = (res[g] ||= { sum: 0, solved: 0, n: 0 });
        r.sum += e; r.solved += e < budget ? 1 : 0; r.n++;
      }
    }
  });
  return Object.fromEntries(Object.entries(res).map(([g, r]) => [g, { T: +(r.sum / r.n).toFixed(1), solved: +(r.solved / r.n).toFixed(3) }]));
}
