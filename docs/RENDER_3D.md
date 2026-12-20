# 3D renderer — architektura (M3, M4)

Návrh 2026-12-16 (T25). Tasky: [M3_TASKS.md](M3_TASKS.md). Rozhodnutí z ROADMAP platí, tady jsou
rozepsaná do čísel a pravidel. Čísla označená *laditelné* se upřesní v galerii (T35) a podle měření (T43).

## Rozhodnutí uživatele (2026-12-16)

- **Měřítko = herní proporce.** Model se vejde do stopy šablony, výška ≈ výška spritu ve hře v px / 32.
- **Hory = hybrid.** Blokované dlaždice hor a kopců zvednou terén, skalní model stojí navrch.
- **Herní textura terénu na 3D reliéfu** jen jako volba s načtenými LOD, výchozí terén je procedurální.
- **Galerie modelů veřejně na Netlify** (`/gallery`).
- **Rozpočet výkonu** (níže): uživatel nechal na návrhu, ať je klidně velkorysejší, kde to pomůže — upraveno a potvrzeno 2026-12-16.

## Souřadnice a měřítko

- 1 dlaždice = 1 jednotka; +X východ, +Z jih, +Y nahoru; yaw 0 = sever (−Z). Střed dlaždice (x, y) = (x + 0.5, y + 0.5).
- Kotva objektu = pravá dolní dlaždice; stopa = `templateTiles()` (jediné API pro masky).
- **Výška modelu** `H ≈ k × hSprite`, kde `hSprite` = výška neprůhledné části spritu (bez stínu) od horního okraje
  po spodek kotevního řádku, v dlaždicích. Sprite je kreslený šikmo shora, takže obsahuje i hloubku stopy;
  výchozí `k = 0.8` (*laditelné*, jedno číslo pro celý katalog, případně přepis u generátoru).

Změřeno z `H3SPRITE_HD.LOD` na šablonách obou referenčních map (skript v `local/out/t25/`, ne v gitu):

| Objekt | Třídy | Stopa (dlaždice) | hSprite | Cílová výška modelu (k = 0.8) |
|---|---|---|---|---|
| Hrdina na koni | 34 | 1×1 | 1,8 (58 px, s praporem) | jezdec ~1,3, prapor ~1,5 |
| Příšera | 54, 71–75 | 1×1 | 1,2–1,8, obvykle 1,5 | 1,0–1,4 |
| Listnatý strom / jehličnan | 135, 137 | 1×1 až 3×3 (skupiny) | průměr 2,4–2,5, max 3,5 | strom 1,6–2,8 |
| Menší stromy | 155, 199 | 1×1–2×1 | 1,2 (155) | 0,9–1,3 |
| Hora | 134 | 3×2 nebo 5×3 | průměr 2,8, max 4,0 | štíty 2,2–3,2 (z toho část reliéf) |
| Skála, výchoz | 147, 136 | 1×1–2×1 | ~1,0 | 0,5–0,9 |
| Keř, květiny, houby, pařez | 150, 120, 129, 153 | 1×1–3×1 | 0,9–1,0 | 0,3–0,8 |
| Odumřelá vegetace | 119 | 1×1–3×3 | průměr 2,0 | 0,5–2,0 (suché stromy) |
| Zdroj, truhla | 79, 76, 101 | 1×1 | 0,7–1,0 | 0,3–0,6 |
| Důl | 53 | 3×1–4×2 | 1,8–2,9 | 1,2–2,0 |
| Obydlí | 17 | 2×1–2×2 | 1,5–4,3 | 1,2–3,4 |
| Město | 98, 77 | 5×3 | 3,9–6,0 | hradby ~1,5, věže 3–4,5 |
| Sopka | 158 | 2×1–4×2 | až 4,9 | až 3,9 |

## Kamera a dohled

- **Výška oka 1,1** (jezdec na koni; dnes 0,6). S herními proporcemi stromy (~2,5) a hory (~3) převyšují oko,
  pohled je „z koně v krajině“, ne „z vyhlídky“. *Laditelné* v UI (posuvník jako dnes).
- Oko = `heightAt(stanoviště) + 1,1`. Výchozí FOV 75°, zoom 25–110° (beze změny).
- **Dohled `radius` 24** dlaždic (beze změny), mlha od 0,45 R do 0,97 R. Terén se staví do R + 4, objekty do R + 4
  (velké objekty s kotvou mimo dohled sahají dovnitř).
- Near plane 0,05, far 2 000 (obloha je koule r = 1 000).

## Světlo (M3)

- `MeshStandardMaterial` pro vše 3D; `HemisphereLight` (obloha/zem) + jedno `DirectionalLight` slunce
  (výška ~45°, z jihozápadu, aby stíny ve hře padaly doprava dolů). **Bez stínů** — stíny, AO a fyzikální obloha jsou M4.
- Podzemí: slabé teplé hemisférické světlo, žádné slunce, tmavá mlha (dnešní barvy).
- Tone mapping od T47 (Neutral, viz „Barvy a tone mapping“); v M3 `NoToneMapping` a `outputColorSpace = SRGB` jako dnes.
- Od T48 slunce podle `look.sun` (225°, 40°), obloha se sluncem a mraky a osvětlení z oblohy (viz „Obloha, slunce a osvětlení z oblohy“).

## Terén (T31–T33)

- **Mesh:** pravidelná mřížka 4 segmenty na dlaždici v okolí stanoviště: (2R + 9) × 4 ≈ 228 segmentů na stranu
  → ~52 k vrcholů, ~104 k trojúhelníků. Jeden mesh, jeden draw call (+ voda). *Laditelné* (3 segmenty na nízké kvalitě).
- **Výška** ve vrcholu = součet (*laditelné*):
  - základ podle terénu: tráva/hlína/sníh/bažina 0, pustina +0,05, skála (neprůchodná) +0,6, láva 0, podzemí 0;
  - jemný šum (2 oktávy, amplituda 0,08; u pustiny a sněhu 0,15);
  - **hory**: blokované dlaždice hor (134) zvednou terén o 0,6–1,0 se zaoblením k okraji stopy, kopce (206–209) o 0,3–0,5,
    sopka a kráter podle T42; model skal/kopce pak stojí na tomto podstavci (hybrid);
  - **voda**: dno −0,6, vodní dlaždice u břehu −0,3 (průměr se souší 0 dává hladinu −0,15 přesně na hraně dlaždice);
  - vyrovnání: dlaždice stanoviště a jeho sousedé, cesty a vstupní (visitable) dlaždice objektů → výška okolí bez šumu.
- Mezi středy dlaždic smoothstep interpolace, mimo mapu −0,8 (zem klesá do mlhy). Implementace T31: `src/render/terrain/heightmap.ts`,
  laditelná čísla v `TERRAIN`.
- `heightAt(x, z)` = bilineární interpolace mřížky; jediný zdroj výšky pro objekty, hrdiny i kameru. Čistá funkce
  (`src/render/terrain/heightmap.ts`), testovatelná v Node.
- **Materiál:** váhy terénů ve vrcholech (splat, rozmazané přes sousední dlaždice → plynulé přechody), procedurální
  barvy/šum podle typu v shaderu. Volba „herní textura“ (jen s LOD): `paintGround` canvas jako `map` na stejném meshi.
- **Voda:** samostatná rovina na **y = −0,15** přes všechny vodní a pobřežní dlaždice, normal mapa ze šumu (animovaná,
  při exportu zastavená), fresnel s barvou oblohy, barva podle hloubky (rozdíl hladina − terén).
- **Řeky:** koryto vyhloubené do výšky −0,3 podél středu říčních dlaždic (průběh z typu sousedů, ne z frameu spritu),
  hladina řeky jako pás na −0,12. **Cesty:** vyrovnaný pás s materiálem podle typu, posun o půl dlaždice jako ve hře.

## Objekty (T27–T30, T36–T42)

- **Generátor** = čistá funkce `(params, rng, ctx) → ModelParts` (geometrie + klíč materiálu po částech) + `meta`
  (stopa, výška). Žádný DOM, žádné textury uvnitř — materiály dodá knihovna (T34) podle klíče.
- **Seed** objektu = hash(x, y, z, třída, podtyp) → `variant = seed % V`, kde **V = 8–12 variant na typ** (*laditelné*, viz rozpočet).
  Geometrie se staví jen pro varianty, které jsou v dohledu, a kešuje se `(generátor, parametry, varianta)`.
  Natočení a drobné měřítko (±10 %) se odvodí ze seedu zvlášť, takže 8 variant × náhodné natočení vypadá jako les,
  ne kopie.
- **Instancing:** všechny kusy stejné `(generátor, varianta, část)` → jedna dávka instancí. Kombinací je ale stovky
  (Ivor ve Vikingovi: 828, z toho 459 s jedinou instancí), proto od T43 jdou dávky se **stejným materiálem** do jednoho
  `BatchedMesh` (`scene/batching.ts`, multi-draw, ořez po instancích); samotná geometrie zůstává `InstancedMesh`,
  GLB s prokládanými daty taky. Výsledek: draw cally 551 → 48 na stejném pohledu.
- **Detail podle vzdálenosti:** generátor dostane `ctx.detail` (`high` do 10 dlaždic, `low` dál). V M3 stačí dvě úrovně
  stavěné předem (ne dynamické přepínání), protože kamera se nehýbe — o úrovni rozhoduje vzdálenost od stanoviště.
