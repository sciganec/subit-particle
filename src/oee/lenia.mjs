// oee.orbium: класична Lenia, згортка через FFT.
import { mulberry32, convolver, hashArrays, hashBytes, entropy, noveltyTracker, components } from './core.mjs';
import { ORBIUM } from './orbium.mjs';

export function create(seed, p = {}) {
  const params = { size: 256, R: 13, dt: 0.1, mu: 0.15, sigma: 0.015, mode: 'single', ...p };
  const n = params.size, rng = mulberry32(seed);
  const A = new Float32Array(n * n), prev = new Float32Array(n * n), U = new Float64Array(n * n), mask = new Uint8Array(n * n);
  const kernel = () => convolver(n, params.R, (r) => Math.exp(-((r - 0.5) ** 2) / (2 * 0.15 ** 2)));
  let conv = kernel(), tick = 0;
  const nov = noveltyTracker();
  // turns: поворот на 90° × k
  function stamp(cx, cy, turns = 0) {
    const h = ORBIUM.length, w = ORBIUM[0].length, s = params.R / 13;
    const H = Math.round(h * s), W = Math.round(w * s);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = ORBIUM[Math.min(h - 1, (y / s) | 0)][Math.min(w - 1, (x / s) | 0)] / 255;
      let dx = x - (W >> 1), dy = y - (H >> 1);
      for (let k = 0; k < (turns & 3); k++) [dx, dy] = [-dy, dx];
      const i = ((((cy + dy) % n) + n) % n) * n + ((((cx + dx) % n) + n) % n);
      A[i] = Math.max(A[i], v);
    }
  }
  const ox = (rng() * n) | 0, oy = (rng() * n) | 0, turns = (rng() * 4) | 0;
  stamp(ox, oy, turns);
  if (params.mode === 'collision') stamp(ox + (n >> 2), oy + (n >> 2), turns + 2);

  function step() {
    tick++;
    prev.set(A);
    conv(A, U);
    const { mu, sigma, dt } = params;
    for (let i = 0; i < n * n; i++) {
      const g = 2 * Math.exp(-((U[i] - mu) ** 2) / (2 * sigma * sigma)) - 1;
      A[i] = Math.min(1, Math.max(0, A[i] + dt * g));
    }
    if (tick % 10 === 0) for (const c of parts()) nov.add(tick, shape(c));
  }
  const parts = () => { for (let i = 0; i < n * n; i++) mask[i] = A[i] > 0.1 ? 1 : 0; return components(mask, n, n); };
  // груба морфологія: маса та заповненість (зсув не змінює хеш)
  const shape = (c) => { let m = 0; for (const i of c) m += A[i]; return hashBytes([(m / 4) & 255, (m / 1024) & 255, (c.length / 8) & 255, (c.length / 2048) & 255]); };
  function render(rgba) {
    for (let i = 0; i < n * n; i++) {
      const v = A[i];
      rgba[4 * i] = 4 + 240 * Math.max(0, v * 2 - 1); rgba[4 * i + 1] = 6 + 220 * v; rgba[4 * i + 2] = 10 + 200 * Math.min(1, v * 2); rgba[4 * i + 3] = 255;
    }
  }
  return {
    width: n, height: n, step, render, params,
    get tick() { return tick; },
    field: () => A,
    rebuild() { conv = kernel(); },
    touch(x, y) { stamp(x | 0, y | 0, (rng() * 4) | 0); },
    stats() {
      let changed = 0, live = 0;
      for (let i = 0; i < n * n; i++) { if (Math.abs(A[i] - prev[i]) > 0.01) changed++; if (A[i] > 0.1) live++; }
      const masses = parts().map((c) => c.reduce((s, i) => s + A[i], 0));
      return {
        change: changed / (n * n), novelty: nov.value(tick), complexity: Math.max(0, ...masses),
        ecology: entropy(masses), interactions: 0, fill: live / (n * n), unique: nov.total, count: masses.length,
      };
    },
    hash: () => hashArrays(A),
  };
}
