// Описова перевірка після запуску (поза протоколом): міри a, cl, turn окремо для кожної осі.
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { rng } from './lab.mjs';
import { start } from './dyn.mjs';

const src = readFileSync(new URL('./e4.mjs', import.meta.url), 'utf8');
const make = new Function('BK', src.slice(src.indexOf('function make'), src.indexOf('if (!isMainThread)')) + 'return make;')((c) => (c < 2 ? c : c < 4 ? 2 : 3));
const res = JSON.parse(readFileSync(new URL('./e4b_results.json', import.meta.url))), n = 128, N = n * n;
export function perAxis(mode, table, seed = 7, warm = 10000) {
  const f = make(mode, Int8Array.from(table, (c) => '-0+'.indexOf(c) - 1), n);
  let s = start(seed, n), o = new Uint8Array(s.length);
  const go = () => { f(s, o); [s, o] = [o, s]; };
  for (let t = 0; t < warm; t++) go();
  const mask = () => { const a = s.slice(); for (let t = 0; t < 12; t++) go(); return a.map((v, i) => (v !== s[i] ? 1 : 0)); };
  const m1 = mask();
  for (let k = 0; k < 7; k++) mask();
  const m2 = mask();
  return [0, 1, 2].map((k) => {
    const x = m1.subarray(k * N, (k + 1) * N), y = m2.subarray(k * N, (k + 1) * N);
    let c = 0, both = 0;
    for (let i = 0; i < N; i++) { c += x[i]; both += x[i] & y[i]; }
    const a = c / N, r = rng(9), rand = x.map(() => (r() < a ? 1 : 0));
    return { a: +a.toFixed(3), cl: a ? +(deflateSync(x).length / deflateSync(rand).length).toFixed(2) : 0, turn: c ? +(1 - both / c).toFixed(2) : 0 };
  });
}
for (const [mode, v] of Object.entries(res)) for (const m of v?.checked ?? []) console.log(mode, m.k, 'med32', m.med32, JSON.stringify(perAxis(mode, m.table)));
