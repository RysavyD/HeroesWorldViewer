# 3D renderer — architektura (M3)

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
- `toneMapping = ACESFilmic` až v M4; v M3 `NoToneMapping` a `outputColorSpace = SRGB` jako dnes.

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

## Otevřené body

- Bytosti (hrdina, příšery): stylizované procedurální postavy, nebo GLB z externího AI nástroje — rozhodne T41.
- Hodnoty *laditelné* (k, výška oka, amplitudy terénu, počet variant) se doladí v galerii a na referenčních pohledech.
