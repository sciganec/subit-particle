// Віртуальна машина розв'язувача ρ. Жодного доступу до файлів, мережі чи коду хоста.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rint = (rng, n) => (rng() * n) | 0;

// Gray-мапінг осі, як у src/hopf.ts: 00→0, 10→1, 11→2, 01→3
const G2Z = [0, 3, 1, 2];
const Z2G = [0, 2, 3, 1];
const axis = (x, s) => G2Z[(x >> s) & 3];
export function z4(a, b, f) {
  let r = 0;
  for (let s = 0; s < 6; s += 2) r |= Z2G[f(axis(a, s), axis(b, s)) & 3] << s;
  return r;
}
export const zadd = (a, b) => z4(a, b, (x, y) => x + y);
export const zsub = (a, b) => z4(a, b, (x, y) => x - y + 4);
export const zshift = (a) => z4(a, 0, (x) => x + 1);

const LOGIC = [
  (a, b) => ~(a & b) & 63, (a, b) => a & b, (a, b) => a | b,
  (a, b) => a ^ b, (a) => ~a & 63, (a) => a,
];
export const NOPS = 10;
export const NREG = 4;

// Три набори операцій однакового розміру: 6 спільних логічних + 4 специфічні.
export function makeOps(kind) {
  const subit = [zadd, zsub, (a) => ((a << 2) | (a >> 4)) & 63, zshift];
  let extra;
  if (kind === 'subit') extra = subit;
  else if (kind === 'plain') {
    extra = [(a, b) => (a + b) & 63, (a, b) => (a - b) & 63, (a) => ((a << 1) | (a >> 5)) & 63, (a) => (a + 1) & 63];
  } else if (kind === 'perm') {
    // ті самі SUBIT-операції, але з випадково переставленими мітками 64 кодів
    const rng = mulberry32(0x5B17), p = [...Array(64).keys()], inv = new Array(64);
    for (let i = 63; i > 0; i--) { const j = rint(rng, i + 1); [p[i], p[j]] = [p[j], p[i]]; }
    p.forEach((v, i) => { inv[v] = i; });
    extra = subit.map((f) => (a, b) => inv[f(p[a], p[b])]);
  } else throw new Error(`невідомий набір операцій: ${kind}`);
  const ops = LOGIC.concat(extra);
  // таблиця [op][a][b] для швидкого виконання
  const T = new Uint8Array(NOPS * 4096);
  for (let o = 0; o < NOPS; o++)
    for (let a = 0; a < 64; a++)
      for (let b = 0; b < 64; b++) T[(o << 12) | (a << 6) | b] = ops[o](a, b);
  return T;
}

// Інструкція: op*64 + dst*16 + s1*4 + s2
export const NINSTR = NOPS * 64;
// Фіксовані 64 пари входів: кожне a рівно раз, b — фіксована перестановка.
export const INPUTS = [...Array(64).keys()].map((a) => [a, (a * 37 + 11) & 63]);

export function run(T, prog, out) {
  const r = [0, 0, 0, 0];
  for (let k = 0; k < 64; k++) {
    r[0] = INPUTS[k][0]; r[1] = INPUTS[k][1]; r[2] = 0; r[3] = 0;
    for (let i = 0; i < prog.length; i++) {
      const c = prog[i];
      r[(c >> 4) & 3] = T[((c >> 6) << 12) | (r[(c >> 2) & 3] << 6) | r[c & 3]];
    }
    out[k] = r[3];
  }
  return out;
}
