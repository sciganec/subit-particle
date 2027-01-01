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

// init: 'random' | 'blocks' (квадрати 8×8) | 'stripes' (фаза росте вздовж x) | 'seed' (випадковий центр на полі T)
// | 'duo' (два вири) | 'halves' (половина шуму, половина смуг)
// | 'vortex' (фаза за кутом навколо чотирьох центрів із почерговим напрямком)
// | 'mirror' (шум, віддзеркалений по двох осях) | 'kaleido' (ще й по діагоналі) | 'pair' (шум лише з фаз T і B)
// Геометричні старти: фаза в обертах (будь-яке число) у точці поля. grid: 16 вирів із почерговим напрямком;
// giant: один вир у центрі; galaxy: три закручені рукави.
const SHAPES = {
  grid: (x, y, n) => {
    const h = n / 4, dx = (x % h) - h / 2 + 0.5, dy = (y % h) - h / 2 + 0.5;
    return ((((x / h) | 0) + ((y / h) | 0)) & 1 ? -1 : 1) * Math.atan2(dy, dx) / (2 * Math.PI);
  },
  giant: (x, y, n) => Math.atan2(y - n / 2 + 0.5, x - n / 2 + 0.5) / (2 * Math.PI),
  galaxy: (x, y, n) => (3 * Math.atan2(y - n / 2 + 0.5, x - n / 2 + 0.5)) / (2 * Math.PI) + Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 5),
};
const shaped = (init, x, y, n, m) => ((Math.floor(SHAPES[init](x, y, n) * m) % m) + m) % m;

export function createWorld(n, seed, init = 'random') {
  const r = rng(seed), size = n * n;
  const axes = () => [0, 1, 2].map(() => new Uint8Array(size));
  const s = axes();
  s.forEach((a, k) => {
    const cells = Math.ceil(n / 8), block = Array.from({ length: cells * cells }, () => (r() * 4) | 0);
    const half = Math.ceil(n / 2), quad = init === 'mirror' || init === 'kaleido' ? Array.from({ length: half * half }, () => (r() * 4) | 0) : null;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (quad) {
        let u = Math.min(x, n - 1 - x), v = Math.min(y, n - 1 - y);
        if (init === 'kaleido' && u > v) [u, v] = [v, u];
        a[i] = quad[v * half + u];
      }
      else if (init === 'pair') a[i] = (r() * 2) | 0;
      else if (SHAPES[init]) a[i] = (shaped(init, x, y, n, 4) + k) & 3;
      else if (init === 'blocks') a[i] = block[((y / 8) | 0) * cells + ((x / 8) | 0)];
      else if (init === 'stripes') a[i] = (((k === 1 ? y : k === 2 ? x + y : x) / 4) | 0) & 3;
      else if (init === 'seed') a[i] = Math.max(Math.abs(x - n / 2), Math.abs(y - n / 2)) < n / 6 ? (r() * 4) | 0 : 0;
      else if (init === 'vortex') {
        const half = n / 2, dx = (x % half) - half / 2 + 0.5, dy = (y % half) - half / 2 + 0.5;
        const turn = ((x < half) !== (y < half) ? -1 : 1) * Math.atan2(dy, dx) / (Math.PI / 2);
        a[i] = (Math.floor(turn) + k) & 3;
      }
      else if (init === 'duo') {
        const left = x < n / 2, dx = x - (left ? n / 4 : (3 * n) / 4) + 0.5, dy = y - n / 2 + 0.5;
        a[i] = (Math.floor(((left ? 1 : -1) * Math.atan2(dy, dx)) / (Math.PI / 2)) + k) & 3;
      }
      else if (init === 'halves') a[i] = x < n / 2 ? (r() * 4) | 0 : (((x + y + k * 3) / 3) | 0) & 3;
      else a[i] = (r() * 4) | 0;
    }
  });
  // d1, d2: два останні переходи кожної клітини (трити −1, 0, +1); noise: окремий генератор шуму
  return { n, t: 0, s, next: axes(), noise: rng(seed ^ 0x5eed), d1: [0, 1, 2].map(() => new Int8Array(size)), d2: [0, 1, 2].map(() => new Int8Array(size)) };
}

// Сусідство радіуса r: квадрат (moore) або ромб.
export function neighbours(r, moore) {
  const out = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if ((dx || dy) && (moore || Math.abs(dx) + Math.abs(dy) <= r)) out.push([dx, dy]);
  return out;
}

