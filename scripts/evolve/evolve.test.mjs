import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOps, run, zadd, zsub, mulberry32, NINSTR } from './vm.mjs';
import { TRAIN, HELD } from './tasks.mjs';
import { MU0, RHO0, META, founders, mutateProg, mutateMu, MAX_PROG, MAX_GENES } from './mutator.mjs';
import { evolve } from './world.mjs';
import { search } from './transfer.mjs';

const instr = (op, d, s1, s2) => op * 64 + d * 16 + s1 * 4 + s2;

test('Z4: додавання й віднімання взаємно обернені для всіх пар', () => {
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) assert.equal(zsub(zadd(a, b), b), a);
});

test('ρ з однієї інструкції розв’язує відповідну задачу', () => {
  const T = makeOps('subit'), out = new Uint8Array(64);
  run(T, [instr(3, 3, 0, 1)], out);
  assert.deepEqual(out, TRAIN.find((t) => t.name === 'xor').target);
  run(T, [instr(7, 3, 0, 1)], out);
  assert.deepEqual(out, HELD.find((t) => t.name === 'zsub').target);
});

test('ρ0 не розв’язує жодної задачі', () => {
  const out = run(makeOps('subit'), RHO0, new Uint8Array(64));
  for (const t of [...TRAIN, ...HELD]) assert.notDeepEqual(out, t.target, t.name);
});

test('мутації тримаються в межах; μ змінюється лише через META', () => {
  const rng = mulberry32(7);
  let prog = RHO0, mu = founders(rng)[0];
  for (let i = 0; i < 20000; i++) {
    mu = mutateMu(rng, mu); prog = mutateProg(rng, mu, prog);
    assert.ok(prog.length >= 1 && prog.length <= MAX_PROG);
    assert.ok(mu.length >= 1 && mu.length <= MAX_GENES);
    assert.ok(prog.every((c) => c >= 0 && c < NINSTR));
  }
  assert.ok(MU0.every((g) => g.kind !== META));
  assert.equal(mutateMu(rng, MU0), MU0);
});

const small = { steps: 300, n0: 100, cap: 200, grid: 4, sample: 5 };
test('прогін детермінований', () => {
  assert.deepEqual(evolve('M', 3, small), evolve('M', 3, small));
});

test('тінь відтворює кількість народжень пари', () => {
  const m = evolve('M', 4, small), s = evolve('S', 4, small, m.births);
  assert.deepEqual(s.births, m.births);
});

test('зміна задач детермінована й змінює хід еволюції', () => {
  const cfg = { ...small, shift: 50 };
  assert.deepEqual(evolve('M', 5, cfg), evolve('M', 5, cfg));
  assert.notDeepEqual(evolve('M', 5, cfg).births, evolve('M', 5, small).births);
});

test('пошук знаходить просту задачу', () => {
  const T = makeOps('subit');
  assert.ok(search(T, MU0, HELD.find((t) => t.name === 'nor').target, 1, 100000) < 100000);
});

test('потік задач: складені задачі нові й не з HELD', async () => {
  const { makeStream } = await import('./stream.mjs');
  const { TRAIN, HELD } = await import('./tasks.mjs');
  const s = makeStream(mulberry32(1)), seen = new Set(TRAIN.map((t) => t.target.join()));
  for (let i = 0; i < 300; i++) {
    const t = s.harder(TRAIN[i % TRAIN.length]);
    if (!t) continue;
    assert.ok(!seen.has(t.target.join()));
    assert.ok(!HELD.some((h) => h.target.join() === t.target.join()));
    seen.add(t.target.join());
  }
});

test('колонії: детерміновано, пробні задачі не з HELD', async () => {
  const { runColonies, probes } = await import('./colonies.mjs');
  const { HELD } = await import('./tasks.mjs');
  for (const t of probes(3, 40)) assert.ok(!HELD.some((h) => h.target.join() === t.join()));
  const cfg = { rounds: 2, round: 50, colonies: 4, replace: 1 };
  assert.deepEqual(runColonies(5, 'select', cfg), runColonies(5, 'select', cfg));
});
