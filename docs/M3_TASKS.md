# M3 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-16. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m3--3d-svět-základ--2026-12-17).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M2 (T14–T24).

## Shrnutí analýzy

**Co už máme:**

- `src/render/panorama.ts` (~300 řádků): jedna třída `PanoramaView` dělá všechno — kameru, ovládání, oblohu,
  mlhu, zem jako jednu rovinu s canvas texturou (`paintGround` z `ground.ts`), objekty a hrdiny jako válcové
  billboardy (`MeshBasicMaterial`, bez světel) a export equirectangular přes `CubeCamera`.
- Model světa je hotový a ověřený: `World.tiles` (terén, řeky, cesty, zrcadlení), `World.objects` se šablonou
  (třída, podtyp, DEF, masky), `templateTiles()` jako jediné API pro masky obsazení (T4), `owner` u dolů a měst.
- Katalog tříd `src/model/h3objects.ts` (kategorie `tree`, `mountain`, `terrain-decor`, `resource`, `monster`…),
  `isFlatClass` / `isHiddenClass`. Pořadí modelů podle četnosti je v ROADMAP M3 (z `docs/OBJECT_STATS.md`).
- Three.js 0.187, Vite 8 s více vstupy (`index.html`, `roadmap.html`) — galerie bude třetí vstup.
- Na PC `C:\Dusan` jsou mapy (`local/maps`, 276), obě referenční sady a `local/gogdata/H3SPRITE_HD.LOD`,
  takže srovnání se spritem v galerii i ověření na referenčních mapách jde dělat tady.

**Co chybí:** jakákoli 3D geometrie kromě roviny, světla a stínované materiály, výška terénu (`heightAt`),
rozhraní generátoru, katalog „objekt → model“, měření výkonu a kontrola velikosti bundlu.

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje mapy nebo savy z `local/` (obě PC)
- 🖼️ = potřebuje LOD se sprity (`C:\Dusan` má `H3SPRITE_HD.LOD`, `C:\Prace` celou hru)
- 👤 = rozhoduje nebo kontroluje člověk (schválení modelů v galerii, FPS na notebooku)

**Rizika:**

1. **Kvalita procedurálních modelů** je nejistá hlavně u bytostí (otevřená otázka v ROADMAP). Proto má T41
   jen 2–3 zkušební modely a končí rozhodnutím, ne sadou.
2. **Měřítko.** HoMM3 nemá realistické proporce (hrad zabírá ~6×4 dlaždic, strom 1–2 dlaždice, hrdina na koni
   ~1 dlaždici). Realistické metry by rozbily rozmístění podle masek, herní proporce zase „realistický vzhled“.
   Rozhoduje T25 (doporučení níže), bez toho nejde dělat modely.
3. **Výkon.** Dohled 24 dlaždic = ~2 400 dlaždic a stovky objektů; bez instancingu a sdílené geometrie
   nebude 30 FPS na integrované grafice. Rozpočet se stanoví v T25 a měří od T26 (FPS overlay), ne až na konci.
4. **Hory jako model vs. reliéf.** Hory a skály jsou 19 % objektů a velké (až 4×3 dlaždice). Čistě model
   na rovné zemi bude vypadat jako kulisa, čistě reliéf ztratí tvar ze hry. Návrh: hybrid (T31 + T36).

**Architektonická rozhodnutí pro M3** (měřítko, hory, textura a galerie potvrdil uživatel 2026-12-16, viz konec souboru; zbytek potvrdí T25):

- **Souřadnice beze změny:** 1 dlaždice = 1 jednotka, +X východ, +Z jih, +Y nahoru, yaw 0 = sever.
  Středem dlaždice (x, y) je bod (x + 0.5, y + 0.5).
- **Měřítko = herní proporce** (rozhodnuto 2026-12-16): model se vejde do stopy své šablony, výška podle spritu ve hře
  (výška spritu v px / 32 ≈ výška v dlaždicích). Hrdina na koni ~1,3 dlaždice, oko 1,1 (změřeno v T25, `RENDER_3D.md`). Pohled tak sedí
  se hrou a s rozmístěním podle masek. „Fotografický“ dojem pak řeší materiály a světlo (M4), ne metry.
- **Struktura kódu:**
  - `src/render/scene/` — jádro scény: `PanoramaView` (kamera, ovládání, export), vrstvy `TerrainLayer`,
    `WaterLayer`, `ObjectLayer`, `BillboardLayer` (dnešní 2D vzhled), světla a obloha.
  - `src/render/terrain/` — výšková mapa a mesh terénu (bez DOM, testovatelné v Node).
  - `src/render/models/` — `types.ts` (rozhraní generátoru), `rng.ts`, `catalog.ts`, `placement.ts`,
    `materials/`, a generátory po kategoriích (`trees.ts`, `rocks.ts` …), každá kategorie samostatný chunk (`import()`).
- **Determinismus:** seed objektu = hash(x, y, z, třída, podtyp). Stejný save → stejný pohled, i ve sdíleném odkazu (M5).
- **Instancing:** generátor vrací geometrii + materiál po částech; vrstva objektů seskupí stejné části
  (`InstancedMesh` / `BatchedMesh`) — varianty se tvoří omezeným počtem seedů na typ (např. 8 variant stromu),
  ne unikátní geometrií pro každý objekt.
- **Testy v Node:** generátory, rozmístění a výšková mapa jsou čisté funkce nad `three` bez WebGL
  (`BufferGeometry` jde v Node), testy kontrolují determinismus, rozměry (bounding box ve stopě) a počty trojúhelníků.
