// Кроки 1–2 роадмапу для одного seed: node step12.mjs <seed> <out.json>  |  node step12.mjs assay <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run } from './vm.mjs';
import { HELD } from './tasks.mjs';
import { MU0, RHO0, mutateProg } from './mutator.mjs';
import { evolve } from './world.mjs';
import { search, score, assay } from './transfer.mjs';
import { edits, scaleMu, SCALES, rateMu } from './rates.mjs';

const [who, out] = process.argv.slice(2);
const T = makeOps('subit'), STEPS = 20000, STREAM = 500;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// Часткові розв'язки задач HELD: короткий пошук із μ0, однаковий для всіх редакторів цього seed.
function partials(seed) {
  const buf = new Uint8Array(64), res = [];
  HELD.forEach((task, ti) => {
    for (let k = 0; k < 6; k++) {
      const rng = mulberry32(seed * 7919 + ti * 101 + k);
      let prog = RHO0, best = score(run(T, prog, buf), task.target);
      for (let e = 0; e < 200; e++) {
        const child = mutateProg(rng, MU0, prog), s = score(run(T, child, buf), task.target);
        if (s >= best && s < 384) { best = s; prog = child; }
      }
      res.push({ target: task.target, prog, best });
    }
  });
  return res;
}

// Ті самі цілі для кожного набору μ: частка покращувальних нащадків і оцінювання до розв'язку.
function editor(mus, parts, seed) {
  const buf = new Uint8Array(64), better = [], evals = [];
  parts.forEach((p, i) => {
    const pick = mulberry32(seed * 31 + i), rng = mulberry32(seed * 17 + i);
    let up = 0;
    for (let k = 0; k < 300; k++) if (score(run(T, mutateProg(rng, mus[rint(pick, mus.length)], p.prog), buf), p.target) > p.best) up++;
    better.push(up / 300);
    for (let k = 0; k < 4; k++) evals.push(search(T, mus[rint(pick, mus.length)], p.target, seed * 100000 + i * 10 + k, 1000, p.prog));
  });
  return { better: mean(better), evals: mean(evals) };
}

if (who === 'assay') {
  const rows = SCALES.map((s) => {
    const r = [1, 2, 3, 4, 5].map((seed) => assay('subit', [rateMu(s)], { trials: 80, budget: 3000, seed }).all);
    return { scale: s, edits: edits(rateMu(s)), T: mean(r.map((x) => x.T)), solved: mean(r.map((x) => x.solved)) };
  });
  writeFileSync(out, JSON.stringify(rows));
} else {
  const seed = +who, res = { seed, fixed: [] };
  for (const s of SCALES) {
    const r = evolve('F', seed, { steps: STEPS, stream: STREAM, fixedMu: rateMu(s) });
    res.fixed.push({ scale: s, mastered: r.log.at(-1).mastered });
  }
  const m = evolve('M', seed, { steps: STEPS, stream: STREAM });
  const early = m.snaps[0].mus, late = m.snaps.at(-1).mus;
  const same = (mus) => mus.map((mu) => (edits(mu) > 0 ? scaleMu(mu, edits(MU0) / edits(mu)) : mu));
  const parts = partials(seed);
  res.M = { mastered: m.log.at(-1).mastered, edits: mean(late.map(edits)) };
  res.editor = { early: editor(early, parts, seed), late: editor(late, parts, seed), earlySame: editor(same(early), parts, seed), lateSame: editor(same(late), parts, seed) };
  writeFileSync(out, JSON.stringify(res));
}
