// Повна перевірка: 10 seed. node scripts/oee_accept.mjs <id> <from> <to>
import { createPreset } from '../src/oee/registry.mjs';

const [id, from, to] = process.argv.slice(2);
const horizon = id === 'oee.schc' || id === 'oee.subit64-hash' ? 5000 : 2000;
for (let seed = +from; seed <= +to; seed++) {
  const e = createPreset(id, seed), t0 = performance.now();
  const m0 = e.mass?.(), first = e.stats();
  let act = 0, fillMax = 0, drift = 0;
  const at = {};
  for (let t = 1; t <= horizon; t++) {
    e.step();
    if (t > 1800 && t <= 2000) { const s = e.stats(); act += s.change / 200; fillMax = Math.max(fillMax, s.fill); }
    if (t === 1000 && e.mass) drift = Math.abs(e.mass() - m0) / m0;
    if ([1000, 2000, 4000, 5000].includes(t)) at[t] = e.stats();
  }
  console.log(JSON.stringify({ id, seed, first: first.complexity, act, fillMax, drift, at, msPerTick: (performance.now() - t0) / horizon }));
}
