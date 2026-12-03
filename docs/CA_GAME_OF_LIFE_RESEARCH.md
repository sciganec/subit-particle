# Дослідження: клітинні автомати, Conway’s Game of Life та SUBIT-PARTICLE

Дата: 2026-12-02  
Контекст: дослідження для розвитку пресетів і параметрів генерації у `subit-particle` (particle engine, детерміновані початкові умови; **не** grid-CA рушій).

## 1. Джерела (надані користувачем) та опрацювання

### Довідники / енциклопедії
| Джерело | Тип | Що взято |
|---|---|---|
| [LifeWiki](https://conwaylife.com/wiki/) | Вікі спільноти | Таксономія патернів, теми Turing machine / Universal computer / QFT / LifeViewer. Прямий fetch частини сторінок давав 403, тому використано вторинні описи та перехресні джерела. |
| [Wikipedia: Conway's Game of Life](https://en.wikipedia.org/wiki/Conway%27s_Game_of_Life) | Енциклопедія | Правила B3/S23, історія, таксономія патернів, обчислювальність, симуляція, варіації. |
| [Wikipedia: Life-like cellular automaton](https://en.wikipedia.org/wiki/Life-like_cellular_automaton) | Енциклопедія | Нотація B/S, таблиця правил, класи поведінки, узагальнення. |
| [Hickerson: Sliding block memory](http://www.radicaleye.com/lifepage/patterns/sbm/sbm.html) | Технічна довідка | Пам’ять/лічильники на sliding block memory (джерело в списку; ключова ідея для обчислювальності GoL). |
| [conwaylife.appspot.com pattern library](https://conwaylife.appspot.com/library/) | Бібліотека патернів | Каталог патернів для експериментів/перевірки. |

### Книжки
| Джерело | Що важливо для проєкту |
|---|---|
| Paul Rendell, *Turing Machine Universality of the Game of Life* (Springer, 2016) | Конструктивний доказ універсальності GoL через TM. |
| Johnston & Greene, *Conway's Game of Life: Mathematics and Construction* (2022) | Систематизація математики/конструкцій. |
| Berlekamp, Conway, Guy, *Winning Ways* | Класичний доказ/виклад універсальності. |
| Adamatzky (ed.), *Collision-Based Computing* (Springer) | Глайдерні зіткнення/обчислення. |

### Статті / технічні тексти
| Джерело | Ключова ідея |
|---|---|
| [Rennard, Implementation of logical functions in the Game of Life (arXiv:cs/0406009)](https://arxiv.org/pdf/cs/0406009.pdf) | Логічні функції/вентилі на глайдерах. |
| [De Lacy Costello et al., Logical Gates via Gliders Collisions (arXiv:1803.05496)](https://arxiv.org/pdf/1803.05496.pdf) | Вентилі через зіткнення глайдерів. |
| [Nicholas Carlini, Digital Logic Gates on Conway's Game of Life](https://nicholas.carlini.com/writing/2020/digital-logic-game-of-life.html) | Практична побудова AND/OR/NOT, crossover, duplicator, rotator; glider-stream як “дріт”; ripple-carry adder. |
| [Rendell, Details of a Turing Machine in Conway's Game of Life](http://rendell-attic.org/gol/tmdetails.htm) | Деталі конструкції TM. |
| [Theorem of the Day: Turing-completeness of Life](https://www.theoremoftheday.org/LogicAndComputerScience/Life/TotDLife.pdf) | Стисле доведення/огляд. |
| [Quest for Tetris: Overview](https://github.com/QuestForTetris/tetris-writeup/blob/master/Overview.md) | Архітектура Tetris у GoL (метапікселі/логіка/пам’ять). |
| [Lisp in Life](https://woodrush.github.io/lisp-in-life/) | Інтерпретатор Lisp у GoL. |

### ІІ / теорія обчислень (контекст)
- [Attention is Turing Complete (JMLR)](https://jmlr.org/papers/volume22/20-302/20-302.pdf), [What Formal Languages Can Transformers Express? (TACL)](https://direct.mit.edu/tacl/article/doi/10.1162/tacl_a_00663/120983/What-Formal-Languages-Can-Transformers-Express-A), [Constant Bit-size Transformers Are Turing Complete (NeurIPS)](https://neurips.cc/virtual/2025/poster/118051), [Church–Turing thesis](https://en.wikipedia.org/wiki/Church%E2%80%93Turing_thesis).  
  Використано як теоретичний міст: універсальність обчислень у простих правилах/системах; **не** як твердження про фізичну еквівалентність SUBIT-PARTICLE до CA/NN.

### Інструменти
- [Golly](https://golly.sourceforge.io/), [Golly web](https://golly.sourceforge.io/webapp/golly.html), [copy.sh/life](https://copy.sh/life/), [QFT GitHub](https://github.com/QuestForTetris/QFT).

## 2. Ключові факти з літератури

### 2.1 Правила Conway’s Game of Life (B3/S23)
- Нескінченна 2D сітка, стани alive/dead, Moore neighborhood (8 сусідів).
- Birth: dead + рівно 3 живі сусіди → alive.
- Survival: alive + 2 або 3 → alive.
- Інакше → dead.
- Еволюція детермінована початковим станом (zero-player game).

### 2.2 Таксономія патернів
| Клас | Опис | Типові приклади |
|---|---|---|
| Still life | Не змінюється | Block, Beehive, Loaf, Boat, Tub |
| Oscillator | Повертається до стану за період p | Blinker (2), Toad (2), Beacon (2), Pulsar (3), Pentadecathlon (15) |
| Spaceship | Зсувається по сітці | Glider, LWSS, MWSS, HWSS |
| Gun | Стаціонарний емітер spaceship | Gosper glider gun, Simkin glider gun |
| Methuselah | Малий старт, довга стабілізація | R-pentomino (1103 поколінь), Acorn (5206), Diehard (зникає за 130) |
| Puffer / Rake / Breeder | Залишають слід / емітять ships / квадратичний ріст | Puffer train, rake, Gosper breeder |
| Infinite growth / replicator-like | Необмежений ріст/копіювання | Block-laying switch engine, Gemini, 0E0P metacell |

### 2.3 Обчислювальність
- GoL є **Turing-complete**: за допомогою глайдерів, guns, sliding block memory, логічних вентилів, лічильників можна побудувати універсальні конструкції.
- Практичні демонстрації: Conway/Winnings Ways (теорія), Gosper (gun), sliding block memory (Hickerson), Rendell TM, Carlini glider-stream logic gates/adder, Quest for Tetris, Lisp in Life, 0E0P metacell.
- Наслідок: поведінка загального випадку пов’язана з undecidability/halting-problem аспектами (не для кожного питання є простий загальний прогноз).

### 2.4 Life-like правила (B/S)
Нотація `Bx/Sy`: birth при x сусідах, survival при y.

| Правило | Назва | Поведінка/значення |
|---|---|---|
| B3/S23 | Life | Складна, універсальна |
| B36/S23 | HighLife | Схоже на Life + малий replicator |
| B2/S | Seeds | Phoenix/вибуховий хаос; живі клітини гинуть одразу |
| B3678/S34678 | Day & Night | Симетрія on/off, складна інженерія |
| B3/S012345678 | Life without Death | Клітини не вмирають; інк-спот/лабіринтний ріст |
| B35678/S5678 | Diamoeba | Хаотичні діамантові межі |
| B36/S125 | 2x2 | Блокова 2x2 динаміка |
| B368/S245 | Morley/Move | Повільні/високоперіодні spaceship |
| B4678/S35678 | Anneal | Majority/curve-shortening поведінка |
| B34/S34 | 34 Life | Oscillators/spaceships, часто вибухає на великих патернах |

## 3. Мапінг на SUBIT-PARTICLE

SUBIT-PARTICLE використовує **неперервний простір, частинки, швидкості, радіус взаємодії R, boundary, матрицю взаємодій**. Тому перенесення CA-патернів робиться як **аналогія початкових умов**:

| CA/GoL концепт | Particle-аналог у SUBIT-PARTICLE | Обмеження |
|---|---|---|
| Клітина alive/dead | Наявність/відсутність частинки; локальна щільність | Немає дискретного birth/survival правила |
| Still life | Компактний кластер з малими/узгодженими швидкостями | Стабільність не гарантується дискретно |
| Oscillator/pulsar | Симетричні рукави/кільця + фазові/тангенціальні швидкості | “Період” лише метафоричний |
| Spaceship/glider | Компактна формація з спрямованою швидкістю | Рух через v, не через правило CA |
| Gun/emitter | Щільне ядро + спрямовані групи | Немає справжньої емісії нових частинок |
| Methuselah | Малий асиметричний seed + фон | Довга еволюція спостерігається емпірично |
| HighLife replicator | Поділ/розходження двох підцентрів | Немає копіювання/створення частинок |
| Seeds burst | Вибухове outward ядро | Немає “смерті” клітин |
| Day&Night symmetry | Симетричні групи, дзеркальні/фазові трансформації | Симетрія геометрична, не on/off duality |
| Logic glider streams (Carlini) | Паралельні спрямовані потоки/канали частинок | Не логічні вентилі, лише геометрична аналогія |

## 4. Реалізовані зміни в коді (цей етап)

### Пресети (CA/GoL/Life-like-inspired)
Додані/наявні детерміновані пресети в `src/App.tsx`:
- `GLIDER_GUN` — аналогія Gosper glider gun: емітер + спрямовані глайдерні групи.
- `R_PENTOMINO` — methuselah seed.
- `ACORN` — methuselah seed зі спрямованим дрейфом.
- `PULSAR_CROSS` — осцилятор/симетрія (Pulsar + Day&Night мотив).
- `LIFE_SPACESHIP` — spaceship/LWSS-мотив.
- `DIEHARD` — methuselah, що в GoL зникає; тут — щільний асиметричний seed для спостереження розпаду/розсіяння.
- `HIGHLIFE_REPLICATOR` — мотив HighLife replicator/B36/S23 через два підцентри з outward drift.
- `SEEDS_BURST` — мотив Seeds B2/S: компактне вибухове ядро.
- `DAY_NIGHT_MIRROR` — мотив Day & Night B3678/S34678: on/off-симетрія як дзеркальні кластери.

### Параметри генерації
`PresetGenConfig` (детерміновані, зберігають N і межі світу):
- `velScale` — масштаб швидкості.
- `jitter` — детермінований позиційний шум.
- `angle` — поворот.
- `codeShift` — циклічний зсув SUBIT-коду.
- `flipX/flipY` — дзеркала.
- `seedOffset` — зсув seed матриці/варіації генерації (де застосовано).
- `symmetry` — режим симетрії генерації (`none|mirrorX|mirrorY|radial2|radial4`).

## 5. Обмеження та чесні застереження

- Це **аналогії початкових умов**, не емуляція Conway’s Life, не B/S правил, не birth/survival.
- Немає створення/знищення частинок під час еволюції (на відміну від CA).
- “Період”, “реплікація”, “gun”, “логічний вентиль” у назвах пресетів — метафори для початкової геометрії/динаміки, якщо не доведено окремим вимірюванням.
- Для строгих тверджень про обчислювальність/універсальність слід спиратися на першоджерела (Rendell, Winning Ways, рецензовані статті), а не лише на вікі/блоги.