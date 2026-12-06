# Roadmap — SUBIT-PARTICLE

Цей roadmap структурує розвиток за SUBIT-рівнями: `SUBIT-64 ≼ SUBIT⁺ ≼ SUBIT-CAT ≼ SUBIT-∞`.  
Статуси: `DONE / IN PROGRESS / PLANNED / RESEARCH / BLOCKED`.

## 0. Принципи

- **Rule belongs to state**: відтворюваний експеримент описується станом/конфігом.
- **DO NOT COLLAPSE**: фізика частинок ≠ SUBIT-онтологія ≠ CA-аналогія ≠ аналітична евристика.
- **Status discipline**: кожна фіча/гіпотеза має статус (`DEFINED`, `TESTED`, `IMPLEMENTED`, `EMPIRICAL`, `ANALOGY`, `DRAFT`).

## 1. SUBIT-64 — Алфавіт і канон (Foundation)

| Елемент | Статус | Опис | Критерій готовності |
|---|---:|---|---|
| 6-бітний код `0..63` | DONE | Ідентичність частинки містить `code` | Валідація/тести, коди в межах 0..63 |
| WHO/WHERE/WHEN мапінг | DONE | SUBIT v0.1 інтерпретація коду | Документований мапінг + контрольні приклади |
| Canonical color mapping | IN PROGRESS | Колір як представлення, не фізика | Окремий канонічний артефакт, тест на незмінність фізики |
| SUBIT-64 spec artifact | PLANNED | Винести мапінг у стабільний spec-файл/JSON | Версіонований артефакт + checksum/тести |

## 2. SUBIT⁺ — Стан, правило, відтворюваність

| Елемент | Статус | Опис | Критерій готовності |
|---|---:|---|---|
| Детерміновані seeds | DONE | Particle/matrix seed | Однаковий seed+config => однакова ініціалізація |
| Preset generation config | DONE | velScale/jitter/angle/codeShift/flipX/flipY/seedOffset/symmetry | N/межі/коди/детермінізм збережені |
| Повний State Model spec | IN PROGRESS | Які поля входять у стан | Документ + покриття snapshot/load |
| Snapshot/Load стабільність | IN PROGRESS | Відтворення стану | Тести на побайтову/логічну відтворюваність |
| Versioned state schema | PLANNED | Явні версії `ENGINE/SCHEMA/ONTOLOGY/COLOR` | Міграції/валідація при load |

## 3. SUBIT-CAT — Типи, спостереження, класифікація

| Елемент | Статус | Опис | Критерій готовності |
|---|---:|---|---|
| Preset dynamic types | DONE | Зграя/Хвиля/Хижак/Колапс/Поділ/Хаос/Поділ+Хвиля | Типи в метаданих, UI фільтр |
| Prediction checks | DONE | SUPPORTED/NOT SUPPORTED/UNKNOWN | Формула/поріг/деталі в UI |
| Pattern/Temporal/Graph/Topology | IN PROGRESS | Аналітичні модулі | Документовані межі, тести на евристики |
| Observables registry | PLANNED | Реєстр метрик і статусів | Кожна метрика має визначення, одиниці, ліміти |
| Preset registry з provenance | IN PROGRESS | Джерело, аналогія, обмеження, тести | Таблиця в `spec/PRESET_REGISTRY.md` |

## 4. SUBIT-∞ — Дослідження і відкриті траєкторії

