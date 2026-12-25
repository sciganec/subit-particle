// Крок 1 роадмапу: масштабування частоти мутацій.
import { MU0, META } from './mutator.mjs';

export const edits = (mu) => mu.reduce((a, g) => a + (g.kind === META ? 0 : g.w / 32), 0);

// Множить ваги всіх генів (крім META); вага понад 32 ділиться на кілька копій гена.
export function scaleMu(mu, s) {
  const out = [];
  for (const g of mu) {
    if (g.kind === META) { out.push(g); continue; }
    let w = g.w * s;
    for (; w > 32; w -= 32) out.push({ ...g, w: 32 });
    out.push({ ...g, w });
  }
  return out;
}
export const SCALES = [0.125, 0.25, 0.5, 1, 2, 4];
export const rateMu = (s) => scaleMu(MU0, s);
