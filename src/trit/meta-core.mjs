// Демонстрація R5: той самий крок і та сама оцінка, що в scripts/trit/ladder.mjs, але без Node.
import { initial } from '../../scripts/trit/lab.mjs';
export const N = 32, N2 = N * N;
const BUCKET = [0, 1, 2, 2, 3, 3, 3, 3, 3];
const NB = new Int32Array(N2 * 8);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let j = (y * N + x) * 8;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) NB[j++] = ((y + dy + N) % N) * N + ((x + dx + N) % N);
}
// оператор P: правило′(d, A, B) = ω(правило(π(d), σ(A), τ(B)))
export const apply = (op, rule) => Int8Array.from({ length: 64 }, (_, i) => op.omega[rule[op.pi[i >> 4] * 16 + op.sigma[(i >> 2) & 3] * 4 + op.tau[i & 3]] + 1]);

export function world(rules, seed) {
  const init = Array.from({ length: rules.length + 1 }, (_, k) => initial(seed * 16 + k, N)[0]);
  return { rules, env: init[rules.length], cur: init.slice(0, -1), nxt: rules.map(() => new Uint8Array(N2)), t: 0 };
}
export function step(w) {
  for (let a = 0; a < w.rules.length; a++) {
    const s = w.cur[a], prev = a ? w.cur[a - 1] : w.env, rule = w.rules[a], out = w.nxt[a];
    for (let i = 0; i < N2; i++) {
      const q = s[i], up = (q + 1) & 3, down = (q + 3) & 3;
      let f = 0, b = 0;
      for (let j = i * 8, end = j + 8; j < end; j++) { const v = s[NB[j]]; if (v === up) f++; else if (v === down) b++; }
      out[i] = (q + rule[((prev[i] - q) & 3) * 16 + BUCKET[f] * 4 + BUCKET[b]] + 4) & 3;
    }
  }
  const x = w.cur; w.cur = w.nxt; w.nxt = x; w.t++;
}
// клітини, де залежність верхнього шару від попереднього виконується
export function hits(w, offset) {
  const top = w.cur[w.cur.length - 1], below = w.cur[w.cur.length - 2];
  return Uint8Array.from({ length: N2 }, (_, i) => (((top[i] - below[i]) & 3) === offset ? 1 : 0));
}
// Оцінка за протоколом: останні 8 з 32 тактів, 4 початкові стани.
export function score(rules, s, offset) {
  let total = 0;
  for (let k = 0; k < 4; k++) {
    const w = world(rules, s * 10 + k);
    for (let t = 0; t < 32; t++) { step(w); if (t >= 24) total += hits(w, offset).reduce((a, v) => a + v, 0) / N2; }
  }
  return total / 32;
}
