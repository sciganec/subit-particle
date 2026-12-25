// Крок 3: відбір колоній за відкриттям. node colonies.mjs <seed> <select|random> <out.json>
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run, zadd, zshift } from './vm.mjs';
import { TRAIN, HELD } from './tasks.mjs';
import { RHO0, founders, mutateProg, mutateMu } from './mutator.mjs';
import { score, assay } from './transfer.mjs';
import { edits } from './rates.mjs';

export const CFG = { colonies: 12, replace: 3, n0: 125, cap: 250, grid: 5, round: 500, rounds: 40,
  death: 0.01, base: 0.1, div: 4, regen: 0.05, take: 0.2, speed: 0.15, probeValue: 3 };

const BIN = [(a, b) => a ^ b, (a, b) => a & b, (a, b) => a | b, (a, b) => ~(a & b), (a, b) => a + b, zadd];
const UNARY = [(a) => ~a, (a) => a + 1, zshift];

// Пробні задачі: складені з TRAIN, не з HELD, без повторів. Залежать лише від seed.
export function probes(seed, n) {
  const rng = mulberry32(seed ^ 0x9B0BE), key = (t) => t.join(',');
  const used = new Set([...TRAIN, ...HELD].map((t) => key(t.target))), out = [];
  while (out.length < n) {
    const a = TRAIN[rint(rng, TRAIN.length)].target, b = TRAIN[rint(rng, TRAIN.length)].target;
    const f = BIN[rint(rng, BIN.length)], g = UNARY[rint(rng, UNARY.length)];
    const t = a.map((x, i) => f(g(x) & 63, b[i]) & 63);
    if (used.has(key(t)) || new Set(t).size < 4) continue;
    used.add(key(t));
    out.push(t);
  }
  return out;
}

export function runColonies(seed, mode, cfg = {}) {
  const c = { ...CFG, ...cfg }, rng = mulberry32(seed), T = makeOps('subit'), buf = new Uint8Array(64);
  const cells = c.grid * c.grid, nt = TRAIN.length + 1;
  const pool = founders(mulberry32(seed ^ 0x9E3779B9));
  const tasks = probes(seed, c.rounds);
  let probe = tasks[0];
  const evaluate = (rho) => {
    run(T, rho, buf);
    let mask = 0;
    for (let t = 0; t < TRAIN.length; t++) {
      const tg = TRAIN[t].target; let k = 0;
      while (k < 64 && buf[k] === tg[k]) k++;
      if (k === 64) mask |= 1 << t;
    }
    const bits = score(buf, probe);
    if (bits === 384) mask |= 1 << TRAIN.length;
    return { mask, bits };
  };
  const person = (o) => ({ x: rng() * c.grid, y: rng() * c.grid, e: rng() * c.div, ...o });
  let cols = Array.from({ length: c.colonies }, () => ({
    res: new Float64Array(cells * nt).fill(1), best: 0,
    P: Array.from({ length: c.n0 }, (_, i) => person({ rho: RHO0, mu: pool[i % pool.length], ...evaluate(RHO0) })),
  }));
  const cellOf = (p) => (p.y | 0) * c.grid + (p.x | 0);
  const wrap = (z) => { const r = (z + c.grid) % c.grid; return r < c.grid ? r : 0; };
  const sample = () => Array.from({ length: 40 }, () => { const col = cols[rint(rng, cols.length)]; return col.P[rint(rng, col.P.length)].mu; });
  const early = sample(), log = [];

  const step = (col) => {
    const { P, res } = col;
    for (let i = 0; i < res.length; i++) res[i] += c.regen * (1 - res[i]);
    for (let i = P.length - 1; i > 0; i--) { const j = rint(rng, i + 1); const t = P[i]; P[i] = P[j]; P[j] = t; }
    for (const p of P) {
      p.x = wrap(p.x + (rng() - 0.5) * 2 * c.speed);
      p.y = wrap(p.y + (rng() - 0.5) * 2 * c.speed);
      p.e += c.base;
      if (p.mask) {
        const q = cellOf(p) * nt;
        for (let t = 0; t < nt; t++) if (p.mask & (1 << t)) {
          const got = c.take * res[q + t]; res[q + t] -= got;
          p.e += got * (t < TRAIN.length ? TRAIN[t].value : c.probeValue);
        }
      }
    }
    const born = [];
    for (const p of P) if (p.e >= c.div) {
      p.e /= 2;
      const mu = c.frozen ? p.mu : mutateMu(rng, p.mu), rho = mutateProg(rng, mu, p.rho), ev = evaluate(rho);
      if (ev.bits > col.best) col.best = ev.bits;
      born.push({ x: p.x, y: p.y, e: p.e, rho, mu, ...ev });
    }
    let w = 0;
    for (const p of P) if (rng() >= c.death) P[w++] = p;
    P.length = w;
    P.push(...born);
    while (P.length > c.cap) { P[rint(rng, P.length)] = P[P.length - 1]; P.pop(); }
    if (!P.length) P.push(person({ rho: RHO0, mu: pool[0], ...evaluate(RHO0) }));
  };

  for (let r = 0; r < c.rounds; r++) {
    probe = tasks[r];
    for (const col of cols) {
      col.best = 0;
      col.res.fill(1);
      for (const p of col.P) { Object.assign(p, evaluate(p.rho)); if (p.bits > col.best) col.best = p.bits; }
    }
    for (let s = 0; s < c.round; s++) for (const col of cols) step(col);
    // колонії з найкращим наближенням до нової задачі замінюють найгірші (або випадкові — контроль)
    const order = cols.map((col) => ({ col, key: mode === 'select' ? col.best + rng() * 0.5 : rng() }))
      .sort((a, b) => b.key - a.key).map((x) => x.col);
    log.push({ round: r + 1, best: cols.reduce((s, x) => s + x.best, 0) / cols.length,
      edits: cols.reduce((s, x) => s + x.P.reduce((a, p) => a + edits(p.mu), 0) / x.P.length, 0) / cols.length });
    if (r < c.rounds - 1) for (let i = 0; i < c.replace; i++) {
      const src = order[i], dst = order[order.length - 1 - i];
      dst.P = src.P.map((p) => ({ ...p }));
    }
  }
  return { early, late: sample(), log };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [seed, mode, out] = process.argv.slice(2), r = runColonies(+seed, mode);
  const a = (mus) => assay('subit', mus, { trials: 40, budget: 3000, seed: +seed }).all;
  writeFileSync(out, JSON.stringify({ seed: +seed, mode, early: a(r.early), late: a(r.late), log: r.log }));
}