- **Rozmístění** (`placement.ts`): jeden model přes stopu (důl, město, obydlí), nebo skupina kusů po blokovaných
  dlaždicích (les, skalní masiv, keře); vstupní dlaždice a okolí oka (< 0,6) zůstanou volné; `y = heightAt` pod každým kusem.
- **Bez modelu (T30):** neutrální placeholder podle stopy a kategorie (zaoblený kvádr / kužel / jehlan v tlumené barvě kategorie,
  výška `PLACEHOLDER_HEIGHT` v `catalog.ts`); s LOD a volbou „Sprity místo zástupných tvarů“ billboard ze spritu na reliéfu.
- **Lazy načítání:** generátory po kategoriích jako chunky (`import('./models/trees.ts')`), načtou se jen kategorie
  v dohledu; katalog (mapování tříd) je malý a je v hlavním bundlu.

## Rozpočet výkonu (potvrzeno 2026-12-16)

Cíl: **≥ 30 FPS na integrované grafice** (běžný notebook, Intel Iris Xe / AMD Vega, 1080p, pixel ratio ≤ 1,5)
na referenčních stanovištích: Ivor v Zakopaném pokladu [2, 67, 0] — **253 objektů** v okruhu 24; Ivor ve Vikingovi
[57, 102, 0] — **406 objektů**. Lesy a skály jsou skupiny, takže kusů (instancí) bude ~3–5× víc: počítáme s ~2 000.

**Pevný je jen cíl ≥ 30 FPS** (a úvodní JS z ROADMAP). Ostatní limity jsou vodítka pro generátory; když pohled
drží FPS, smí se překročit. Proti prvnímu návrhu jsou velkorysejší tam, kde to přímo zlepší vzhled
(detail stromů a měst, víc variant, větší textury), a necháváme rezervu, kterou spotřebuje M4:
stíny (kaskádové stínové mapy vykreslí geometrii znovu 2–3×), AO a post-processing. Mobil (M5) pojede
na nízké kvalitě (`low` všude, 3 segmenty terénu), takže limity M3 ho nesvazují.

| Položka | Limit M3 | Poznámka |
|---|---|---|
| Draw cally | ≤ 500 | terén 1, voda 1–2, objekty instancované po (generátor, varianta, část); dovolí víc variant a částí |
| Trojúhelníky v dohledu | ≤ 2,5 M | terén ~0,1 M; strom `high` ≤ 3 000, `low` ≤ 500; skála ≤ 1 500; důl ≤ 10 k; město ≤ 60 k |
| Varianty na typ | 8–12 | víc u stromů a skal (nejčastější), méně u budov |
| Stavba scény | ≤ 3 s poprvé | od výběru hrdiny po první snímek; s kešovanou geometrií ≤ 1 s |
| Paměť GPU | ≤ 512 MB | procedurální textury až 1 024 px u terénu a skal, jinak 256–512 px, sdílené |
| Úvodní JS | ≤ 1 MB gzip | pevné (ROADMAP); dnes 153 kB gzip vč. Three.js, generátory v chuncích |
| Chunk kategorie generátorů | ≤ 200 kB gzip | |
| Export 4096 px | ≤ 8 s | 6 stěn po 1 024 px s MSAA 4× (T44), demo 2,9 s v softwarovém WebGL |

Rezerva pro M4: na referenčním pohledu má M3 skončit kolem **45+ FPS** na notebooku, aby stíny a post-processing
vešly do 30 FPS. Když to nevyjde, nejdřív se zmenší `low` detail a dohled pro `high` (10 → 7 dlaždic), ne počet objektů.

Měří se přes `?stats` (FPS, `renderer.info`: draw cally, trojúhelníky) od T26; build hlídá velikost JS (T43).
Výsledek měření na notebooku zapíše člověk sem.

### Měření (T43)

- **Jak měřit:** `?look=3d&stats` → po načtení savu tlačítko **Změřit výkon (10 s)** v Diagnostice, nebo z konzole
  `await hwv.view.benchmark(10)`. Kamera se za 10 s otočí o 360° a měří každý snímek: FPS ⌀, 1% low, čas snímku
  p50/p95/max, CPU čas `render()`, **GPU čas** (`EXT_disjoint_timer_query_webgl2`, když ho prohlížeč dá; ukáže rezervu i při
  FPS zastropeném obnovovací frekvencí monitoru), max draw callů a trojúhelníků v kterémkoli směru, rozlišení, GPU a čas stavby
  scény. Výsledek zůstane v panelu `?stats` a jde do konzole (`console.table`).
- **Jedním odkazem** (dev server, soubory z `local/`):
  `http://localhost:5173/?look=3d&bench&open=/local/reference/save-2.GM1` (Ivor ve Vikingovi),
  `…&open=/local/reference/save-1.gm1` (Ivor v Zakopaném pokladu), `?open=demo` = demo svět, `&bench=20` = 20 s.
  Okno prohlížeče na celou obrazovku 1080p, nic jiného nevykreslovat (skrytý panel/karta přiškrtí `requestAnimationFrame`).
- **Build** vypíše úvodní JS každé stránky a líně načítané chunky (gzip) a varuje při překročení (`tools/budget.ts`,
  plugin `tools/vite-budget.ts`; `HWV_BUDGET_STRICT=1` = chyba). Three.js je ve vlastním chunku `three`.
- **Pixel ratio** omezené na 1,5 (dřív 2), jak předpokládá rozpočet. Shadery se kompilují hned při stavbě scény
  (`renderer.compile`), ne až při otočení.

Naměřeno 2026-12-16 v kontejneru bez GPU (SwiftShader, 960×720) — FPS tu nic neříká, počty ano:

| Stanoviště | Objektů | Kusů | Dávek | Draw cally max (před → po) | △ max (před → po) | Stavba |
|---|---|---|---|---|---|---|
| Ivor, Viking (save-2) | 495 | 2 992 | 828 | 551 → **48** | 348 k → **247 k** | 0,79 → 0,69 s |
| Ivor, Zakopaný poklad (save-1) | 287 | 1 573 | 492 | 385 → **49** | 318 k → **298 k** | 0,5 s |

V softwarovém vykreslování tvoří ~75 % času snímku objekty (PBR + triplanár), terén ~25 %, voda a obloha málo.
Úvodní JS hlavní stránky 189 kB gzip (limit 1 MB), největší líný chunk GLTFLoader 13,5 kB.

| Notebook (vyplní člověk) | GPU | Rozlišení | FPS ⌀ | p50 / p95 | GPU ms | Datum |
|---|---|---|---|---|---|---|
| LAPTOP-SCPOKV5J, Chrome, Ivor ve Vikingovi (save-2) | NVIDIA GTX 1660 Ti (D3D11) | 1520×868, ratio 1,25 | **119,7** | 6,9 / 7,8 ms | **2,38** (≈ 420 FPS) | 2026-12-17 |

Na notebooku je **samostatná** grafika, ne integrovaná. GPU čas 2,4 ms ale nechává obří rezervu: i kdyby integrovaná
(Iris Xe) byla 8× pomalejší, vyjde ~19 ms, tedy > 50 FPS. Cíl ≥ 30 FPS i rezerva 45+ FPS pro M4 platí. Draw cally max 48,
△ max 261 k, CPU render 3,7 ms, stavba scény 2,5 s (limit 3 s).

Jeden zásek 1,6 s během otočky (max; „1% low 6,9 FPS“ je jen on) — první vykreslení něčeho za zády (nahrání textur
a bufferů na GPU, `renderer.compile` je nenahrává). Oprava 2026-12-17: po stavbě scény se kreslí jednou do čtyř směrů
a počká se na GPU (zahřátí, započítá se do stavby); `benchmark()` navíc prvních 10 snímků nepočítá. V SwiftShaderu
max snímek 1 388 → 231 ms; na notebooku ověřit novým měřením.

## Struktura kódu

```
src/render/
  scene/      PanoramaView (kamera, ovládání, export), vrstvy: TerrainLayer, WaterLayer, ObjectLayer,
              BillboardLayer (klasický 2D vzhled), GroundPlaneLayer (2D zem), světla, obloha, stats
  terrain/    heightmap.ts (výšky, heightAt), mesh.ts, splat.ts — bez DOM
  models/     types.ts, rng.ts, catalog.ts, placement.ts, cache.ts
              materials/   knihovna procedurálních materiálů (T34)
              trees.ts, rocks.ts, vegetation.ts, resources.ts, buildings.ts, creatures.ts, …  (chunky)
  gallery/    stránka /gallery (T35)
```

Vrstva = `build(world, viewpoint, ctx) → Object3D` + `dispose()`. `PanoramaView.show()` sestaví vrstvy podle
zvoleného vzhledu (`3d` / `2d`), export bere celou scénu.

## Export 360° (T44)

`exportEquirect(width)` (`scene/equirect.ts`): stěna krychle = `width / 4` px (max 2 048), kreslí se po jedné
do 2D render targetu s MSAA 4× (half float, lineární barvy) kamerou s FOV o 1 px širším na každou stranu; shader pak
do obrázku 2:1 namaluje jen pixely, jejichž směr padá na tuto stěnu, a převede barvy do sRGB. Okraj 1 px znamená,
že bilineární filtr nikdy nesáhne za hranu stěny → žádné švy. Mlha je **radiální** (`useRadialFog()`: vzdálenost od oka
počítaná ve fragmentu z interpolované pozice, ne z hloubky; s hloubkou měla každá stěna na hraně jinou hustotu mlhy).
Všech šest stěn se nakreslí synchronně bez `update()` vrstev, takže voda je ve snímku zastavená. Šířka nad
`maxTextureSize` karty skončí srozumitelnou chybou.

