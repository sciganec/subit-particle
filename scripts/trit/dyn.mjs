// R3: міри динаміки. Три осі з одним спільним правилом (64 трити), поле n×n, Мур r=1.
import { deflateSync } from 'node:zlib';
import { rng, initial } from './lab.mjs';
const BUCKET = [0, 1, 2, 2, 3, 3, 3, 3, 3];
const tables = new Map();
function nbTable(n) {
  if (!tables.has(n)) {
    const nb = new Int32Array(n * n * 8);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let j = (y * n + x) * 8;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) nb[j++] = ((y + dy + n) % n) * n + ((x + dx + n) % n);
    }
    tables.set(n, nb);
  }
  return tables.get(n);
}
export function step(s, out, rule, n) {
  const N = n * n, NB = nbTable(n);
  for (let a = 0; a < 3; a++) {
    const off = a * N, prev = ((a + 2) % 3) * N;
    for (let i = 0; i < N; i++) {
      const q = s[off + i], up = (q + 1) & 3, down = (q + 3) & 3;
      let f = 0, b = 0;
      for (let j = i * 8, end = j + 8; j < end; j++) { const v = s[off + NB[j]]; if (v === up) f++; else if (v === down) b++; }
      out[off + i] = (q + rule[((s[prev + i] - q) & 3) * 16 + BUCKET[f] * 4 + BUCKET[b]] + 4) & 3;
    }
  }
}
function hash(s) {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s[i], 16777619); b = Math.imul(b ^ (s[i] + 7), 2246822519); }
  return `${a >>> 0}.${b >>> 0}`;
}
const noiseSize = new Map();
function complexity(s) {
  if (!noiseSize.has(s.length)) { const r = rng(1); noiseSize.set(s.length, deflateSync(Uint8Array.from({ length: s.length }, () => (r() * 4) | 0)).length); }
  return deflateSync(s).length / noiseSize.get(s.length);
}
export function start(seed, n) { const [a, b, c] = initial(seed, n); return Uint8Array.from([...a, ...b, ...c]); }
// Після `warm` тактів: період у вікні (0 = повтору немає), стисливість, поширення збурення за `probe` тактів, активність.
export function measure(rule, seed, { n = 64, warm = 200, probe = 100, twin: withTwin = true } = {}) {
  let s = start(seed, n), o = new Uint8Array(s.length);
  const go = () => { step(s, o, rule, n); const t = s; s = o; o = t; };
  for (let t = 0; t < warm; t++) go();
  let twin = s.slice(), twinOut = new Uint8Array(s.length);
  const r = rng(seed + 99), cell = (r() * s.length) | 0;
  twin[cell] = (twin[cell] + 1) & 3;
  const seen = new Map([[hash(s), 0]]);
  let period = 0;
  for (let t = 1; t <= probe; t++) {
    go();
    if (withTwin) { step(twin, twinOut, rule, n); const x = twin; twin = twinOut; twinOut = x; }
    if (!period) { const k = hash(s); if (seen.has(k)) period = t - seen.get(k); else seen.set(k, t); }
  }
  let diff = 0, moved = 0;
  for (let i = 0; i < s.length; i++) if (s[i] !== twin[i]) diff++;
  const last = s.slice(); go();
  for (let i = 0; i < s.length; i++) if (s[i] !== last[i]) moved++;
  return { period, complexity: complexity(last), damage: withTwin ? diff / s.length : null, activity: moved / s.length };
}
// Зафіксоване в PROTOCOL_R3: без повтору у вікні, структурована (стисливість), не застигла.
export const penalty = (m) => (m.period ? 1 : 0) + Math.max(0, m.complexity - 0.85) + Math.max(0, 0.01 - m.activity) * 100;
export const interesting = (m) => penalty(m) === 0;
