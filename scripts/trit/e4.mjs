// E4b: запуск за PROTOCOL_E4b.md (E4 з іншим початковим набором). Потребує gcc. node scripts/trit/e4.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import assert from 'node:assert';
import { rng } from './lab.mjs';
import { start } from './dyn.mjs';
import { features } from './dyn2.mjs';

const dec = (s) => [...s].map((c) => '-0+'.indexOf(c) - 1);
const range = (a, k) => Array.from({ length: k }, (_, i) => a + i);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const BINS = [0.6, 0.7, 0.8, 0.85, 0.9, 0.95], bin = (cl) => BINS.filter((e) => cl >= e).length;
const BK = (c) => (c < 2 ? c : c < 4 ? 2 : 3);
// крок із таблицею на вісь; s: три осі поспіль
function make(mode, t, n) {
  const N = n * n;
  return (s, o) => {
    for (let k = 0; k < 3; k++) {
      const own = k * N, prev = ((k + 2) % 3) * N, coupled = !(mode === 'i' || (mode === 'h' && k === 0));
      for (let y = 0; y < n; y++) {
        const up = ((y + n - 1) % n) * n, mid = y * n, down = ((y + 1) % n) * n;
        for (let x = 0; x < n; x++) {
          const l = (x + n - 1) % n, r = (x + 1) % n, i = mid + x, q = s[own + i], ah = (q + 1) & 3, bh = (q + 3) & 3;
          let f = 0, b = 0;
          for (const j of [up + l, up + x, up + r, mid + l, mid + r, down + l, down + x, down + r]) { const v = s[own + j]; if (v === ah) f++; else if (v === bh) b++; }
          const d = coupled ? (s[prev + i] - q) & 3 : 0;
          o[own + i] = (q + t[k * 64 + d * 16 + BK(f) * 4 + BK(b)] + 4) & 3;
        }
      }
    }
  };
}