| Елемент | Статус | Опис | Критерій готовності |
|---|---:|---|---|
| CA/GoL-inspired presets | DONE | 9 пресетів-аналогій | Детермінізм, тести, чесні обмеження |
| CA research synthesis | DONE | Документ з джерелами/мапінгом | Джерела, обмеження, зв’язок із кодом |
| Experiment Card (share/import) | DONE | Картка `presetId+gen+seeds+config+presentation` | JSON copy/import, валідація, без впливу на фізику |
| Fractal visual layer | DONE | Mandelbrot/Julia/Tree overlay, presentation-only | Не змінює фізику/інваріанти; кешований рендер |
| Audio atmosphere layer | DONE | Опційний Web Audio mapping від метрик | Старт тільки після жесту; presentation-only |
| CA / Game of Life lab | IN PROGRESS | Окремий Life-like CA: finite-torus/bounded/infinite, RLE, Draw/Erase/Pan, pan/zoom/fit, rule presets, fast-forward, бібліотека з фільтром | Не колапсує з particle physics; далі — більші curated RLE/метаклітини, hash-life/perf для великих симуляцій |
| Life-like rule atlas (research) | RESEARCH | B/S правила як каталог аналогій | Окремий DRAFT, без зміни фізики рушія |
| Experiment notebook/provenance | IN PROGRESS | Збереження експериментів із метаданими | Експорт з version/provenance |
| GPU/WebGL performance track | RESEARCH | Прискорення для великих N | Не змінює семантику без окремої верифікації |
| SUBIT-HOPF v0.2 diagnostics + physics coupling | IN PROGRESS | S2 diagnostics plus gauge-invariant fidelity coupling in PAIR forces and FIELD neighbor alignment | Selected engine remains active; κ=0 matches baseline in both engines; κ=1 is full fidelity |

## 5. CA Lab Roadmap (active, досвід Golly/LifeViewer/copy.sh/RuleHunt)

> Межа: CA lab лишається окремим від particle-physics. Жодна CA-фіча не змінює інваріанти SUBIT-PARTICLE.

| Milestone | Статус | Scope | Критерій готовності |
|---|---:|---|---|
| M1. Editor observability | DONE | Координати курсора, undo/redo (обмежений стек), population/births/deaths/bbox stats, Copy CA Share URL (rule/mode/size/RLE/view), drag&drop `.rle` | Працює у finite+infinite, build PASS, без зміни physics |
| M2. Pattern workflow | DONE | Метадані патернів (source/tags), превʼю RLE header перед import, random pattern, drag&drop/paste&apply, curated category filters | Імпорт/каталог зрозумілі, без фрізів на великих RLE |
| M3. Analysis & challenges | DONE | Population sparkline, density/center drift, stability hint, CA challenge cards (local deterministic scenarios) | Метрики presentation/analysis only, локальний replay |
| M4. Performance | RESEARCH | Оптимізація sparse key/step, chunked simulation, межа для великих полів | Великі патерни не блокують UI; семантика правил збережена |

## 5. Документація та реліз

| Елемент | Статус | Опис |
|---|---:|---|
| README | DONE | Огляд, запуск, структура, посилання |
| User Guide | DONE | Практичний сценарій використання |
| Theory | DONE | SUBIT/CA/particle-модель, обмеження |
| Spec/State/Preset docs | DONE | Базова специфікація проєкту |
| Release checklist | IN PROGRESS | Перевірки перед релізом |
| License decision | DONE | MIT LICENSE додано |

## 6. Найближчі кроки (Next)

1. Винести `SUBIT64_MAPPING` у машинно-читний артефакт (JSON/TS) + тест відповідності.
2. Формалізувати `STATE_MODEL` у коді: єдиний тип snapshot/config, версіонована валідація.
3. Додати `OBSERVABLES.md` з визначеннями метрик pattern/graph/topology/temporal.
4. Розширити preset registry: для кожного пресета — джерело аналогії, прогноз, метрика, статус.
5. Додати CI для `npm run build` і запуску self-tests (якщо/коли буде CLI runner).
6. Додати Observable/Full перемикач і явно показувати фазову неоднозначність у вигляді (w,d) проти (w,p,t).
7. Зафіксувати джерело й версію HOPF-мапінгу в окремій специфікації цього репозиторію.
8. Відкласти трекер фазової пам’яті та альтернативне Pareto-вкладення до окремого opt-in research режиму.