// p = { r, moore, threshold, back, gate, dir:[±1,±1,±1], on?:[bool×3], noise?:0..1, wall?:bool }
// threshold і back: число для всіх осей або масив із трьох. on=false заморожує вісь. noise — частка
// переходів, замінених випадковим тритом. wall=true: краї не замикаються.
// tables: по таблиці на вісь замість спільної table; link: 'c' кільце (типово), 'h' ієрархія
// WHO→WHERE→WHEN, 'i' незалежні осі (формат дослідів E4).
// table: 64 трити замість порогів (формат дослідів): рядок d*16 + A*4 + B, де d = (фаза попередньої
// осі − своя) mod 4, A і B — групи 0, 1, 2–3, 4+ кількості сусідів на крок попереду та позаду.
const BUCKET = (c) => (c < 2 ? c : c < 4 ? 2 : 3);
const at = (v, k) => (Array.isArray(v) ? v[k] : v);
// Крок +dir, якщо принаймні threshold сусідів на крок попереду; інакше крок −dir, якщо back>0 і
// принаймні back сусідів на крок позаду. gate підвищує поріг осі, коли попередня вісь у F або N.
export function tick(w, p) {
  if (p.gen) return tickGen(w, p);
  if (p.cycle) return tickCycle(w, p);
  const { n, s, next, d1, d2 } = w, nb = neighbours(p.r, p.moore), offsets = Int32Array.from(nb, ([dx, dy]) => dy * n + dx);
  for (let k = 0; k < 3; k++) {
    const a = s[k], g = s[(k + 2) % 3], out = next[k], dir = p.dir[k];
    d1[k].set(d2[k]);
    const thr = at(p.threshold, k), back = at(p.back, k), on = p.on ? p.on[k] : true;
    const table = p.tables ? p.tables[k] : p.table, coupled = !(p.link === 'i' || (p.link === 'h' && k === 0));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, q = a[i], ahead = (q + dir + 4) & 3, behind = (q - dir + 4) & 3;
      let f = 0, b = 0;
      if (x >= p.r && x < n - p.r && y >= p.r && y < n - p.r) {
        // далеко від краю: сусідів беремо за готовими зсувами, без перевірок меж
        for (let m = 0; m < offsets.length; m++) { const v = a[i + offsets[m]]; if (v === ahead) f++; else if (v === behind) b++; }
      } else for (const [dx, dy] of nb) {
        let X = x + dx, Y = y + dy;
        if (X < 0 || X >= n || Y < 0 || Y >= n) { if (p.wall) continue; X = (X + n) % n; Y = (Y + n) % n; }
        const v = a[Y * n + X];
        if (v === ahead) f++; else if (v === behind) b++;
      }
      let d = !on ? 0 : table ? table[(coupled ? (g[i] - q) & 3 : 0) * 16 + BUCKET(dir > 0 ? f : b) * 4 + BUCKET(dir > 0 ? b : f)]
        : f >= thr + (g[i] >= 2 ? p.gate : 0) ? dir : back > 0 && b >= back ? -dir : 0;
      if (on && p.noise > 0 && w.noise() < p.noise) d = ((w.noise() * 3) | 0) - 1;
      d2[k][i] = d;
      out[i] = (q + d + 4) & 3;
    }
  }
  w.next = s; w.s = next; w.t++;
}

// Спільна частина нових родин: rule(k, i, count) повертає трит, count(test) рахує сусідів клітини.
function sweep(w, p, rule) {
  const { n, s, next, d1, d2 } = w, nb = neighbours(p.r, p.moore);
  for (let k = 0; k < 3; k++) d1[k].set(d2[k]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const count = (test) => {
      let c = 0;
      for (const [dx, dy] of nb) {
        let X = x + dx, Y = y + dy;
        if (X < 0 || X >= n || Y < 0 || Y >= n) { if (p.wall) continue; X = (X + n) % n; Y = (Y + n) % n; }
        if (test(Y * n + X)) c++;
      }
      return c;
    };
    const trits = rule(i, count);
    for (let k = 0; k < 3; k++) {
      let d = p.on && !p.on[k] ? 0 : trits[k];
      if ((!p.on || p.on[k]) && p.noise > 0 && w.noise() < p.noise) d = ((w.noise() * 3) | 0) - 1;
      d2[k][i] = d;
      next[k][i] = (s[k][i] + d + 4) & 3;
    }
  }
  w.next = s; w.s = next; w.t++;
}