if (!isMainThread) {
  const look = (mode, t, seed, warm) => features(make(mode, Int8Array.from(dec(t)), 128), (x) => start(x, 128), seed, warm);
  // коли цензуровано понад половину, медіана вже визначена (нескінченність) і решта прогонів не потрібна
  const times = (mode, t, n, seeds, cap) => {
    const T = [];
    let censored = 0;
    for (const s of seeds) {
      const out = execFileSync(workerData.exe, [`M:${mode}:${t}`, String(n), String(s), String(cap)]).toString().trim();
      if (out === 'censored') censored++;
      T.push(out === 'censored' ? Infinity : out.split(' ').slice(0, 2).reduce((a, b) => a + Number(b), 0));
      if (censored > seeds.length / 2) return seeds.map((_, i) => (i < T.length ? T[i] : Infinity));
    }
    return T;
  };
  parentPort.on('message', (m) => {
    if (m.kind === 'score') {
      const x = look(m.mode, m.table, 99, 2000), ok = x.a >= 0.005 && x.turn >= 0.7;
      parentPort.postMessage({ ...m, ok, a: x.a, cl: x.cl, turn: x.turn, F: ok ? String(median(times(m.mode, m.table, 24, range(1, 5), 3e5))) : '0' });
    } else {
      const T = times(m.mode, m.table, 32, range(101, 9), 6e6), x = look(m.mode, m.table, 7, 10000);
      parentPort.postMessage({ ...m, med32: String(median(T)), T32: T.map(String), a10: x.a, cl10: x.cl, turn10: x.turn });
    }
  });
} else {
  const exe = mkdtempSync(`${tmpdir()}/e4-`) + '/period';
  execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', exe]);
  const main = readFileSync(new URL('../../src/trit/main.mjs', import.meta.url), 'utf8');
  const boil = main.match(/^ {2}boil: \[.*table: '([-0+]{64})'/m)[1], initial = [boil + boil + boil];
  // паритет C і JS у всіх трьох архітектурах
  for (const mode of ['c', 'h', 'i']) {
    let a = start(3, 16), b = new Uint8Array(a.length);
    const got = execFileSync(exe, [`M:${mode}:${initial[0]}`, '16', '0', '0', 'dump', '30'], { input: Buffer.from(a) });
    const f = make(mode, Int8Array.from(dec(initial[0])), 16);
    for (let t = 0; t < 30; t++) { f(a, b); [a, b] = [b, a]; }
    assert.deepEqual(new Uint8Array(got), a);
  }
  console.log('паритет: так');
  const workers = range(0, availableParallelism()).map(() => new Worker(new URL(import.meta.url), { workerData: { exe } }));
  const pool = (next, done) => Promise.all(workers.map((w) => new Promise((ok, fail) => {
    const finish = () => { w.off('message', onMessage); w.off('error', fail); ok(); };
    const feed = () => { const job = next(); if (!job) return finish(); w.postMessage(job); };
    const onMessage = (m) => { done(m); feed(); };
    w.on('message', onMessage); w.on('error', fail); feed();
  })));
  // відновлення: архітектури з уже збереженим архівом не шукаються повторно
  const path = new URL('./e4b_results.json', import.meta.url);
  const out = existsSync(path) ? JSON.parse(readFileSync(path)) : {};
  const save = () => writeFileSync(new URL('./e4b_results.json', import.meta.url), JSON.stringify(out));
  const check = async (mode) => {
    const done = new Set(out[mode].checked.map((m) => m.k));
    const queue = out[mode].archive.map((e, k) => (e && k <= 3 && !done.has(k) ? { kind: 'check', mode, k, table: e.table } : null)).filter(Boolean);
    await pool(() => queue.shift() ?? null, (m) => {
      out[mode].checked.push(m); save();
      console.log('ПЕРЕВІРКА', mode, m.k, 'med32', m.med32, 'a', m.a10.toFixed(3), 'cl', m.cl10.toFixed(2), 'turn', m.turn10.toFixed(2));
    });
  };
  for (const mode of ['h', 'c', 'i']) {
    if (out[mode]?.archive) { await check(mode); continue; }
    // рядки, які читає архітектура
    const used = range(0, 192).filter((j) => (mode === 'c' || j % 64 < 16 || (mode === 'h' && j >= 64)));
    const archive = new Array(BINS.length + 1).fill(null), r = rng(31), int = (k) => (r() * k) | 0;
    let sent = 0, got = 0;
    const add = (m) => {
      got++;
      if (m.ok) { const k = bin(m.cl); if (!archive[k] || Number(m.F) > Number(archive[k].F)) archive[k] = { table: m.table, a: m.a, cl: m.cl, turn: m.turn, F: m.F }; }
      if (got % 25 === 0) console.log(new Date().toISOString().slice(11, 19), mode, got, archive.map((e, k) => `${k}:${e ? e.F : '-'}`).join(' '));
    };
    // випадковий початок: доки не буде 10 придатних або 600 спроб
    const q = rng(41);
    let tries = 0, fit = 0;
    await pool(() => {
      if (tries >= 600 || fit >= 10) return null;
      tries++;
      const zero = [q(), q(), q()];
      return { kind: 'score', mode, table: Array.from({ length: 192 }, (_, j) => '-0+'[q() < zero[(j / 64) | 0] ? 1 : q() < 0.5 ? 0 : 2]).join('') };
    }, (m) => { if (m.ok) fit++; add(m); });
    console.log(mode, 'початок: придатних', fit, 'зі', tries);
    out[mode] = { tries, fit };
    if (!fit) { out[mode].checked = []; save(); continue; }
    await pool(() => {
      if (sent >= 400) return null;
      sent++;
      const full = archive.filter(Boolean), base = full[int(full.length)].table;
      const t = dec(base), picked = new Set(), k = 1 + int(3);
      while (picked.size < k) picked.add(used[int(used.length)]);
      for (const i of picked) t[i] = ((t[i] + 1 + 1 + int(2)) % 3) - 1;
      return { kind: 'score', mode, table: t.map((v) => '-0+'[v + 1]).join('') };
    }, add);
    out[mode] = { ...out[mode], archive, checked: [] }; save();
    await check(mode);
  }
  const good = (m) => m.cl10 <= 0.85 && m.a10 >= 0.005 && m.a10 <= 0.35 && m.turn10 >= 0.7 && Number(m.med32) >= 66400;
  out.gate = { passed: [...out.c.checked, ...out.h.checked].some(good), control: out.i.checked.some(good) };
  console.log('ВОРОТА', JSON.stringify(out.gate));
  save();
  workers.forEach((w) => w.terminate());
}