- **2D vzhled zůstává** jako `BillboardLayer` za přepínačem; kód billboardů se jen přesune, nemaže.

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T25 ✅ | Návrh 3D architektury `docs/RENDER_3D.md`: měřítko, oko, světla, instancing, rozpočet výkonu | 🧪 + 👤 | — | S |
| T26 ✅ | Refaktor rendereru na vrstvy, světla, přepínač 2D/3D, FPS overlay | 🧪 | T25 | M |
| T27 ✅ | Rozhraní generátoru, deterministický RNG, cache geometrie, `docs/ASSETS.md` | 🧪 | T25 | S–M |
| T28 ✅ | Katalog „třída/podtyp → generátor“, lazy načítání po kategoriích, `inspect coverage` | 🧪 + 🗺️ | T27 | M |
| T29 ✅ | Rozmístění podle masky obsazení: jeden model, skupina, natočení, volné stanoviště | 🧪 + 🗺️ | T27 | M |
| T30 ✅ | Záloha: neutrální placeholder podle stopy, billboard ze spritu při načteném LOD | 🧪 | T26, T29 | S |
| T31 ✅ | 3D terén: výšková mapa, mesh, `heightAt()`, reliéf hor a kopců | 🧪 + 🗺️ | T26 | L |
| T32 ✅ | Materiál terénu a plynulé přechody mezi typy | 🧪 | T31 | M |
| T33 ✅ | Voda (hladina níž, vlnky, odraz), řeky a cesty v terénu | 🧪 + 🗺️ | T31 | M–L |
| T34 ✅ | Knihovna procedurálních materiálů: kůra, listí, kámen, dřevo, omítka, tašky, kov | 🧪 | T27 | M |
| T35 ✅ | Galerie modelů `/gallery.html`: otáčení, seedy, srovnání se spritem, statistiky | 🧪 + 🖼️ | T27 | M |
| T36 ✅ | Modely: hory, skály, kopce (134, 147, 136, 210, 206–209) | 🧪 + 👤 | T31, T34, T35 | L |
| T37 ✅ | Modely: listnaté stromy a jehličnany (135, 155, 199, 137) | 🧪 + 👤 | T34, T35 | L |
| T38 ✅ | Modely: keře, odumřelá vegetace, pařezy, květiny, houby (150, 211, 119, 153, 120, 129, 131, 133) | 🧪 + 👤 | T34, T35 | M |
| T39 ✅ | Modely: zdroje a truhly (76, 79, 101, 29, 12) | 🧪 + 👤 | T34, T35 | M |
| T40 ✅ | Modely: doly a města — obecné, bez frakcí (53, 98, 77) | 🧪 + 👤 | T34, T35 | M–L |
| T41 ✅ | Bytosti: hrdina na koni a obecná příšera — 2–3 zkušební modely a rozhodnutí | 🧪 + 👤 | T34, T35 | M |
| T42 ✅ | Modely: kráter, láva, sopka, útesy, řasy, kaktusy, duny (118, 127, 158, 161, 125, 116, 148) | 🧪 + 👤 | T34, T35 | M |
| ✅ T43 | Výkon a rozpočet: instancing, měření FPS, kontrola velikosti JS při buildu | 🧪 + 👤 | T26, T29, T37 | M |
| T44 ✅ | Export 4096 px ve 3D a funkční přepínač „klasický 2D vzhled“ | 🧪 + 🖼️ | T26 | S |
| T45 ✅ | Uzavření M3: ověření „Hotovo, když“, `ASSETS.md`, ROADMAP, PROGRESS | 🗺️ + 👤 | vše | S |

Pořadí: **T25** (krátce, rozhodnutí s uživatelem) → paralelně **T26, T27** → paralelně **T28, T29, T31, T34, T35**
→ T30, T32, T33 → modely **T37 a T36** (největší podíl), pak T38, T39, T41, T40, T42 v libovolném pořadí →
T43 průběžně, nejpozději po prvních stromech → T44 → T45.

Pro cíl „70 % objektů v dohledu“ stačí T36 + T37 + T38 + T39 (skupiny 1–7 z ROADMAP, ~72 %) a kopce z T36
(~76 %). T40–T42 zvyšují pokrytí a hlavně věrohodnost (město a hrdina jsou v dohledu skoro vždy).

---

## ✅ T25 — Návrh 3D architektury

**Stav 2026-12-16:** hotovo, `docs/RENDER_3D.md` — rozměry změřené ze spritů (`H3SPRITE_HD.LOD`, obě referenční mapy),
výška oka 1,1, terén 4 segmenty na dlaždici, 8–12 variant na typ, instancing. Rozpočet výkonu potvrzený (uživatel ho nechal
velkorysejší): pevné jen ≥ 30 FPS a úvodní JS ≤ 1 MB, ostatní limity jsou vodítka (≤ 500 draw callů, ≤ 2,5 M trojúhelníků),
s rezervou ~45 FPS pro stíny v M4.

Výstup `docs/RENDER_3D.md` (rozhodnutí + důvody, ne kód). Podklad: rozhodnutí výše, ROADMAP (datový rozpočet).

- **Měřítko a proporce:** herní proporce (rozhodnuto 2026-12-16, výška modelu ≈ výška spritu / 32);
  výška oka, zorné pole, dohled (dnes `radius` 24) a mlha. Tabulka cílových rozměrů pro první sadu
  (strom, hora, důl, hrad, hrdina) změřená ze spritů (`npm run lod -- def --png`).
- **Světlo pro M3:** `MeshStandardMaterial` + `HemisphereLight` + jedno směrové slunce, zatím bez stínů
  (stíny jsou M4); podzemí s tlumeným teplým světlem.
- **Terén:** rozlišení meshe (např. 4×4 vrcholů na dlaždici), jak se výška skládá (typ terénu + šum + objekty),
  hybrid hor (rozhodnuto 2026-12-16: blokované dlaždice hor zvednou terén, model skal sedí navrch).
- **Instancing a varianty:** kolik variant na typ, kdy `InstancedMesh` / `BatchedMesh`, cache geometrie.
- **Rozpočet výkonu** na referenčním pohledu: ≥ 30 FPS na integrované grafice; návrh limitů ≤ 300 draw callů,
  ≤ 1,5 M trojúhelníků v dohledu, stavba scény ≤ 2 s (výsledek v `RENDER_3D.md`: 500 draw callů, 2,5 M, 3 s). Úvodní JS ≤ 1 MB gzip, generátory po kategoriích.
- **Seed a determinismus**, struktura modulů, co se testuje v Node.

**Hotovo, když:** `RENDER_3D.md` existuje a přebírá rozhodnutí uživatele z 2026-12-16 (konec tohoto souboru),
uživatel potvrdil rozpočet výkonu (zapsat datum).

## ✅ T26 — Refaktor rendereru na vrstvy

