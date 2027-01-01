// Фоновий пошук: шле по одному кандидату, що пройшов відсів.
import { evaluate, keyOf, mutate, randomGenome } from './evolve.mjs';
import { rng } from './core.mjs';

self.onmessage = ({ data: { parent, seed, want = 4, limit = 80 } }) => {
  const r = rng(seed), seen = new Set(parent ? [keyOf(parent)] : []);
  let found = 0, tried = 0;
  while (found < want && tried < limit) {
    // з батьком: мутації, а остання мініатюра завжди випадкова
    const g = parent && found < want - 1 ? mutate(parent, r) : randomGenome(r);
    if (seen.has(keyOf(g))) { tried++; continue; }
    seen.add(keyOf(g)); tried++;
    const m = evaluate(g);
    if (!m.why) { found++; self.postMessage({ genome: g, frame: m.frame }); }
    self.postMessage({ tried });
  }
  self.postMessage({ done: true, found, tried });
};
