// oee.flow-lenia: спрощений варіант за мотивами Flow-Lenia (без reintegration tracking).
// Маса зберігається, параметри μ і σ переносяться разом із масою.
import { mulberry32, gauss, convolver, hashArrays, hashBytes, entropy, noveltyTracker, components } from './core.mjs';

export function create(seed, p = {}) {
  const params = { size: 192, R: 10, types: 4, beta: 4, mutation: 0.001, ...p };
  const n = params.size, N = n * n, rng = mulberry32(seed);
  const A = new Float32Array(N), MU = new Float32Array(N), SG = new Float32Array(N), U = new Float64Array(N);
  const nA = new Float64Array(N), nMu = new Float64Array(N), nSg = new Float64Array(N), eg = new Float64Array(N);
  const prev = new Float32Array(N), mask = new Uint8Array(N), w = new Float64Array(9), idx = new Int32Array(9);
  const kernel = () => convolver(n, params.R, (r) => Math.exp(-((r - 0.5) ** 2) / (2 * 0.15 ** 2)));
  let conv = kernel(), tick = 0, meet = 0;
  const nov = noveltyTracker();
  const kinds = Array.from({ length: params.types }, (_, k) => ({
    mu: 0.12 + 0.14 * (k + 0.5 * rng()) / params.types, sigma: 0.03 + 0.02 * rng(),
  }));
  MU.fill(0.15); SG.fill(0.035);
  // плями на колі, щоб вони не накладалися одна на одну
  const turn = rng() * 2 * Math.PI;
  kinds.forEach((kind, k) => {
    const a = turn + 2 * Math.PI * k / params.types, cx = Math.round(n / 2 + 0.3 * n * Math.cos(a)), cy = Math.round(n / 2 + 0.3 * n * Math.sin(a)), r = 1.6 * params.R;
    for (let y = -r | 0; y <= r; y++) for (let x = -r | 0; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const i = ((cy + y + n) % n) * n + ((cx + x + n) % n);
      A[i] = 0.2 + 0.6 * rng(); MU[i] = kind.mu; SG[i] = kind.sigma;
    }
  });

  function step() {
    tick++;
    prev.set(A);
    conv(A, U);
    nA.fill(0); nMu.fill(0); nSg.fill(0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, m = A[i];
      if (m <= 0) continue;
      const mu = MU[i], s2 = 2 * SG[i] * SG[i];
      let sum = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const row = ((y + dy + n) % n) * n;
        for (let dx = -1; dx <= 1; dx++, k++) {
          const j = row + ((x + dx + n) % n);
          // привабливість сусіда за правилом джерела
          const d = U[j] - mu;
          idx[k] = j; w[k] = Math.exp(params.beta * (2 * Math.exp(-d * d / s2) - 1)); sum += w[k];
        }
      }
      for (k = 0; k < 9; k++) {
        const part = m * w[k] / sum, j = idx[k];
        nA[j] += part; nMu[j] += part * mu; nSg[j] += part * SG[i];
      }
    }
    for (let i = 0; i < N; i++) {
      A[i] = nA[i];
      if (nA[i] > 1e-12) { MU[i] = nMu[i] / nA[i]; SG[i] = nSg[i] / nA[i]; }
      if (A[i] > 0.05 && rng() < params.mutation) {
        MU[i] = Math.min(0.4, Math.max(0.05, MU[i] + 0.005 * gauss(rng)));
        SG[i] = Math.min(0.08, Math.max(0.01, SG[i] + 0.001 * gauss(rng)));
      }
    }
    if (tick % 20 === 0) measure();
  }
  const typeOf = (i) => { let best = 0; for (let k = 1; k < kinds.length; k++) if (Math.abs(MU[i] - kinds[k].mu) < Math.abs(MU[i] - kinds[best].mu)) best = k; return best; };
  const parts = () => { for (let i = 0; i < N; i++) mask[i] = A[i] > 0.1 ? 1 : 0; return components(mask, n, n); };
  function measure() {
    meet = 0;
    for (const c of parts()) {
      let m = 0, mu = 0; const t = new Set();
      for (const i of c) { m += A[i]; mu += A[i] * MU[i]; t.add(typeOf(i)); }
      if (t.size > 1) meet++;
      nov.add(tick, hashBytes([(m / 8) & 255, (m / 2048) & 255, (c.length / 8) & 255, Math.round((mu / m) * 500) & 255]));
    }
  }
  const massByType = () => { const out = new Float64Array(kinds.length); for (let i = 0; i < N; i++) if (A[i] > 0) out[typeOf(i)] += A[i]; return out; };
  const COLORS = [[92, 200, 192], [230, 180, 85], [180, 140, 255], [255, 110, 120], [130, 220, 100], [90, 150, 255]];
  function render(rgba) {
    for (let i = 0; i < N; i++) {
      const v = Math.min(1, A[i]), c = COLORS[v > 0.02 ? typeOf(i) : 0];
      rgba[4 * i] = 4 + v * c[0]; rgba[4 * i + 1] = 6 + v * c[1]; rgba[4 * i + 2] = 10 + v * c[2]; rgba[4 * i + 3] = 255;
    }
  }
  return {
    width: n, height: n, step, render, params,
    get tick() { return tick; },
    mass: () => A.reduce((s, v) => s + v, 0),
    massByType,
    rebuild() { conv = kernel(); },
    // дотик перемішує параметри в околі, маси не додає
    touch(x, y) {
      const kind = kinds[(rng() * kinds.length) | 0];
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) if (dx * dx + dy * dy <= 144) {
        const i = (((y | 0) + dy + n) % n) * n + (((x | 0) + dx + n) % n); MU[i] = kind.mu; SG[i] = kind.sigma;
      }
    },
    stats() {
      let changed = 0, live = 0;
      for (let i = 0; i < N; i++) { if (Math.abs(A[i] - prev[i]) > 0.01) changed++; if (A[i] > 0.1) live++; }
      const masses = parts().map((c) => c.reduce((s, i) => s + A[i], 0)), byType = massByType(), total = byType.reduce((a, b) => a + b, 0);
      return {
        change: changed / N, novelty: nov.value(tick), complexity: Math.max(0, ...masses), ecology: entropy(byType), interactions: meet,
        fill: live / N, unique: nov.total, count: masses.length, types: [...byType].filter((m) => m >= 0.05 * total).length, mass: total,
      };
    },
    hash: () => hashArrays(A, MU, SG),
  };
}
