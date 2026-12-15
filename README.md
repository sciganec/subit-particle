# SUBIT-64 Particle Research Lab

Інтерактивна детермінована SUBIT-орієнтована пісочниця частинок/організмів.

## Можливості (v0.16.6)

- **Підсумок дослідження відкритої еволюції (v0.7–v0.16.8)**: розширюваний геном («відкрита хімія»), контроли `neutralm` і `mort`, функціональні метрики. Складність під відбором зростає надійно; нескінченної новизни не виявлено (також у прототипах нейронних агентів і конструктивної хімії, `scripts/oee_prototypes/`). Також ігри, правила й комунікація (`scripts/games_oee/`, `scripts/chess_oee/`): прогрес без новизни, див. `docs/OEE_REPORT.md`. Див. `docs/OEE_SUMMARY.md`.

- **Відкрита еволюція з нульовими моделями (v0.7–v0.13)**: серії seed із побітово повторюваним звітом, нейтральна модель і контролі, харчова мережа з 3 ресурсами, обмін генами між кодами, індивідуальний геном із 14 генів, популяція до 12 000 клітин. Чесні висновки та межі — у `docs/ROADMAP_V2.md` і `CHANGELOG.md`.

- **Еволюція й екосистема (v0.6.0)**: вкладка «Еволюція» — енергія, смерть, поділ із мутацією SUBIT-коду, плями їжі й сезони, колообіг відходів, ознака «дієта», трекер стійких груп і «зала слави»; окрема вкладка «Пресети» з динамічною вітриною.

- **Архітектура/дизайн**: повноекранний canvas + плаваючий dock (Play/Pause, Step, Reset, Panels) + tabbed sheet (mobile bottom-sheet / desktop side panel), dark UI.
- **Таби**: `Сим` (рушій, пресети колоній/парних сил, симуляція, seed), `Фізика` (SUBIT взаємодії, штамп/геном, галерея кандидатів, рух/сигнал/контакт/щільність), `Поле` (їжа та штами, сигнал), `Вигляд` (колір, агар/світіння, частинки, дотик, екран), `Дані` (експеримент, експорт/імпорт), `Цілісність` (діагностика, реєстр метрик, перевірки), `Hopf` (S²-проєкція кодів, ентропії бази/шару та аудит симетрій).
- **SUBIT-64**: 6-бітний код/геном, WHO/WHERE/WHEN інтерпретація, SUBIT-взаємодії, stamp/genome таблиці, галерея кандидатів.
- **Детерміноване ядро**: seed-керована ініціалізація, фіксований крок симуляції, spatial/grid оптимізація, field/chemotaxis/food/strain механіки.
- **Пресети**: колонії та парні сили (застосування через UI).
- **Експорт/імпорт**: snapshot/config через Data tab.
- **Оптимізації/посилення**: faithful порт обраної legacy-архітектури у Vite/React shell, debug mode (`?debug=1`), Share URL (state snapshot у URL) для відтворюваності.
- **Versioned provenance**: engine/state metadata доступні в UI та snapshot.
- **SUBIT-HOPF v0.2**: візуальні режими кольору за `(w,d)` та координатами S²; розклад ентропії коду на базу й умовну фазу шару; аудит перестановок, що зберігають напрям ΔZ₄. `SUBIT_HOPF_S2` лишає обраний рушій активним: у PAIR модулює SUBIT-матрицю, у FIELD зважує вирівнювання сусідніх клітинок за `Fᵢⱼ=(1+H(cᵢ)·H(cⱼ))/2`; сила зв'язку κ задається у вкладці «Фізика».

## Тести й серії без браузера

```bash
npm i --no-save playwright && npx playwright install chromium
node scripts/selftest.cjs index.html                      # самотести F1–F36
node scripts/series_cli.cjs neutral 20 10000 report.json web=0.8   # серія: екосистема проти нейтральної моделі
```

## Запуск

```bash
npm install
npm run dev
```

Відкрити локальну адресу з Vite (зазвичай `http://localhost:5173`).

## Збірка

```bash
npm run build
npm run preview
```

## GitHub Pages

- Репозиторій: `https://github.com/sciganec/subit-particle`
- Live: `https://sciganec.github.io/subit-particle/`
- Деплой: GitHub Actions workflow `.github/workflows/deploy.yml` (на push у `main`) або manual dispatch.
- Vite `base: './'` для сумісності з Pages.

## Структура

- `src/App.tsx` — React shell (монтує legacy UI та engine).
- `src/legacyBody.html` — markup/UI обраної версії.
- `src/legacyEngine.js` — engine/logic обраної версії.
- `src/hopf.ts` — Gray-мапінг SUBIT-64, вкладення/проєкція Hopf і діагностики.
- `src/index.css` — стиль обраної версії.
- `docs/` — документація.
- `spec/` — специфікації/контракти.

## Примітки

- Детермінованість зберігається у межах одного seed/config/engine version.
- SUBIT-інтерпретації є аналітичним шаром і не замінюють фізичний рух.
- CA Lab з попередньої лінії релізів не входить у цю reworked-архітектуру (збережений в історії git).


**Маніфольди: [docs/OEE_MANIFOLDS.md](docs/OEE_MANIFOLDS.md). Провідний напрям:** OEE на складних топологіях — [docs/OEE_TOPOLOGY_ROADMAP.md](docs/OEE_TOPOLOGY_ROADMAP.md).
