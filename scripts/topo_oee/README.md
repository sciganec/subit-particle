# E24: Genelife-подібний CA з еволюцією графа сусідства (Етап 6 специфікації subit-adastra/oee-gol-complex-topology)

`gl2.c` — тор 64×64, але сусідство задається списком із 8 вхідних ребер кожного вузла. Геном: біти 0–8 маска виживання, біти 9–11 «ген перев'язки» (імовірність за крок замінити одне ребро на випадковий вузол у радіусі 8). Ребра належать вузлу й лишаються після смерті організму (конструювання ніші).
Режими: T — еволюція зі спадковою перев'язкою; F — еволюція на фіксованому графі (контроль E22); R — еволюція з неспадковою перев'язкою постійної інтенсивності; S — нейтральна тінь (геном інертний, така ж випадкова перев'язка).

    gcc -O2 -shared -fPIC -o gl2.so gl2.c
    python3 glrun2.py 1,2,3,4,5,6 10000 out.json

Результати: `results_E24.json` (6 сідів × 10000).

## E25 (`glrun3.py`): статичні топології
Частка p0 випадково перепризначених вхідних ребер (валентність 8 незмінна): 0 = тор, 0.05, 0.3, 1 = випадковий граф. 6 сідів × 10000, еволюція (A) vs тінь (S), `results_E25.json`.

## E26 (`glrun4.py`): перев'язка з вартістю (cost) і локальністю (rad), `results_E26.json`.

## E27 (`tg.c`, `tgrun.py`): функціональні зв'язки, `results_E27*.json`.

## E28 (`tgrun_dir.py`): спрямована перев'язка, `results_E28*.json`.

## E29 (`tgrun_dir.py` з K, wc, worst), `results_E29{a,b,c}.json`.

## E30–E31 (`gl3.c`, `dimrun.py`): розмірність 0D–4D, `results_E30.json`, `results_E31_*.json`.

## E32 (`gl4.c`, `surfrun.py`): тор / сфера / рід 2, `results_E32.json`.

## E33 (`penrose.py`, `penrun.py`): мозаїка Пенроуза vs квадрат, `results_E33.json`.

## E34 (`gl5.c`, `coevorun.py`): спільна еволюція правила й розмірності, `results_E34.json`.

## E34b: режим N (нейтральний d), `results_E34.json` містить C, N, R, S.

## E35 (`eco.c`, `ecorun.py`): екологічна коеволюція на різних топологіях, `results_E35.json`, опис `docs/OEE_TOPOLOGY_ECOLOGY.md`.

## E36 (`ecolw.py`): later_wins і чутливість, `results_E36_*.json`.

## E37 (`ca.c`, `camap.py`): класи динаміки детермінованих правил за топологіями, `results_E37_*.json`.

## E38 (`ca2.c`, `objnov.py`, `lifefam.py`): об'єктна новизна детермінованого CA, `results_E38*.json`.

## E39 (`mover.py`): рухомі об'єкти, `results_E39.json`.

## E40 (`searchmov.py`): пошук правил під рухомі об'єкти, `results_E40.json`.

## E41 (`scale.py`): масштаб до 2.6·10⁶ вузлів, `results_E41.json`.

## E42 (`ecorun.py` з sf05/sf30/sf100): хаби в екології, `results_E42.json`. Роадмап 2: `docs/OEE_TOPOLOGY_ROADMAP_2.md`.

## E43 (`ecometrics.py`): метрики, стійкі до рівня опису, `results_E43.json`.

## E44 (`eco2.c`, `ecotopo.py`): динамічна топологія від станів, `results_E44_*.json`.

## E45 (`eco3.c`, `ecomatter.py`): екологія зі збереженням матерії, `results_E45.json`.
- E46 (`ecomlw.py`): later_wins у режимі дефіциту, `results_E46.json`.
- E47 (`ecomlw2.py`): повтор later_wins + чутливість, `results_E47.json`.
- E48 (`ecofit.py`): придатність проти фіксованої панелі, `results_E48.json`.
- E49 (`ecolong.py`): довгі прогони, `results_E49.json`.
- E50 (`eco4.c`, `ecospace.py`): розмір простору геномів, `results_E50.json`.
- E51 (`eco5.c`, `ecowipe.py`): патч-оборот, `results_E51.json`.
- E52 (`eco6.c`, `ecogroup.py`): груповий добір, `results_E52.json`.
- E53 (`hyp.py`): гіперболічний граф, `results_E53.json`.
- E54–E55 (`manifolds.py`, `manrun.py`, `manecoeco.py`): CA і екологія на тор/Клейн/RP², `results_E54b.json`, `results_E55.json`.
- E56 (`sphere.py`): куб-сфера, глайдери біля кутів.
- E57 (`man3d.py`): плоскі 3-многовиди, `results_E57.json`.
- E58 (`hyp38.py`, `hyp38run.py`): тесселяція {3,8}, `results_E58.json`.
- E59 (`hypclosed.py`, `hypclosedrun.py`): замкнена {3,8} з PSL(2,47), `results_E59_*.json`.
- E60 (`gl6.c`, `glmatter.py`): Genelife зі збереженням матерії, `results_E60.json`.
- E61 (`eco7.c`, `ecoimode.py`): циклічна vs транзитивна взаємодія, `results_E61.json`.

## Збірка
Бібліотеки `*.so` не зберігаються в git. Перед запуском зберіть їх у `scripts/topo_oee/` (Linux, macOS або WSL):

    for f in *.c; do gcc -O2 -shared -fPIC -o "${f%.c}.so" "$f" -lm; done
