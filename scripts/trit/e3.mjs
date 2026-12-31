// E3: запуск за PROTOCOL_E3.md. Потребує gcc. node scripts/trit/e3.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rng } from './lab.mjs';
import { step, start } from './dyn.mjs';
import { features } from './dyn2.mjs';

const dec = (s) => [...s].map((c) => '-0+'.indexOf(c) - 1), enc = (t) => t.map((v) => '-0+'[v + 1]).join('');
const range = (a, k) => Array.from({ length: k }, (_, i) => a + i);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const BINS = [0.6, 0.7, 0.8, 0.85, 0.9, 0.95], bin = (cl) => BINS.filter((e) => cl >= e).length;
const BUDGET = 800;

if (!isMainThread) {
  const look = (t, seed, warm) => features((s, o) => step(s, o, Int8Array.from(t), 128), (x) => start(x, 128), seed, warm);
  const times = (t, n, seeds, cap) => seeds.map((s) => {
    const out = execFileSync(workerData.exe, ['T:' + enc(t), String(n), String(s), String(cap)]).toString().trim();
    return out === 'censored' ? Infinity : out.split(' ').slice(0, 2).reduce((a, b) => a + Number(b), 0);
  });
  parentPort.on('message', (m) => {
    const t = dec(m.table);
    if (m.kind === 'score') {
      const x = look(t, 99, 2000), ok = x.a >= 0.005 && x.turn >= 0.7;
      parentPort.postMessage({ ...m, ok, a: x.a, cl: x.cl, turn: x.turn, F: ok ? String(median(times(t, 24, range(1, 5), 3e5))) : '0' });
    } else {
      const T = times(t, 32, range(101, 9), 6e6), x = look(t, 7, 10000);
      parentPort.postMessage({ ...m, med32: String(median(T)), T32: T.map(String), a10: x.a, cl10: x.cl, turn10: x.turn });
    }
  });
} else {
  const exe = mkdtempSync(`${tmpdir()}/e3-`) + '/period';
  execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', exe]);
  const main = readFileSync(new URL('../../src/trit/main.mjs', import.meta.url), 'utf8');
  const e2 = JSON.parse(readFileSync(new URL('./e2_results.json', import.meta.url)));
  const initial = [...['fronts', 'wander', 'coast', 'islands', 'tides', 'boil'].map((k) => main.match(new RegExp(`^ {2}${k}: \\[.*table: '([-0+]{64})'`, 'm'))[1]),
    ...e2.runs.filter((x) => x.select).map((x) => x.table)];
  const workers = range(0, availableParallelism()).map(() => new Worker(new URL(import.meta.url), { workerData: { exe } }));
  const pool = (next, done) => Promise.all(workers.map((w) => new Promise((ok, fail) => {
    const finish = () => { w.off('message', onMessage); w.off('error', fail); ok(); };
    const feed = () => { const job = next(); if (!job) return finish(); w.postMessage(job); };
    const onMessage = (m) => { done(m); console.log('.', got, m.cl?.toFixed(2) ?? '', m.F ?? ''); feed(); };
    w.on('message', onMessage); w.on('error', fail); feed();
  })));
  const archive = new Array(BINS.length + 1).fill(null), r = rng(31), int = (k) => (r() * k) | 0;
  let sent = 0, got = 0;
  const save = (extra) => writeFileSync(new URL('./e3_results.json', import.meta.url), JSON.stringify({ archive, evaluated: got, ...extra }));
  const add = (m) => {
    got++;
    if (m.ok) {
      const k = bin(m.cl);
      if (!archive[k] || Number(m.F) > Number(archive[k].F)) archive[k] = { table: m.table, a: m.a, cl: m.cl, turn: m.turn, F: m.F };
    }
    if (got % 50 === 0) { console.log(got, archive.map((e, k) => (e ? `${k}:${e.F}` : `${k}:-`)).join(' ')); save(); }
  };
  const first = [...initial];
  await pool(() => (first.length ? { kind: 'score', table: first.shift() } : null), add);
  await pool(() => {
    if (sent >= BUDGET) return null;
    sent++;
    const full = archive.filter(Boolean), child = dec(full[int(full.length)].table), picked = new Set(), k = 1 + int(3);
    while (picked.size < k) picked.add(int(64));
    for (const i of picked) child[i] = ((child[i] + 1 + 1 + int(2)) % 3) - 1;
    return { kind: 'score', table: enc(child) };
  }, add);
  save();
  console.log('пошук завершено, перевірка');
  const queue = archive.map((e, k) => (e ? { kind: 'check', k, table: e.table } : null)).filter(Boolean);
  const checked = [];
  await pool(() => queue.shift() ?? null, (m) => {
    checked.push(m);
    console.log('ПЕРЕВІРКА', m.k, 'med32', m.med32, 'a', m.a10.toFixed(3), 'cl', m.cl10.toFixed(2), 'turn', m.turn10.toFixed(2));
    save({ checked });
  });
  const win = checked.filter((m) => m.cl10 <= 0.85 && m.a10 >= 0.005 && m.a10 <= 0.35 && m.turn10 >= 0.7 && Number(m.med32) >= 66400);
  console.log('ВОРОТА', win.length ? 'пройдені' : 'не пройдені');
  save({ checked, passed: win.length > 0 });
  workers.forEach((w) => w.terminate());
}
