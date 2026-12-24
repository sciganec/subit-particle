// Мутатор μ — список генів-редагувань. Ген META редагує сам μ (самозастосування).
// Правило виконання редагувань (δ₀) фіксоване й не еволюціонує.
import { rint, NINSTR } from './vm.mjs';
export const POINT = 0, INSERT = 1, DELETE = 2, DUP = 3, SWAP = 4, META = 5;
export const MAX_PROG = 24, MAX_GENES = 8;
const gene = (kind, w, len = 1) => ({ kind, w, len }); // ймовірність спрацювання = w/32

export const MU0 = [gene(POINT, 16), gene(INSERT, 4), gene(DELETE, 4), gene(DUP, 2, 2)];
export const RHO0 = Uint16Array.from([5 * 64 + 63, 5 * 64 + 63, 5 * 64 + 63, 5 * 64 + 63]); // mov r3←r3

export const randGene = (rng, kind = rint(rng, 5)) => gene(kind, 1 + rint(rng, 16), 1 + rint(rng, 4));

// Набір стартових мутаторів, спільний для H і M; у кожного є один META-ген.
export function founders(rng, n = 16) {
  return Array.from({ length: n }, (_, i) => {
    const genes = i === 0 ? MU0.slice() : Array.from({ length: 1 + rint(rng, 4) }, () => randGene(rng));
    genes.push(gene(META, 2 + rint(rng, 6)));
    return genes;
  });
}

export function mutateProg(rng, mu, prog) {
  let p = Array.from(prog);
  for (const g of mu) {
    if (g.kind === META || rng() * 32 >= g.w) continue;
    const i = rint(rng, p.length);
    if (g.kind === POINT) {
      // замінити одне поле інструкції або всю інструкцію
      const c = p[i], n = rint(rng, NINSTR), f = rint(rng, 5);
      const mask = [0x3C0, 0x30, 0x0C, 0x03, 0x3FF][f];
      if (f === 0) p[i] = (n >> 6) * 64 + (c & 63);
      else p[i] = (c & ~mask) | (n & mask);
    } else if (g.kind === INSERT) {
      if (p.length < MAX_PROG) p.splice(rint(rng, p.length + 1), 0, rint(rng, NINSTR));
    } else if (g.kind === DELETE) {
      if (p.length > 1) p.splice(i, 1);
    } else if (g.kind === DUP) {
      const seg = p.slice(i, i + g.len);
      p.splice(rint(rng, p.length + 1), 0, ...seg);
      p = p.slice(0, MAX_PROG);
    } else if (g.kind === SWAP) {
      const j = rint(rng, p.length);
      [p[i], p[j]] = [p[j], p[i]];
    }
  }
  return Uint16Array.from(p);
}

// Повертає той самий масив, якщо жоден META-ген не спрацював.
export function mutateMu(rng, mu) {
  let out = mu;
  for (const g of mu) {
    if (g.kind !== META || rng() * 32 >= g.w) continue;
    const m = out.slice(), i = rint(rng, m.length), what = rint(rng, 5);
    if (what === 0) m[i] = { ...m[i], w: Math.max(1, Math.min(31, m[i].w + (rng() < 0.5 ? -2 : 2))) };
    else if (what === 1) m[i] = { ...m[i], len: 1 + rint(rng, 4) };
    else if (what === 2) m[i] = { ...m[i], kind: rint(rng, 6) };
    else if (what === 3) { if (m.length < MAX_GENES) m.push({ ...m[i] }); }
    else if (m.length > 1) m.splice(i, 1);
    out = m;
  }
  return out;
}