**Stav 2026-12-16:** hotovo. `src/render/panorama.ts` → `src/render/scene/`: `view.ts` (jádro, `show()` staví vrstvy
do nové skupiny a starší nedokončené volání zahodí), `layer.ts` (rozhraní `Layer`, `ViewOptions.look`), `layers2d.ts`
(dnešní zem a billboardy beze změny), `layers3d.ts` (světla, instancované placeholdery podle kategorie, hrdinové jako
válce v barvě hráče). Přepínač „Vzhled“ v UI a `?look=3d`; **výchozí zůstává 2D**, dokud 3D nemá modely (přepne T45),
a 2D je zatím dostupný i bez LOD. Výška oka se přepne podle vzhledu (2D 0,6, 3D 1,1). `?stats`: FPS, draw cally,
trojúhelníky, objekty, placeholdery. Ověřeno v prohlížeči: demo 2D vypadá jako dřív, 3D na `save-1` (Ivor) 287 objektů,
684 placeholderů, 12 draw callů, 9 tis. trojúhelníků, ~0,1 ms na snímek; export 4096 px ze 3D za 1,5 s.

- Rozdělit `panorama.ts`: jádro (kamera, ovládání, resize, export, obloha, mlha) a vrstvy s jednotným rozhraním
  `build(world, viewpoint, ctx) → Object3D` + `dispose()`. Dnešní zem a billboardy se stanou `GroundPlaneLayer`
  a `BillboardLayer` — chování 2D vzhledu se nesmí změnit.
- Světla podle T25, `renderer.toneMapping` zatím `NoToneMapping` (laděné v M4).
- Přepínač vzhledu `3D / klasický 2D` v UI (2D jen s načtenými LOD, jinak skrytý), stav v URL (`?look=2d`).
- FPS a statistiky (`renderer.info`: draw cally, trojúhelníky) přes `?stats` — měřítko pro všechny další tasky.
- `hwv.view` v konzoli dál funguje (CLAUDE.md, ověřování exportu).

**Hotovo, když:** demo svět i referenční save vypadají v 2D vzhledu stejně jako před refaktorem, 3D vzhled
zatím ukáže rovinu se světlem a placeholdery, `?stats` ukazuje FPS, testy a build projdou.

## ✅ T27 — Rozhraní generátoru modelu

**Stav 2026-12-16:** hotovo. `src/render/models/`: `types.ts` (`ModelGenerator`, `ModelParts`, `MaterialKey`,
`TRIANGLE_BUDGET` podle rozpočtu), `rng.ts` (mulberry32, `fork`, `seedOf`), `cache.ts` (`ModelCache`, 8 variant),
`materials.ts` (barevné `MeshStandardMaterial` podle klíče, do T34), ukázkový `rock.boulder` v `rocks.ts`.
Testy `tests/models.test.ts` se společnou kontrolou generátoru (`checkGenerator`: determinismus, stopa, výška,
trojúhelníky) pro další generátory. `docs/ASSETS.md` založený. Lokální prostor modelu: střed stopy na zemi.

```ts
interface ModelGenerator<P> {
  id: string;                       // 'tree.oak'
  category: ModelCategory;          // 'tree' | 'rock' | 'resource' | …  (chunk pro lazy import)
  defaults: P;
  build(params: P, rng: Rng, ctx: ModelContext): ModelParts;   // čistá funkce, bez DOM
  meta(params: P): { footprint: { w: number; h: number }; height: number };
}
interface ModelParts { parts: { geometry: BufferGeometry; material: MaterialKey }[] }
```

- `rng.ts`: malý deterministický PRNG (mulberry32 / splitmix) + `seedOf(x, y, z, cls, sub)`.
- `ModelParts` vrací geometrii a **klíč** materiálu (ne instanci), aby šly části sdílet a instancovat.
- Cache: `(id, params, variant) → ModelParts`; počet variant na typ podle T25.
- Založit `docs/ASSETS.md` (tabulka: generátor, kategorie, třídy objektů, stav schválení, externí assety + licence).
- Testy: stejný seed → stejná geometrie, bounding box ve stopě a výšce z `meta`, počet trojúhelníků pod limitem.

**Hotovo, když:** existuje rozhraní, RNG, cache, jeden ukázkový generátor (např. „kámen“) s testy a `ASSETS.md`.

## ✅ T28 — Katalog objektů → generátory

**Stav 2026-12-16:** hotovo. `src/render/models/catalog.ts`: pravidla po třídách pro celou první sadu (výška podle
`RENDER_3D.md`, `single`/`scatter`, natočení, hustota, měřítko), generátor může být jen plánovaný (→ placeholder);
`AVAILABLE_GENERATORS` = co existuje (zatím `rock.boulder` pro třídy 147, 136, 210). Každý generátor bere
`FootprintParams` (w, h, height) + `params` z katalogu. `registry.ts` načítá generátory po kategoriích přes `import()`
— v buildu vznikl chunk `rocks-*.js` (0,6 kB gzip). Terén pod objektem se zatím generátorům nepředává (žádný ho
nepoužívá). `npm run inspect -- coverage <mapa|složka> [--near x,y,z,r]` (`tools/inspect/coverage.ts`): referenční
stanoviště Ivor 8,4 % (21 z 250 objektů), 207 map 6,3 %. Plochá jezera se do procent nepočítají (jsou v terénu).

- `src/render/models/catalog.ts`: pravidla `třída[/podtyp] (+ terén, + DEF pro varianty) → generátor + parametry
  + měřítko + natočení`. Terén pod objektem rozhoduje o variantě (sněžný smrk, pouštní skála), DEF o tvaru
  (např. šířka hory podle šablony).
- Lazy načítání: kategorie generátorů jako samostatné chunky (`import()`), vrstva objektů načte jen ty,
  které jsou v dohledu. Ověřit ve výstupu buildu, že chunky opravdu vznikly.
- `npm run inspect -- coverage <mapa|složka> [--near x,y,z,r]`: kolik objektů (v dohledu stanoviště) má model,
  seřazeno podle chybějících tříd — měřítko pro cíl 70 %.

**Hotovo, když:** katalog pokrývá všechny třídy z první sady (zatím mohou mířit na placeholder), coverage
nad `local/maps` i nad referenčním stanovištěm (Ivor) vypíše procenta, chunky jsou vidět v buildu.

## ✅ T29 — Rozmístění podle masky obsazení