## Testy

- Node (vitest, bez WebGL): `heightAt` (determinismus, voda pod hladinou, rovné stanoviště, spojitost),
  generátory (stejný seed → stejná geometrie, bounding box ve stopě a výšce z `meta`, trojúhelníky pod limitem
  pro `high` i `low`), `placement` (nic mimo stopu, vstupy volné), katalog (každá třída první sady má generátor
  nebo placeholder).
- Prohlížeč: vizuální kontrola v galerii a na referenčních stanovištích, `?stats` proti rozpočtu.

## Klasický 2D vzhled

Zůstává jako `BillboardLayer` + `GroundPlaneLayer` (dnešní kód beze změny chování), přepínač v UI a `?look=2d`,
jen s načtenými LOD. Export funguje v obou vzhledech.

# M4 — realistický vzhled (návrh T46)

Návrh 2026-12-17 (T46), **potvrzeno uživatelem 2026-12-17**. Tasky: [M4_TASKS.md](M4_TASKS.md), rozhodnutí uživatele k otevřeným
otázkám jsou na jejich konci. Platí všechno z M3 výše (měřítko, kamera, dohled 24, terén, katalog), M4 mění světlo, materiály,
atmosféru a dokresluje detail. Čísla označená *odhad* se ověří přes `?bench` po každém tasku.

## Referenční pohledy

Tři stanoviště pro „Hotovo, když“ v M4 (T66 je porovná se snímky „po“). Odkazy fungují na dev serveru na PC, které má
`local/` (mapy, savy, `H3SPRITE_HD.LOD`). Parametr `at=x,y,z` postaví kameru na dlaždici místo hrdiny, `yaw` je směr
podle kompasu v HUD (0 = sever, 90 = východ).

| Pohled | Soubor | Stanoviště | Směr | Co je v záběru | Odkaz |
|---|---|---|---|---|---|
| **Tráva** | `local/reference/save-1.gm1` + `Buried Treasure.h3m` | Ivor [2, 67, 0] | 0° | cesta, listnáče, hora, město [8, 68], okraj mapy na západě | `/?lod=/local/gogdata/H3SPRITE_HD.LOD&open=/local/reference/save-1.gm1&map=/local/reference/Buried%20Treasure.h3m&yaw=0` |
| **Sníh** | `local/maps/gog/Free for All.h3m` | [74, 18, 0] | 333° | město, zamrzlá řeka, hory, jehličnany, bytosti, artefakt bez modelu; 600 objektů v okruhu 24 | `/?lod=/local/gogdata/H3SPRITE_HD.LOD&open=/local/maps/gog/Free%20for%20All.h3m&at=74,18,0&yaw=333` |
| **Podzemí** | `local/maps/gog/Caught in the Middle.h3m` | [34, 40, 1] | 0° | město, hory, houby, mlýn a tržiště zatím jako sprity | `/?lod=/local/gogdata/H3SPRITE_HD.LOD&open=/local/maps/gog/Caught%20in%20the%20Middle.h3m&at=34,40,1&yaw=0` |

Sníh a podzemí vybral skript `local/out/m4/scan.ts` (není v gitu): projde 207 map, vezme volné dlaždice ≥ 16 od okraje
a seřadí je podle podílu terénu v okruhu 10 × počtu objektů v okruhu 24. Poušť, pokud ji bude potřeba: *Realm of Chaos* [20, 54, 0].

**Snímky „před“** (2026-12-17, stav po T45, s `H3SPRITE_HD.LOD`, sprity místo zástupných tvarů zapnuté) jsou
v `local/out/m4/pred/`: `<pohled>-360.png` (export 4 096 px) a `<pohled>-pohled.png` (živý pohled, FOV 75°).
Ukládají se z konzole dev serveru: `await hwv.snapshot('m4/pred/trava-360.png', 4096)`, bez šířky uloží živý pohled
(`tools/vite-snapshot.ts`, zapisuje jen pod `local/out/`).

Co je na snímcích „před“ nejvíc vidět (vstup pro T47–T56):

- Ploché světlo bez stínů, objekty „visí“ nad zemí (bez kontaktního stínu): T49, T50.
- Koruny stromů jsou hladké koule s texturou, hory mají ostré fazety se skvrnami sněhu: T52.
- Obloha je gradient bez slunce a mraků, mlha je šedá, ne vzdušná: T48, T54.
- U Ivora je za okrajem mapy černý pruh, svět se „utrhne“: T54.
- Mokrý břeh řeky ve sněhu působí jako šedý betonový pás: T51, T55.
- V podzemí je černá prázdnota a sprity bez modelu svítí plnou barvou, protože nereagují na světlo: T56, sprity ztlumit podle
  osvětlení (nejvíc pomůže pokrytí T60–T62).
- Zástupný artefakt („ART 1“) ve sněhu: T60.

### Referenční pohledy HoMM2 (M7, T102)

Na PC s HoMM2 (mapy v `local/maps/h2/`, savy v `local/reference/m7/`, `HEROES2.AGG` zkopírované do `local/h2data/`).
Snímky 2026-12-20 v `local/out/m7/` (`await hwv.snapshot('m7/…png')`).

| Pohled | Soubor | Stanoviště | Směr | Co je v záběru | Odkaz |
|---|---|---|---|---|---|
| **Mapa 3D** | `Alteris.mp2` | [81, 53, 0] u hrdinů modrého | 20° | čarodějka na koni, hory pouště, důl, pláž a moře | `/?open=/local/maps/h2/Alteris.mp2&at=81,53,0&yaw=20` |
| **Mapa 2D z AGG** | `Alteris.mp2` | [81, 53, 0] | 20° | totéž ze spritů HoMM2 (terén `GROUND32.TIL`, hory, důl, černokněžník na koni) | `/?open=/local/maps/h2/Alteris.mp2&lod=/local/h2data/HEROES2.AGG,/local/h2data/HEROES2X.AGG&look=2d&at=81,53,0&yaw=20` |
| **Save fheroes2** | `h2b.sav` + `SKIRMISH.MX2` | Sir Gallant [20, 12, 0] | 104° | obsazený zlatý důl (modrá vlajka), hrad rytířů [24, 13], sebraná ruda chybí | `/?open=/local/reference/m7/h2b.sav&map=/local/maps/h2/SKIRMISH.MX2&at=20,12,0&yaw=104` |

Sdílený odkaz z pohledu na save má 1 406 znaků a otevře se se stejným záběrem (příznak HoMM2 v hlavičce `v1`).
`npm run inspect -- snapshot local/maps/h2 --h2`: 546 stanovišť, medián 2 932, max 5 982 znaků, dohled se nezmenšil ani jednou.

## Snímky „po“ a ověření M4 (T66)

**Snímky „po“** (2026-12-17, stav po T66, `H3SPRITE_HD.LOD`, střední kvalita) jsou v `local/out/m4/po/`:
`<pohled>-pohled.png` (živý pohled) a `<pohled>-360.png` (export **8 192 px**, vždy ve vysoké kvalitě). Vedle snímků
„před“ v `local/out/m4/pred/` se dají porovnat přímo.

| Kritérium (ROADMAP M4) | Tráva | Sníh | Podzemí |
|---|---|---|---|
| Objekty v dohledu / modely (instance) | 287 / 814 | 892 / 3 284 | 280 / 785 |
| 2D placeholdery / sprity bez modelu — před (T46) | sprity lodi, víru, vozu | oltář, plášť tmy, doupě zlodějů, artefakt | 8 tříd (tržiště, oheň, vězení…) |
| 2D placeholdery / sprity bez modelu — **po** | **0 / 0** | **0 / 0** | **0 / 0** |
| Export 8 192 × 4 096 (čas / velikost PNG) | 9,8 s / 23,8 MB | 9,2 s / 16,5 MB | 11,2 s / 13,2 MB |
| GPU snímek, střední, plátno 704 × 768 (Intel UHD) | 14,7 ms (68 FPS) | 16,1 ms (62 FPS) | 11,1 ms (90 FPS) |

- **FPS:** měřeno `hwv.view.benchmark(8)` na tomto PC (Intel UHD Graphics, integrovaná). Panel prohlížeče běžel jako
  samostatné okno, které omezuje `requestAnimationFrame` (průměr ~7 FPS, p50 16,7 ms = vsync), proto rozhoduje **GPU čas**
  z timer query. Na plátně 1 600 × 1 080 (tráva): střední 34,4 ms (**29 FPS**, na hraně), nízká 23,3 ms (43 FPS).
  Automatická volba kvality (T65) po 40 snímcích nad 38 ms sníží předvolbu, takže na integrované grafice v plném okně
  skončí na nízké. Notebook z T43 (dedikovaná grafika) je stále k ověření přes `?bench&quality=medium`.
- **Pokrytí** přes 207 map: **99,1 %** objektů ve 3D má model (472 821 z 477 173; + 8 601 plochých v terénu).
  Zbytek jsou třídy ≤ 0,1 % (chýše věštce, aréna, bóje, labutí jezírko, hraniční stráž, oko mágů…).
- **Úvodní JS** (gzip): `main` 211,9 kB, galerie 209,6 kB — rozpočet 1 000 kB; největší líný chunk `landmarks` 9,4 kB.
- T66 doplnil 13 generátorů, aby v referenčních pohledech nezůstal žádný sprite: loď, vír, oltář obětí, plášť tmy,
  doupě zlodějů, černý trh, ohnivý sloup, vězení, tržiště, písečná jáma, cech žoldnéřů, strážce úkolu a vůz (`landmarks.ts`).

