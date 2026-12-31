// E2: запуск за PROTOCOL_E2.md. Потребує gcc. node scripts/trit/e2.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir, availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rng } from './lab.mjs';
import { step, start } from './dyn.mjs';
import { features } from './dyn2.mjs';

const enc = (t) => t.map((v) => '-0+'[v + 1]).join('');
const times = (bin, t, n, seeds, cap) => seeds.map((s) => {
  const out = execFileSync(bin, ['T:' + enc(t), String(n), String(s), String(cap)]).toString().trim();
  return out === 'censored' ? Infinity : out.split(' ').slice(0, 2).reduce((a, b) => a + Number(b), 0);
});
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const look = (t, seed, warm) => features((s, o) => step(s, o, Int8Array.from(t), 128), (x) => start(x, 128), seed, warm);
const structured = (x) => x.a >= 0.005 && x.a <= 0.35 && x.cl <= 0.9 && x.turn >= 0.7;
const range = (a, k) => Array.from({ length: k }, (_, i) => a + i);

if (!isMainThread) {
  const { bin, base, select, id } = workerData, r = rng(1000 + id + (select ? 0 : 100)), int = (k) => (r() * k) | 0;
  let parent = base, fit = median(times(bin, base, 24, range(1, 5), 3e5)), accepted = 0;
  for (let g = 0; g < 150; g++) {
    const child = parent.slice(), picked = new Set(), k = 1 + int(3);
    while (picked.size < k) picked.add(int(64));
    for (const i of picked) child[i] = ((child[i] + 1 + 1 + int(2)) % 3) - 1;
    if (!structured(look(child, 99, 400))) continue;
    const f = median(times(bin, child, 24, range(1, 5), 3e5));
    if (!select || f >= fit) { parent = child; fit = f; accepted++; }
    if (g % 25 === 0) parentPort.postMessage({ progress: `${select ? 'відбір' : 'дрейф'} ${id} крок ${g} медіана ${fit}` });
  }
  const held = range(101, 9);
  const t24 = times(bin, parent, 24, held, 6e6), t32 = times(bin, parent, 32, held, 6e6);
  const later = [2000, 10000].map((w) => look(parent, 7, w));
  parentPort.postMessage({ done: { select, id, table: enc(parent), accepted, train: String(fit), t24: t24.map(String), t32: t32.map(String), med24: String(median(t24)), med32: String(median(t32)), later, keeps: later.every(structured) } });
} else {
  const bin = mkdtempSync(`${tmpdir()}/e2-`) + '/period';
  execFileSync('gcc', ['-O3', '-march=native', new URL('./e1_period.c', import.meta.url).pathname, '-o', bin]);
  const main = readFileSync(new URL('../../src/trit/main.mjs', import.meta.url), 'utf8');
  const base = [...main.match(/^ {2}boil: \[.*table: '([-0+]{64})'/m)[1]].map((c) => '-0+'.indexOf(c) - 1);
  const held = range(101, 9);
  const out = { base: { table: enc(base), med24: String(median(times(bin, base, 24, held, 6e6))), med32: String(median(times(bin, base, 32, held, 6e6))) }, runs: [] };
  console.log('boil', out.base.med24, out.base.med32);
  const jobs = [true, false].flatMap((select) => range(0, 4).map((id) => ({ bin, base, select, id })));
  await Promise.all(range(0, availableParallelism()).map(async () => {
    while (jobs.length) {
      const job = jobs.shift();
      await new Promise((ok, fail) => new Worker(new URL(import.meta.url), { workerData: job }).on('error', fail).on('exit', ok).on('message', (m) => {
        if (m.progress) return console.log(m.progress);
        out.runs.push(m.done);
        console.log('ГОТОВО', m.done.select ? 'відбір' : 'дрейф', m.done.id, 'med24', m.done.med24, 'med32', m.done.med32, 'структури', m.done.keeps);
        writeFileSync(new URL('./e2_results.json', import.meta.url), JSON.stringify(out));
      }));
    }
  }));
  const num = (s) => Number(s), sel = out.runs.filter((x) => x.select), drift = out.runs.filter((x) => !x.select);
  const mid = (a) => { const s = a.map((x) => num(x.med32)).sort((p, q) => p - q); return (s[1] + s[2]) / 2; };
  out.gate = { tenfold: sel.filter((x) => num(x.med32) >= 10 * num(out.base.med32)).length, select: String(mid(sel)), drift: String(mid(drift)), keeps: sel.filter((x) => x.keeps).length };
  out.gate.passed = out.gate.tenfold >= 3 && mid(sel) > mid(drift) && out.gate.keeps >= 3;
  console.log('ВОРОТА', JSON.stringify(out.gate));
  writeFileSync(new URL('./e2_results.json', import.meta.url), JSON.stringify(out));
}