**Stav 2026-12-16:** hotovo. `src/render/models/placement.ts` (`placeObject`, čistá funkce): `single` = jeden model přes
obdélník obsazených dlaždic, natočený ke vstupu (podlouhlé stopy jen o 0/180°, čtvercové po 90°), `random` nebo k divákovi;
`scatter` = kusy po blokovaných dlaždicích bez vstupů, hustota (1,3 = občas dva stromy na dlaždici), posun uvnitř dlaždice,
náhodné natočení a měřítko. Kusy blíž než 0,6 k divákovi se vynechají, `y` z `heightAt` (zatím 0). Varianta tvaru ze seedu
→ stejné varianty sdílí jeden `InstancedMesh`. 3D vrstva (`objectLayer`) bere katalog + rozmístění pro modely i placeholdery.
Testy `tests/placement.test.ts`. Ověřeno v prohlížeči na `save-1`: lesy rozeseté po stopě, 25 balvanů v 15 dávkách, 20 draw callů.

- `placement.ts` (čistá funkce): z `templateTiles()` a generátoru spočítá umístění — jeden model přes celou stopu
  (důl, hrad), nebo **skupinu** modelů rozesetou po blokovaných dlaždicích (les 3×2 = několik stromů s náhodným
  posunem, skalní masiv = několik balvanů). Vstupní (visitable) dlaždice zůstane volná.
- Natočení: náhodné podle seedu u přírody, u budov vchod směrem k visitable dlaždici (u hradů na jih jako ve hře).
- Výška: `y = heightAt(...)` z T31 (do té doby 0), u skupin podle každého kusu zvlášť.
- Dlaždice stanoviště a okolí oka zůstanou volné (dnes `dist < 0.6` u billboardů).
- Testy na syntetických šablonách (`blockMasks`) a kontrola nad referenční mapou (žádný model mimo stopu).

**Hotovo, když:** v pohledu shora (`?view=top`) i ve 3D sedí modely na blokovaných dlaždicích a nezakrývají vstupy.

## ✅ T30 — Záloha pro objekty bez modelu

**Stav 2026-12-17:** hotovo. Třídy bez pravidla dostanou v katalogu (`catalog.ts`) záznam `placeholder` s výškou podle kategorie
(`PLACEHOLDER_HEIGHT`, z tabulky T25: artefakt 0,5, zdroj 0,45, obydlí 1,6, město 2,5…), stopa zmenšená na 0,85. Ve scéně
(`layers3d.ts`, `PLACEHOLDER`) zaoblený kvádr, kužel (strom, příšera, hrdina) nebo jehlan (hora) v tlumené barvě kategorie, instancovaný
jako dřív. S načteným LOD a zapnutou volbou „Sprity místo zástupných tvarů (3D, s LOD)“ (výchozí zapnuto) má objekt bez modelu místo
tvaru billboard ze spritu postavený na reliéfu (`objectSpriteBillboard` sdílený s 2D vrstvou); bez DEF v LOD zůstane tvar.
`?stats` ukazuje `placeholdery` a `billboardy`, popisek dlaždice v pohledu shora píše „3D: bez modelu (zástupný tvar)“ (`needsFallback`).
Testy `tests/fallback.test.ts` (neznámá třída 9999 bez LOD i s LOD, nic nespadne). Na demo světě je bez modelu jen větrný mlýn (112).

- Neutrální placeholder podle stopy a kategorie (zaoblený kvádr / kužel s barvou kategorie, výška z T25 tabulky),
  aby bylo vidět, co chybí, ale nerušilo.
- S načteným LOD: místo placeholderu billboard ze spritu (kód z `BillboardLayer`), volba v UI.
- V popisu dlaždice (pohled shora) a v `?stats` počet objektů na placeholderu.

**Hotovo, když:** objekt neznámé třídy se ve 3D zobrazí placeholderem nebo billboardem a nic nespadne.

## ✅ T31 — 3D terén: výšková mapa

**Stav 2026-12-16:** hotovo. `src/render/terrain/heightmap.ts` (`buildHeightfield`, čistá funkce, testy `tests/heightmap.test.ts`):
cílová výška každé dlaždice (základ podle terénu, skála +0,8; voda u břehu −0,3 a dál −0,6, takže hladina −0,15 vychází přesně
na hranu dlaždice; mimo mapu −0,8; hory 134 zvednou blokované dlaždice o 0,8, kopce o 0,4, sopka o 1,0), mezi středy dlaždic
smoothstep, k tomu dvouoktávový šum (amplituda podle terénu). Vyrovnané bez šumu: stanoviště a 8 sousedů, cesty, vstupy objektů
a stopy budov/zdrojů. Výška je funkcí světových souřadnic (stejná z každého stanoviště). `heightAt` = bilineárně mezi vrcholy
(4 na dlaždici). 3D vzhled: textura země natažená na reliéf (`groundPlaneLayer(true)`), kamera, objekty a hrdinové na `heightAt`;
2D vzhled beze změny. Ověřeno v prohlížeči: Zakopaný poklad (podstavce hor, zvlnění), Viking (moře níž, svah pobřeží, ostrov),
reliéf přidal ~78 tis. trojúhelníků a 1 draw call, export 4096 px ze 3D 2,7 s. Vody se zatím jen „propadají“ — hladina je T33.

- `src/render/terrain/heightmap.ts`: výška ve vrcholech mřížky (rozlišení z T25) z typu terénu (voda níž, skála,
  podzemí), jemného šumu a objektů: blokované dlaždice hor a kopců zvednou terén (hybrid s T36), u vody pobřeží
  spadne pod hladinu. Okolí stanoviště a cesty vyrovnat, aby hrdina nestál ve svahu.
- `heightAt(x, z)` s bilineární interpolací — používá rozmístění objektů, hrdinové, kamera (oko = terén + výška oka).
- Mesh terénu v okolí stanoviště (dohled + okraj), okraj mapy a mimo mapu: klesající plocha do mlhy.
- Testy: determinismus, voda pod nulou, výška stanoviště, spojitost (žádné skoky mezi dlaždicemi).

**Hotovo, když:** na referenční mapě je vidět reliéf (hory, kopce), voda leží níž a hrdina stojí na zemi.

## ✅ T32 — Materiál terénu a přechody