## Pořadí efektů (pipeline)

```
scéna (PBR, IBL z oblohy, stíny, zapečené AO, mlha)
  → HDR render target (half float, MSAA 4×)
  → [SSAO/GTAO jen vysoká] → bloom → OutputPass (tone mapping + expozice + převod do sRGB) → obrazovka
```

- **Tone mapping je jeden krok na konci**, nastavený na rendereru (`renderer.toneMapping`, `toneMappingExposure` z `look.ts`).
  Three.js ho při kreslení do render targetu v materiálech přeskočí a udělá ho `OutputPass`. Bez composeru (nízká kvalita)
  ho udělají přímo materiály při kreslení na obrazovku. Stejné nastavení tedy platí pro obě cesty a nic se nepočítá dvakrát.
- **Zvoleno v T47: `NeutralToneMapping`** (Khronos PBR Neutral), expozice 0,85. Viz „Barvy a tone mapping (T47)“.
- **Export** (`equirect.ts`): stěny jsou v render targetu, takže v nich materiály tone mapping vynechají. Udělá ho shader,
  který stěny skládá, stejnou funkcí z `tonemapping_pars_fragment` a stejnou expozicí, a pak převede do sRGB.
  Bloom v exportu poběží na stěně před složením (viz níže).
- Klasický 2D vzhled zůstává bez tone mappingu a bez composeru (sprity mají barvy ze hry).

### Barvy a tone mapping (T47)

Srovnání 2026-12-17 na třech referenčních pohledech (export 2 048 px, `local/out/m4/t47/*-srovnani-360.png`):

| | Tráva | Sníh | Podzemí |
|---|---|---|---|
| M3 (bez) | výchozí stav | sníh přepálený do čisté bílé | skoro černé |
| AgX | vybledlé, šedivé, obloha šedomodrá | všechno zešedne | jako M3 |
| **Neutral** | barvy materiálů zůstanou, měkčí světla | drží bílou, obloha přesycená (opraveno níže) | o něco tmavší (opraveno níže) |
| ACES | tmavší a kontrastnější, posun odstínů | hezká obloha, sníh šedší | nejtmavší |

- **Neutral, expozice 0,85.** Světla z M3 jsou silná (sníh s albedem ~0,85 dostane ~2,6), osvětlený i stinný sníh tak končí
  v horní kompresi a splývá. 0,85 vrátí stínování na sníh, 0,7 už je mdlé (`snih-expozice.png`).
- **Obloha a mlha jsou zadané jako barva na obrazovce.** Neutral v tmavých složkách odečítá posun (`x − 6,25x²` pro min. složku),
  takže červená složka modré oblohy klesne skoro na nulu a obloha zmodrá. `rigFor()` proto barvy horizontu a zenitu přepočítá
  inverzí křivky (`invertNeutral`, JS port v `look.ts`), aby obloha, mlha i odraz ve vodě vypadaly jako v M3. Test hlídá ±2 v sRGB.
- **Podzemí:** hemisférické světlo 1,2 → 1,6 proti tmavší patě křivky. Skutečné osvětlení podzemí řeší T56.
- **Materiály beze změny:** na referenčních pohledech nic nevybledlo ani nepřepálilo (kromě sněhu, vyřešeno expozicí), hory jsou
  o něco tmavší. Úpravy modelů a materiálů dělá T52.
- Obloha a voda (`ShaderMaterial`) mají `#include <tonemapping_fragment>`, jinak by je tone mapping minul. Klasický 2D vzhled
  zůstává bez tone mappingu (`M3_LOOK`), galerie používá stejné nastavení jako scéna.
- **Ladění:** `?tone=neutral|agx|aces|none&exposure=0.85` (scéna i galerie), z konzole `await hwv.tone('aces', 1)`.

### Obloha, slunce a osvětlení z oblohy (T48)

- **Slunce je jeden parametr** `look.sun = { azimuth, elevation }` (kompasový azimut, stupně). Výchozí 225° / 40° (odpoledne
  z jihozápadu, o 5° níž než v M3 kvůli delším stínům v T49). `sunDirection()` dává vektor pro světlo, oblohu i vodu,
  `sunColorAt()` barvu světla: pod 35° teplejší, u obzoru oranžová. Ladění `?sun=az,el`, např. `?sun=270,10` (večer ze západu).
- **Obloha** (`scene/sky.ts`) místo modelu Preetham: vlastní jednoduchý model nad schváleným gradientem z T47, takže barvy oblohy
  zůstanou, jak byly schválené, a dají se řídit. Přidává záři kolem slunce a pás u obzoru pod ním (levná náhrada Mieho rozptylu),
  kotouč slunce (poloměr 0,9°, jas 24 → po tone mappingu bílý, chytí ho bloom z T59) a **mraky**: fbm šum na rovině vysoko
  nad krajinou, viděný podél paprsku, k obzoru mizí. Pokrytí `rig.clouds` (0,45, `?clouds=0` = jasno), z osvětlené strany světlejší,
  stříbrný lem u slunce. Mraky se pomalu posouvají (`time` v živém pohledu), export čas neposouvá. Vše je funkce jen směru
  pohledu, takže stěny krychle v exportu na sebe navazují bez švů (ověřeno na exportech 2 048 px).
- **Osvětlení z oblohy (IBL):** z materiálu oblohy se při stavbě scény udělá environment mapa (`PMREMGenerator.fromScene`, 128 px,
  ~15–20 ms) jako `scene.environment`. PBR materiály z ní berou ambient i odlesky, voda zatím ne (T55). Hemisférické světlo
  zeslabené na 0,9, `environmentIntensity` 0,5. Kalibrováno měřením průměrné barvy země na exportech referenčních pohledů proti T47:
  sníh jas 158 → 163, tráva 57 → 65, oboje jen o něco chladnější (modrá od oblohy). Plné hemisférické světlo + env 1 dávalo sníh
  výrazně modrý (modrá složka 168 → 200).
- Podzemí a klasický vzhled (M3) zůstávají bez slunce na obloze, bez mraků a bez environment mapy (`rig.env = 0`). Galerie má stejné
  světlo jako scéna: hemisféru, slunce z `look.sun` a environment mapu z oblohy (pozadí zůstává jednobarevné kvůli čitelnosti).
- Snímky `local/out/m4/t48/`: `*-t47-vs-t48.png`, `snih-ke-slunci.png`.

### Stíny (T49)

- `renderer.shadowMap`: PCF soft, `autoUpdate = false`; po stavbě scény `needsUpdate = true`, mapu nakreslí první (zahřívací)
  render a pak se jen čte. Otáčení i export ji tedy nepřepočítávají a stíny jsou na všech stěnách exportu stejné.
- Slunce ve vzdálenosti 80 od oka, ortografická kamera se čtvercem `shadowHalfExtent()` = R + 4 + délka stínu objektu vysokého 6
  při výšce slunce (strop 20): pro R 24 a 40° ±35, při 4 096 px ~58 texelů na dlaždici. Bias −0,0004, normal bias 0,04.
- Stíny vrhají a přijímají terén (kopce) a všechny dávky objektů (`BatchedMesh`, `InstancedMesh`, GLB hrdinové). Voda zatím nepřijímá
  (vlastní shader, T55), sprity jako záloha nevrhají. `look.shadowMapSize` 4 096 (M3 0), `?shadows=0|1024|2048|4096|8192`.
- Galerie: stejné slunce se stíny, kamera stínu se přizpůsobí obsahu.

### Ambient occlusion (T50)

- **Zapečené jako atribut vrcholu `occlusion`** (0 = otevřené, 1 = zakryté; `models/ao.ts`). Ukládá se zakrytí, ne AO: geometrie bez
  atributu (GLB, zástupné tvary) čte ve shaderu výchozí 0 a zůstane bez AO. Shader (`withOcclusion`, za `aomap_fragment`) ztlumí
  nepřímé světlo a odlesky, přímé rozptýlené ze 40 %.
- **Modely** (`bakeModelOcclusion` v `ModelCache` i v galerii): u země AO 0,5 s přechodem do ~0,3 výšky modelu, plochy dolů
  (spodky korun) AO 0,7. Test hlídá rozsah u všech generátorů.
- **Terén** (`terrain/occlusion.ts`): kontaktní stín z pokrytí dlaždic stojícími objekty (rozmazané o dlaždici kolem, max 0,38)
  + dutiny (vrchol níž než prstenec dlaždici kolem, max 0,3). Kontaktní stín tak funguje i bez shadow mapy (nízká kvalita, T65).
- GTAO zatím ne: zapečené AO se stíny stačí, GTAO by se zvažovalo až s post-processingem (T59) podle měření.

### Terén v2 (T51)

- **Procedurálně v shaderu** (`terrain/material.ts`), ne jako pole textur generované při startu: deterministické, bez paměti
  a bez času startu, každý terén je funkce `hwvTerrain(id, p)` → barva, výška povrchu, drsnost, žhnutí. Na snímcích referenčních
  pohledů obstálo, CC0 textury (rozhodnutí 2026-12-17) zatím nejsou potřeba.
- **Prolínání podle výšky:** na hranici vyhraje vyšší povrch (tráva prorůstá mezi kameny, písek vyplní prohlubně), místo lineárního
  prolnutí čtyř dlaždic. **Makro variace** (šum v měřítku ~8 dlaždic) proti viditelnému opakování.
