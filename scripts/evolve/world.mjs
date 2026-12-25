// Світ частинок: рух на торі, локальні запаси ресурсу на кожну задачу, енергія, поділ, смерть.
import { mulberry32, rint, makeOps, run } from './vm.mjs';
import { TRAIN } from './tasks.mjs';
import { makeStream } from './stream.mjs';
import { MU0, RHO0, META, founders, mutateProg, mutateMu } from './mutator.mjs';

export const DEFAULTS = {
  grid: 10, cap: 1000, n0: 500, steps: 20000, death: 0.01, base: 0.1, div: 4,
  regen: 0.05, take: 0.2, speed: 0.15, snapshots: 2, sample: 40,
  shift: 0,
  // потік задач: stream — період перевірки в кроках (0 — вимкнено)
  stream: 0, high: 0.2, low: 0.01, patience: 4, // >0: кожні shift кроків нагороду дає інша випадкова половина задач
};
// F — заморожений μ0; H — різні μ без змін; M — μ змінює себе; S — тінь (задачі не впливають).
export const VARIANTS = {
  S: { mu: 'M', ops: 'subit', shadow: true }, F: { mu: 'F', ops: 'subit' }, H: { mu: 'H', ops: 'subit' },
  M: { mu: 'M', ops: 'subit' }, 'M-plain': { mu: 'M', ops: 'plain' }, 'M-perm': { mu: 'M', ops: 'perm' },
  M0: { mu: 'M', ops: 'subit', start: 'mu0' }, // самозміна зі стартом із μ0 (один спільний META-ген)
};