**Stav 2026-12-16:** hotovo. `src/render/terrain/material.ts`: `MeshStandardMaterial` s `onBeforeCompile` — albedo počítá
shader z mapy dlaždic (`DataTexture`, 1 texel na dlaždici: terén, typ cesty) jako plynulý mix 4 nejbližších dlaždic
s mírně zvlněnou hranicí (přechody nesledují mřížku), každý terén má vlastní procedurální vzor (šum, písečné vlnky,
kamínky na pustině, louže v bažině, žhnoucí praskliny lávy jako emisní složka). Cesty a mokré břehy řek z masky
(canvas 16 px na dlaždici). Světlo a mlha zůstávají z three.js. Volba „Herní textura terénu (3D, s LOD)“ v UI natáhne
na reliéf herní texturu (`groundPlaneLayer(true)`) — v prohlížeči neověřeno (LOD 52 MB nejde do panelu nahrát), kód je
stejný jako ověřený reliéf z T31.

- Barvy / textury podle typu terénu (procedurální, M4 je zpřesní na PBR) a **plynulé přechody**: váhy terénů
  ve vrcholech (splat map) místo ostrých hran dlaždic.
- Volba s načtenými LOD (rozhodnuto 2026-12-16, nízká priorita): klasická herní textura z `paintGround` natažená
  na 3D reliéf. Výchozí je vždy procedurální terén.

**Hotovo, když:** přechody tráva/hlína/písek/sníh vypadají plynule a terény jsou rozeznatelné i bez LOD.

## ✅ T33 — Voda, řeky a cesty

**Stav 2026-12-16:** hotovo. `src/render/terrain/network.ts` (`networkSegments`): průběh cest a řek spojnicemi středů
sousedních dlaždic (diagonála jen tam, kde roh nespojují dvě pravoúhlé spojnice), cesty posunuté o půl dlaždice dolů
jako ve hře. Výšková mapa: koryto řeky vyhloubené na −0,32 (plné dno 0,16, břeh do 0,42 od osy), šum terénu jen nahoru
(souš nikde pod hladinou → žádné louže), dlaždice pod cestou vyrovnaná. `water.ts`: hladina na −0,15 nad mořem, řekami
a sousedními dlaždicemi (síť 2×2 na dlaždici), `ShaderMaterial` s vlnkami ze šumu (animované, `BuiltLayer.update`),
fresnel s barvou oblohy, odlesk slunce, barva a průhlednost podle hloubky, lávová řeka svítí a je neprůhledná.
Testy `tests/terrain-network.test.ts`. Ověřeno v prohlížeči: Viking (moře, mělčiny u břehu, ostrov), Zakopaný poklad
(cesta jako pás, řeka v korytě). Export 4096 px ze 3D 7,5 s (PNG 4,7 MB — víc detailu; limit 8 s, hlídat v T43/T44).

- Voda jako samostatná plocha s vlnkami (normal mapa ze šumu, animovaná) a jednoduchým odrazem oblohy (fresnel);
  hloubka podle vzdálenosti od břehu (barva).
- Řeky: zahloubený pás v terénu podle `river` a sousedů (průběh z dlaždic, ne z frameů spritu) s vodou uvnitř;
  barva podle typu (čistá, ledová, bahnitá, lávová).
- Cesty: vyrovnaný pás s materiálem podle typu (hlína, štěrk, dlažba), napojený na sousední dlaždice
  (pozor: ve hře jsou cesty posunuté o půl dlaždice dolů, viz `ground.ts`).

**Hotovo, když:** na referenční mapě je moře/jezero s vlnkami a řeky i cesty vedou plynule po terénu.

## ✅ T34 — Knihovna procedurálních materiálů

**Stav 2026-12-16:** hotovo. `src/render/models/textures.ts`: 14 tileable textur (kámen, tmavý kámen, pískovec, lávová skála,
kůra, listí, jehličí, odumřelé listí, dřevo, omítka, tašky, kov, zlato, krystal) z periodického value noise, čistě bez DOM
(testovatelné v Node). Všech 14 po 256 px vznikne za ~175 ms (test hlídá < 300 ms). `materials.ts`: textura se generuje líně při
prvním použití a je sdílená; materiál ji mapuje **triplanárně v lokálním prostoru modelu** (`onBeforeCompile`), takže generátory
nepotřebují UV a textura se neposouvá s instancí. Nový klíč `lava-rock` (s lehkým žhnutím). Kov a zlato mají metalness jen ~0,5 —
bez environment mapy (M4) by plně kovové plochy byly skoro černé.

- `src/render/models/materials/`: kůra, listí (jehličí, listí, odumřelé), kámen (žula, pískovec, láva), dřevo,
  omítka, střešní tašky, kov, zlato/krystaly pro zdroje. Textury generované canvasem při startu (šum, tileable)
  nebo v shaderu, sdílené podle `MaterialKey` (T27).
- Velikost textur malá (256–512 px), generované líně při první potřebě, kešované.

**Hotovo, když:** všechny materiály jsou v galerii vidět na kouli/kvádru a jejich generování trvá < 300 ms celkem.

## ✅ T35 — Galerie modelů

**Stav 2026-12-16:** hotovo. `gallery.html` + `src/gallery/` (redirect `/gallery` v `netlify.toml`, odkaz z hlavní stránky).
Režimy: **Mřížka** (všechny generátory × 8 variant), **Detail** (seed ◀ ▶ / náhodný, detail high/low, parametry z `defaults`,
terén pod modelem s mřížkou dlaždic, statistiky: trojúhelníky, části a materiály, čas stavby, rozměr vs. stopa a max. výška),
**Materiály** (koule + kvádr pro každý klíč). Srovnání se spritem: výběr `.lod` souborů, DEF (nabídka referenčních šablon
podle generátoru nebo libovolný název) a snímek; sprite stojí vedle modelu v měřítku 32 px = 1 dlaždice. Stav schválení
se čte z tabulky v `ASSETS.md` (`src/gallery/status.ts`). Odkaz sdílí stav: `?g=rock.boulder&seed=3`; na dev serveru
`&lod=/local/gogdata/H3SPRITE_HD.LOD` načte LOD přímo z `local/`. Ověřeno: balvan i se spritem AvLRG01 z `H3SPRITE_HD.LOD`.

- Třetí vstup Vite `gallery.html` (+ redirect `/gallery` v `netlify.toml`): mřížka všech generátorů,
  orbit kamera, přepínání seedu a parametrů, terén pod modelem (tráva/sníh/písek).
- Srovnání se spritem ze hry: výběr LOD (jako v hlavním UI), vedle modelu sprite odpovídající DEF ve stejném měřítku.
- Statistiky u modelu: trojúhelníky, části, čas stavby; stav schválení z `ASSETS.md` (schvaluje člověk, zapisuje se tam).