- **Mikroreliéf:** normála z derivací výšky povrchu v obrazovce (`hwvBump`, perturbNormalArb), slábne mezi 6 a 18 jednotkami od oka
  proti mihotání. **Drsnost** podle terénu (sníh 0,62, louže v bažině 0,25, mokrý břeh 0,35, hlína 0,92…).
- **Strmé svahy = skála** s triplanárním vzorem a vrstvami, tón podle terénu (pískovec v poušti, čedič na lávě, šedá jinde):
  sníh a tráva drží jen na plochách, břehy koryt jsou skalnaté místo šedého pásu.
- Galerie: pohled **Terény** (`/gallery.html?mode=terrains`) — deset pásů terénů s přechody, kopce, cesta a řeka.

### Materiály a modely v2 (T52)

- **Mikroreliéf bez map:** světlost triplanární textury slouží jako výšková mapa pro bump v prostoru obrazovky
  (`hwvBump`, sdílený s terénem v `models/shading.ts`). Síla podle materiálu v `BUMP` (`materials.ts`): kůra 1,6, kámen 1,
  tašky 1,1, dřevo 0,9 … drahokamy, krystal a jednobarevné materiály 0 (bez patche). Slábne se vzdáleností 8–24 dlaždic.
  Drsnost se mění s texturou (`roughness × mix(1,15; 0,85; světlost)`): spáry drsnější, vystouplá místa hladší.
  Normal mapy jako textury nejsou potřeba — žádné UV ani tangenty, generátory se nemění.
- **Karty listí:** koruny listnáčů (`tree.broadleaf`, `tree.swamp`) mají ve vysokém detailu 120 alpha-tested karet
  (`leaf-card*`, textura `generateLeafCard` — větvička z ~11 listů, šedá, tónovaná průměrnou barvou textury koruny).
  Karty leží na povrchu hrudkovitých koulí, normály radiální (stínují se jako koruna), stíny vrhají podle alfy.
  Nízký detail je bez karet. Rozpočet stromu (≤ 3 000 △) drží: koule ~2 300 △ + karty 240 △.
- **Translucence:** listí, jehličí, řasy, květy a karty prosvítají proti slunci (`injectTranslucency`): lalok
  `pow(max(dot(pohled, slunce), 0), 4)` plus slabé světlo na odvrácené straně, síla `rig.sun × 0,35`. Směr a barvu slunce
  nastavuje vrstva světel (`setFoliageSun`), v podzemí je vypnutá.

### Rozptýlená tráva a drobnosti (T53)

- `terrain/scatter.ts` (bez DOM): na volných dlaždicích (souš bez cesty a řeky, bez objektu včetně vstupů a plochých objektů)
  rozmístí kusy podle terénu — tráva 20/dlaždici, bažina rákos 6 + tráva 4, hlína suchá tráva a kamínky, hrubý terén suchá tráva
  a kameny, písek, sníh, podzemí a láva kamínky (`SCATTER_DENSITY`). Pozice deterministicky z hashe dlaždice.
- Hustota: plná do 8 dlaždic, k 18 dlaždicím klesá na 15 %, dál nic (kryje mlha a detail terénu). U oka (0,7) nic.
- `scene/scatter3d.ts`: jeden `InstancedMesh` na druh (tráva, rákos, suchá tráva, kamínky). Trsy jsou zúžené pásy
  (3 △ na stéblo, bez alfy — žádné třídění ani overdraw), normály nahoru (stínují se jako zem), u kořene tmavší.
  Barva instancí podle terénu ±12 %. Stíny přijímají, nevrhají. Translucence jako listí (T52).
- Vítr: atribut `sway` a uniformy `WIND` (`hwvTime`, `hwvWind`) — kmitání špiček, fáze podle polohy. Napojení a export bez času v T58.
- Hustota je `look.scatter` (1, M3 vzhled 0), `?grass=0..3`; nízká kvalita (T65) trávu vypne.

### Atmosféra a obzor (T54)

- **Za okrajem mapy** pokračuje okrajová dlaždice (`tileOrEdge` v `heightmap.ts`, bez cest a řek): voda → otevřené moře
  (výšky, materiál terénu i vodní hladina), souš → mírný výstup do kopců (`offMapLand`, 0,12 na dlaždici, max 1,2 + šum).
  Dřívější „propad do tmy“ (`TERRAIN.offMap`) zmizel.
- **Prstenec obzoru** (`terrain/horizon.ts`, vrstva `horizonLayer`): polární síť 128 × 30 od okraje postaveného čtverce
  (R + 0,2) do `HORIZON_RADIUS` = 250 dlaždic, poloměry geometricky. Na vnitřním okraji kopíruje detailní terén o 6 cm níž
  (detailní vyhrává), dál hrubé výšky: voda pod hladinou, souš zvlněné kopce rostoucí se vzdáleností, hory podle objektů
  třídy 134 na mapě, za okrajem mapy kopce až hory. Barvy vrcholů podle terénu (`HORIZON_COLORS`). Pod ním mořská plocha
  s materiálem vody (2 cm pod hladinou, ať nebojuje s blízkou vodou). Jen povrch; podzemí ne.
- **Dvoustupňová mlha** (`atmosphereFog` v `equirect.ts`): radiální, do okraje postavené oblasti (R) naroste na 80 %,
  zbytek pomalu do 9 R (~216 dlaždic) — obzor prosvítá oparem, objekty na okraji dohledu mizí jako dřív.
  Příznak je záporné `near` (žádné nové uniformy pro všechny shadery); klasický vzhled a jeskyně mají lineární mlhu.
- Neudělané: barva mlhy podle směru ke slunci (vyžaduje vlastní uniformu ve všech shaderech) — případně s post-processingem (T59).

### Voda v2 (T55)

- `waterMaterial` (`terrain/water.ts`) je dál vlastní `ShaderMaterial`, nově s `lights: true` a chunky stínové mapy:
  **přijímá stíny** stromů a budov (tmavší odraz, bez odlesku slunce). Bez planárních odrazů, bez druhého vykreslení scény.
- **Odlesk slunce:** ostrý HDR lesk (Blinn, exponent 900, ×6 — pro bloom v T59) a široký mat (90, ×0,25) v barvě slunce
  (`sunColorAt`); v odrazu oblohy i záře kolem slunce.
- **Mělčiny:** nad dnem světlejší a do tyrkysova, hluboko tmavší; průhlednost podle hloubky jako dřív.
- **Pěna:** u břehu (hloubka < 0,16) přerušované pruhy běžící ke břehu (šum + `sin(hloubka·70 − čas)`), tenká linka
  přímo na čáře břehu; i u řek a kolem útesů (všude, kde dno vystupuje k hladině).
- **Tok řek:** atribut `flow` = směr nejbližšího úseku řeky (`networkSegments`); H3 směr toku neukládá, takže se úseky
  orientují k jihu/východu. Vlnky se posouvají po proudu. Lávové řeky svítí nad 1 (bloom) a mají tmavší krustu.
- Lávová jezera (objekty) řeší T62 stejnou cestou (`glow`).

### Podzemí (T56)

- **Strop** (`terrain/cave.ts` `caveCeiling`, vrstva `scene/cave3d.ts`): síť 2 vrcholy na dlaždici nad postaveným čtvercem,
  materiál `stone-dark` zevnitř (BackSide). Nad volnými chodbami ~3,4 dlaždice, nad skálou (terén 9) a blokovanými horami
  ~1,3, šum a řídké krápníky (ostré poklesy vrcholů); vždy aspoň 1 nad zemí, s kopci stoupá. Obloha za ním zmizí v mlze.
- **Světla** (`caveLights`): láva — buňky 4 × 4 dlaždic s ≥ 2 lávovými dlaždicemi (nebo lávovou řekou) dají světlo
  v těžišti, síla podle velikosti; pochodně po stranách vstupu měst, dolů, obydlí a podzemních bran (s plamenem z `fire`
  a tyčí). Dynamických `PointLight` nejvýš 8 (nejbližší, `MAX_CAVE_LIGHTS`); láva v terénu svítí emisivně vždy.
  Intenzity (`CAVE_LIGHT`): láva 14 cd / 10 dlaždic, pochodeň 3 cd / 7 dlaždic, útlum 2.
- **Opar:** teplá mlha hustší (0,2 R → 0,75 R) místo 0,45 → 0,97.
- Sprity bez modelu (neosvětlené billboardy) mají v podzemí jas 0,35, aby ve tmě nesvítily.
- Stín ze stropu nevzniká (v podzemí není slunce); pochodně stíny nevrhají (bodová stínová mapa = 6 průchodů na světlo).

### Barvy hráčů (T57)

- Mapa `.h3m` nově dává **počátečního vlastníka** měst, dolů, obydlí (i náhodných), loděnic, majáků a posádek
  (`MapObject.owner`, `h3m.ts`). Save ho přepíše tam, kde má záznam objektu (doly + majáky, obydlí, města — `OWNED_ARRAYS`).
- **Samostatná vlajka** (`models/flag.ts`, `ownerFlag`): objekty s vlastníkem, jejichž model ani sprite vlajku nemá
  (sprity mají oblast vlajky průhlednou), dostanou tyč s látkou barvy hráče v zadním pravém rohu kotevní dlaždice.
  Látka má 4 segmenty (vítr v T58). Neutrální objekty vlajku nemají; počet ve `?stats` (`vlajky`).
