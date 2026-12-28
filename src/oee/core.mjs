// Спільна частина модуля oee.*: генератор, хеші, метрики MODES, компоненти на торі, FFT.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

export function hashBytes(bytes, h = 2166136261) {
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const hashArrays = (...arrays) => arrays.reduce((h, a) => hashBytes(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), h), 2166136261);

export function entropy(iterable) {
  const counts = [...iterable];
  let n = 0, H = 0;
  for (const c of counts) n += c;
  for (const c of counts) if (c > 0) H -= (c / n) * Math.log(c / n);
  return H || 0;
}

// Novelty: кількість уперше побачених хешів за останні 500 тіків, поділена на 500.
export function noveltyTracker(window = 500) {
  const seen = new Set(), recent = [];
  return {
    add(tick, h) { if (!seen.has(h)) { seen.add(h); recent.push(tick); } },
    value(tick) { while (recent.length && recent[0] <= tick - window) recent.shift(); return recent.length / window; },
    get total() { return seen.size; },
  };
}

// Зв'язні компоненти (сусідство Мура) на торі W×H. Повертає списки індексів клітин.
export function components(active, W, H) {
  const label = new Uint8Array(W * H), out = [];
  for (let s = 0; s < W * H; s++) {
    if (!active[s] || label[s]) continue;
    const cells = [s]; label[s] = 1;
    for (let q = 0; q < cells.length; q++) {
      const x = cells[q] % W, y = (cells[q] / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = ((y + dy + H) % H) * W + ((x + dx + W) % W);
        if (active[j] && !label[j]) { label[j] = 1; cells.push(j); }
      }
    }
    out.push(cells);
  }
  return out;
}

// FFT для n = 2^k або 3·2^k.
function radix2(n) {
  const rev = new Uint16Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  return (re, im, inv) => {
    for (let i = 0; i < n; i++) if (i < rev[i]) {
      let t = re[i]; re[i] = re[rev[i]]; re[rev[i]] = t;
      t = im[i]; im[i] = im[rev[i]]; im[rev[i]] = t;
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half, wr = cos[k * step], wi = inv ? -sin[k * step] : sin[k * step];
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  };
}
function fft1(n) {
  if ((n & (n - 1)) === 0) return radix2(n);
  const m = n / 3, sub = radix2(m);
  const R = [0, 1, 2].map(() => new Float64Array(m)), I = [0, 1, 2].map(() => new Float64Array(m));
  const cos = new Float64Array(n), sin = new Float64Array(n);
  for (let i = 0; i < n; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  return (re, im, inv) => {
    for (let r = 0; r < 3; r++) { for (let i = 0; i < m; i++) { R[r][i] = re[3 * i + r]; I[r][i] = im[3 * i + r]; } sub(R[r], I[r], inv); }
    for (let k = 0; k < n; k++) {
      let xr = 0, xi = 0;
      for (let r = 0; r < 3; r++) {
        const t = (r * k) % n, wr = cos[t], wi = inv ? -sin[t] : sin[t];
        xr += R[r][k % m] * wr - I[r][k % m] * wi; xi += R[r][k % m] * wi + I[r][k % m] * wr;
      }
      re[k] = xr; im[k] = xi;
    }
  };
}

// Циклічна згортка поля n×n з ядром K(r/R), нормованим на суму 1.
export function convolver(n, R, K) {
  const f = fft1(n), cr = new Float64Array(n), ci = new Float64Array(n);
  const fft2 = (re, im, inv) => {
    for (let y = 0; y < n; y++) f(re.subarray(y * n, (y + 1) * n), im.subarray(y * n, (y + 1) * n), inv);
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) { cr[y] = re[y * n + x]; ci[y] = im[y * n + x]; }
      f(cr, ci, inv);
      for (let y = 0; y < n; y++) { re[y * n + x] = cr[y]; im[y * n + x] = ci[y]; }
    }
  };
  const kr = new Float64Array(n * n), ki = new Float64Array(n * n), ar = new Float64Array(n * n), ai = new Float64Array(n * n);
  let sum = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const r = Math.hypot(x, y) / R;
    if (r > 0 && r < 1) { const v = K(r); kr[((y + n) % n) * n + ((x + n) % n)] = v; sum += v; }
  }
  for (let i = 0; i < n * n; i++) kr[i] /= sum;
  fft2(kr, ki, false);
  return (A, U) => {
    for (let i = 0; i < n * n; i++) { ar[i] = A[i]; ai[i] = 0; }
    fft2(ar, ai, false);
    for (let i = 0; i < n * n; i++) { const r = ar[i], m = ai[i]; ar[i] = r * kr[i] - m * ki[i]; ai[i] = r * ki[i] + m * kr[i]; }
    fft2(ar, ai, true);
    for (let i = 0; i < n * n; i++) U[i] = ar[i] / (n * n);
  };
}
