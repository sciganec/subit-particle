// E5b: запуск за PROTOCOL_E5b.md. Потребує gcc. node scripts/trit/e5.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { deflateSync } from 'node:zlib';
import { rng } from './lab.mjs';
import { start } from './dyn.mjs';
import { refs } from './dyn2.mjs';

const n = 128, N = n * n;
const src = readFileSync(new URL('./e4.mjs', import.meta.url), 'utf8');
const make = new Function('BK', src.slice(src.indexOf('function make'), src.indexOf('if (!isMainThread)')) + 'return make;')((c) => (c < 2 ? c : c < 4 ? 2 : 3));
const dec = (s) => Int8Array.from(s, (c) => '-0+'.indexOf(c) - 1);

function axes(f, init, seed, warm = 400) {
  let s = init(seed), o = new Uint8Array(s.length);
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
const kind = (x) => (x.a < 0.005 ? 'завмерла' : x.a <= 0.2 && x.cl <= 0.9 && x.turn >= 0.75 ? 'порядок' : 'інша');
const ordered = (xs) => xs.map(kind).includes('порядок') && !xs.map(kind).includes('інша');

// три шари: кожен зі своїм правилом (null = порожня вісь)
const layered = (parts) => [
  (s, o) => parts.forEach((p, k) => (p ? p[0](s.subarray(k * N, (k + 1) * N), o.subarray(k * N, (k + 1) * N)) : o.fill(0, k * N, (k + 1) * N))),
  (seed) => { const s = new Uint8Array(3 * N); parts.forEach((p, k) => p && s.set(p[1](seed + k), k * N)); return s; },
];
const tri = (mode, table) => [make(mode, dec(table), n), (seed) => start(seed, n)];

const r = rng(1), random = Array.from({ length: 192 }, () => '-0+'[(r() * 3) | 0]).join('');
const oneRandom = () => { const g = tri('i', random); const buf = new Uint8Array(3 * N); return [(s, o) => { const full = new Uint8Array(3 * N), out = buf; full.set(s); g[0](full, out); o.set(out.subarray(0, N)); }, (seed) => g[1](seed).subarray(0, N)]; };
const e4 = JSON.parse(readFileSync(new URL('./e4b_results.json', import.meta.url)));
const POS = { life: layered([refs['Life +'], null, null]), highlife: layered([refs['HighLife +'], null, null]), brian: layered([refs['BriansBrain +'], null, null]) };
const NEG = { random: tri('c', random), oneRandom: layered([oneRandom(), null, null]), lifePlusRandom: layered([refs['Life +'], oneRandom(), null]), empty: layered([null, null, null]), e4h2: tri('h', e4.h.checked.find((m) => m.k === 2).table) };

const out = { order: {}, duration: {} };
let valid = true;
for (const [group, list, ok] of [['позитивний', POS, (p) => p >= 8], ['негативний', NEG, (p) => p <= 2]]) for (const [name, [f, init]] of Object.entries(list)) {
  const xs = Array.from({ length: 10 }, (_, i) => axes(f, init, 51 + i)), pass = xs.filter(ordered).length;
  out.order[name] = { group, pass };
  valid &&= ok(pass);
  console.log(group, name, `${pass}/10`, ok(pass) ? 'ok' : 'ПОМИЛКА');
}

const exe = mkdtempSync(`${tmpdir()}/e5-`) + '/period';
execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', exe]);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const T = (args) => median(Array.from({ length: 9 }, (_, i) => {
  const [rule, ...rest] = args;
  const res = execFileSync(exe, [rule, '32', String(101 + i), '6000000', ...rest]).toString().trim();
  return res === 'censored' ? Infinity : res.split(' ').slice(0, 2).reduce((a, b) => a + Number(b), 0);
}));
const clocks = T(['H:1,1,3,0,1']); // кожна незалежна вісь є окремим пороговим автоматом
// лічильник: 32-бітовий у кожному рядку; період 2^32, тож за 2·10^5 тактів повтору немає
const row = new Uint32Array(32).map((_, i) => i * 2654435761);
const first = row.slice();
let repeated = false;
for (let t = 0; t < 200000 && !repeated; t++) { for (let y = 0; y < 32; y++) row[y]++; repeated = row.every((v, i) => v === first[i]); }
out.duration = { clocks: String(clocks), clocksRejected: clocks < 66400, counterLong: !repeated };
valid &&= out.duration.clocksRejected && out.duration.counterLong;
console.log('годинники T', clocks, 'лічильник довгий', !repeated);
out.passed = valid;
console.log('ВОРОТА', valid ? 'пройдено' : 'не пройдено');
if (valid) {
  const e3 = JSON.parse(readFileSync(new URL('./e3_results.json', import.meta.url)));
  out.applied = [];
  const list = [...e3.checked.map((m) => ['E3', 'c', m.k, m.table + m.table + m.table]), ...['h', 'c', 'i'].flatMap((mode) => e4[mode].checked.map((m) => ['E4b', mode, m.k, m.table]))];
  for (const [exp, mode, k, table] of list) {
    const xs = axes(...tri(mode, table), 7), kinds = xs.map(kind);
    let long = null;
    if (ordered(xs)) {
      long = kinds.some((q, i) => q === 'порядок' && T(mode === 'h' ? [`M:h:${table}`, 'axes', String(i + 1)] : mode === 'i' ? [`M:i:${table.slice(i * 64, i * 64 + 64).repeat(3)}`, 'axes', '1'] : [`M:c:${table}`]) >= 66400);
    }
    const later = axes(...tri(mode, table), 7, 10000).map(kind);
    out.applied.push({ exp, mode, k, kinds, ordered: ordered(xs), long, later });
    console.log(exp, mode, k, kinds.join(','), '| 10000:', later.join(','), '|', ordered(xs) ? (long ? 'ПРОХОДИТЬ' : 'порядок, коротко') : 'без порядку');
  }
}
writeFileSync(new URL('./e5b_results.json', import.meta.url), JSON.stringify(out));
