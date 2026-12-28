// oee.schc: Hash Chemistry на зв'язних компонентах (за мотивами Structural Cellular Hash Chemistry).
import { mulberry32, hashBytes, hashArrays, entropy, noveltyTracker, components } from './core.mjs';

const N = 192, MAXSHAPE = 600;

// Хеш форми, інваріантний до зсуву, поворотів і відбиттів.
export function canonicalHash(cells, width, salt = 0) {
  // розгортаємо тор: координати відносно першої клітини в межах ±width/2
  const x0 = cells[0] % width, y0 = (cells[0] / width) | 0, half = width >> 1;
  const pts = cells.map((c) => [(((c % width) - x0 + width + half) % width) - half, ((((c / width) | 0) - y0 + width + half) % width) - half]);
  const n = pts.length;
  let best = null, q = new Int32Array(n);
  for (let s = 0; s < 8; s++) {
    let mx = Infinity, my = Infinity;
    const at = (x, y) => { let a = s & 1 ? -x : x, b = s & 2 ? -y : y; return s & 4 ? [b, a] : [a, b]; };
    for (const [x, y] of pts) { const [a, b] = at(x, y); if (a < mx) mx = a; if (b < my) my = b; }
    for (let i = 0; i < n; i++) { const [a, b] = at(pts[i][0], pts[i][1]); q[i] = (b - my) * 1024 + (a - mx); }
    q.sort();
    let less = best === null;
    for (let i = 0; !less && i < n; i++) if (q[i] !== best[i]) { less = q[i] < best[i]; break; }
    if (less) { const spare = best; best = q; q = spare || new Int32Array(n); }
  }
  return hashBytes(new Uint8Array(best.buffer), (2166136261 ^ Math.imul(salt, 0x9E3779B1)) >>> 0);
}

