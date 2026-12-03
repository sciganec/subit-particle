# Preset Registry

Реєстр детермінованих пресетів SUBIT-PARTICLE.  
**Source of truth для значень**: `PRESET_META` і `buildPreset()` у `src/App.tsx`.

## Статуси

- `DEFINED` — визначено в метаданих.
- `IMPLEMENTED` — реалізовано в генераторі.
- `TESTED` — покрито self-test/перевіркою детермінізму.
- `PRED-CHECK` — має гілку `checkPresetPrediction`.
- `ANALOGY` — натхненно зовнішнім патерном/моделлю, не еквівалентність.

## Реєстр

| ID | Назва | Seed | N | R | Boundary | DynamicType | Complexity | Статус | Нотатка |
|---|---|---:|---:|---:|---|---|---:|---|---|
| `HUNGER` | Hunger Games | 31001 | 600 | 35 | TORUS | Хижак | 3 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Фуражири/плями; немає ресурсу енергії. |
| `MULTICELLULAR` | Multicellular | 31002 | 480 | 28 | REFLECT | Зграя | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Когерентні клітини; немає ділення/зв’язків. |
| `REPLICATORS` | Replicators | 31003 | 300 | 30 | TORUS | Поділ | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Розходження кластера; немає створення частинок. |
| `PREDATOR_PREY` | Predator-Prey | 31004 | 500 | 45 | TORUS | Хижак | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Різниця швидкостей; немає поїдання. |
| `SIGNAL_WAVES` | Signal Waves | 31005 | 700 | 25 | REFLECT | Хвиля | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Радіальні кільця; немає сигналів. |
| `BONDING_FILAMENTS` | Bonding Filaments | 31006 | 550 | 40 | TORUS | Зграя | 3 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Хаби/філаменти; немає об’єктів-зв’язків. |
| `NICHES` | Niches | 31007 | 600 | 32 | REFLECT | Хаос | 3 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Різна щільність ніш; немає ресурсів. |
| `COLLAPSE_REBIRTH` | Collapse-Rebirth | 31008 | 800 | 38 | TORUS | Колапс | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Колапс/розширення; немає народження частинок. |
| `FLOCK_BOIDS` | Flock Boids | 31009 | 600 | 50 | TORUS | Зграя | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Когерентні напрями; не Boids-правила рушія. |
| `EDGE_OF_CHAOS` | Edge of Chaos | 31010 | 650 | 30 | TORUS | Хаос | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Поріг перколяції як метафора; не доведена критичність. |
| `COLLIDING_GALAXIES` | Colliding Galaxies | 31011 | 600 | 35 | TORUS | Колапс | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Спіралі/зіткнення; немає гравітаційного закону. |
| `SHOCKWAVE` | Shockwave | 31012 | 700 | 30 | REFLECT | Хвиля | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Ударна хвиля; немає тиску як фізичної моделі. |
| `WORM` | Worm | 21281 | 770 | 32 | TORUS | Поділ + Хвиля | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Складна морфологія; без нейромереж/навчання. |
| `GLIDER_GUN` | Glider Gun | 32001 | 600 | 28 | TORUS | Хвиля | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Аналогія Gosper glider gun; не B3/S23. |
| `R_PENTOMINO` | R-Pentomino | 32002 | 500 | 30 | TORUS | Хаос | 5 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Methuselah-аналогія; не CA-еволюція. |
| `ACORN` | Acorn | 32003 | 520 | 30 | TORUS | Поділ | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Methuselah-аналогія з drift. |
| `PULSAR_CROSS` | Pulsar Cross | 32004 | 480 | 32 | REFLECT | Хвиля | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Осцилятор/симетрія; період не гарантований. |
| `LIFE_SPACESHIP` | Life Spaceship | 32005 | 450 | 30 | TORUS | Зграя | 3 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Spaceship-мотив; рух через початкову швидкість. |
| `DIEHARD` | Diehard | 32006 | 480 | 28 | TORUS | Хаос | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Methuselah-аналогія; у GoL зникає, тут — розсіяння. |
| `HIGHLIFE_REPLICATOR` | HighLife Replicator | 32007 | 520 | 30 | TORUS | Поділ | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Реплікатор-мотив; немає створення частинок. |
| `SEEDS_BURST` | Seeds Burst | 32008 | 500 | 26 | TORUS | Колапс | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | Seeds B2/S мотив; burst через outward velocity. |
| `DAY_NIGHT_MIRROR` | Day & Night Mirror | 32009 | 512 | 30 | REFLECT | Хвиля | 4 | DEFINED, IMPLEMENTED, TESTED, PRED-CHECK, ANALOGY | On/off симетрія як дзеркальні кластери. |

## Prediction checks (наявні)

Пресети з `checkPresetPrediction`: `HUNGER`, `MULTICELLULAR`, `REPLICATORS`, `PREDATOR_PREY`, `SIGNAL_WAVES`, `BONDING_FILAMENTS`, `NICHES`, `COLLAPSE_REBIRTH`, `FLOCK_BOIDS`, `EDGE_OF_CHAOS`, `COLLIDING_GALAXIES`, `SHOCKWAVE`, `WORM`, `GLIDER_GUN`, `R_PENTOMINO`, `ACORN`, `PULSAR_CROSS`, `LIFE_SPACESHIP`, `DIEHARD`, `HIGHLIFE_REPLICATOR`, `SEEDS_BURST`, `DAY_NIGHT_MIRROR`.

> Статус `PRED-CHECK` означає наявність перевірки в коді, не “підтверджено назавжди”.

## Політика додавання пресета

1. Додати `PRESET_META` (визначення, мотивація, прогноз, обмеження, seed/N/R/boundary).
2. Реалізувати детермінований `buildPreset` з точною кількістю `N`.
3. Додати one-liner/UI запис.
4. Додати prediction check (або явно позначити `NO-PRED-CHECK` з причиною).
5. Додати self-tests: детермінізм, N, межі, коди, специфічна властивість.
6. Оновити реєстр і changelog.