**Hotovo, když:** galerie ukáže ukázkový generátor z T27 i se spritem z `H3SPRITE_HD.LOD` a jde přepínat seed.

## ✅ T36 — Hory, skály, kopce

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16, ✅ v `ASSETS.md`). `rocks.ts`: `rock.mountain` (štít jako
výšková mapa: 1–2 vrcholy, domain warp, ostré hřebeny, římsy; rezavá skála `stone-rust` + mech na plošších stěnách, na sněhu sníh,
v poušti pískovec, láva, podzemí), kusy 1,7 dlaždice na každé blokované dlaždici se překrývají do hřebene podle masky šablony
(`PlacementRule.size`), terén pod nimi zvedá T31 o 0,8. `rock.outcrop` (shluk 2–5 balvanů) pro 147, 136, 210; kopce 206–209, 123 =
reliéf T31 + pár nízkých balvanů (`scatter`, hustota 0,5). Kus stojí na nejnižším bodě pod svou stopou (`groundUnder`), na svahu
tedy nevisí ve vzduchu. Na Zakopaném pokladu: hřebeny hor u Ivora sledují stopu, viz ověření T37.

- Generátory skalního masivu (podle stopy šablony, hřebeny a štíty), balvanů a kopců; varianta podle terénu
  (sníh, poušť, láva, podzemí). Spolupráce s T31: masiv stojí na zvednutém terénu.
- Třídy 134, 147, 136, 210, 206–209 (~23 % objektů).

**Hotovo, když:** modely jsou schválené v galerii a horský hřbet na referenční mapě odpovídá tvarem stopě ve hře.

## ✅ T37 — Stromy

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16). `trees.ts`: `tree.broadleaf` (kmen s ohybem, větve,
5–7 hrudovitých chomáčů koruny skládaných od spodu nahoru, normály napůl radiální a napůl plošné, 40 % podzimních korun jako
AVLAUTR*; na sněhu zasněžená), `tree.conifer` (3–5 pater kuželů s nepravidelným okrajem, na sněhu `needles-snow` jako AVLSNTR*),
`tree.swamp` (211, nízká široká koruna). Koruny jsou širší než rozestup kusů (`size` 0,9–1,1), les se zavře. Podzemní „houbové
stromy“ zatím ne — na referenčních mapách nejsou, rozhodne se v T38/T42. Model dostává terén pod kusem (`ModelContext.terrain`).
Výkon na referenčních pohledech (3D, R = 24): Ivor/Zakopaný poklad 169 draw callů, 299 k trojúhelníků, 637 modelů a 175 placeholderů
(dřív 25 a 787), CPU ~2 ms na snímek; Ivor/Viking 279 draw callů, 284 k trojúhelníků. Pokrytí modely: Ivor 58,6 %, 207 map 49,4 %
(dřív 8,4 % a 6,3 %). Skutečné FPS se ve skrytém panelu prohlížeče změřit nedá (rAF je přiškrcené) — ověří T43.

- Listnatý strom (dub, obecný listnáč), jehličnan; varianty podle terénu (sníh, bažina, podzemí = houbový „strom“?
  — rozhodnout podle spritů), skupiny stromů podle stopy (T29). Instancing nutný.
- Třídy 135, 155, 199, 137 (~25 % objektů).

**Hotovo, když:** modely jsou schválené v galerii a les na referenční mapě drží rozpočet výkonu z T25.

## ✅ T38 — Drobná vegetace

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16, ✅ v `ASSETS.md`). `vegetation.ts`: keř (chomáče listí,
na sněhu zasněžený), odumřelý strom (rekurzivní holé větvení), pařez (šikmý řez, kořeny), květiny (jeden materiál `petals` s pestrými
květy), houby (tečkované klobouky), mandragora (růžice listů), hrbolek hlíny (polokoule s eliptickým okrajem), ležící kmen (třída 130).
Rozpočet `vegetation` 600 / 120 trojúhelníků drží test kontraktu. Třída 211 (bažinný porost) je `tree.swamp` z T37.

- Keře, odumřelá vegetace, pařezy, květiny, houby, mandragora, hrbolky — malé modely, hodně kusů, levné
  (nízký počet trojúhelníků, instancing).
- Třídy 150, 211, 119, 153, 120, 129, 131, 133 (~16 % objektů).

**Hotovo, když:** modely jsou schválené v galerii.

## ✅ T39 — Zdroje a truhly

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16). `resources.ts`: `resource.pile` s parametrem `kind` — dřevo
(pyramida polen), rtuť (kovová nádoba), ruda (tmavé hroudy s kovovým leskem), síra (žlutá hromada), krystal (červené krystaly na kameni),
drahokamy (hromádka ve 4 barvách), zlato; každý typ má jinou siluetu i sadu materiálů (test). Třída 79 bere typ z podtřídy
(`CatalogEntry.subclassParam`), náhodný zdroj 76 vybere typ ze seedu objektu (`kind` −1; skutečný typ ze savu zatím nečteme).
Truhla (klenuté víko, zlaté kování), trosky 29 plavou na hladině (`PlacementRule.float`), táborák (kameny, polena, svítící plamen).
Pokrytí modely po T36–T39: **Ivor 82,4 %, Viking 76,7 %, 207 map 77,1 %** — cíl M3 (≥ 70 % v dohledu) splněn. Ivor: 220 draw callů,
302 k trojúhelníků, 760 modelů, 52 placeholderů. Trosky na hladině ověřené testem, v prohlížeči zatím ne.

- Dřevo, ruda, rtuť, síra, krystaly, drahokamy, zlato, náhodný zdroj (určený typ ze savu, u mapy obecný),
  truhla, trosky ve vodě (29), táborák (12).
- Třídy 76, 79, 101, 29, 12 (~11 % objektů).

**Hotovo, když:** modely jsou schválené v galerii a každý zdroj je rozeznatelný na pár dlaždic.

## ✅ T40 — Doly a města (obecné)

- Důl podle podtypu (pila, rudný důl, zlatý důl…) a obecné město přes celou stopu (hradby, brána na visitable
  dlaždici, věže); frakce a postavené budovy až M4 („pohled na hrad zvenku“). Vlajka v barvě vlastníka
  (`MapObject.owner`) jako jednoduchý prapor — data už máme z T19.