export function create(seed, p = {}) {
  const params = { replicate: 0.6, decay: 0.3, recovery: 0.004, salt: 0, cost: 0.006, grow: 0.05, spawn: 0.05, ...p };
  const rng = mulberry32(seed);
  const occ = new Uint8Array(N * N), order = new Uint8Array(N * N), food = new Float32Array(N * N).fill(1);
  const flips = new Uint8Array(N * N);
  let tick = 0, changed = 0, events = 0, maxSize = 0, maxOrder = 0, shapes = [], cache = new Map();
  const nov = noveltyTracker();
  const nb = (i, dx, dy) => ((((i / N) | 0) + dy + N) % N) * N + (((i % N) + dx + N) % N);
  const set = (i, v, o = 0) => { if (occ[i] !== v) flips[i] ^= 1; occ[i] = v; order[i] = v ? o : 0; };
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

  for (let k = 0; k < 160; k++) {
    let c = (rng() * N * N) | 0;
    const size = 2 + ((rng() * 5) | 0);
    for (let s = 0; s < size; s++) { set(c, 1); const d = DIR[(rng() * 4) | 0]; c = nb(c, d[0], d[1]); }
  }
  flips.fill(0);

  function empties(cells) {
    const out = new Set();
    for (const c of cells) for (const [dx, dy] of DIR) { const j = nb(c, dx, dy); if (!occ[j]) out.add(j); }
    return [...out];
  }
  // клітина j торкається лише компонента own (або нікого)
  const lonely = (j, own) => DIR.every(([dx, dy]) => { const q = nb(j, dx, dy); return !occ[q] || own.has(q); });
  function replicate(cells, o) {
    const x0 = cells[0] % N, y0 = (cells[0] / N) | 0;
    const rel = cells.map((c) => [((c % N) - x0 + N + N / 2) % N - N / 2, (((c / N) | 0) - y0 + N + N / 2) % N - N / 2]);
    const span = Math.ceil(Math.sqrt(cells.length)) + 4;
    for (let attempt = 0; attempt < 4; attempt++) {
      const a = rng() * 2 * Math.PI, d = span + rng() * span;
      const base = nb(cells[0], Math.round(d * Math.cos(a)), Math.round(d * Math.sin(a)));
      const copy = rel.map(([x, y]) => nb(base, x, y)), own = new Set(copy);
      if (!copy.every((j) => !occ[j] && lonely(j, own))) continue;
      for (const j of copy) set(j, 1, o);
      // мутація однієї клітини: додати або прибрати
      if (rng() < 0.5 && copy.length > 2) set(copy[(rng() * copy.length) | 0], 0);
      else { const e = empties(copy); if (e.length) set(e[(rng() * e.length) | 0], 1, o); }
      return true;
    }
    return false;
  }

  function step() {
    tick++; events = 0; flips.fill(0);
    for (let i = 0; i < N * N; i++) {
      food[i] = Math.min(1, food[i] + params.recovery);
      if (occ[i]) { if (food[i] < params.cost) set(i, 0); else food[i] -= params.cost; }
    }
    const comps = components(occ, N, N);
    const compOf = new Int32Array(N * N).fill(-1);
    comps.forEach((c, k) => { for (const i of c) compOf[i] = k; });
    const gone = new Uint8Array(comps.length);
    shapes = []; maxSize = 0; maxOrder = 0;
    const fresh = new Map();
    comps.forEach((cells, k) => {
      let o = 0; for (const c of cells) o = Math.max(o, order[c]);
      for (const c of cells) order[c] = o;
      maxSize = Math.max(maxSize, cells.length); maxOrder = Math.max(maxOrder, o);
      // незмінну форму не перераховуємо
      const sig = cells.length + ':' + cells[0] + ':' + cells.reduce((v, c) => (Math.imul(v ^ c, 16777619)) >>> 0, 2166136261);
      let h = cache.get(sig);
      if (h === undefined) h = canonicalHash(cells.length > MAXSHAPE ? cells.slice(0, MAXSHAPE) : cells, N, params.salt);
      fresh.set(sig, h);
      nov.add(tick, h); shapes.push({ hash: h, size: cells.length });
      const score = h / 4294967296;
      if (gone[k]) return;
      if (score >= params.replicate) {
        const e = empties(cells);
        if (e.length && rng() < params.grow) {
          const j = e[(rng() * e.length) | 0];
          // чи з'єднає нова клітина два компоненти
          let merged = null;
          for (const [dx, dy] of DIR) { const other = compOf[nb(j, dx, dy)]; if (other >= 0 && other !== k && !gone[other]) merged = other; }
          if (merged === null) set(j, 1, o);
          else {
            let o2 = 0; for (const c of comps[merged]) o2 = Math.max(o2, order[c]);
            const up = Math.min(255, Math.max(o, o2) + 1);
            set(j, 1, up); for (const c of cells) order[c] = up; for (const c of comps[merged]) order[c] = up;
            gone[merged] = 1; maxOrder = Math.max(maxOrder, up); events++;
          }
        }
        if (rng() < params.spawn && replicate(cells, o)) events++;
      } else if (score < params.decay && rng() < params.grow) {
        // відпадає одна клітина з межі
        const edge = cells.filter((c) => DIR.some(([dx, dy]) => !occ[nb(c, dx, dy)]));
        if (edge.length) set(edge[(rng() * edge.length) | 0], 0);
      } else if (rng() < 0.02) {
        // повільний дрейф форми, щоб нейтральні компоненти не застигали
        const e = empties(cells);
        if (e.length) set(e[(rng() * e.length) | 0], 1, o);
      }
    });
    cache = fresh;
    changed = 0; for (let i = 0; i < N * N; i++) changed += flips[i];
  }
  function render(rgba) {
    for (let i = 0; i < N * N; i++) {
      let r = 4, g = 6 + 30 * food[i], b = 10 + 14 * food[i];
      if (occ[i]) { const o = order[i]; r = Math.min(255, 92 + 45 * o); g = o ? Math.max(90, 220 - 25 * o) : 200; b = o > 3 ? 255 : 192 - 30 * o; }
      rgba[4 * i] = r; rgba[4 * i + 1] = g; rgba[4 * i + 2] = b; rgba[4 * i + 3] = 255;
    }
  }
  return {
    width: N, height: N, step, render, params,
    get tick() { return tick; },
    touch(x, y) { for (let k = 0; k < 12; k++) { const j = nb((y | 0) * N + (x | 0), ((rng() * 5) | 0) - 2, ((rng() * 5) | 0) - 2); set(j, 1); food[j] = 1; } },
    stats() {
      const kinds = new Map(); let live = 0;
      for (const s of shapes) kinds.set(s.hash, (kinds.get(s.hash) || 0) + 1);
      for (let i = 0; i < N * N; i++) live += occ[i];
      return {
        change: changed / (N * N), novelty: nov.value(tick), complexity: maxSize, ecology: entropy(kinds.values()),
        interactions: events, fill: live / (N * N), unique: nov.total, count: shapes.length, order: maxOrder,
      };
    },
    hash: () => hashArrays(occ, order, food),
  };
}
