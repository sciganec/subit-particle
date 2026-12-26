import test from 'node:test';
import assert from 'node:assert';
import { makeOps, run } from './vm.mjs';
import { TRAIN } from './tasks.mjs';
import { oracle, nops } from './lib.mjs';

test('ідеальна бібліотека розв\'язує кожну задачу TRAIN однією інструкцією', () => {
  const T = oracle(makeOps('subit'));
  assert.equal(nops(T), 19);
  TRAIN.forEach((task, i) => {
    const call = Uint16Array.from([(10 + i) * 64 + 3 * 16 + 1]); // r3 ← op(r0, r1)
    assert.deepEqual(run(T, call, new Uint8Array(64)), task.target, task.name);
  });
});
