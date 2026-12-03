# State Model — SUBIT-PARTICLE

## 1. Принцип

**Правило належить стану**: відтворюваний експеримент визначається явним станом/конфігурацією, а не прихованими глобальними налаштуваннями.

## 2. Мінімальний стан симуляції (SUBIT⁺ практичний)

| Група | Поля | Призначення |
|---|---|---|
| Identity/versions | `ENGINE_VERSION`, `SCHEMA_VERSION`, `ONTOLOGY_VERSION`, `COLOR_MAPPING_ID` | Семантика та сумісність |
| World | `world.w`, `world.h`, `boundary`, `radius` | Простір і локальність взаємодії |
| Particles | `count`, `x[]`, `y[]`, `vx[]`, `vy[]`, `code[]` | Фізичний стан частинок |
| Rule/matrix | `mode`, `weights`, `matrix[]`, `pSeed`, `mSeed` | Правило взаємодії |
| Dynamics | `simStep`, `simSpeed`, `damping`, `maxSpeed` | Еволюція в часі |
| Generation | `presetId?`, `PresetGenConfig` | Як отримано початкову конфігурацію |
| Provenance | `snapshotId`, timestamps/source, test/check results | Походження та перевірки |

> Канонічна реалізація: `src/App.tsx`. Цей документ фіксує модель; при розбіжності код+тести є джерелом поведінки, а spec потребує синхронізації.

## 3. PresetGenConfig

```ts
type PresetGenConfig = {
  velScale: number;   // 0..3
  jitter: number;     // 0..20
  angle: number;      // radians
  codeShift: number;  // 0..63
  flipX: boolean;
  flipY: boolean;
  seedOffset: number; // -9999..9999
  symmetry: 'none' | 'mirrorX' | 'mirrorY' | 'radial2' | 'radial4';
}
```

### Інваріанти генерації
- Зберігає `N` пресета.
- Не виходить за межі світу після wrap/clamp за правилами генератора.
- Коди лишаються в `0..63`.
- Детермінована для однакових `(presetId, gen, preset.seed)`.

## 4. Детермінізм

| Рівень | Очікування | Статус |
|---|---|---|
| Preset build | Однаковий preset+gen => однакові particles/meta | TESTED |
| Matrix seed | Однаковий seed/config => однакова матриця | IMPLEMENTED |
| Simulation step | Очікується відтворюваність у межах одного runtime/build | IMPLEMENTED/EMPIRICAL |
| Cross-platform float | Можливі чисельні відмінності | DRAFT/RISK |

## 5. Snapshot / Provenance

Snapshot повинен містити достатньо даних для відтворення або аналізу:
- стан частинок і світу;
- seeds/matrix/mode/weights;
- версії схеми/рушія/онтології;
- джерело (preset/manual/import);
- за потреби — хеш/ідентифікатор.

Рекомендований provenance мінімум:

```json
{
  "engine_version": "0.3.4",
  "schema_version": "...",
  "ontology_version": "SUBIT-64",
  "source": "preset|manual|import",
  "preset_id": "GLIDER_GUN",
  "preset_gen": { "velScale": 1, "jitter": 0, "angle": 0, "codeShift": 0, "flipX": false, "flipY": false, "seedOffset": 0, "symmetry": "none" },
  "seeds": { "particle": 32001, "matrix": 33001 }
}
```

## 6. Ризики моделі стану

- Приховані залежності від UI-state замість engine-state.
- Неповний snapshot (відсутні weights/mode/gen).
- Зміна версії без міграції.
- Колапс аналогії в твердження (CA-поведінка приписується рушію без метрики).