- Hrdinové mají barvu hráče na plášti, čabraku a praporu od T41.
- **Neudělané:** vlastníci loděnic a posádek v savu — hledání rozdílovými savy (jako T19) potřebuje uložené hry z běžící hry;
  do té doby platí vlastník z mapy (u savu může být zastaralý).

### Animace (T58)

- Jeden čas pro všechno: `ANIM` (`models/shading.ts`, uniformy `hwvTime`, `hwvWind`), sdílený objekt uniform ve všech
  shaderech — smyčka živého pohledu ho nastaví jednou za snímek, galerie taky. Voda a mraky dál přes `update(t)` vrstev.
- **Vítr ve vertex shaderu** (`injectWind`): koruny a jehličí (`WIND_FOLIAGE`, karty listí taky) se kývají s druhou mocninou
  výšky vrcholu (0,015 · h²), fáze podle polohy instance (`batchingMatrix` / `instanceMatrix`) — poryvy jdou přes mapu;
  lístky se chvějí podél normály. Tráva z T53 má vlastní kývání špiček na stejných uniformách.
- **Vlajky:** látka (`flag`) se vlní podél délky (vlna běží od žerdi). **Oheň** bliká (emisní ×0,8–1,0), **láva** pomalu pulzuje.
- Žádná práce na CPU po instancích. Stínová mapa je statická (vítr ji nemění — rozdíl je pod rozlišením stínu).
- **Export i benchmark** jsou okamžik: renderují s časem posledního snímku, nic se nerozmaže. `?anim=0` (a nízká kvalita
  v T65, `look.animate`) zastaví čas i vítr.
- Mlýny a vodní kola přijdou s modely v T61 (rotace v shaderu stejným časem).

### Post-processing (T59)

- `scene/post.ts` (líný chunk ~4,8 kB gzip, `three/examples`): scéna → HDR target (half float, MSAA 4) → `UnrealBloomPass`
  (práh 1 v lineárním HDR — jen slunce, odlesky na vodě, láva, oheň; poloměr 0,4; poloviční rozlišení) → `OutputPass`
  (tone mapping, expozice a sRGB z nastavení rendereru). Síla `look.bloom` (0,35; M3 vzhled 0 = bez řetězce), `?bloom=0..3`.
- Živý pohled kreslí přes `view.draw()`; `benchmark()` měří celý snímek (scéna + post) a sčítá draw cally všech průchodů.
- **Export:** se zapnutým bloomem má každá stěna krychle ochranný okraj `bloomGuard` = 20 % stěny na každou stranu
  (širší FOV, `faceFov(size, margin)`), bloom běží přes celou stěnu i s okrajem, skládá se jen vnitřních 90°.
  Změřený zbytkový skok na hraně stěny v oblasti záře slunce ≤ 2 úrovně na kanál (bez okraje 3–4); úplně ho neodstraní ani
  40 % okraj — bloom v pixelech stěny je kolem okrajů krychle anizotropní (zkreslení perspektivy). Na pohled neznatelné.
- Vinětace a hloubka ostrosti ne (360° snímek má být ostrý a rovnoměrný).

### Artefakty a malé navštěvovatelné objekty (T60)

- Nová kategorie a líný chunk `visitable` (`models/visitables.ts`, rozpočet 4 000 / 800 △): 14 generátorů — artefakt na
  podstavci (5, 65–69, 93; meč / koule / koruna / amulet ze seedu), obelisk 57, kámen moudrosti 100, magická studna 49,
  modla štěstí 38, hvězdná osa 61, svatyně 88–90 (úroveň 1–3: kupole tašky / kov / zlato), fontána štěstí 30, ukazatel 91,
  mrtvola 22, prapor 64, lebka 151, strom poznání 102, tábor uprchlíků 78. Každá kopie má proporce ±10 % ze seedu.
- Bez nového generátoru: truhla na moři 82 → `resource.chest` s `float`, zahrady 32 a 55 → `vegetation.flowers` rozptýleně.
- **Pokrytí 207 map: 91,8 % → 95,4 %** (`inspect coverage`). Zbývá hlavně T61 (banky bytostí, mlýny, chýše, brány…) a díra 124 (T62).

### Navštěvovatelné budovy (T61)

- Nový chunk `landmark` (`models/landmarks.ts`, rozpočet 12 000 / 2 400 △) s 19 generátory; sdílí stavební kusy s `buildings.ts`
  (`box`, `gableRoof`, `opening`, `tower`, `merlons` jsou nově exportované):
  - `landmark.bank` podle podtypu třídy 16: kyklopí sklad, trpasličí pokladnice, zahrada gryfů, skrýš skřetů, sklady medúz,
    banka nag, úl vážek; navíc krypta 84 (`kind` 7) a dračí utopie 25 (`kind` 8),
  - mlýn 112 a vodní kolo 109, chýše čarodějnice 113, učenec 81, trosečník 86, žoldnéřský tábor 51, stan klíčníka 10,
    kruh víl 28, hrob válečníka 108, věže (Marlettova 23, maják 42, škola magie 47), sekvojová observatoř 58,
    školy (války 107, továrna na válečné stroje 106), chrám 96, vrak 85 a opuštěná loď 24, loděnice 87; fontána mládí 31 →
    `visitable.fountain`.
- **Objekty, na kterých hrdina stojí** (podzemní brána 103, monolity 43–45, posádka 33 / 219) berou vstup jako `gate` a drží
  průchod jako budovy T40 (test paprskem z oka). Svislá posádka 219 má zeď na sever od vstupu a věž na jeho hraně.
- **Otáčivé části (T58):** materiály `sail` (lopatky mlýna, osa Z) a `wheel` (vodní kolo, osa X) bez textury, aby se
  netrhala. `addSpin` po `fitToFootprint` zapíše do atributu `spin` střed náboje (střed obalového kvádru části) a osu;
  `injectSpin` v `shading.ts` otáčí vrchol i normálu kolem náboje časem `ANIM.hwvTime`, fáze podle polohy instance.
  Stín zůstává statický (statická stínová mapa). Test: náboj a dosah lopatek a kola zůstávají při otáčení v půdorysu
  i výšce.
- Materiál `portal` (zářící modrá) pro monolity.
- Scéna předává jen půdorys a parametry z katalogu, proto `gen()` doplní chybějící `kind` a `gate` z výchozích hodnot
  (test „stavba z holého půdorysu“).
- **Pokrytí 207 map: 95,4 % → 98,2 %** (`inspect coverage`). Zbývá díra 124, mech 132 a delta řeky 143 (T62), pak
  doupě zlodějů 97, chýše věštce 83, aréna 4, vír 111, bóje 11, labutí jezírko 14, tržiště 99, hraniční stráž 9 (každá ≤ 0,1 %).

### Plochá a terénní (T62)

- **Jezera** 126, zamrzlá jezera 121 (i třída 126 se sprity `AVLflk*`) a **lávová jezera** 128: blokované dlaždice šablony
  (`lakeTiles` v `heightmap.ts`) klesnou jako mělká voda (`TERRAIN.shallow`), vnitřní dlaždice hlouběji (`TERRAIN.lake.deep`
  −0,45). Vodní vrstva je bere jako vodu svého druhu (`LAKE_KIND`: 1 čistá, 2 ledová, 4 láva se září), mapa dlaždic
  pod nimi ukáže mořské dno (id 8). Žádný model, žádný sprite.
- **Magické pole 46 a prokleté pole 21:** alfa kanál mapy dlaždic (`OVERLAY`, `overlayTiles` v `material.ts`). Šablony jsou
  průchozí a stopu nemají, proto oblast = stopa šablony, nejméně 3 × 2 dlaždice končící v kotvě (`OVERLAY_MIN`).
  Shader: magické pole má fialový nádech a jiskry ve vyzařování, prokleté pole je odbarvené s tmavými prasklinami. Kraje
  jsou měkké a zvlněné šumem.
- **Díra 124** (`feature.hole`: tmavá jáma s valem hlíny, písku, sněhu nebo popela podle terénu) a **mech 132**
  (`feature.moss`: ploché polštáře v nepravidelné skvrně) jsou modely v `features.ts`.
- **Delta řeky 143** je nově plochá (`isFlatClass`). Ve 2D se maluje do země, ve 3D ústí řeky do moře už kreslí síť řek.
- **Pokrytí 207 map: 98,2 % → 98,6 %** (ploché třídy se do jmenovatele nepočítají: 8 601 objektů v terénu). Nejčastější
  zbývající třídy bez modelu mají každá ≤ 0,1 %: doupě zlodějů 97, chýše věštce 83, aréna 4, vír 111, bóje 11, labutí
  jezírko 14, tržiště 99, hraniční stráž 9.

### Města podle frakce (T63)

- **Data:** `MapObject.town = { faction, fort, capitol, mageGuild }` z `.h3m` (`readTown`, bity budov ve vlastním pořadí mapy
  → `h3mBuildings`) i ze savu (`readSaveTown`, dvě pole `u64` v záznamu města; `SAVEGAME_FORMAT.md`). Náhodné město v mapě
  nemá frakci (`kind: -1`, vybere ji seed), v savu už je určené. Starý save bez budov dává pevnost.
