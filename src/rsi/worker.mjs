// Запускає той самий код експериментів, що й у scripts/evolve, і пересилає події.
import { runSeed as loopSeed } from '../../scripts/evolve/enum7.mjs';
import { runSeed as inventSeed } from '../../scripts/evolve/enum8.mjs';

self.onmessage = ({ data: { mode, seed } }) => {
  const on = (e) => self.postMessage(e);
  try {
    const row = mode === 'loop' ? loopSeed(seed, 5e5, 3, 3, on) : inventSeed(seed, 5e5, 3, on);
    on({ type: 'done', row });
  } catch (err) { on({ type: 'error', message: String(err) }); }
};
