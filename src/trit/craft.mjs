// Рукоділля та предмети: схема вишивки і рельєф для 3D-друку. Чисті функції, щоб їх перевіряв scripts/trit/test.mjs.
export const SYMBOLS = ['●', '×', '○', '▲'];

// Поле n×n (скельця 0…3) → схема S×S: кожен хрестик бере найчастіше скельце свого квадрата.
export function chart(pieces, n, S) {
  const cells = new Uint8Array(S * S), counts = [0, 0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const tally = [0, 0, 0, 0], x0 = Math.floor((x * n) / S), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * n) / S)), y0 = Math.floor((y * n) / S), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * n) / S));
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) tally[pieces[v * n + u]]++;
    const q = tally.indexOf(Math.max(...tally));
    cells[y * S + x] = q; counts[q]++;
  }
  return { cells, counts };
}

// Двійковий STL: плитка size мм, основа base мм, рельєф relief мм. Висота йде за фазою по колу, тож без обривів на стику фаз.
export function stl(phases, n, L, { size = 100, base = 2, relief = 4 } = {}) {
  const N = n + 1, z = new Float32Array(N * N);
  // висота вершини — середнє сусідніх клітин; край повторює протилежний, поле замкнене в тор
  const h = (x, y) => (1 - Math.cos((2 * Math.PI * phases[((y + n) % n) * n + ((x + n) % n)]) / L)) / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) z[y * N + x] = base + (relief * (h(x, y) + h(x - 1, y) + h(x, y - 1) + h(x - 1, y - 1))) / 4;
  const step = size / n, top = (x, y) => [x * step, (n - y) * step, z[y * N + x]], low = (x, y) => [x * step, (n - y) * step, 0];
  const triangles = [];
  const quad = (a, b, c, d) => triangles.push([a, b, c], [a, c, d]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) quad(top(x, y), top(x, y + 1), top(x + 1, y + 1), top(x + 1, y));
  // боки; дно — віяло з центра, щоб ребра збігалися з боками
  const rim = [];
  for (let x = 0; x < n; x++) rim.push([x, 0]);
  for (let y = 0; y < n; y++) rim.push([n, y]);
  for (let x = n; x > 0; x--) rim.push([x, n]);
  for (let y = n; y > 0; y--) rim.push([0, y]);
  const center = [size / 2, size / 2, 0];
  rim.forEach(([x, y], i) => {
    const [u, v] = rim[(i + 1) % rim.length];
    quad(top(x, y), top(u, v), low(u, v), low(x, y));
    triangles.push([center, low(x, y), low(u, v)]);
  });
  const out = new DataView(new ArrayBuffer(84 + 50 * triangles.length));
  out.setUint32(80, triangles.length, true);
  triangles.forEach(([a, b, c], i) => {
    const u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
    const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...m) || 1;
    [...m.map((q) => q / len), ...a, ...b, ...c].forEach((q, k) => out.setFloat32(84 + 50 * i + 4 * k, q, true));
  });
  return new Uint8Array(out.buffer);
}
