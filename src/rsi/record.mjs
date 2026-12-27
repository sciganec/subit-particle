// Записує події для миттєвого відтворення: перші три родини кожного досліду. node src/rsi/record.mjs
import { writeFileSync } from 'node:fs';
import { runSeed as loopSeed } from '../../scripts/evolve/enum7.mjs';
import { runSeed as inventSeed } from '../../scripts/evolve/enum8.mjs';

const pack = (e) => JSON.parse(JSON.stringify(e, (k, v) => (v instanceof Uint8Array ? Buffer.from(v).toString('base64') : v)));
const out = {};
for (const [mode, seeds] of [['loop', [3001, 3002, 3003]], ['invent', [4001, 4002, 4003]]])
  for (const seed of seeds) {
    const ev = [], on = (e) => ev.push(pack(e));
    const row = mode === 'loop' ? loopSeed(seed, 5e5, 3, 3, on) : inventSeed(seed, 5e5, 3, on);
    on({ type: 'done', row });
    out[`${mode}:${seed}`] = ev;
  }
writeFileSync(new URL('./recorded.json', import.meta.url), JSON.stringify(out));
