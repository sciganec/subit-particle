// Крок 8: копіювання генів між мутаторами. node cross.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run } from './vm.mjs';
import { MU0, RHO0, META, MAX_GENES, founders, mutateProg, mutateMu } from './mutator.mjs';
import { score, assay } from './transfer.mjs';
import { probes } from './colonies.mjs';
import { edits, scaleMu } from './rates.mjs';

// Кожен ген донора (крім META) з імовірністю 1/2 замінює випадковий ген або дописується.
export function crossMu(rng, mu, donor) {
  const out = mu.filter((g) => g.kind !== META), meta = mu.filter((g) => g.kind === META);
  for (const g of donor) {
    if (g.kind === META || rng() >= 0.5) continue;
    if (out.length && (rng() < 0.5 || out.length + meta.length >= MAX_GENES)) out[rint(rng, out.length)] = g;
    else if (out.length + meta.length < MAX_GENES) out.push(g);
  }
  return out.concat(meta);
}

export function runCross(seed, how, variation, { n = 32, k = 8, gens = 16, tasks = 40 } = {}) {
  const rng = mulberry32(seed), T = makeOps('subit'), buf = new Uint8Array(64);
  const pool = founders(mulberry32(seed ^ 0x9E3779B9), n);
  let mus = pool.slice();
  for (const target of probes(seed, tasks)) {
    let rho = RHO0, best = score(run(T, rho, buf), target);
    for (let g = 0; g < gens; g++) {
      let next = rho, nextScore = best;
      const rated = mus.map((mu) => {
        let max = 0;
        for (let i = 0; i < k; i++) {
          const child = mutateProg(rng, mu, rho), s = score(run(T, child, buf), target);
          if (s > max) max = s;
          if (s >= nextScore) { nextScore = s; next = child; }
        }
        return { mu, fit: how === 'best' ? max : 0, tie: rng() };
      }).sort((a, b) => b.fit - a.fit || a.tie - b.tie);
      rho = next; best = nextScore;
      const keep = rated.slice(0, n / 2).map((x) => x.mu);
      mus = keep.concat(keep.map((mu) => variation === 'meta' ? mutateMu(rng, mu)
        : variation === 'cross' ? crossMu(rng, mu, keep[rint(rng, keep.length)]) : mu));
    }
  }
  return { early: pool, late: mus };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) for (const how of ['best', 'random']) for (const variation of ['copy', 'meta', 'cross']) {
    const r = runCross(seed, how, variation);
    const a = (mus) => assay('subit', mus, { trials: 40, budget: 3000, seed }).all;
    const same = r.late.map((mu) => (edits(mu) > 0 ? scaleMu(mu, edits(MU0) / edits(mu)) : mu));
    rows.push({ seed, how, variation, early: a(r.early), raw: a(r.late), same: a(same),
      edits: r.late.reduce((s, m) => s + edits(m), 0) / r.late.length });
    writeFileSync(out, JSON.stringify(rows));
  }
}