- **Katalog:** `townParam` předá generátoru `kind`, `fort`, `capitol`, `guild` (`pieceParams`, `layers3d.ts`).
- **Generátor** `building.town` ve vlastním chunku `towns.ts` (kategorie `town`, rozpočet 30 000 / 6 000 △, 4,5 kB gzip):
  - styl frakce = materiály zdí, střech a domů + tvar věží (kulaté / hranaté / dřevěné strážní), druh střechy (kužel,
    kopule, jehla, jehlan, krystal, stan) a hradby (kámen s cimbuřím, kostěné hroty, palisáda na valu);
  - opevnění: vesnice bez hradeb (radnice a věžička ve stylu frakce), pevnost = hradby, nárožní a branné věže,
    citadela = vyšší hradby, věže v půli bočních zdí a věžičky donjonu, hrad = ještě věže na zadní zdi a vyšší donjon;
  - kapitol nahradí donjon vlastní dominantou frakce (kamenná věž s břidlicovou jehlou, kopule se stromem, mramorová
    štíhlá věž se zlatou kopulí, stupňovitý jehlan s ohněm, gotický shluk jehel, zikkurat s obeliskem a krystalem, velký
    sál pod koženou kopulí s totemem, dřevěná věž na kamenné podnoži s doškovou střechou); obyčejné věže končí do 0,8 výšky;
  - cech mágů = věž s jedním bubnem na každou úroveň vedle donjonu;
  - nové materiály: neutrální textury `shingles` a `ashlar` barvené podle frakce (`roof-slate`, `roof-green`,
    `roof-thatch`, `roof-dark`, `marble`, `ashlar-warm`, `ashlar-dark`, `ashlar-red`, `mud`).
- **Průchod:** brána nad vstupem jako u ostatních budov, test paprskem pro 8 frakcí × 4 úrovně.
- **Galerie:** záložka „Města“ (`/gallery.html?mode=towns`) — frakce v řádcích, sloupce vesnice / pevnost / citadela /
  hrad / hrad + kapitol; detail s výběrem frakce a opevnění, srovnání se sprity `AVCcast0`, `AVCcasx0`, `AVCcasz0` atd.
- **Ve scéně:** Ivorova bašta [8, 68] v save-1 (pohled `at=6,71,0&yaw=0`), neutrální Věž s kapitolem [89, 82]
  ve Vikingovi (`at=87,86,0&yaw=0`).

### Pohled na hrad zvenku (T64)

- `model/townview.ts` (bez DOM): `nearestTownGate(world, stanoviště, dosah)` najde nejbližší vstupní dlaždici města na stejné
  úrovni a kompasový yaw k ní. Hrdina ve vstupu se dívá na sever do města.
- **Automaticky** při výběru nového stanoviště (hrdina, klik v pohledu shora, `?at=`): vstup do **4 dlaždic** (Chebyševova
  vzdálenost) → kamera se natočí na bránu, sklon 0. Zadání mluvilo o 8 sousedech, ale hrdinové často čekají o kus dál —
  Ivor v save-1 stojí 4 dlaždice vlevo od své brány. Ostatní stanoviště drží dosavadní směr. `?yaw=` v URL má přednost.
- **Tlačítko** pod výběrem hrdiny: po automatickém natočení „Zpět na výchozí směr“, jinak „Natočit na město“, je-li brána
  v dohledu do 12 dlaždic.
- **Detail:** města do 12 dlaždic se staví ve vysokém detailu (`TOWN_HIGH_DETAIL_DISTANCE`); ostatní objekty dál do 10.
- **Ověřeno:** Ivor v save-1 → 104° na bránu bašty (mezi ním a branou ale stojí strom z mapy, takže je vidět hlavně jeho
  koruna); ve Vikingovi Adelaide [131, 113] → 108° na baštu, Calid stojí v bráně kobky [121, 41] a dívá se do nádvoří.

### Nastavení kvality a export 8 192 px (T65)

- `look.ts`: `QUALITY_PRESETS` (nízká / střední / vysoká) podle tabulky „Předvolby kvality“ a `withQuality(look, kvalita)`.
  Předvolby se nesčítají: `withQuality` vychází vždy z původního vzhledu (`look.base`).

  | | Nízká | Střední | Vysoká |
  |---|---|---|---|
  | Shadow mapa | ne (kontaktní stín zůstává) | 2 048 px | 4 096 px |
  | Tráva a kamínky | ne | 0,5 | 1 |
  | Bloom (líný chunk `post`) | ne | ano | ano |
  | Animace | ne | ano | ano |
  | Pixel ratio | 1 | ≤ 1,25 | ≤ 1,5 |
  | Dosah detailu `high` | 7 | 10 | 12 (města vždy do 12) |
  | Osvětlení z oblohy | ne, hemisférické světlo převezme `env` | PMREM 128 px | PMREM 256 px |
  | Světla v podzemí | 0 | ≤ 4 | ≤ 8 |

  Segmenty terénu a velikost textur terénu se zatím nemění (všude jako vysoká).
- **Volba:** `?quality=low|medium|high` > uložená volba (`localStorage` `hwv.quality`) > automatika. Jednotlivé `?shadows=`,
  `?grass=`, `?anim=`, `?bloom=` předvolbu přebijí.
- **Automatika** při prvním spuštění: `guessQuality` podle řetězce GPU (`WEBGL_debug_renderer_info`), `maxTextureSize`
  a dotykového zařízení — Intel/Iris/UHD, Radeon Graphics a Apple M → střední, mobilní GPU, software a < 8 192 px → nízká,
  ostatní vysoká. Po první 3D scéně se změří 40 snímků; medián nad 38 ms sníží kvalitu o stupeň (`downgradeFor`). Výsledek
  se uloží, takže se měří jen jednou. Ve skryté kartě se neměří.
- **Export** vždy ve vysoké kvalitě: při nižší živé kvalitě se scéna před exportem postaví ve vysoké a potom vrátí
  (+2 stavby scény). `maxTextureSize`, nedostatek paměti na pixely a `OUT_OF_MEMORY` dávají českou hlášku. UI ukáže čas a velikost.
- **Změřeno** na tomto PC (Intel UHD, živá střední/vysoká, panel viditelný): export 4 096 px 7,2 s (5,5 MB),
  8 192 px 8,4 s (16,4 MB); z nízké živé kvality 8 192 px 9,6 s včetně dvou staveb. Stavba scény na vysoké 0,5–1,7 s.
  FPS jednotlivých předvoleb se nepodařilo změřit (prohlížeč brzdí snímky ve skrytém panelu) — na notebooku `?bench&quality=…`.

### Knihovna: `three/examples` `EffectComposer`

| | `three/examples/jsm/postprocessing` | `postprocessing` (pmndrs) 6.39 |
|---|---|---|
| Závislost | žádná, jde vždy s verzí three | nový balíček, peer `three >= 0.168 < 0.188` → zablokuje upgrade three |
| Velikost | composer + render, bloom, output pass a shadery ~48 kB nezabalených (~12 kB gzip *odhad*), líný chunk | větší, slučuje efekty do jednoho průchodu (rychlejší při 3+ efektech) |
| MSAA / half float | `WebGLRenderTarget({ samples: 4, type: HalfFloatType })`, `EffectComposer` je half float od r15x | `multisampling`, `frameBufferType` |
| Efekty, které chceme | `UnrealBloomPass`, `OutputPass`, `GTAOPass`, `SMAAPass` | bloom, SSAO/N8AO, tone mapping, SMAA |

**Volba: `three/examples`.** Efektů bude málo (bloom, výstup, volitelně GTAO), takže úspora slučováním průchodů je malá. Žádná
nová závislost, kód je v chunku `three-post` načteném jen na střední a vysoké kvalitě.

## Stíny

- **Jedna shadow mapa přes celý dohled** (žádné CSM): `DirectionalLight` slunce, ortografická kamera natočená podle slunce.
  Čtverec stínu pokrývá kruh R + 4 = 28 dlaždic kolem oka a přesah na délku stínu nejvyšších objektů
  (6 jednotek při výšce slunce 40° ≈ 7 dlaždic). Strana ~70 jednotek: 4 096 px ≈ 58 texelů na dlaždici, 2 048 px ≈ 29.
- Počítá se **jednou po stavbě scény** (`shadowMap.autoUpdate = false`, `needsUpdate = true`), protože scéna je statická
  a kamera jen rotuje. Otáčení i export ji jen čtou, takže stíny jsou na všech stěnách krychle stejné a bez švů.
  Přepočet jen při animacích na vysoké kvalitě (T58), případně při změně `?sun=`.
- PCF soft (`PCFSoftShadowMap`), bias a normal bias se ladí proti „akné“ na svazích terénu. `castShadow` mají `BatchedMesh`
  objektů, terén a hrdinové GLB. Terén a voda stíny přijímají. Drobnosti (tráva, květiny) nevrhají.
- Nízká kvalita: shadow mapa vypnutá, zůstává **kontaktní stín** pod objekty (T50).

## Ambient occlusion

- **Zapečené AO jako atribut vrcholu** v generátorech (spodek koruny, styk se zemí, záhyby skal) a v terénu z výškové mapy
  a obsazení dlaždic (pod lesem, u budov). Nic nestojí za běhu, funguje na nízké kvalitě i v exportu a nedělá švy.
- **Kontaktní stín:** měkký obtisk na terénu podle stopy objektu, na všech kvalitách.
- **GTAO** (`GTAOPass`) volitelně jen na vysoké kvalitě, a jen pokud na referenčních pohledech viditelně pomůže. Počítá
  ze sousedních pixelů, takže v exportu potřebuje ochranný okraj stěny.

## Efekty vs. export po stěnách krychle

Export kreslí šest stěn zvlášť (T44). Co čte jen geometrii a světla (stíny, zapečené AO, mlha, tone mapping po pixelu), je na
hranách stěn spojité samo. Co čte okolní pixely (bloom, GTAO, SMAA), by dalo šev, proto:

