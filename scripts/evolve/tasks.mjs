// Задачі. train — дають енергію під час еволюції; held — відкладені, бачить лише тест перенесення.
import { INPUTS, zadd, zsub, zshift } from './vm.mjs';
const task = (name, group, value, f) => ({ name, group, value, f, target: Uint8Array.from(INPUTS, ([a, b]) => f(a, b) & 63) });

export const TRAIN = [
  task('not', 'logic', 1, (a) => ~a),
  task('and', 'logic', 1, (a, b) => a & b),
  task('or', 'logic', 1, (a, b) => a | b),
  task('xor', 'logic', 2, (a, b) => a ^ b),
  task('equ', 'logic', 3, (a, b) => ~(a ^ b)),
  task('zshift', 'z4', 2, (a) => zshift(a)),
  task('zadd', 'z4', 3, zadd),
  task('inc', 'arith', 2, (a) => a + 1),
  task('add', 'arith', 3, (a, b) => a + b),
];
export const HELD = [
  task('andnot', 'logic', 1, (a, b) => a & ~b),
  task('nor', 'logic', 1, (a, b) => ~(a | b)),
  task('xor_and', 'logic', 1, (a, b) => (a & b) ^ (a | ~b)),
  task('zsub', 'z4', 1, zsub),
  task('zadd2', 'z4', 1, (a, b) => zadd(a, zadd(b, b))),
  task('sub', 'arith', 1, (a, b) => a - b),
  task('add_xor', 'arith', 1, (a, b) => (a + b) ^ a),
];
