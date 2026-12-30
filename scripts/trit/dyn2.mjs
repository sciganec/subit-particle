// R3b: міри, що мають позитивні еталони. Працюють із будь-яким синхронним кроком f(стан, вихід).
import { deflateSync } from 'node:zlib';
import { rng } from './lab.mjs';
const n = 128, N = n * n;
const nb = (s, x, y, pred) => { let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && pred(s[((y + dy + n) % n) * n + ((x + dx + n) % n)])) c++; return c; };
const lift = (f) => (s, o) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[y * n + x] = f(s, x, y, s[y * n + x]); };
const life = (B, S) => lift((s, x, y, q) => { const c = nb(s, x, y, (v) => v === 1); return q ? (S.includes(c) ? 1 : 0) : B.includes(c) ? 1 : 0; });
const bin = (seed, p = 0.5) => { const r = rng(seed); return Uint8Array.from({ length: N }, () => (r() < p ? 1 : 0)); };
const multi = (seed, k) => { const r = rng(seed); return Uint8Array.from({ length: N }, () => (r() * k) | 0); };
const refs = {
  'Life +': [life([3], [2, 3]), (s) => bin(s, 0.35)],
  'HighLife +': [life([3, 6], [2, 3]), (s) => bin(s, 0.35)],
  'BriansBrain +': [lift((s, x, y, q) => (q === 1 ? 2 : q === 2 ? 0 : nb(s, x, y, (v) => v === 1) === 2 ? 1 : 0)), (s) => bin(s, 0.3)],
  'spirals313 +': [lift((s, x, y, q) => (nb(s, x, y, (v) => v === (q + 1) % 3) >= 3 ? (q + 1) % 3 : q)), (s) => multi(s, 3)],
  'Seeds -': [life([2], []), (s) => bin(s, 0.2)],
  'majority -': [lift((s, x, y, q) => (nb(s, x, y, (v) => v === 1) + q >= 5 ? 1 : 0)), (s) => bin(s)],
  'maze -': [life([3], [1, 2, 3, 4, 5]), (s) => bin(s, 0.3)],
  'random-rule -': [(() => { const r = rng(3), t = Uint8Array.from({ length: 36 }, () => (r() * 4) | 0); return lift((s, x, y, q) => t[q * 9 + nb(s, x, y, (v) => v === (q + 1) % 4)]); })(), (s) => multi(s, 4)],
};
const zlen = (a) => deflateSync(a).length;
export function features(f, init, seed, warm = 400) {
  let s = init(seed), o = new Uint8Array(s.length);
  const go = () => { f(s, o); [s, o] = [o, s]; };
  for (let t = 0; t < warm; t++) go();
  let tw = s.slice(), two = new Uint8Array(s.length);
  tw[(rng(seed + 1)() * s.length) | 0] ^= 1;
  const mask = () => { const a = s.slice(); for (let t = 0; t < 12; t++) { go(); f(tw, two); [tw, two] = [two, tw]; } return a.map((v, i) => (v !== s[i] ? 1 : 0)); };
  const m1 = mask();
  for (let k = 0; k < 7; k++) mask();
  const m2 = mask();
  let c1 = 0, both = 0, dmg = 0;
  for (let i = 0; i < s.length; i++) { c1 += m1[i]; both += m1[i] & m2[i]; if (s[i] !== tw[i]) dmg++; }
  const a = c1 / s.length, r = rng(9), rand = m1.map(() => (r() < a ? 1 : 0));
  return { a, cl: a ? zlen(m1) / zlen(rand) : 0, turn: c1 ? 1 - both / c1 : 0, dmg: dmg / s.length };
}
// Означення з PROTOCOL_R3b: рухомі локалізовані зміни.
export const penalty = (x) => (x.a < 0.005 ? (0.005 - x.a) * 100 + 1 : 0) + Math.max(0, x.a - 0.2) + Math.max(0, x.cl - 0.8) + Math.max(0, 0.75 - x.turn);
export const good = (x) => penalty(x) === 0;
export { refs, n };