// Generations (Greenberg-Hastings, коли survive порожній): кожна вісь окремо.
// T спокій, B збудження, F і N відновлення. Тритами це 0 або +1.
export function tickGen(w, p) {
  const birth = new Set([...p.gen.b].map(Number)), survive = new Set([...p.gen.s].map(Number)), s = w.s;
  sweep(w, p, (i, count) => s.map((a) => {
    const q = a[i];
    if (q > 1) return 1;
    const c = count((j) => a[j] === 1);
    return q === 0 ? (birth.has(c) ? 1 : 0) : survive.has(c) ? 0 : 1;
  }));
}

// Довгий цикл із L = 8 або 16 фаз: змійка по осях WHO і WHERE, тож за крок рухається одна вісь на один.
export const cycleState = (i) => { const row = i >> 2, col = i & 3; return [row & 1 ? 3 - col : col, row, 0]; };
export const cycleIndex = (a, b) => b * 4 + (b & 1 ? 3 - a : a);
// Крок рахується напряму (без замикань sweep): перебір сусідів зупиняється, щойно поріг набрано.
export function tickCycle(w, p) {
  const L = p.cycle, { n, s, next, d1, d2 } = w, [a, b] = s, thr = at(p.threshold, 0), nb = neighbours(p.r, p.moore);
  const idx = new Uint8Array(n * n), to = Array.from({ length: L }, (_, i) => cycleState(i));
  for (let i = 0; i < idx.length; i++) idx[i] = cycleIndex(a[i], b[i]) % L;
  for (let k = 0; k < 3; k++) d1[k].set(d2[k]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, want = (idx[i] + 1) % L;
    let c = 0;
    for (let m = 0; m < nb.length && c < thr; m++) {
      let X = x + nb[m][0], Y = y + nb[m][1];
      if (X < 0 || X >= n || Y < 0 || Y >= n) { if (p.wall) continue; X = (X + n) % n; Y = (Y + n) % n; }
      if (idx[Y * n + X] === want) c++;
    }
    for (let k = 0; k < 3; k++) {
      // крок до сусіднього коду: різниця фаз за модулем 4 дорівнює −1, 0 або +1
      const on = !p.on || p.on[k];
      let d = on && c >= thr ? ((to[want][k] - s[k][i] + 5) & 3) - 1 : 0;
      if (on && p.noise > 0 && w.noise() < p.noise) d = ((w.noise() * 3) | 0) - 1;
      d2[k][i] = d;
      next[k][i] = (s[k][i] + d + 4) & 3;
    }
  }
  w.next = s; w.s = next; w.t++;
}

// Початковий стан довгого циклу: ті самі форми, але з L фазами.
export function createCycle(n, seed, init, L) {
  const w = createWorld(n, seed, 'random'), r = rng(seed), half = Math.ceil(n / 2);
  const coarse = init === 'blocks' ? Math.ceil(n / 8) : half, table = Array.from({ length: coarse * coarse }, () => (r() * L) | 0);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    let v;
    if (init === 'blocks') v = table[((y / 8) | 0) * coarse + ((x / 8) | 0)];
    else if (init === 'mirror' || init === 'kaleido') {
      let u = Math.min(x, n - 1 - x), t = Math.min(y, n - 1 - y);
      if (init === 'kaleido' && u > t) [u, t] = [t, u];
      v = table[t * half + u];
    } else if (init === 'vortex') {
      const h = n / 2, dx = (x % h) - h / 2 + 0.5, dy = (y % h) - h / 2 + 0.5;
      v = Math.floor((((x < h) !== (y < h) ? -1 : 1) * Math.atan2(dy, dx) * L) / (2 * Math.PI) + L) % L;
    } else if (init === 'duo') {
      const left = x < n / 2, dx = x - (left ? n / 4 : (3 * n) / 4) + 0.5, dy = y - n / 2 + 0.5;
      v = Math.floor(((left ? 1 : -1) * Math.atan2(dy, dx) * L) / (2 * Math.PI) + L) % L;
    } else if (SHAPES[init]) v = shaped(init, x, y, n, L);
    else v = (r() * L) | 0;
    cycleState(v).forEach((q, k) => { w.s[k][i] = q; });
  }
  return w;
}

// Обʼєкт SUBIT-TRIT клітини: (A ; T1 ; T2) з двох останніх тактів.
export function tritOf(w, i) {
  const B = w.s.map((a) => a[i]), T2 = w.d2.map((a) => a[i]), T1 = w.d1.map((a) => a[i]);
  const M = B.map((q, k) => step(q, -T2[k])), A = M.map((q, k) => step(q, -T1[k]));
  return { A, T1, M, T2, B, routes: routes(A, B) };
}