// schedule: для тіні — кількість народжень на кожному кроці з парного прогону M.
export function evolve(name, seed, cfg = {}, schedule = null) {
  const c = { ...DEFAULTS, ...cfg }, v = VARIANTS[name];
  if (!v) throw new Error(`невідомий варіант: ${name}`);
  if (v.shadow && !schedule) throw new Error('тіні потрібен розклад народжень');
  const rng = mulberry32(seed), T = makeOps(v.ops), out = new Uint8Array(64);
  const cells = c.grid * c.grid, nt = TRAIN.length;
  const tasks = TRAIN.slice(), stale = new Array(nt).fill(0);
  const stream = makeStream(mulberry32(seed ^ 0x51E4));
  let mastered = 0, dropped = 0;
  const res = new Float64Array(cells * nt).fill(1);
  const pool = founders(mulberry32(seed ^ 0x9E3779B9));

  const solved = (prog) => {
    run(T, prog, out);
    let m = 0;
    for (let t = 0; t < nt; t++) {
      const tg = tasks[t].target; let k = 0;
      while (k < 64 && out[k] === tg[k]) k++;
      if (k === 64) m |= 1 << t;
    }
    return m;
  };
  const cellOf = (p) => ((p.y | 0) % c.grid) * c.grid + ((p.x | 0) % c.grid);
  const wrap = (z) => { const r = (z + c.grid) % c.grid; return r < c.grid ? r : 0; };
  const P = Array.from({ length: c.n0 }, (_, i) => ({
    x: rng() * c.grid, y: rng() * c.grid, e: rng() * c.div, rho: RHO0, mask: 0, gen: 0,
    mu: v.mu === 'F' ? c.fixedMu || MU0 : v.start === 'mu0' ? pool[0] : pool[i % pool.length], dead: false,
  }));

  const active = new Array(nt).fill(true), taskRng = mulberry32(seed ^ 0x7A5C);
  const births = new Array(c.steps).fill(0), snaps = [], log = [];
  const every = Math.floor(c.steps / c.snapshots);
  for (let step = 0; step < c.steps; step++) {
    if (c.shift > 0 && step % c.shift === 0) {
      // однакова послідовність для всіх варіантів з тим самим seed
      const order = [...active.keys()];
      for (let i = nt - 1; i > 0; i--) { const j = rint(taskRng, i + 1); [order[i], order[j]] = [order[j], order[i]]; }
      order.forEach((t, i) => { active[t] = i < Math.ceil(nt / 2); });
    }
    for (let i = 0; i < res.length; i++) res[i] += c.regen * (1 - res[i]);
    // випадковий порядок обходу, щоб ніхто не мав постійної переваги на ресурс
    for (let i = P.length - 1; i > 0; i--) { const j = rint(rng, i + 1); const t = P[i]; P[i] = P[j]; P[j] = t; }
    for (const p of P) {
      p.x = wrap(p.x + (rng() - 0.5) * 2 * c.speed);
      p.y = wrap(p.y + (rng() - 0.5) * 2 * c.speed);
      p.e += c.base;
      if (!v.shadow && p.mask) {
        const q = cellOf(p) * nt;
        for (let t = 0; t < nt; t++) if (active[t] && p.mask & (1 << t)) {
          const got = c.take * res[q + t]; res[q + t] -= got; p.e += got * tasks[t].value;
        }
      }
    }
    const byCell = Array.from({ length: cells }, () => []);
    for (const p of P) byCell[cellOf(p)].push(p);
    let parents;
    if (v.shadow) parents = new Array(schedule[step]).fill(null);
    else parents = P.filter((p) => p.e >= c.div);
    const born = [];
    let alive = P.length;
    for (let p of parents) {
      if (v.shadow) do { p = P[rint(rng, P.length)]; } while (p.dead); // рівно стільки народжень, як у парному прогоні
      else if (p.dead) continue;
      else p.e /= 2;
      const mu = v.mu === 'M' ? mutateMu(rng, p.mu) : p.mu;
      const rho = mutateProg(rng, mu, p.rho);
      const child = { x: p.x, y: p.y, e: p.e, rho, mu, mask: solved(rho), gen: p.gen + 1, dead: false };
      born.push(child);
      // переповнення: дитина витісняє випадкового сусіда по комірці
      if (alive >= c.cap) {
        const nb = byCell[cellOf(p)].filter((q) => !q.dead);
        const victim = nb.length ? nb[rint(rng, nb.length)] : P[rint(rng, P.length)];
        if (!victim.dead) { victim.dead = true; alive--; }
      }
      alive++;
    }
    births[step] = born.length;
    let w = 0;
    for (const p of P) if (!p.dead && rng() >= c.death) P[w++] = p;
    P.length = w;
    for (const p of born) if (!p.dead) P.push(p);
    while (P.length > c.cap) P.splice(rint(rng, P.length), 1);
    if (!P.length) break;

    if (c.stream > 0 && !v.shadow && (step + 1) % c.stream === 0) {
      // частки рахуються до замін, щоб порядок слотів не впливав
      const share = tasks.map((_, t) => P.filter((p) => p.mask & (1 << t)).length / P.length);
      const changed = [];
      for (let t = 0; t < nt; t++) {
        stale[t] = share[t] < c.low ? stale[t] + 1 : 0;
        const next = share[t] > c.high ? stream.harder(tasks[t]) : stale[t] >= c.patience ? stream.easier(tasks) : null;
        if (!next) continue;
        if (share[t] > c.high) mastered++; else dropped++;
        tasks[t] = next; stale[t] = 0; changed.push(t);
        for (let q = 0; q < cells; q++) res[q * nt + t] = 1;
      }
      if (changed.length) for (const p of P) p.mask = solved(p.rho);
    }

    if ((step + 1) % every === 0 || step === 0) {
      const sample = Array.from({ length: c.sample }, () => P[rint(rng, P.length)].mu);
      snaps.push({ step: step + 1, mus: sample });
      const n = P.length;
      log.push({
        step: step + 1, n, mastered, dropped,
        gen: +(P.reduce((s, p) => s + p.gen, 0) / n).toFixed(1),
        progLen: +(P.reduce((s, p) => s + p.rho.length, 0) / n).toFixed(2),
        // очікувана кількість редагувань ρ та μ на одне народження
        edits: +(P.reduce((s, p) => s + p.mu.reduce((a, g) => a + (g.kind === META ? 0 : g.w / 32), 0), 0) / n).toFixed(3),
        metaEdits: +(P.reduce((s, p) => s + p.mu.reduce((a, g) => a + (g.kind === META ? g.w / 32 : 0), 0), 0) / n).toFixed(3),
        muGenes: +(P.reduce((s, p) => s + p.mu.length, 0) / n).toFixed(2),
        tasks: TRAIN.map((_, t) => +(P.filter((p) => p.mask & (1 << t)).length / n).toFixed(3)),
      });
    }
  }
  return { births, snaps, log, extinct: P.length === 0 };
}
