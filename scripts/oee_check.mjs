// Критерії приймання модуля oee. node scripts/oee_check.mjs <schc|subit|otca|orbium|flow|determinism> [кількість seed]
import { createPreset, PRESETS } from '../src/oee/registry.mjs';

const [what = 'determinism', count = '3'] = process.argv.slice(2);
const seeds = Array.from({ length: +count }, (_, i) => i + 1);
const run = (e, n) => { for (let i = 0; i < n; i++) e.step(); return e; };
const f = (x, d = 3) => +x.toFixed(d);

if (what === 'determinism') {
  for (const p of PRESETS) {
    const t0 = performance.now(), a = run(createPreset(p.id, 7), 1000), ms = (performance.now() - t0) / 1000;
    const b = run(createPreset(p.id, 7), 1000);
    console.log(p.id, a.hash() === b.hash() ? 'OK' : 'FAIL', a.hash(), `${f(ms, 2)} мс/тік`);
  }
} else if (what === 'schc' || what === 'subit') {
  const id = what === 'schc' ? 'oee.schc' : 'oee.subit64-hash';
  for (const seed of seeds) {
    const e = createPreset(id, seed), marks = [];
    let lowFill = 1, highFill = 0;
    for (let t = 1; t <= 5000; t++) {
      e.step();
      if (t % 1000 === 0 || t === 1) {
        const s = e.stats(); marks.push(`${t}:u=${s.unique} c=${s.complexity} o=${s.order} fill=${f(s.fill)} ch=${f(s.change, 4)}`);
        if (t === 2000 || t === 1000) { lowFill = Math.min(lowFill, s.change); highFill = Math.max(highFill, s.fill); }
      }
    }
    console.log(seed, marks.join(' | '));
  }
} else if (what === 'otca') {
  const centre = (m) => { const c = []; m.forEach((v, i) => v && c.push(i)); return [c.length, ...c.slice(0, 1).map((i) => [i % 32, (i / 32) | 0])]; };
  const g = createPreset('oee.otca-lite', 1, { init: 'glider' }); const before = centre(g.macro()); run(g, 24 * 40);
  console.log('glider', JSON.stringify(before), '->', JSON.stringify(centre(g.macro())));
  for (const seed of seeds) {
    const a = run(createPreset('oee.otca-lite', seed, { init: 'random' }), 24 * 20), b = run(createPreset('oee.otca-lite', seed, { init: 'random', mask: 'B36/S23' }), 24 * 20);
    console.log(seed, 'відмінних макроклітин B3/S23 проти B36/S23:', a.macro().reduce((n, v, i) => n + (v !== b.macro()[i]), 0), 'fill', f(a.stats().fill), f(b.stats().fill));
  }
} else if (what === 'orbium') {
  for (const seed of seeds) {
    const e = createPreset('oee.orbium', seed), log = [];
    for (let t = 0; t < 5; t++) { run(e, 200); const s = e.stats(), A = e.field(); let x = 0, y = 0; A.forEach((v, i) => { if (v > A[y * 256 + x]) { x = i % 256; y = (i / 256) | 0; } });
      log.push(`${e.tick}: n=${s.count} mass=${f(s.complexity, 1)} fill=${f(s.fill)} @${x},${y}`); }
    console.log(seed, log.join(' | '));
  }
} else if (what === 'flow') {
  for (const seed of seeds) {
    const e = createPreset('oee.flow-lenia', seed), m0 = e.mass();
    run(e, 1000); const drift = Math.abs(e.mass() - m0) / m0; run(e, 1000); const s = e.stats();
    console.log(seed, 'drift', drift.toExponential(1), 'types', s.types, [...e.massByType()].map((v) => f(v / s.mass, 2)).join('/'), 'fill', f(s.fill), 'ch', f(s.change, 4), 'count', s.count);
  }
}