- Třídy 53, 98, 77.

**Hotovo, když:** referenční město (Ivorovo, kotva [8, 68]) stojí na správné stopě s bránou u vstupu, modely schválené.

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16). `buildings.ts`: `building.mine` (podtřída → `kind`: pila s dvorem
s poleny a kotoučem, alchymistova laboratoř s komínem a nádobou rtuti, rudný / sirný / krystalový / zlatý důl jako kopec s trámovým
portálem do skály, vozíkem nebo hromadou, jezírko s drahokamy a chatrčí), `building.dwelling` (domky s náhodnými zdmi a střechami,
stříška nad vstupem; třídy 17, 20, 216–218), `building.town` (hradby s cimbuřím, nárožní a brankové věže, oblouk brány, donjon, domy
na nádvoří; třídy 98, 77). Budovy jsou natočené na jih, vstup je vždy v předním řádku. Placement počítá ze vstupních dlaždic šablony
parametr `gate` (lokální x vstupu, `CatalogEntry.gateParam`) a budovy se vstupem nevyhazuje, ani když na vstupu stojí hrdina.
Test `PASSAGE` hlídá, že z oka hrdiny na vstupu (výška 1,1) je výhled ven volný a v průchodu (šířka 0,72, výška 1,45) nic není.
Vlajka (materiál `flag`) dostává barvu vlastníka (`PLAYER_COLORS`, neutrální bílá). Ivorovo město (AVCramx0, vstup [6, 68])
ověřené v prohlížeči: stojí na stopě 5×3, brána na ose vstupu, červená vlajka. Pokrytí: Viking 78,9 %, 207 map 80,0 %.

## T41 — Bytosti (zkušební)

- Hrdina na koni (34) a obecná příšera (54, 71–75, 162–164): 2–3 procedurální modely (stylizovaná postava,
  kůň z primitiv). Vyhodnotit v galerii s uživatelem.
- Výstup = rozhodnutí do ROADMAP (otevřená otázka „bytosti“): stylizované procedurální postavy, nebo externí
  AI text→3D jako GLB (pak zapsat postup a licence do `ASSETS.md`).

**Hotovo, když:** zkušební modely jsou v galerii a rozhodnutí je zapsané; vybraná varianta je ve scéně aspoň pro hrdinu.

**Stav 2026-12-16:** zkušební modely hotové, **čeká na hodnocení v galerii a rozhodnutí uživatele**. `creatures.ts`:
`creature.hero` (kůň z elipsoidů a trubek, jezdec v brnění s kopím, štítem a přilbou u tříd síly, v plášti s kloboukem a holí
u tříd magie — sudá / lichá třída; plášť, čabraka a korouhev v barvě vlastníka přes materiál `flag`) nahrazuje ve 3D scéně
válce u ostatních hrdinů (natočené bokem k divákovi). `creature.monster`: tvar podle id bytosti (`creatureLook`): postava
(zbraň, štít, přilba nebo rohy podle frakce), postava s křídly (andělé, chrliči, harpyje), čtyřnožec (křídla blanitá / opeřená,
roh jednorožce, 5 hlav hydry), jezdec (kavalír, černý rytíř, vlčí jezdec, kentaur), plovoucí elementál / pozorovatel;
materiál podle frakce (`skin`, `hide*`, `scales`, `bone`, `cloth`, `membrane`, `feathers`). Náhodné příšery (71–75,
162–164) vyberou bytost ze seedu. Pokrytí: Viking 81,6 %, 207 map 83,6 %.

**Rozhodnutí 2026-12-16:** zkusit **AI text→3D jako GLB** (ROADMAP), procedurální bytosti zůstávají jako záloha.
Pipeline hotová: `glb.ts` (manifest, GLTFLoader + meshopt, normalizace výšky / stopy / natočení, materiál `owner` v barvě
vlastníka), napojení ve scéně (hrdinové, příšery 54) a v galerii (GLB vedle procedurálního modelu), postup v `ASSETS.md`
„Bytosti z GLB“. Ověřeno syntetickým testovacím GLTF v `local/models/`. **Zbývá:** uživatel vygeneruje první GLB
(aspoň hrdinu), zhodnotí v galerii a ve scéně; pak T41 uzavřít.

**Uzavřeno 2026-12-16:** rytíř (`hero.might`) a mág (`hero.magic`) z Meshy 6 Lite (free, CC BY 4.0), zpracované na ~5 k △
a ~0,3 MB, nasazené v `public/models/`. Barva vlastníka přes `ownerHue` (přebarvení modrých ploch zapečené textury).
Ověřeno v galerii i v demo světě. Příšery zatím procedurální, GLB podle potřeby (`creature.<id>`).

## ✅ T42 — Krajinné zvláštnosti

- Kráter, lávový proud, sopka, útesy a řasy ve vodě, kaktusy, duny. Některé jsou spíš úprava terénu
  (kráter, duny → výšková mapa) než model — rozhodnout podle T31.
- Třídy 118, 127, 158, 161, 125, 116, 148 (~8 % objektů, hlavně pouštní, lávové a vodní mapy).

**Hotovo, když:** modely jsou schválené v galerii.

**Stav 2026-12-16:** hotovo, modely **schválené uživatelem v galerii** (2026-12-16). `features.ts`: kráter (tmavá prohlubeň s okrajem z balvanů,
nepravidelný obrys, kámen podle terénu), lávový proud (kůra lávového kamene se svítícími puklinami, rozervaný obrys), sopka
(nízký rozeklaný kužel, láva v kráteru a stružky po svahu), útes (2–4 skaliska z moře, `float` −0,25), řasy (zvlněné pruhy na
hladině, `float` +0,03), kaktus (agáve s občasným stvolem, někdy sloupovitý kaktus), duna (1–2 srpkovité hřebeny s čeřinami).
Rozhodnutí podle T31: kráter, láva i duny jsou **nízké výškové mapy přes stopu**, ne úprava terénu (výšková mapa terénu je po
dlaždicích, tyhle prvky jsou menší než její reliéf). Nové materiály `lava` (svítí), `kelp`, `cactus`, `sand`. Ověřeno ve scéně
(save 2: útesy a řasy u Ivora). Pokrytí: Viking 92,6 %, 207 map 91,8 %.

## ✅ T43 — Výkon a rozpočet

