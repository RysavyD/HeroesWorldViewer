# 3D assety — generátory a licence

Všechny 3D modely jsou **parametrické generátory v TypeScriptu** (`src/render/models/`), textury procedurální
(ROADMAP, rozhodnutí 2026-12-14). Žádná herní grafika, žádné binární soubory v gitu. Rozhraní a pravidla:
[RENDER_3D.md](RENDER_3D.md), tasky [M3_TASKS.md](M3_TASKS.md).

Stav schválení: ⬜ rozpracováno · 👀 čeká na kontrolu v galerii · ✅ schváleno člověkem (datum) · ❌ vrátit.

## Generátory

| Generátor | Kategorie | Třídy objektů | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `rock.boulder` | rock | kameny na kopcích 206–209, 123 | `rocks.ts` | ✅ 2026-12-16 | balvan z deformovaného ikosaedru, `high` 320 / `low` 80 trojúhelníků; sníh na sněhu |
| `rock.outcrop` | rock | 147, 136, 210 | `rocks.ts` | ✅ 2026-12-16 | shluk 2–5 balvanů přes stopu, největší nejvyšší; mech/sníh na plochých stěnách |
| `rock.mountain` | rock | 134 | `rocks.ts` | ✅ 2026-12-16 | štít jako výšková mapa (1–2 vrcholy, hřebeny), kusy 1,7 dlaždice se překrývají do hřebene podle masky; rezavá skála + mech, sníh, pískovec, láva |
| `tree.broadleaf` | tree | 135, 155, 199 | `trees.ts` | ✅ 2026-12-16 | kmen + 3–6 hrudovitých chomáčů koruny, 40 % podzimních; na sněhu zasněžená koruna |
| `tree.conifer` | tree | 137 | `trees.ts` | ✅ 2026-12-16 | 3–5 pater kuželů s nepravidelným okrajem; na sněhu jehličí se sněhem |
| `tree.swamp` | tree | 211 | `trees.ts` | ✅ 2026-12-16 | nízký strom se širokou plochou korunou |
| `vegetation.shrub` | vegetation | 150 | `vegetation.ts` | ✅ 2026-12-16 | 2–4 chomáče listí u země; na sněhu zasněžené, v suchu občas suché |
| `vegetation.dead` | vegetation | 119 | `vegetation.ts` | ✅ 2026-12-16 | holý odumřelý strom, rekurzivní větvení (3 úrovně) |
| `vegetation.stump` | vegetation | 153 | `vegetation.ts` | ✅ 2026-12-16 | pařez se šikmým řezem a kořeny |
| `vegetation.flowers` | vegetation | 120 | `vegetation.ts` | ✅ 2026-12-16 | trsy s pestrými květy (jeden materiál `petals`) |
| `vegetation.mushrooms` | vegetation | 129 | `vegetation.ts` | ✅ 2026-12-16 | shluk hub, hnědé tečkované klobouky |
| `vegetation.mandrake` | vegetation | 131 | `vegetation.ts` | ✅ 2026-12-16 | růžice dlouhých listů s pupenem |
| `vegetation.mound` | vegetation | 133 | `vegetation.ts` | ✅ 2026-12-16 | hrbolek hlíny, na sněhu sníh |
| `vegetation.log` | vegetation | 130 | `vegetation.ts` | ✅ 2026-12-16 | ležící kmen s řezy a pahýly větví |
| `resource.pile` | resource | 79 (typ = podtřída), 76 (typ ze seedu) | `resources.ts` | ✅ 2026-12-16 | dřevo (polena), rtuť (kovová nádoba), ruda (tmavé hroudy), síra (žlutá hromada), krystal (červené krystaly), drahokamy (4 barvy), zlato |
| `resource.chest` | resource | 101 | `resources.ts` | ✅ 2026-12-16 | dřevěná truhla s klenutým víkem a zlatým kováním |
| `resource.flotsam` | resource | 29 | `resources.ts` | ✅ 2026-12-16 | prkna a sud na hladině (`float`) |
| `resource.campfire` | resource | 12 | `resources.ts` | ✅ 2026-12-16 | kruh kamenů, polena, svítící plamen |
| `building.mine` | building | 53 (typ = podtřída) | `buildings.ts` | ✅ 2026-12-16 | pila (dřevěný dům, kolo pily), alchymistova laboratoř (komín), rudný důl / sirný pahorek / krystalová jeskyně / zlatý důl (kopec s trámovým portálem, vozík nebo hromada), jezírko s drahokamy a chatrčí; vlajka vlastníka; průchod u vstupu (`gate`) |
| `building.dwelling` | building | 17, 20, 216–218 | `buildings.ts` | ✅ 2026-12-16 | skupina domků s náhodnými zdmi a střechami, podloubí nad vstupem, vlajka vlastníka (frakční vzhled až v M4) |
| `creature.hero` | creature | 34 (hrdinové na mapě) | `creatures.ts` | 👀 | zkušební: kůň z primitiv, jezdec v brnění s kopím a štítem (síla) nebo v plášti s kloboukem a holí (magie), plášť, čabraka a korouhev v barvě vlastníka |
| `creature.monster` | creature | 54 (bytost = podtřída), 71–75, 162–164 (náhodná) | `creatures.ts` | 👀 | zkušební: postava, čtyřnožec (křídla, roh, více hlav), jezdec, plovoucí elementál; tvar a materiál podle id bytosti a frakce |
| `building.town` | building | 98, 77 | `buildings.ts` | ✅ 2026-12-16 | hradby s cimbuřím, 4 nárožní a 2 brankové věže, brána nad vstupem, donjon a domy na nádvoří; vlajka vlastníka na donjonu (frakce až v M4) |

## Materiály

Klíč `MaterialKey` → sdílený `MeshStandardMaterial` s procedurální tileable texturou (`textures.ts`, 256 px, generuje se líně)
a triplanárním mapováním v lokálním prostoru modelu (`materials.ts`, T34) — generátory nepotřebují UV. Všechny materiály jsou
vidět v galerii (`/gallery`, režim Materiály).

| Klíč | Textura | Poznámka |
|---|---|---|
| `stone`, `stone-dark`, `sand-stone` | kámen, tmavý kámen, pískovec s vrstvami | flat shading |
| `lava-rock` | tmavá skála se žhavými body | lehce emisivní |
| `bark`, `wood` | kůra s rýhami, prkna s letokruhy | |
| `leaves`, `needles`, `leaves-dead` | listí v chomáčích, jehličí, suché listí | |
| `leaves-autumn`, `needles-snow` | podzimní listí (oranžová, žlutá, zelená), jehličí se sněhem | T37 |
| `snow`, `moss` | sníh, mech s kamením | plochější stěny skal (T36) |
| `petals`, `mushroom`, `soil` | pestré květy na zelené, hnědé klobouky s tečkami, hlína s kamínky | T38 |
| `gem-red`, `gem-green`, `gem-blue`, `gem-yellow` | sdílená neutrální textura fazet, barva z materiálu | T39 |
| `sulfur`, `fire` | zrnitá síra; oheň (bez textury, svítí) | T39 |
| `plaster`, `roof-tiles` | omítka s prasklinami, řady tašek | |
| `metal`, `gold`, `crystal` | broušený kov, zlato, fazetky | metalness ~0,5 do M4 (bez env mapy) |
| `placeholder` | — | jen barva, tónovaná podle kategorie |

## Externí assety

Žádné. Pokud by se v T41 rozhodlo pro GLB z externího AI nástroje, sem patří: soubor, zdroj/nástroj, licence,
kdo ho vytvořil, datum.
