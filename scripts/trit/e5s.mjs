// E5s: запуск за PROTOCOL_E5s.md. Потребує gcc. node scripts/trit/e5s.mjs (відновлюється з e5s_results.json)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import { deflateSync } from 'node:zlib';
import assert from 'node:assert';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rng } from './lab.mjs';
import { start } from './dyn.mjs';

const n = 128, N = n * n;
const src = readFileSync(new URL('./e4.mjs', import.meta.url), 'utf8');
const make = new Function('BK', src.slice(src.indexOf('function make'), src.indexOf('if (!isMainThread)')) + 'return make;')((c) => (c < 2 ? c : c < 4 ? 2 : 3));
const dec = (s) => Int8Array.from(s, (c) => '-0+'.indexOf(c) - 1);
const range = (a, k) => Array.from({ length: k }, (_, i) => a + i);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

function axes(mode, table, seed, warm) {
  const f = make(mode, dec(table), n);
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
    return { a, cl: a ? deflateSync(x).length / deflateSync(rand).length : 0, turn: c ? 1 - both / c : 0 };
  });
}
const moving = (x) => x.a >= 0.005;
const excess = (x) => Math.max(0, x.a - 0.2) + Math.max(0, x.cl - 0.9) + Math.max(0, 0.75 - x.turn);
const penalty = (xs) => (xs.some(moving) ? xs.filter(moving).reduce((s, x) => s + excess(x), 0) : 10);

function duration(exe, mode, table, xs, size, seeds, cap) {
  let best = 0;
  for (let k = 0; k < 3; k++) {
    if (!moving(xs[k])) continue;
    const args = mode === 'h' ? [`M:h:${table}`, k + 1] : [`M:i:${table.slice(k * 64, k * 64 + 64).repeat(3)}`, 1];
    const T = [];
    let censored = 0;
    for (const s of seeds) {
      const out = execFileSync(exe, [args[0], String(size), String(s), String(cap), 'axes', String(args[1])]).toString().trim();
      if (out === 'censored') censored++;
      T.push(out === 'censored' ? Infinity : out.split(' ').slice(0, 2).reduce((a, b) => a + Number(b), 0));
      if (censored > seeds.length / 2 || T.length - censored > seeds.length / 2 + 4) break;
    }
    best = Math.max(best, censored > seeds.length / 2 ? Infinity : median([...T, ...Array(seeds.length - T.length).fill(Infinity)]));
  }
  return best;
}

if (!isMainThread) {
  parentPort.on('message', ({ mode, id }) => {
    const r = rng(5000 + id * 2 + (mode === 'h' ? 0 : 1)), int = (k) => (r() * k) | 0;
    const used = range(0, 192).filter((j) => j % 64 < 16 || (mode === 'h' && j >= 64));
    const score = (table) => {
      const xs = axes(mode, table, 99, 400), p = penalty(xs);
      return { table, p, F: p === 0 ? duration(workerData.exe, mode, table, xs, 24, range(1, 5), 3e5) : 0 };
    };
    const zero = [r(), r(), r()];
    let best = score(Array.from({ length: 192 }, (_, j) => '-0+'[r() < zero[(j / 64) | 0] ? 1 : r() < 0.5 ? 0 : 2]).join(''));
    for (let g = 1; g <= 100; g++) {
      const t = [...best.table].map((c) => '-0+'.indexOf(c) - 1), axis = int(3), own = used.filter((j) => ((j / 64) | 0) === axis), picked = new Set(), k = 1 + int(3);
      while (picked.size < k) picked.add(own[int(own.length)]);
      for (const i of picked) t[i] = ((t[i] + 1 + 1 + int(2)) % 3) - 1;
      const c = score(t.map((v) => '-0+'[v + 1]).join(''));
      if (c.p < best.p || (c.p === best.p && c.F >= best.F)) best = c;
    }
    parentPort.postMessage({ mode, id, table: best.table, p: best.p, F: String(best.F) });
  });
} else {
  const exe = mkdtempSync(`${tmpdir()}/e5s-`) + '/period';
  execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', exe]);
  // паритет замикань: перші K осей у C збігаються з повною симуляцією в JS
  {
    const q = rng(7), table = Array.from({ length: 192 }, () => '-0+'[(q() * 3) | 0]).join('');
    for (const [mode, rule, first, K] of [['h', `M:h:${table}`, 0, 1], ['h', `M:h:${table}`, 0, 2], ['h', `M:h:${table}`, 0, 3], ['i', `M:i:${table.slice(64, 128).repeat(3)}`, 1, 1]]) {
      const f = make(mode, dec(table), 16);
      let s = start(3, 16), o = new Uint8Array(s.length);
      const from = first * 256, to = from + K * 256;
      const part = execFileSync(exe, [rule, '16', '0', '0', 'dump', '30', 'axes', String(K)], { input: Buffer.from(s.slice(from, to)) });
      for (let t = 0; t < 30; t++) { f(s, o); [s, o] = [o, s]; }
      assert.deepEqual(new Uint8Array(part), s.slice(from, to));
    }
    console.log('паритет замикань: так');
  }
  const path = new URL('./e5s_results.json', import.meta.url);
  const out = existsSync(path) ? JSON.parse(readFileSync(path)) : { islands: [], checked: [] };
  const save = () => writeFileSync(path, JSON.stringify(out));
  const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  const jobs = range(0, 20).flatMap((id) => ['h', 'i'].map((mode) => ({ mode, id }))).filter((j) => !out.islands.some((x) => x.mode === j.mode && x.id === j.id));
  await Promise.all(range(0, availableParallelism()).map(async () => {
    const w = new Worker(new URL(import.meta.url), { workerData: { exe } });
    while (jobs.length) {
      const job = jobs.shift();
      const m = await new Promise((ok, fail) => { w.once('message', ok); w.once('error', fail); w.postMessage(job); });
      out.islands.push(m); save();
      log(out.islands.length, '/ 40', m.mode, m.id, 'штраф', m.p.toFixed(3), 'T', m.F);
    }
    await w.terminate();
  }));
  const moment = (mode, table, warm) => { const xs = axes(mode, table, 7, warm); return { xs, ok: penalty(xs) === 0 }; };
  for (const mode of ['h', 'i']) {
    const top = out.islands.filter((x) => x.mode === mode && x.p === 0).sort((a, b) => Number(b.F) - Number(a.F) || a.id - b.id).slice(0, 5);
    for (const x of top) {
      if (out.checked.some((c) => c.mode === mode && c.id === x.id)) continue;
      const early = moment(mode, x.table, 400), late = moment(mode, x.table, 10000);
      const T = early.ok && late.ok ? duration(exe, mode, x.table, late.xs, 32, range(101, 9), 6e6) : null;
      out.checked.push({ mode, id: x.id, F: x.F, early: early.ok, late: late.ok, T32: T === null ? null : String(T), axes: late.xs }); save();
      log('ПЕРЕВІРКА', mode, x.id, 'порядок', early.ok, late.ok, 'T32', T);
    }
  }
  const good = (c) => c.early && c.late && Number(c.T32) >= 66400;
  out.gate = { passed: out.checked.some((c) => c.mode === 'h' && good(c)), control: out.checked.some((c) => c.mode === 'i' && good(c)) };
  log('ВОРОТА', JSON.stringify(out.gate));
  save();
}
