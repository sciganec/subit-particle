// Крок 7: груповий відбір мутаторів. node group.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run } from './vm.mjs';
import { MU0, RHO0, founders, mutateProg, mutateMu } from './mutator.mjs';
import { score, assay } from './transfer.mjs';
import { probes } from './colonies.mjs';
import { edits, scaleMu } from './rates.mjs';

export function runGroup(seed, how, frozen, { n = 32, k = 8, gens = 16, tasks = 40 } = {}) {
  const rng = mulberry32(seed), T = makeOps('subit'), buf = new Uint8Array(64);
  const pool = founders(mulberry32(seed ^ 0x9E3779B9), n);
  let mus = pool.slice();
  for (const target of probes(seed, tasks)) {
    let rho = RHO0, best = score(run(T, rho, buf), target);
    for (let g = 0; g < gens; g++) {
      let next = rho, nextScore = best;
      const rated = mus.map((mu) => {
        let max = 0, sum = 0;
        for (let i = 0; i < k; i++) {
          const child = mutateProg(rng, mu, rho), s = score(run(T, child, buf), target);
          sum += s; if (s > max) max = s;
          if (s >= nextScore) { nextScore = s; next = child; }
        }
        const fit = how === 'best' ? max : how === 'mean' ? sum / k : 0;
        return { mu, fit, tie: rng() };
      }).sort((a, b) => b.fit - a.fit || a.tie - b.tie);
      rho = next; best = nextScore;
      const keep = rated.slice(0, n / 2).map((x) => x.mu);
      mus = keep.concat(keep.map((mu) => (frozen ? mu : mutateMu(rng, mu))));
    }
  }
  return { early: pool, late: mus };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) for (const how of ['best', 'mean', 'random']) for (const frozen of [false, true]) {
    const r = runGroup(seed, how, frozen);
    const a = (mus) => assay('subit', mus, { trials: 40, budget: 3000, seed }).all;
    const same = r.late.map((mu) => (edits(mu) > 0 ? scaleMu(mu, edits(MU0) / edits(mu)) : mu));
    rows.push({ seed, how, frozen, early: a(r.early), raw: a(r.late), same: a(same),
      edits: r.late.reduce((s, m) => s + edits(m), 0) / r.late.length });
    writeFileSync(out, JSON.stringify(rows));
  }
}
