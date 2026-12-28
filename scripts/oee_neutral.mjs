// Відбір проти контролю без відбору (docs/OEE_SUBIT64_PROTOCOL.md). node scripts/oee_neutral.mjs <from> <to>
import { createPreset } from '../src/oee/registry.mjs';

const [from = '101', to = '160'] = process.argv.slice(2);
function run(seed, neutral) {
  const e = createPreset('oee.subit64-hash', seed, { neutral });
  let longest = 0, top = 0, n = 0;
  for (let t = 1; t <= 5000; t++) {
    e.step();
    if (t > 4000 && t % 50 === 0) { const s = e.stats(); longest += s.complexity; top += s.order; n++; }
  }
  const s = e.stats();
  return { maxLen: s.maxLen, maxOrder: s.maxOrder, longest: longest / n, top: top / n, unique: s.unique, attempts: s.attempts, merges: s.merges, count: s.count };
}
const rows = [];
for (let seed = +from; seed <= +to; seed++) {
  const sel = run(seed, null);
  rows.push({ seed, sel, neu: run(seed, sel.merges / sel.attempts) });
}
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r *= (n - k + i) / i; return r; };
const sign = (w, l) => { let p = 0; for (let i = 0; i <= Math.min(w, l); i++) p += choose(w + l, i); return Math.min(1, 2 * p / 2 ** (w + l)); };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
for (const k of ['maxLen', 'maxOrder', 'longest', 'top', 'unique', 'merges', 'count']) {
  const w = rows.filter((r) => r.sel[k] > r.neu[k]).length, l = rows.filter((r) => r.sel[k] < r.neu[k]).length;
  console.log(k, 'відбір', mean(rows.map((r) => r.sel[k])).toFixed(2), 'контроль', mean(rows.map((r) => r.neu[k])).toFixed(2), `${w}/${rows.length - w - l}/${l}`, 'p', sign(w, l).toExponential(1));
}
