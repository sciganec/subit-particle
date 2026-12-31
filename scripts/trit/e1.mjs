// E1: запуск за PROTOCOL_E1.md. Потребує gcc. node scripts/trit/e1.mjs
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import assert from 'node:assert';
import { createWorld, tick } from '../../src/trit/core.mjs';
import { rng } from './lab.mjs';

const bin = mkdtempSync(`${tmpdir()}/e1-`) + '/period';
execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', bin]);
const main = readFileSync(new URL('../../src/trit/main.mjs', import.meta.url), 'utf8');
const table = (id) => main.match(new RegExp(`^  ${id}: \\[.*table: '([-0+]{64})'`, 'm'))[1];
const r = rng(1);
const RULES = {
  ...Object.fromEntries(['fronts', 'wander', 'coast', 'islands', 'tides', 'boil'].map((k) => [k, 'T:' + table(k)])),
  lace: 'H:1,1,2,2,1', twill: 'H:2,1,6,7,1',
  spiral: 'H:2,0,3,0,1',
  random: 'T:' + Array.from({ length: 64 }, () => '-0+'[(r() * 3) | 0]).join(''),
};
// паритет C з ядром модуля
for (const rule of Object.values(RULES)) {
  const n = 16, w = createWorld(n, 3);
  const K = rule[0] === 'T' ? 3 : 1;
  const [R, moore, thr, back, dir] = K === 1 ? rule.slice(2).split(',').map(Number) : [1, 1, 1, 0, 1];
  const p = { r: R, moore: !!moore, threshold: thr, back, gate: 0, dir: [dir, dir, dir], table: K === 3 ? [...rule.slice(2)].map((c) => '-0+'.indexOf(c) - 1) : undefined };
  const input = Buffer.concat(w.s.slice(0, K).map((a) => Buffer.from(a)));
  const got = execFileSync(bin, [rule, String(n), '0', '0', 'dump', '30'], { input });
  for (let t = 0; t < 30; t++) tick(w, p);
  assert.deepEqual(got, Buffer.concat(w.s.slice(0, K).map((a) => Buffer.from(a))));
}
console.log('паритет C і модуля: так');
const SIZES = [8, 10, 12, 16, 20, 24, 32], SEEDS = 9, CAP = 6e6;
const run = (rule, n, seed) => new Promise((ok, fail) => {
  let out = '';
  const c = spawn(bin, [rule, String(n), String(seed), String(CAP)]);
  c.stdout.on('data', (d) => (out += d)); c.on('close', (code) => (code ? fail(new Error('код ' + code)) : ok(out.trim())));
});
const result = {};
for (const [name, rule] of Object.entries(RULES)) {
  result[name] = { rule, sizes: {} };
  for (const n of SIZES) {
    const runs = [], queue = Array.from({ length: SEEDS }, (_, i) => i + 1);
    let censored = 0;
    await Promise.all(Array.from({ length: availableParallelism() }, async () => {
      while (queue.length && censored < 5) {
        const seed = queue.shift(), out = await run(rule, n, seed);
        if (out === 'censored') { censored++; runs.push({ seed, censored: true }); }
        else { const [mu, lam, active] = out.split(' ').map(Number); runs.push({ seed, mu, lam, active }); }
      }
    }));
    const T = runs.map((x) => (x.censored ? Infinity : x.mu + x.lam)).sort((a, b) => a - b);
    const median = censored >= 5 ? null : T[4];
    result[name].sizes[n] = { median, censored, runs };
    console.log(name, n, median ?? '> 2e6', 'цензуровано', censored);
    writeFileSync(new URL('./e1_results.json', import.meta.url), JSON.stringify(result));
    if (median === null) break;
  }
  const pts = Object.entries(result[name].sizes).filter(([, v]) => v.median !== null).map(([n, v]) => [n * n, Math.log(v.median)]);
  const fit = (xs) => {
    const ys = pts.map((q) => q[1]), mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    const c = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0), a = my - c * mx;
    return { a, c, rss: xs.reduce((s, x, i) => s + (ys[i] - a - c * x) ** 2, 0) };
  };
  let verdict = 'не показано', ex = null;
  if (pts.length >= 4) {
    ex = fit(pts.map((q) => q[0]));
    const pow = fit(pts.map((q) => Math.log(q[0])));
    ex.log10at128 = (ex.a + ex.c * 16384) / Math.LN10; ex.rssPower = pow.rss;
    if (ex.c > 0 && ex.rss < pow.rss && ex.log10at128 > 12) verdict = 'експоненційний';
  } else if (Object.values(result[name].sizes).some((v) => v.median === null)) verdict = 'за горизонт';
  Object.assign(result[name], { fit: ex, verdict });
  console.log('==', name, verdict, ex ? `c=${ex.c.toExponential(2)} rss=${ex.rss.toFixed(2)}/${ex.rssPower.toFixed(2)} lg128=${ex.log10at128.toFixed(0)}` : '');
  writeFileSync(new URL('./e1_results.json', import.meta.url), JSON.stringify(result));
}