- Stěna se kreslí s **ochranným okrajem `g`** kolem: render target `(N + 2g)²`, FOV `2·atan((N/2 + g)/(N/2))`, efekty běží na
  celé ploše, do equirect obrázku se bere jen vnitřní `N × N`. Dnešní okraj 1 px pro bilineární filtr je speciální případ.
- `g` = dosah nejširšího efektu: GTAO ~16 px, bloom ~6 % stěny (64 px při stěně 1 024). Nejnižší mipy `UnrealBloomPass` sahají
  dál, jejich energie je malá. Test v T59: jasný bod těsně za hranou stěny nesmí udělat viditelný skok.
- MSAA zůstává (render target `samples: 4`). SMAA/FXAA se v exportu nepoužije.
- Export běží vždy na předvolbě „export“ bez ohledu na živý pohled. **Geometrie je stejná jako na vysoké kvalitě**, aby se
  scéna kvůli exportu nemusela stavět znovu (2,5 s). Liší se jen nastavení rendereru (shadow mapa, okraj, rozlišení efektů).

## `scene/look.ts` — jedno místo pro vzhled

Nový modul bez DOM (testovatelný v Node). Vrstvy berou hodnoty odtud, ne z konstant v `layer.ts`, `layers3d.ts`, `view.ts`
a `water.ts`:

```ts
interface LookParams {
  sun: { azimuth: number; elevation: number };   // stupně; výchozí odpoledne z JZ, ?sun=az,el
  exposure: number; toneMapping: 'agx' | 'neutral' | 'aces';
  sky: { … };  fog: { near: number; far: number; density: number };  // barvy odvozené ze slunce
  light: { sun: number; ambient: number; env: number };              // intenzity
  underground: { … };                                                 // vlastní sada pro podzemí
}
interface QualityPreset { … }  // tabulka níže
function lookFor(world, viewpoint, quality, overrides?): LookParams & QualityPreset
```

- **Slunce je jeden parametr** (azimut, výška). Barva slunce, mlhy a oblohy se z něj odvozují, takže posuvník denní doby
  z pozdějšího milníku je jen UI nad tímto parametrem (rozhodnutí 2026-12-17). V M4 platí pevné odpoledne a `?sun=` pro ladění.
- `?quality=low|medium|high` a `localStorage` (T65). Přepnutí kvality přestaví jen to, co se mění: shadow mapu, composer,
  trávu. Geometrie objektů se přestaví jen při změně dosahu detailu `high`.
- Determinismus zůstává: vše náhodné z hashe dlaždice / seedu objektu, `uTime` se v exportu a v `benchmark()` zastaví.

## Předvolby kvality

| | Nízká | Střední | Vysoká | Export |
|---|---|---|---|---|
| Cíl | mobil (M5), slabá integrovaná | integrovaná grafika ≥ 30 FPS | notebook z T43 ≥ 30 FPS (cíl 60) | kvalita, čas ≤ 8 s při 4 096 px |
| Composer | ne (tone mapping v materiálech) | ano | ano | ano, na stěně s okrajem |
| MSAA | antialias plátna | 4× v targetu | 4× v targetu | 4× |
| Pixel ratio | 1 | ≤ 1,25 | ≤ 1,5 | — |
| Stíny | ne, kontaktní stín | 2 048 px, PCF soft | 4 096 px, PCF soft | 4 096 px |
| AO | zapečené + kontaktní | zapečené + kontaktní | + GTAO, pokud pomůže | jako vysoká |
| Bloom | ne | poloviční rozlišení | plné rozlišení | plné, okraj `g` |
| Osvětlení z oblohy (IBL) | ne, hemisférické světlo | PMREM 128 px | PMREM 256 px | 256 px |
| Tráva a drobnosti (T53) | vypnuto | hustota 0,5, do 8 dlaždic | 1,0, do 10 dlaždic | jako vysoká |
| Segmenty terénu na dlaždici | 3 | 4 | 4 | 4 (stejná geometrie jako vysoká) |
| Dosah detailu `high` | 7 dlaždic | 10 | 12 | 12 |
| Textury terénu (T51) | 512 px | 1 024 px | 1 024 px | 1 024 px |
| Horizont (T54) | jen mlha a jednoduchý prstenec | prstenec | prstenec | prstenec |
| Světla v podzemí (T56) | zapečené, 0 dynamických | ≤ 4 | ≤ 8 | ≤ 8 |
| Animace (T58) | ne | ano | ano | zastavené |

Nízká ≈ vzhled M3 + tone mapping, obloha a kontaktní stíny. Výchozí kvalitu od T65 volí automatika (viz „Nastavení kvality
a export 8 192 px (T65)“).

## Rozpočet M4

Pevné zůstává: **≥ 30 FPS** (střední na integrované, vysoká na notebooku z T43), **úvodní JS ≤ 1 MB gzip**
(post-processing v líném chunku), **export 4 096 px ≤ 8 s**, **stavba scény ≤ 3 s** (včetně shadow mapy a PMREM).

GPU čas na notebooku (GTX 1660 Ti, 1520×868, ratio 1,25), dnes **2,4 ms**. Rozdělení pro vysokou kvalitu (*odhad*):

| Položka | GPU ms *odhad* | Task |
|---|---|---|
| Dnešní scéna (objekty, terén, voda, obloha) | 2,4 | M3 |
| Čtení shadow mapy (PCF) v materiálech | +0,5–1 | T49 (mapa sama se kreslí jednou) |
| PBR terénu (pole textur, výškové přechody, triplanár) | +0,5–1,5 | T51 |
| Tráva a drobnosti (instancing, alfa) | +1–3 | T53 |
| Horizont, obloha s mraky | +0,3–0,5 | T48, T54 |
| HDR target s MSAA + bloom + výstup | +1–2 | T59 |
| GTAO (jen pokud se nasadí) | +1,5–3 | T50 |
| **Celkem** | **~7–13 ms** (≈ 75–140 FPS) | limit 33 ms |

Integrovaná grafika (Iris Xe) je *odhadem* 6–8× pomalejší. Střední bez GTAO, s polovičním bloomem a řidší trávou
vychází na ~25–35 ms, je tedy na hraně a musí se změřit (T65, T66). Když nevyjde, nejdřív se uberou tráva a rozlišení
bloomu, pak shadow mapa na 1 024 px, nikdy ne objekty.

Paměť GPU (limit 512 MB): HDR target 1 520×868 s MSAA 4× ≈ 42 MB, shadow mapa 4 096² ≈ 64 MB, pole textur terénu
10 × 1 024² × 3 mapy ≈ 160 MB s mipmapami (na střední zvážit 512 px u normál). Export 8 192 px: stěna 2 048 + okraj
s MSAA ≈ 150 MB + equirect target 134 MB, krátkodobě. Ověří T65 na notebooku.

## Další architektonická rozhodnutí

- **Zůstáváme u WebGL2** (`WebGLRenderer`, three 0.187). WebGPU by znamenalo přepsat shadery terénu, vody a radiální mlhy
  do TSL a mobil (M5) ho nemá všude.
- **Animace jen v živém pohledu:** jeden uniform `uTime` pro vítr, vodu, vlajky a mlýny (vertex shader, žádná práce na CPU).
- **Sprity jako záloha** (T30) dostanou tlumení podle osvětlení a tone mapping (dnes `MeshBasicMaterial` → v podzemí svítí).
  Konečné řešení je pokrytí modely ≥ 95 % (T60–T62).
- Každý nový efekt má **vypínač v předvolbě kvality**, ladění přes URL (`?sun=`, `?quality=`), měření přes `?bench`
  před a po (výsledek do tabulky v tomto souboru).

## Otevřené body (M3, M4)

- ~~Bytosti: procedurální, nebo GLB z AI nástroje~~ — rozhodnuto v T41: GLB (hrdinové z Meshy), procedurální `creature.monster` je záloha.
- Hodnoty *laditelné* (k, výška oka, amplitudy terénu, počet variant) se doladí v galerii a na referenčních pohledech.

## Metadata 360° fotky (T71)

Export nese XMP **GPano** (`src/formats/xmp.ts`): `ProjectionType=equirectangular`, `UsePanoramaViewer=True`, plná velikost
= ořez (`FullPano…` = `CroppedArea…`, posun 0), `PoseHeadingDegrees` a `InitialViewHeadingDegrees` = směr středu obrázku
(aktuální yaw, export je na něj vycentrovaný). PNG: chunk `iTXt` `XML:com.adobe.xmp` před prvním `IDAT`; JPEG: segment APP1
`http://ns.adobe.com/xap/1.0/` hned za SOI / APP0. Výchozí formát v UI je **JPEG (kvalita 0,92)** — Facebook 360° fotky
spolehlivě rozpozná u JPEG, u PNG to jisté není; PNG zůstává jako volba bez ztráty kvality.

Velikost: 4 096 px JPEG ~1–1,5 MB, 2 048 px ~0,3 MB (save-1, Intel UHD, export 2 048 px ~3 s). Facebook doporučuje
360° fotky do 6 000 × 3 000 px (větší zmenší), 8 192 px tedy nahraje, ale zobrazí zmenšené.

Ověření (👤): vzorek `local/out/m5/360-test-gpano.jpg` (save-1, 4 096 px) nahrát na Facebook (soukromě „Jen já“)
a do Google Photos — výsledek zapsat sem.
