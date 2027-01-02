import assert from 'node:assert/strict';
import { BITS, step, cycDist, routes, createWorld, tick, tritOf } from '../../src/trit/core.mjs';
const Q = { T: 0, B: 1, F: 2, N: 3 };
for (const [q, m, p] of [['T', 'N', 'B'], ['B', 'T', 'F'], ['F', 'B', 'N'], ['N', 'F', 'T']]) {
  assert.equal(step(Q[q], -1), Q[m]); assert.equal(step(Q[q], 0), Q[q]); assert.equal(step(Q[q], 1), Q[p]);
}
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
  assert.equal(cycDist(i, j), [...BITS[i]].filter((c, k) => c !== BITS[j][k]).length, 'код Грея');
// кратності маршрутів перебором усіх 729 пар тритів
const D = [-1, 0, 1], T = D.flatMap((a) => D.flatMap((b) => D.map((c) => [a, b, c]))), A = [0, 1, 2];
const seen = new Map();
for (const x of T) for (const y of T) { const B = A.map((q, k) => step(step(q, x[k]), y[k])).join(); seen.set(B, (seen.get(B) || 0) + 1); }
assert.equal(seen.size, 64);
for (const [B, c] of seen) assert.equal(c, routes(A, B.split(',').map(Number)));
// детермінованість і узгодженість A → M → B з історією світу
const p = { r: 2, moore: false, threshold: 1, back: 3, gate: 1, dir: [1, -1, 1] };
const a = createWorld(48, 7), b = createWorld(48, 7), hist = [];
for (let t = 0; t < 40; t++) { tick(a, p); tick(b, p); hist.push(a.s.map((x) => x.slice())); }
assert.deepEqual(a.s, b.s);
for (let i = 0; i < 48 * 48; i += 37) {
  const x = tritOf(a, i);
  assert.deepEqual(x.A, hist[37].map((v) => v[i])); assert.deepEqual(x.M, hist[38].map((v) => v[i]));
}
// нові параметри: однакові пороги числом і масивом дають те саме; заморожена вісь не змінюється
const q = { ...p, threshold: [1, 1, 1], back: [3, 3, 3], noise: 0, wall: false, on: [true, true, true] };
const c = createWorld(48, 7);
for (let t = 0; t < 40; t++) tick(c, q);
assert.deepEqual(c.s, a.s);
for (const init of ['random', 'blocks', 'stripes', 'seed']) {
  const d = createWorld(32, 3, init), before = d.s[1].slice();
  for (let t = 0; t < 5; t++) tick(d, { ...p, on: [true, false, true], noise: 0.1, wall: true });
  assert.deepEqual(d.s[1], before);
  const x = tritOf(d, 100);
  assert.deepEqual(x.B, d.s.map((v) => v[100]));
  assert.ok(d.s.every((v) => v.every((u) => u < 4)));
}
console.log('TRIT: усі перевірки пройдено');
// симетричні старти лишаються симетричними; захист від блимання
{
  const { PALETTES, even, effectiveRate, wheel } = await import('../../src/trit/look.mjs');
  for (const init of ['mirror', 'kaleido']) {
    const n = 32, world = createWorld(n, 5, init);
    for (let t = 0; t < 100; t++) tick(world, { r: 2, moore: true, threshold: 5, back: 7, gate: 1, dir: [1, -1, 1] });
    for (const a of world.s) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = a[y * n + x];
      assert.ok(v === a[y * n + n - 1 - x] && v === a[(n - 1 - y) * n + x], init);
      if (init === 'kaleido') assert.equal(v, a[x * n + y]);
    }
  }
  assert.ok(createWorld(16, 1, 'pair').s.every((a) => a.every((v) => v < 2)));
  const soft = ['calm', 'lagoon', 'ember'];
  for (const name of soft) assert.ok(even(PALETTES[name]) && even(wheel(PALETTES[name], 16)), name);
  for (const name of Object.keys(PALETTES)) if (!soft.includes(name)) assert.equal(effectiveRate(240, name, '0', true), 6, name);
  assert.equal(effectiveRate(240, 'calm', '0', true), 240);
  for (const view of ['all', 'move', 'trail']) assert.equal(effectiveRate(12, 'calm', view, true), 6);
  assert.equal(effectiveRate(60, 'contrast', 'all', false), 60);
}
// демонстрація мета-рівня рахує те саме, що й дослід
import { readFileSync } from 'node:fs';
import { evaluate, layers } from './ladder.mjs';
import { score, apply } from '../../src/trit/meta-core.mjs';
const meta = JSON.parse(readFileSync(new URL('../../src/trit/meta-data.json', import.meta.url)));
let passed = 0;
for (const t of meta.tasks) {
  const rules = [...t.below.map((r) => Int8Array.from(r)), apply(meta.P, Int8Array.from(t.below[2]))];
  const mine = score(rules, t.s, 3);
  assert.equal(mine, evaluate(rules, [0, 1, 2, 3].map((k) => layers(t.s * 10 + k, 5)), 3));
  if (mine >= meta.target) passed++;
}
assert.equal(passed, 12);
console.log('TRIT мета-рівень: збігається з дослідом, 12 із 20');
// правило-таблиця в модулі збігається з кроком дослідів
import { step as labStep, start } from './dyn.mjs';
{
  const table = Array.from({ length: 64 }, (_, i) => ((i * 7 + (i >> 3)) % 3) - 1), n = 32;
  const world = createWorld(n, 1), flat = start(5, n);
  for (let k = 0; k < 3; k++) world.s[k].set(flat.subarray(k * n * n, (k + 1) * n * n));
  let a = flat.slice(), b = new Uint8Array(a.length);
  for (let t = 0; t < 20; t++) { tick(world, { r: 1, moore: true, table, threshold: 1, back: 0, gate: 0, dir: [1, 1, 1] }); labStep(a, b, table, n); [a, b] = [b, a]; }
  assert.deepEqual(Uint8Array.from([...world.s[0], ...world.s[1], ...world.s[2]]), a);
  console.log('TRIT правило-таблиця: збігається з дослідами');
}
// таблиці по осях і звʼязки (кільце, ієрархія, незалежні) збігаються з кроком E4
{
  const e4 = (await import('node:fs')).readFileSync(new URL('./e4.mjs', import.meta.url), 'utf8');
  const make = new Function('BK', e4.slice(e4.indexOf('function make'), e4.indexOf('if (!isMainThread)')) + 'return make;')((c) => (c < 2 ? c : c < 4 ? 2 : 3));
  const n = 24, tables = [0, 1, 2].map((k) => Array.from({ length: 64 }, (_, i) => ((i * (5 + k) + (i >> 2)) % 3) - 1));
  for (const link of ['c', 'h', 'i']) {
    const world = createWorld(n, 1), f = make(link, Int8Array.from(tables.flat()), n);
    let a = start(9, n), b = new Uint8Array(a.length);
    for (let k = 0; k < 3; k++) world.s[k].set(a.subarray(k * n * n, (k + 1) * n * n));
    for (let t = 0; t < 20; t++) { tick(world, { r: 1, moore: true, tables, link, threshold: 1, back: 0, gate: 0, dir: [1, 1, 1] }); f(a, b); [a, b] = [b, a]; }
    assert.deepEqual(Uint8Array.from([...world.s[0], ...world.s[1], ...world.s[2]]), a, link);
  }
  console.log('TRIT таблиці по осях і звʼязки: збігаються з дослідами');
}
// кожна швидкість і палітра з пресетів є серед варіантів у trit.html
{
  const src = readFileSync(new URL('../../src/trit/presets.mjs', import.meta.url), 'utf8'), html = readFileSync(new URL('../../trit.html', import.meta.url), 'utf8');
  const select = (id) => html.match(new RegExp(`<select id="${id}">(.*?)</select>`))[1];
  const looks = [...src.matchAll(/look\('(\w+)', (\d+)/g)];
  assert.ok(looks.length >= 8);
  for (const [, palette, speed] of looks) {
    assert.ok(select('speed').includes(`>${speed}</option>`), `швидкість ${speed}`);
    assert.ok(select('palette').includes(`value="${palette}"`), palette);
  }
}
// нові родини: тритові кроки, еталонні переходи Generations і довгого циклу, симетрія
{
  const { createCycle, cycleState, cycleIndex } = await import('../../src/trit/core.mjs');
  const { PALETTES, even, wheel } = await import('../../src/trit/look.mjs');
  for (const L of [8, 16]) {
    assert.ok(even(wheel(PALETTES.calm, L)));
    for (let i = 0; i < L; i++) {
      const a = cycleState(i), b = cycleState((i + 1) % L);
      assert.equal(a.filter((q, k) => q !== b[k]).length, 1, `${L}:${i}`);
      assert.ok(a.every((q, k) => cycDist(q, b[k]) <= 1));
      assert.equal(cycleIndex(a[0], a[1]), i);
    }
  }
  // еталон: прямий перерахунок за означенням
  const n = 20, around = (f, i) => { let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && f(((((i / n) | 0) + dy + n) % n) * n + (((i % n) + dx + n) % n))) c++; return c; };
  const base = { r: 1, moore: true, threshold: [2, 2, 2], back: [0, 0, 0], gate: 0, dir: [1, 1, 1] };
  const g = createWorld(n, 4);
  for (let t = 0; t < 10; t++) {
    const was = g.s.map((a) => a.slice()); tick(g, { ...base, gen: { b: '2', s: '345' } });
    was.forEach((a, k) => a.forEach((q, i) => {
      const c = around((j) => a[j] === 1, i);
      assert.equal(g.s[k][i], q === 0 ? (c === 2 ? 1 : 0) : q === 1 ? ([3, 4, 5].includes(c) ? 1 : 2) : (q + 1) % 4);
    }));
  }
  for (const L of [8, 16]) {
    const y = createCycle(n, 4, 'random', L), read = () => Array.from({ length: n * n }, (_, i) => cycleIndex(y.s[0][i], y.s[1][i]));
    for (let t = 0; t < 30; t++) {
      const was = read(); tick(y, { ...base, cycle: L });
      read().forEach((v, i) => { const next = (was[i] + 1) % L; assert.equal(v, around((j) => was[j] === next, i) >= 2 ? next : was[i]); });
    }
  }
  const m = createCycle(n, 2, 'kaleido', 8);
  for (let t = 0; t < 30; t++) tick(m, { ...base, cycle: 8 });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) assert.equal(m.s[0][y * n + x], m.s[0][x * n + (n - 1 - y)]);
}
console.log('TRIT нові родини: збігаються з означеннями');
// пошук: відсів відкидає завмерле й шум, пропускає спіралі; мутації лишаються в межах
{
  const { evaluate, mutate, randomGenome, ruleOf } = await import('../../src/trit/evolve.mjs');
  const { rng } = await import('../../src/trit/core.mjs');
  const g = { kind: 'cycle', r: 2, moore: true, thr: 3, back: 0, L: 16, b: '', s: '', init: 'vortex', seed: 99, palette: 'calm' };
  assert.equal(evaluate(g).why, '');
  assert.equal(evaluate({ ...g, kind: 'threshold', thr: 15, init: 'blocks' }).why, 'завмерло');
  assert.equal(evaluate({ ...g, kind: 'threshold', r: 1, thr: 1, back: 1, init: 'random' }).why, 'шум');
  const r = rng(3);
  let x = randomGenome(r);
  for (let i = 0; i < 500; i++) {
    x = i % 10 ? mutate(x, r) : randomGenome(r);
    assert.ok(x.r >= 1 && x.r <= 3 && x.thr >= 1 && x.thr <= 15 && x.back >= 0 && x.back <= 15 && [8, 16].includes(x.L), JSON.stringify(x));
    assert.ok(/^\d{0,9}$/.test(x.b) && /^\d{0,9}$/.test(x.s) && ruleOf(x).r === x.r);
  }
}
console.log('TRIT пошук: відсів і мутації в межах');
// геометричні старти: фази в межах, чотири фази й довгий цикл
{
  const { createCycle, cycleIndex } = await import('../../src/trit/core.mjs');
  for (const init of ['grid', 'giant', 'galaxy']) {
    assert.ok(createWorld(64, 1, init).s.every((a) => a.every((v) => v < 4) && new Set(a).size === 4), init);
    const w = createCycle(64, 1, init, 16);
    assert.equal(new Set(Array.from({ length: 4096 }, (_, i) => cycleIndex(w.s[0][i], w.s[1][i]))).size, 16, init);
  }
}
console.log('TRIT геометричні старти: усі фази на місці');
// порогове правило проти прямого означення, зокрема біля країв і зі стінами
for (const wall of [false, true]) {
  const n = 17, r = 3, w = createWorld(n, 8);
  for (let t = 0; t < 8; t++) {
    const was = w.s.map((a) => a.slice()); tick(w, { r, moore: false, threshold: [3, 3, 3], back: [4, 4, 4], gate: 0, dir: [1, -1, 1], wall });
    was.forEach((a, k) => a.forEach((q, i) => {
      const dir = [1, -1, 1][k]; let f = 0, b = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (!(dx || dy) || Math.abs(dx) + Math.abs(dy) > r) continue;
        let x = (i % n) + dx, y = ((i / n) | 0) + dy;
        if (wall && (x < 0 || y < 0 || x >= n || y >= n)) continue;
        const v = a[((y + n) % n) * n + ((x + n) % n)];
        if (v === step(q, dir)) f++; else if (v === step(q, -dir)) b++;
      }
      assert.equal(w.s[k][i], step(q, f >= 3 ? dir : b >= 4 ? -dir : 0));
    }));
  }
}
console.log('TRIT порогове правило: збігається з означенням');
// пресети: кожен пресет у групі існує, а кожен пресет «Краси» має мініатюру
{
  const { BEAUTY, GROUPS, KALEIDO, PRESETS } = await import('../../src/trit/presets.mjs');
  for (const id of GROUPS.flatMap((g) => g[1])) assert.ok(PRESETS[id], id);
  for (const id of [...BEAUTY, ...KALEIDO]) assert.ok(readFileSync(new URL(`../../src/trit/thumbs/${id}.png`, import.meta.url)).length > 100, id);
}
console.log('TRIT пресети та мініатюри: на місці');
// калейдоскоп, рельєф і постер
{
  const { PALETTES, effectiveRate, foldMap, lightMap, poster, wheel } = await import('../../src/trit/look.mjs');
  const n = 16;
  for (const folds of [2, 4, 8]) {
    const m = foldMap(n, folds), at = (x, y) => m[y * n + x];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      assert.equal(at(x, y), at(n - 1 - x, y));
      if (folds >= 4) assert.equal(at(x, y), at(x, n - 1 - y));
      if (folds === 8) assert.equal(at(x, y), at(y, x));
      assert.equal(at(m[y * n + x] % n, (m[y * n + x] / n) | 0), at(x, y));
    }
  }
  assert.ok(lightMap(new Uint8Array(256).fill(3), 16, 16).every((v) => Math.abs(v - 1) < 1e-6));
  // фази ростуть управо (світліше ліворуч згори) або вліво (темніше)
  const ramp = Uint8Array.from({ length: 256 }, (_, i) => i % 16);
  assert.ok(lightMap(ramp, 16, 16)[8 * 16 + 8] < 1 && lightMap(ramp.map((v) => 15 - v), 16, 16)[8 * 16 + 8] > 1);
  assert.equal(effectiveRate(12, 'calm', '0', true, true), 6);
  // однорідне поле дає однорідний постер; межа двох фаз лежить посередині
  const colors = wheel(PALETTES.calm, 4), flat = poster(new Uint8Array(64).fill(2), 8, colors, { size: 32 });
  for (let i = 0; i < flat.length; i += 4) assert.deepEqual([...flat.slice(i, i + 3)], colors[2]);
  const half = poster(Uint8Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 0 : 1)), 8, colors, { size: 64, wall: true });
  assert.deepEqual([...half.slice(30 * 4, 30 * 4 + 3)], colors[0]);
  assert.deepEqual([...half.slice(33 * 4, 33 * 4 + 3)], colors[1]);
}
console.log('TRIT калейдоскоп, рельєф і постер: на місці');
// контури вітража: лінії лише на межах скелець; палітри калейдоскопів є в меню
{
  const { leadMap, piece } = await import('../../src/trit/look.mjs');
  assert.ok(leadMap(new Uint8Array(64).fill(2), 8, 4).every((v) => v === 1));
  const half = leadMap(Uint8Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 0 : 1)), 8, 4, true);
  assert.ok(half.every((v, i) => (i % 8 === 3 ? v < 1 : v === 1)));
  assert.equal(piece(7, 16), 1);
  assert.ok(leadMap(Uint8Array.from({ length: 64 }, (_, i) => i % 4), 8, 16).every((v) => v === 1));
}
console.log('TRIT контури вітража: на межах');
// орнамент: плитка без швів і те саме слово дає той самий візерунок
{
  const { poster, wheel, PALETTES } = await import('../../src/trit/look.mjs');
  const { fromWord, WORD_PRESETS } = await import('../../src/trit/ornament.mjs');
  const { PRESETS } = await import('../../src/trit/presets.mjs');
  const n = 16, size = 64, k = size / n, colors = wheel(PALETTES.jewel, 8), opts = { size, shaded: true, lead: true, gradient: true };
  const field = Uint8Array.from({ length: n * n }, (_, i) => ((i * 7 + ((i / n) | 0) * 3) ^ (i >> 2)) % 8);
  const rolled = Uint8Array.from({ length: n * n }, (_, i) => field[((((i / n) | 0) + 5) % n) * n + ((i % n) + 3) % n]);
  const base = poster(field, n, colors, opts), moved = poster(rolled, n, colors, opts);
  // зсув поля по тору лише зсуває плитку: на її краях немає нічого особливого
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++)
    assert.ok(Math.abs(moved[(y * size + x) * 4 + c] - base[(((y + 5 * k) % size) * size + ((x + 3 * k) % size)) * 4 + c]) <= 1, 'шов у плитці');
  // дзеркальні симетрії: протилежні краї однакові (без контурів і рельєфу, що мають напрям)
  for (const folds of [2, 4, 8]) {
    const m = poster(field, n, colors, { size, folds });
    for (let y = 0; y < size; y++) assert.deepEqual([...m.slice(y * size * 4, y * size * 4 + 3)], [...m.slice((y * size + size - 1) * 4, (y * size + size) * 4 - 1)]);
  }
  assert.deepEqual(fromWord('Оксана'), fromWord('  оКСАНА '));
  assert.notDeepEqual(fromWord('Оксана'), fromWord('Олег'));
  for (const id of WORD_PRESETS) assert.ok(PRESETS[id][5].warm && ['random', 'blocks'].includes(PRESETS[id][3]), id);
}
console.log('TRIT орнамент: без швів, слово відтворюване');
// вектор: петлі покривають рівно свої точки, а кожна межа проведена один раз
{
  const { loops, chains, svg } = await import('../../src/trit/vector.mjs');
  const S = 24;
  for (let seed = 1; seed <= 20; seed++) {
    let r = seed; const cls = Uint8Array.from({ length: S * S }, () => { r = (Math.imul(r, 48271) >>> 0) % 2147483647; return (r >>> 7) % 3; });
    for (const [k, list] of loops(cls, S)) {
      let area = 0;
      for (const l of list) l.forEach(([x, y], i) => { const [u, v] = l[(i + 1) % l.length]; assert.equal(Math.abs(u - x) + Math.abs(v - y), 1); area += (x * v - u * y) / 2; });
      assert.equal(area, cls.filter((c) => c === k).length, 'площа класу');
    }
    let borders = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) borders += (x && cls[y * S + x] !== cls[y * S + x - 1] ? 1 : 0) + (y && cls[y * S + x] !== cls[(y - 1) * S + x] ? 1 : 0);
    const seen = new Set();
    let steps = 0;
    for (const { points } of chains(cls, S)) for (let i = 1; i < points.length; i++) { seen.add([points[i - 1], points[i]].map(String).sort().join()); steps++; }
    assert.equal(steps, borders); assert.equal(seen.size, borders);
  }
  const half = Uint8Array.from({ length: S * S }, (_, i) => (i % S < 12 ? 0 : 1)), colors = [[1, 2, 3], [4, 5, 6]];
  const out = svg({ cls: half, lines: half, S, colors, fill: false });
  assert.match(out, /^<\?xml[\s\S]*<path fill="none"[\s\S]*<\/svg>\n$/);
  assert.ok(!out.includes('NaN') && !out.includes('rgb('));
  assert.ok(svg({ cls: half, lines: half, S, colors }).includes('rgb(4,5,6)'));
}
console.log('TRIT вектор: площі та межі сходяться');
// петля відео: точний період або плавний перехід без стрибка
{
  const { loopPlan, hourPalette } = await import('../../src/trit/loop.mjs');
  const { PALETTES } = await import('../../src/trit/look.mjs');
  const opts = { want: 60, fade: 12, longest: 180 };
  const exact = loopPlan(Array.from({ length: 100 }, (_, i) => (i < 5 ? `p${i}` : `c${(i - 5) % 8}`)), opts);
  assert.equal(exact.period, 8);
  assert.equal(exact.frames.length % 8, 0);
  assert.ok(exact.frames.every((f, t) => f.a === 5 + (t % 8)));
  const none = loopPlan(Array.from({ length: 100 }, (_, i) => `x${i}`), opts);
  assert.equal(none.period, 0);
  assert.equal(none.frames.length, 60);
  // після останнього кадру (59) іде той, що справді за ним (60), а далі суміш повертається на початок
  assert.deepEqual(none.frames[59], { a: 59 });
  assert.deepEqual(none.frames[0], { a: 60, b: 0, mix: 0 });
  assert.deepEqual(none.frames[12], { a: 12 });
  for (let h = 0; h < 24; h++) assert.ok(PALETTES[hourPalette(h)]);
}
console.log('TRIT петля відео: без стрибка');
// стилі та мандала
{
  const { mirrored, MANDALA, noise } = await import('../../src/trit/art.mjs');
  const { poster, wheel, PALETTES } = await import('../../src/trit/look.mjs');
  const { createWorld, tick } = await import('../../src/trit/core.mjs');
  const { BASE } = await import('../../src/trit/presets.mjs');
  const n = 16, field = Uint8Array.from({ length: n * n }, (_, i) => ((i % n) >> 2) + (((i / n) | 0) >> 2)), colors = wheel(PALETTES.jewel, 8);
  const pics = ['lines', 'ink', 'water', 'gold'].map((style) => poster(field, n, colors, { size: 48, style, folds: 4 }).join());
  assert.equal(new Set(pics).size, 4);
  assert.equal(poster(field, n, colors, { size: 48, style: 'water', folds: 4 }).join(), pics[2]);
  assert.ok(Math.abs(noise(0.3, 2, n, 8, 1) - noise(0.3 + n, 2 - n, n, 8, 1)) < 1e-9);
  // усі правила мандали зберігають 8-кратну симетрію мазка
  for (const { rule } of Object.values(MANDALA)) {
    const p = { ...structuredClone(BASE), ...rule }, w = createWorld(32, 1, 'random');
    for (const s of w.s) s.fill(0);
    for (const [x, y] of mirrored(9, 13, 32, 8)) for (const s of w.s) s[y * 32 + x] = 1;
    for (const [x, y] of mirrored(10, 13, 32, 8)) for (const s of w.s) s[y * 32 + x] = 1;
    for (let t = 0; t < 30; t++) tick(w, p);
    for (const s of w.s) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) for (const [u, v] of mirrored(x, y, 32, 8)) assert.equal(s[v * 32 + u], s[y * 32 + x]);
  }
}
console.log('TRIT стилі та мандала: симетрія зберігається');
// у рівній плямі контурів немає, якою б не була фаза
{
  const { poster, wheel, classGrid, PALETTES } = await import('../../src/trit/look.mjs');
  for (const L of [4, 8, 16]) for (let v = 0; v < L; v++) {
    const field = new Uint8Array(64).fill(v), colors = wheel(PALETTES.jewel, L);
    assert.equal(new Set(classGrid(field, 8, L, { S: 32 }).pieces).size, 1);
    const pic = poster(field, 8, colors, { size: 32, lead: true });
    for (let i = 0; i < pic.length; i += 4) assert.deepEqual([...pic.slice(i, i + 3)], colors[v]);
  }
}
console.log('TRIT контури: хибних ліній немає');
// звук: лише ноти ладу, тиша без змін
{
  const { SCALE, notes } = await import('../../src/trit/sound.mjs');
  const n = 24, still = new Uint8Array(n * n);
  assert.deepEqual(notes(still, still.slice(), n), []);
  for (let seed = 1; seed < 30; seed++) {
    const next = Uint8Array.from(still, (_, i) => ((i * seed) % 7 === 0 ? 1 : 0)), list = notes(still, next, n);
    assert.ok(list.length && list.length <= 3);
    assert.ok(list.every((v) => SCALE.includes(v.freq) && v.gain <= 0.12 && Math.abs(v.pan) <= 1));
  }
}
console.log('TRIT звук: у ладу');
// рукоділля: лічба хрестиків і замкнена 3D-модель
{
  const { chart, stl } = await import('../../src/trit/craft.mjs');
  const n = 12, pieces = Uint8Array.from({ length: n * n }, (_, i) => (i % n < 6 ? 1 : 2));
  assert.deepEqual(chart(pieces, n, n).counts, [0, 72, 72, 0]);
  assert.deepEqual(chart(pieces, n, 6).counts, [0, 18, 18, 0]);
  const phases = Uint8Array.from({ length: n * n }, (_, i) => (i * 5) % 8), bytes = stl(phases, n, 8), view = new DataView(bytes.buffer), count = view.getUint32(80, true);
  assert.equal(bytes.length, 84 + 50 * count);
  // кожне напрямлене ребро має рівно одне зустрічне, а обʼєм додатний: тіло замкнене і нормалі назовні
  const edges = new Map();
  let volume = 0;
  for (let t = 0; t < count; t++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((j) => view.getFloat32(84 + 50 * t + 12 + 12 * k + 4 * j, true)));
    for (let k = 0; k < 3; k++) { const key = `${p[k]}>${p[(k + 1) % 3]}`; edges.set(key, (edges.get(key) || 0) + 1); }
    const [a, b, c] = p;
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  for (const [key, c] of edges) { assert.equal(c, 1); assert.equal(edges.get(key.split('>').reverse().join('>')), 1, 'дірка в моделі'); }
  assert.ok(volume > 100 * 100 * 2 && volume < 100 * 100 * 6, `обʼєм ${volume}`);
}
console.log('TRIT рукоділля: схема та замкнена модель');
// соти: шість сусідів, відома сніжинка і точна симетрія
{
  const { HEX_RULES, board, createHex, tickHex, orbit, pixelMap } = await import('../../src/trit/hex.mjs');
  const b = board(5);
  assert.equal(b.cells.length, 91);
  assert.equal([...b.near.slice(b.at(0, 0) * 6, b.at(0, 0) * 6 + 6)].filter((j) => j >= 0).length, 6);
  const flake = createHex(8, HEX_RULES.snow, 1), frozen = () => flake.s.reduce((a, v) => a + v, 0);
  tickHex(flake, HEX_RULES.snow); assert.equal(frozen(), 7);
  tickHex(flake, HEX_RULES.snow); assert.equal(frozen(), 13);
  for (const rule of Object.values(HEX_RULES)) for (const sym of [6, 12]) {
    const w = createHex(16, rule, 5, sym);
    for (let t = 0; t < 40; t++) tickHex(w, rule);
    w.cells.forEach(([q, r], i) => { for (const [x, y] of orbit(q, r, sym)) assert.equal(w.s[w.at(x, y)], w.s[i]); });
    const again = createHex(16, rule, 5, sym);
    for (let t = 0; t < 40; t++) tickHex(again, rule);
    assert.deepEqual(again.s, w.s);
  }
  const map = pixelMap(board(5), 110);
  assert.equal(map[55 * 110 + 55], b.at(0, 0));
  assert.equal(map[0], -1);
  assert.equal(new Set(map).size, 92, 'кожну клітину видно');
}
console.log('TRIT соти: симетрія точна');
// ілюзії: три грані в кожному кубі, спіраль без шва
{
  const { cubeMap, spiralMap, spiralFrame } = await import('../../src/trit/illusion.mjs');
  const { cell, face } = cubeMap(3, 210), tally = new Map();
  cell.forEach((i, k) => { if (i >= 0) { if (!tally.has(i)) tally.set(i, [0, 0, 0]); tally.get(i)[face[k]]++; } });
  assert.equal(tally.size, 37);
  for (const faces of tally.values()) assert.ok(Math.min(...faces) > 0.8 * Math.max(...faces), `грані ${faces}`);
  const size = 200, map = spiralMap(size, 6, 2);
  // по обидва боки розрізу кута (ліворуч від центру) координати різняться на цілі повтори
  for (let x = 0; x < 60; x++) for (const a of [map.u, map.v]) {
    const above = a[99 * size + x], below = a[100 * size + x], d = below - above;
    assert.ok(Math.abs(d - Math.round(d)) < 0.08, `шов ${d}`);
  }
  const n = 8, source = Uint8ClampedArray.from({ length: n * n * 4 }, (_, i) => (i * 37) % 251), out = new Uint8ClampedArray(size * size * 4);
  const a = spiralFrame(map, source, n, 0, out).slice(), b = spiralFrame(map, source, n, 0.3, out);
  assert.notDeepEqual(a, b);
}
console.log('TRIT ілюзії: куби та спіраль');
// риби: замощення без щілин, усі однакові, зграя повторюється
{
  const { fishFrame, schoolTick, SCHOOL } = await import('../../src/trit/illusion.mjs');
  const color = (j, k) => [[226, 217, 226], [98, 118, 186], [47, 20, 54]][(((k - j) % 3) + 3) % 3];
  const size = 480, a = fishFrame(size, { cols: 4, color }), area = new Map(), border = new Set();
  a.id.forEach((key, i) => {
    area.set(key, (area.get(key) || 0) + 1);
    const x = i % size, y = (i / size) | 0;
    if (x === 0 || y === 0 || x === size - 1 || y === size - 1) border.add(key);
  });
  const inner = [...area].filter(([key]) => !border.has(key)).map(([, n]) => n);
  assert.ok(inner.length > 8 && Math.min(...inner) > 0.97 * Math.max(...inner), `площі ${Math.min(...inner)}…${Math.max(...inner)}`);
  const b = fishFrame(size, { cols: 4, shift: 3, color });
  let differ = 0;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) differ++;
  assert.ok(differ < a.data.length * 0.005, `різниця ${differ}`);
  const s = Uint8Array.from({ length: SCHOOL * SCHOOL }, (_, i) => (i * 7) % 3), t = schoolTick(s);
  assert.ok(t.every((v, i) => v === s[i] || v === (s[i] + 1) % 3));
}
console.log('TRIT риби: без щілин');
// коло: згортання оборотне, шестикутники мають по шість взаємних сусідів
{
  const { fold, unfold, tiles, circleTick, circleFrame, EDGE } = await import('../../src/trit/circle.mjs');
  for (let i = 0; i < 300; i++) {
    const r = 0.98 * Math.sqrt(((i * 97) % 300) / 300), a = i * 2.4, x = r * Math.cos(a), y = r * Math.sin(a), ops = [];
    const f = fold(x, y, ops), [u, v] = unfold(f.x, f.y, ops);
    assert.ok(Math.hypot(u - x, v - y) < 1e-6);
    assert.ok(f.y >= 0 && Math.atan2(f.y, f.x) <= Math.PI / 6 + 1e-6);
  }
  const grid = tiles(0.97);
  assert.ok(grid.list.length > 50);
  grid.list.forEach((t, i) => { for (const j of t.near) assert.ok(grid.list[j].near.includes(i), 'сусідство взаємне'); });
  grid.list.filter((t) => Math.hypot(t.x, t.y) < 0.7).forEach((t) => assert.equal(new Set(t.near).size, 6));
  assert.ok(EDGE > 0 && EDGE < 1);
  const s = Uint8Array.from(grid.list, (_, i) => i % 3);
  assert.ok(circleTick(grid, s).every((v, i) => v === s[i] || v === (s[i] + 1) % 3));
  const color = (i, depth) => (depth % 2 ? [[200, 0, 0], [0, 200, 0]] : [[0, 0, 200], [200, 200, 0]]);
  assert.equal(circleFrame(64, grid, { color }).length, 64 * 64 * 4);
}
console.log('TRIT коло: замощення замкнене');
