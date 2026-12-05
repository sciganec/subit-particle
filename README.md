# SUBIT-PARTICLE

**SUBIT-PARTICLE** — детермінований 2D particle-рушій і дослідницька пісочниця на React + TypeScript + Vite, де 6-бітний код `SUBIT-64` (0..63) є частиною ідентичності частинки, а початкові умови/пресети описуються як відтворювані стани.

> Статус проєкту: **SPECIFICATION/IMPLEMENTATION IN PROGRESS**.  
> Фізика, тести й UI реалізовані в коді; окремі аналітичні висновки мають статус евристики/аналогії, а не доведеного результату.

## Що це

- **Particle engine**: частинки з `x,y,vx,vy,code`, матриця взаємодій 64×64, режими взаємодії, межі світу `TORUS/REFLECT`, детерміновані seeds.
- **SUBIT-64**: онтологія коду `WHO × WHERE × WHEN` (6 біт, 64 стани), канонічне відображення коду/кольору, легенда та контролі.
- **Preset Lab**: 22 детерміновані пресети початкових умов (вкл. CA/GoL-inspired аналогії) з багатою динамікою, пошуком/фільтром, Random preset, рецептами генерації та перевіркою передбачень.
- **Generation Config**: параметри генерації пресета (`velScale`, `jitter`, `angle`, `codeShift`, `flipX`, `flipY`, `seedOffset`, `symmetry`, `codeLayout`) + рецепти/Remix/Seed Sweep — застосовуються до початкових умов, не змінюють фізичний закон рушія.
- **CA / Game of Life Lab**: окремий розділ клітинних автоматів (Life-like B/S), режими `finite-torus / finite-bounded / infinite`, налаштування розміру поля, конструктор (Draw/Erase/Pan + drag), pan/zoom/fit, rule presets + B/S input, fast-forward (+1/+10/+100), RLE import/export/drag&drop, undo/redo, координати курсора, population/births/deaths/bbox stats, population sparkline, density/center/stability hint, локальні CA challenges, CA state у Share URL.
- **Experiment Card**: copy/import JSON-картки (`presetId + presetGen + seeds + config + presentation`) для відтворюваного обміну експериментами.
- **Share URL / Debug**: `Copy Share URL` для відтворюваного стану через URL params; `?debug` або toggle `debug` для overlay зі станом рушія.
- **Fractal/Audio Atmosphere (PRESENTATION)**: детермінований фрактальний overlay (`mandelbrot/julia/tree`) та опційний Web Audio mapping від метрик симуляції; не впливають на фізику.
- **Pattern/Graph/Temporal/Topology/Statistics**: аналітичні інструменти для спостереження динаміки (з явними межами достовірності).

## Швидкий старт

```bash
npm install
npm run dev
```

Збірка:

```bash
npm run build
```

Попередній перегляд production-збірки:

```bash
npm run preview
```

## Структура репозиторію

```text
.
├─ src/
│  ├─ App.tsx                 # Основний рушій, UI, пресети, аналіз, тести
│  ├─ main.tsx                # Точка входу React
│  └─ index.css               # Стилі
├─ docs/
│  ├─ CA_GAME_OF_LIFE_RESEARCH.md
│  ├─ ROADMAP.md
│  ├─ THEORY.md
│  ├─ USER_GUIDE.md
│  └─ RELEASE_NOTES.md
├─ spec/
│  ├─ README.md
│  ├─ SPEC.md
│  ├─ STATE_MODEL.md
│  ├─ SUBIT64_MAPPING.md
│  └─ PRESET_REGISTRY.md
├─ CHANGELOG.md
└─ package.json
```

## Ключові концепти

### 1. SUBIT-64 як алфавіт стану

Код частинки — 6 біт (`0..63`). У SUBIT v0.1 це інтерпретується як:

- `WHO`: `ME/WE/YOU/THEY` (2 біти)
- `WHERE`: `EAST/SOUTH/WEST/NORTH` (2 біти)
- `WHEN`: `SPRING/SUMMER/AUTUMN/WINTER` (2 біти)

Див. [`spec/SUBIT64_MAPPING.md`](spec/SUBIT64_MAPPING.md).

### 2. Правило належить стану

Практичний принцип, запозичений із SUBIT-∞: відтворюваний експеримент має описуватися станом/конфігурацією, а не прихованими зовнішніми налаштуваннями. Для subit-particle це означає явний state model: частинки, seeds, матриця, параметри світу, режим, генераційні параметри, версії.

Див. [`spec/STATE_MODEL.md`](spec/STATE_MODEL.md).

### 3. Аналогії не колапсують у еквівалентність

CA/GoL-inspired пресети — **аналогії початкових умов** для particle-рушія. Вони **не** реалізують B3/S23, birth/survival, створення/знищення частинок чи CA-універсальність.

Див. [`docs/THEORY.md`](docs/THEORY.md) і [`docs/CA_GAME_OF_LIFE_RESEARCH.md`](docs/CA_GAME_OF_LIFE_RESEARCH.md).

## Пресети

Поточні ID пресетів (21):

`HUNGER`, `MULTICELLULAR`, `REPLICATORS`, `PREDATOR_PREY`, `SIGNAL_WAVES`, `BONDING_FILAMENTS`, `NICHES`, `COLLAPSE_REBIRTH`, `FLOCK_BOIDS`, `EDGE_OF_CHAOS`, `COLLIDING_GALAXIES`, `SHOCKWAVE`, `WORM`, `GLIDER_GUN`, `R_PENTOMINO`, `ACORN`, `PULSAR_CROSS`, `LIFE_SPACESHIP`, `DIEHARD`, `HIGHLIFE_REPLICATOR`, `SEEDS_BURST`, `DAY_NIGHT_MIRROR`.

Деталі: [`spec/PRESET_REGISTRY.md`](spec/PRESET_REGISTRY.md).

## Тести та якість

- У коді є вбудований набір self-tests (UI/`runAllTests`, поточна мітка: **127 тестів**).
- Збірка перевіряється командою `npm run build`.
- Статус тверджень слід читати через дисципліну SUBIT: `DEFINED / TESTED / IMPLEMENTED / EMPIRICAL / ANALOGY / DRAFT`.

## Документація

- [User Guide](docs/USER_GUIDE.md)
- [Theory](docs/THEORY.md)
- [Roadmap](docs/ROADMAP.md)
- [Release Notes](docs/RELEASE_NOTES.md)
- [Spec](spec/SPEC.md)
- [State Model](spec/STATE_MODEL.md)
- [SUBIT-64 Mapping](spec/SUBIT64_MAPPING.md)
- [Preset Registry](spec/PRESET_REGISTRY.md)

## Ліцензія

[MIT](LICENSE) © 2026 SUBIT-PARTICLE contributors.