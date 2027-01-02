// Важкий друк у фоновому потоці: постер, серія за насінням, вектор.
import { createCycle, createWorld, cycleIndex, tick } from './core.mjs';
import { classGrid, poster } from './look.mjs';
import { svg } from './vector.mjs';

const phasesOf = (w, cycle, axis) => Uint8Array.from({ length: w.s[0].length }, (_, i) => (cycle ? cycleIndex(w.s[0][i], w.s[1][i]) % cycle : w.s[axis][i]));

self.onmessage = ({ data: job }) => {
  const { n, colors } = job;
  if (job.kind === 'poster') {
    const data = poster(job.phases, n, colors, job.opts);
    self.postMessage({ data }, [data.buffer]);
  } else if (job.kind === 'svg') {
    const { color, pieces } = classGrid(job.phases, n, colors.length, job.opts);
    self.postMessage({ svg: svg({ cls: color, lines: job.opts.lead ? pieces : color, S: job.opts.S, colors, fill: job.fill, lead: job.opts.lead }) });
  } else {
    // кожне насіння проживає стільки ж тактів, скільки поточне поле
    job.seeds.forEach((seed, i) => {
      const { p, init, ticks, axis } = job;
      const w = p.cycle ? createCycle(n, seed, init, p.cycle) : createWorld(n, seed, init);
      for (let t = 0; t < ticks; t++) tick(w, p);
      const data = poster(phasesOf(w, p.cycle, axis), n, colors, job.opts);
      self.postMessage({ i, seed, data }, [data.buffer]);
    });
    self.postMessage({ done: true });
  }
};
