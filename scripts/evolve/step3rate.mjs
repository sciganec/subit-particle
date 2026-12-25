// Кроки 3 і 5: відбір колоній, зокрема з вирівняною частотою редагувань.
// node step3rate.mjs <seed> <select|random>[_frozen] <out.json>
import { writeFileSync } from 'node:fs';
import { runColonies } from './colonies.mjs';
import { MU0 } from './mutator.mjs';
import { edits, scaleMu } from './rates.mjs';
import { assay } from './transfer.mjs';

const [seed, mode, out] = process.argv.slice(2);
// суфікс _frozen: мутатори успадковуються без змін (крок 6)
const [how, frozen] = mode.split('_');
const r = runColonies(+seed, how, { frozen: frozen === 'frozen' });
const same = r.late.map((mu) => (edits(mu) > 0 ? scaleMu(mu, edits(MU0) / edits(mu)) : mu));
const a = (mus) => assay('subit', mus, { trials: 40, budget: 3000, seed: +seed }).all;
writeFileSync(out, JSON.stringify({ seed: +seed, mode, early: a(r.early), raw: a(r.late), same: a(same) }));
