// oee.otca-lite: мікросітка 256×256 із тайлами 8×8 та макросітка 32×32 з масочним правилом.
// Чесне застереження: макроправило застосовується прямо до бітів тайлів; мікрорівень його не обчислює.
import { mulberry32, hashArrays, hashBytes, entropy, noveltyTracker, components } from './core.mjs';

const N = 256, T = 8, M = N / T, PERIOD = 24;
export const MASKS = ['B3/S23', 'B36/S23', 'B3678/S34678', 'B3/S12345'];
export function parseMask(s) {
  const [b, sv] = s.split('/').map((p) => [...p.slice(1)].reduce((m, d) => m | (1 << +d), 0));
  return { birth: b, survive: sv };
}
// канонічний ON: маяк (період 2) у тайлі; OFF: порожньо
const ON = [[1, 1], [2, 1], [1, 2], [4, 3], [3, 4], [4, 4]];

export function create(seed, p = {}) {
  const params = { mask: 'B3/S23', init: 'random', density: 0.18, ...p };
  let rule = parseMask(params.mask), tick = 0, changed = 0, interactions = 0;
  const rng = mulberry32(seed), micro = new Uint8Array(N * N), next = new Uint8Array(N * N);
  let macro = new Uint8Array(M * M), macroNext = new Uint8Array(M * M);
  const nov = noveltyTracker();
  const setTile = (i, on) => {
    const ox = (i % M) * T, oy = ((i / M) | 0) * T;
    for (let y = 0; y < T; y++) micro.fill(0, (oy + y) * N + ox, (oy + y) * N + ox + T);
    if (on) for (const [x, y] of ON) micro[(oy + y) * N + ox + x] = 1;
  };
  const put = (cells, ox, oy) => { for (const [x, y] of cells) macro[((y + oy + M) % M) * M + ((x + ox + M) % M)] = 1; };
  if (params.init === 'glider') put([[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]], 4, 4);
  else if (params.init === 'rpentomino') put([[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], 15, 15);
  else for (let i = 0; i < M * M; i++) macro[i] = rng() < params.density ? 1 : 0;
  for (let i = 0; i < M * M; i++) setTile(i, macro[i]);

  function step() {
    tick++; changed = 0;
    // мікрорівень: Life лише у внутрішніх 6×6, рамка тайла заморожена порожньою
    next.set(micro);
    for (let t = 0; t < M * M; t++) {
      const ox = (t % M) * T, oy = ((t / M) | 0) * T;
      for (let y = 1; y < T - 1; y++) for (let x = 1; x < T - 1; x++) {
        const i = (oy + y) * N + ox + x;
        const n = micro[i - N - 1] + micro[i - N] + micro[i - N + 1] + micro[i - 1] + micro[i + 1] + micro[i + N - 1] + micro[i + N] + micro[i + N + 1];
        next[i] = n === 3 || (n === 2 && micro[i]) ? 1 : 0;
      }
    }
    for (let i = 0; i < N * N; i++) if (next[i] !== micro[i]) changed++;
    micro.set(next);
    if (tick % PERIOD === 0) {
      interactions = 0;
      for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) n += macro[((y + dy + M) % M) * M + ((x + dx + M) % M)];
        const i = y * M + x;
        macroNext[i] = ((macro[i] ? rule.survive : rule.birth) >> n) & 1;
      }
      for (let i = 0; i < M * M; i++) if (macroNext[i] !== macro[i]) { interactions++; setTile(i, macroNext[i]); }
      [macro, macroNext] = [macroNext, macro];
      for (const c of components(macro, M, M)) nov.add(tick, shapeHash(c));
    }
  }
  const shapeHash = (cells) => {
    const x0 = cells[0] % M, y0 = (cells[0] / M) | 0;
    return hashBytes(cells.map((c) => [((c % M) - x0 + M + 16) % M, (((c / M) | 0) - y0 + M + 16) % M]).map(([x, y]) => y * M + x).sort((a, b) => a - b).flatMap((v) => [v & 255, v >> 8]));
  };
  function render(rgba, view = 'blend') {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, on = macro[((y / T) | 0) * M + ((x / T) | 0)], c = micro[i];
      let r = 4, g = 6, b = 10;
      if (view === 'macro') { if (on) { r = 92; g = 200; b = 192; } }
      else { if (view === 'blend' && on) { r = 18; g = 62; b = 62; } if (c) { r = 230; g = 232; b = 190; } }
      rgba[4 * i] = r; rgba[4 * i + 1] = g; rgba[4 * i + 2] = b; rgba[4 * i + 3] = 255;
    }
  }
  return {
    width: N, height: N, step, render,
    get tick() { return tick; },
    macro: () => macro,
    setMask(mask) { params.mask = mask; rule = parseMask(mask); },
    params,
    touch(x, y) { const i = ((y / T) | 0) * M + ((x / T) | 0); macro[i] ^= 1; setTile(i, macro[i]); },
    stats() {
      const comps = components(macro, M, M), alive = macro.reduce((a, v) => a + v, 0);
      return {
        change: changed / (N * N), novelty: nov.value(tick), complexity: Math.max(0, ...comps.map((c) => c.length)),
        ecology: entropy(comps.map((c) => c.length)), interactions, fill: alive / (M * M), unique: nov.total,
      };
    },
    hash: () => hashArrays(micro, macro),
  };
}
