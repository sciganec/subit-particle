// SUBIT-TRIT як клітинний автомат. Локальна модель: spec/subit_trit (v0.1.1, v0.2.0).
// Позиції циклу: 0=T(10), 1=B(11), 2=F(01), 3=N(00). Клітина має три осі: WHO, WHERE, WHEN.
export const BITS = ['10', '11', '01', '00'];
export const NAMES = [['ME', 'WE', 'YOU', 'THEY'], ['EAST', 'SOUTH', 'WEST', 'NORTH'], ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER']];
export const step = (q, d) => (q + d + 4) % 4;
export const cycDist = (i, j) => Math.min(Math.abs(i - j), 4 - Math.abs(i - j));
export const code = (s) => s.map((q) => BITS[q]).join('');
export const routes = (a, b) => { const k = a.filter((q, i) => q !== b[i]).length; return 3 ** (3 - k) * 2 ** k; };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(n, seed) {
  const r = rng(seed), size = n * n;
  const axes = () => [0, 1, 2].map(() => new Uint8Array(size));
  const s = axes();
  for (const a of s) for (let i = 0; i < size; i++) a[i] = (r() * 4) | 0;
  // d1, d2: два останні переходи кожної клітини (трити −1, 0, +1)
  return { n, t: 0, s, next: axes(), d1: [0, 1, 2].map(() => new Int8Array(size)), d2: [0, 1, 2].map(() => new Int8Array(size)) };
}

// Сусідство радіуса r: квадрат (moore) або ромб.
export function neighbours(r, moore) {
  const out = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if ((dx || dy) && (moore || Math.abs(dx) + Math.abs(dy) <= r)) out.push([dx, dy]);
  return out;
}

// p = { r, moore, threshold, back, gate, dir:[±1,±1,±1] }
// Крок +dir, якщо принаймні threshold сусідів на крок попереду; інакше крок −dir, якщо back>0 і
// принаймні back сусідів на крок позаду. gate підвищує поріг осі, коли попередня вісь у F або N.
export function tick(w, p) {
  const { n, s, next, d1, d2 } = w, nb = neighbours(p.r, p.moore);
  for (let k = 0; k < 3; k++) {
    const a = s[k], g = s[(k + 2) % 3], out = next[k], dir = p.dir[k];
    d1[k].set(d2[k]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, q = a[i], ahead = (q + dir + 4) & 3, behind = (q - dir + 4) & 3;
      let f = 0, b = 0;
      for (const [dx, dy] of nb) {
        const v = a[((y + dy + n) % n) * n + ((x + dx + n) % n)];
        if (v === ahead) f++; else if (v === behind) b++;
      }
      const d = f >= p.threshold + (g[i] >= 2 ? p.gate : 0) ? dir : p.back > 0 && b >= p.back ? -dir : 0;
      d2[k][i] = d;
      out[i] = (q + d + 4) & 3;
    }
  }
  w.next = s; w.s = next; w.t++;
}

// Обʼєкт SUBIT-TRIT клітини: (A ; T1 ; T2) з двох останніх тактів.
export function tritOf(w, i) {
  const B = w.s.map((a) => a[i]), T2 = w.d2.map((a) => a[i]), T1 = w.d1.map((a) => a[i]);
  const M = B.map((q, k) => step(q, -T2[k])), A = M.map((q, k) => step(q, -T1[k]));
  return { A, T1, M, T2, B, routes: routes(A, B) };
}
