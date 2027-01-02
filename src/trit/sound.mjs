// Тихий ембієнт зі змін поля. notes() — чиста функція (її перевіряє scripts/trit/test.mjs), ambient() — відтворення.
// Пентатоніка: будь-які дві ноти звучать злагоджено.
export const SCALE = [0, 1, 2].flatMap((octave) => [0, 2, 4, 7, 9].map((step) => 130.81 * 2 ** (octave + step / 12)));

// Три вертикальні смуги поля дають по голосу: висота ноти — де відбуваються зміни (вище на полі — вищий звук),
// гучність — скільки клітин змінилося.
export function notes(before, now, n) {
  const out = [];
  for (let band = 0; band < 3; band++) {
    const from = Math.floor((band * n) / 3), to = Math.floor(((band + 1) * n) / 3);
    let changed = 0, height = 0;
    for (let y = 0; y < n; y++) for (let x = from; x < to; x++) if (before[y * n + x] !== now[y * n + x]) { changed++; height += y; }
    const share = changed / (n * (to - from));
    if (share < 0.002) continue;
    // середня висота змін майже завжди біля центру, тож ноту зсуває ще й кількість клітин
    const index = (Math.floor((1 - height / changed / n) * SCALE.length) + (changed % 5) + SCALE.length) % SCALE.length;
    out.push({ freq: SCALE[index], gain: 0.04 + 0.08 * Math.min(1, share * 3), pan: (band - 1) * 0.6 });
  }
  return out;
}

export function ambient(ctx) {
  const master = ctx.createGain(), soft = ctx.createBiquadFilter(), echo = ctx.createDelay(1), back = ctx.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 1800; echo.delayTime.value = 0.42; back.gain.value = 0.35;
  soft.connect(master); soft.connect(echo); echo.connect(back); back.connect(echo); back.connect(master); master.connect(ctx.destination);
  master.gain.value = 0;
  // тихий фон: до і соль октавою нижче, ледь розстроєні
  const drone = [65.41, 98.0, 65.7].map((freq) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = freq; gain.gain.value = 0.035; osc.connect(gain); gain.connect(soft); osc.start();
    return osc;
  });
  const voice = ({ freq, gain, pan }, when) => {
    const osc = ctx.createOscillator(), env = ctx.createGain(), side = ctx.createStereoPanner?.();
    osc.type = 'triangle'; osc.frequency.value = freq;
    env.gain.setValueAtTime(0, when); env.gain.linearRampToValueAtTime(gain, when + 0.35); env.gain.exponentialRampToValueAtTime(0.0001, when + 2.8);
    osc.connect(env);
    if (side) { side.pan.value = pan; env.connect(side); side.connect(soft); } else env.connect(soft);
    osc.start(when); osc.stop(when + 3);
  };
  return {
    play(list, when = ctx.currentTime) { list.forEach((v, i) => voice(v, when + i * 0.28)); },
    volume(v) { master.gain.setTargetAtTime(v, ctx.currentTime, 0.4); },
    stop() { drone.forEach((o) => o.stop()); master.disconnect(); },
  };
}