**Stav 2026-12-17:** hotovo. Notebook (GTX 1660 Ti, 1520×868): **119,7 FPS ⌀, GPU 2,4 ms/snímek**, draw cally ≤ 48; jeden zásek
1,6 s při první otočce → scéna se po stavbě „zahřeje“ vykreslením do 4 směrů. Původně 2026-12-16: nástroje a optimalizace. `BatchedMesh` po materiálech:
draw cally na referenčních pohledech 551 → 48 a 385 → 49, trojúhelníky v záběru ↓ díky ořezu po instancích. Měření
skutečného FPS při otočce 360° (`?bench`, tlačítko „Změřit výkon“, `hwv.view.benchmark()`) včetně GPU času; `?open=` načte
save z URL. Build hlídá rozpočet JS (úvodní 189 kB gzip). Pixel ratio ≤ 1,5, shadery se kompilují při stavbě. Postup
a tabulka pro výsledek v `RENDER_3D.md`, „Měření (T43)“.

- Instancing / batching podle T25, frustum culling, sdílení materiálů; měření na referenčním pohledu přes `?stats`.
- Kontrola velikosti při buildu (`tools/check-budget.ts` nebo Vite plugin): úvodní JS ≤ 1 MB gzip, varování
  při překročení, výpis chunků generátorů.
- Měření na „běžném notebooku“ (integrovaná grafika) dělá člověk; výsledek zapsat do `RENDER_3D.md`.

**Hotovo, když:** referenční pohled drží ≥ 30 FPS na notebooku a build hlídá rozpočet JS.

## ✅ T44 — Export a 2D vzhled

**Stav 2026-12-17:** hotovo. Export (`src/render/scene/equirect.ts`) kreslí šest stěn krychle postupně do jednoho
2D render targetu s **MSAA 4×** (cube target v three.js vyhlazovat neumí), každou stěnu s okrajem 1 px, aby lineární
filtrování nesahalo přes hranu, a skládá je do obrázku 2:1. Šev na hranách stěn dělala **mlha**: three.js ji počítá
z hloubky podél osy pohledu, takže na hraně dvou stěn měla jinou hustotu. Mlha je teď radiální (vzdálenost od oka
po fragmentech, záplata `ShaderChunk` v `useRadialFog()`), platí i pro živý pohled (při otáčení se už nemění).
Celý export proběhne v jednom kroku, takže animovaná voda je ve snímku zastavená. Demo svět (headless Chromium,
softwarové WebGL): 3D 4096 px za 2,9 s (PNG 4,8 MB), 2D 1,6 s, z konzole i tlačítkem v UI. Přepínač vzhledu funguje
oběma směry včetně URL; volba „Herní textura terénu“ je vidět jen ve 3D s načtenými LOD.

- `exportEquirect(4096)` ve 3D scéně: světla, voda a instanced objekty v cube kameře, žádné švy na hranách krychle,
  animovaná voda zastavená ve snímku.
- Přepínač „klasický 2D vzhled“ s LOD: ověřit, že po refaktoru (T26) funguje včetně exportu.

**Hotovo, když:** export 4096 px ze 3D i 2D vzhledu projde z UI i z konzole (`await hwv.view.exportEquirect(4096)`).

## ✅ T45 — Uzavření M3

**Stav 2026-12-17:** hotovo, M3 uzavřený. Ověření „Hotovo, když“ (data z notebooku `C:\Prace`, `H3SPRITE_HD.LOD`):

| Podmínka | Výsledek | Splněno |
|---|---|---|
| ≥ 70 % objektů v dohledu má 3D model | `inspect coverage --near …,24`: Ivor v Zakopaném pokladu (save-1, [2,67,0]) **93,0 %** (227 z 244), Ivor ve Vikingovi (save-2, [57,102,0]) **91,7 %** (352 z 384); celé referenční mapy a savy 90,6–93,0 % | ✅ |
| modely první sady schválené v galerii | všechny generátory v `ASSETS.md` ✅ 2026-12-16; `creature.monster` schválená uživatelem 2026-12-17 jako procedurální záloha do GLB (T41) | ✅ |
| terén má reliéf a vodu | T31–T33; vidět na 360° snímcích obou stanovišť (hory, pobřeží, řeky) | ✅ |
| ≥ 30 FPS na běžném notebooku | T43: 119,7 FPS ⌀, GTX 1660 Ti, Viking | ✅ |
| export 4096 px | ze 3D s LOD a referenčním savem (headless Chromium, SwiftShader): Ivor save-1 3,0 s (6,9 MB PNG), Viking 2,7 s (5,1 MB); 2D a demo v T44 | ✅ |
| úvodní JS ≤ 1 MB gzip | build: main 191 kB, galerie 179 kB | ✅ |

**Výchozí vzhled je teď 3D** (T26 to nechal na T45): bez parametru i v přepínači, klasický 2D přes `?look=2d`
nebo přepínač „Vzhled“ (`?look=3d` dál funguje). Snímky referenčních pohledů v `local/out/t45-*.png` (mimo git).

- Ověřit „Hotovo, když“ z ROADMAP: `inspect coverage` na referenčním stanovišti ≥ 70 %, modely první sady schválené
  (`ASSETS.md`), terén má reliéf a vodu, ≥ 30 FPS (T43), export 4096 px (T44), úvodní JS ≤ 1 MB gzip.
- Odškrtat M3 v `ROADMAP.md`, `PROGRESS.md` přepnout na M4, snímky referenčních pohledů do `local/out/` (ne do gitu).

## Rozhodnutí uživatele (2026-12-16)

- **Měřítko = herní proporce.** Model se vejde do stopy šablony, výška ≈ výška spritu v px / 32 (v dlaždicích).
  Realistické metry se nepoužijí; realistický dojem dodají materiály a světlo (M4).
- **Hory = hybrid.** Blokované dlaždice hor a kopců zvednou terén (T31), skalní model se štíty stojí navrch (T36).
- **Herní textura terénu na 3D reliéfu jen jako volba s načtenými LOD** (T32, nízká priorita). Výchozí terén
  je vždy procedurální; bez LOD se volba nezobrazí.
- **Galerie veřejně na Netlify** jako `/gallery` (T35) — schvaluje se z obou PC i z mobilu; neobsahuje herní data,
  srovnání se spritem jen s LOD, který si uživatel načte sám.

## Otevřené otázky

- **Bytosti:** rozhodne T41 po zkušebních modelech.
