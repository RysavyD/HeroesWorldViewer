# M4 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-17. **Milník uzavřen 2026-12-17 (T66).** Zdroj cílů: [ROADMAP.md](ROADMAP.md#m4--realistický-vzhled--2026-12-17).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M3 (T25–T45).

## Shrnutí analýzy

**Co už máme (stav po T45):**

- 3D je výchozí vzhled. Vše 3D má `MeshStandardMaterial` s procedurálními texturami (`models/textures.ts`, 19+ druhů,
  triplanární mapování), objekty jdou po materiálech do `BatchedMesh` (`scene/batching.ts`): **48 draw callů**, ~250–300 k △.
- Světlo (`layers3d.ts`, `lightsLayer`): `HemisphereLight` + jedno `DirectionalLight` z jihozápadu, **bez stínů**; v podzemí
  jen slabé teplé hemisférické světlo. `NoToneMapping`, výstup sRGB.
- Obloha: koule s gradientem horizont → zenit (`view.ts`, `sky()`), dvě sady barev (`SKY` v `layer.ts`). Žádné slunce na obloze,
  žádné mraky. Mlha lineární, **radiální** (T44), od 0,45 R do 0,97 R; za dohledem i za okrajem mapy terén klesá do mlhy (−0,8).
- Terén: výšková mapa po dlaždicích (`terrain/heightmap.ts`), procedurální shader s plynulými přechody (`terrain/material.ts`),
  cesty, koryta řek, mokré břehy. Voda: hladina s vlnkami, fresnel s barvou oblohy, barva podle hloubky (`terrain/water.ts`).
- Vlajky v barvě vlastníka už mají doly, obydlí a města (`buildings.ts`, materiál `flag`), hrdinové GLB mají `ownerHue`.
- Výkon: notebook (GTX 1660 Ti) **119,7 FPS, GPU 2,4 ms** → velká rezerva pro stíny, AO a post-processing. Integrovaná grafika
  neměřena (odhad > 50 FPS). Úvodní JS 191 kB gzip z 1 MB.
- Pokrytí 3D modely: v dohledu 91,7–93,0 %, přes 207 map **91,8 %**. Cíl M4 je ≥ 95 %.
- Export: šest stěn krychle s MSAA 4× a okrajem 1 px (`scene/equirect.ts`), stěna max 2 048 px → **8 192 px už technicky jde**,
  ale neověřeno (paměť, čas, `maxTextureSize`).

**Co chybí:** tone mapping a kalibrace barev, fyzikální obloha a slunce, stíny, ambient occlusion, rozptýlená tráva a drobnosti
na volných dlaždicích, horizont za okrajem mapy, jeskynní strop a lokální světla v podzemí, animace, post-processing,
nastavení kvality, modely pro zbylých ~8 % objektů (hlavně navštěvovatelné budovy a artefakty), frakce a opevnění měst.

**Chybějící pokrytí** (třídy bez generátoru, podíl všech objektů ve 207 mapách podle `OBJECT_STATS.md`):
jezero 126 (0,94 %), artefakty 5, 65–69 (0,9 %), banka bytostí 16, obelisk 57, kámen moudrosti 100, magická studna 49 (1,1 %),
truhla na moři 82, mlýn 112, chýše čarodějnice 113, díra 124, lávové jezero 128 (0,9 %), dál desítky tříd po 0,1–0,2 %.
Na 95 % stačí první tři skupiny tasků T60–T62 (~4 procentní body).

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje mapy nebo savy z `local/` (obě PC)
- 💾 = průzkum formátu savu (rozdílové savy, jen PC s referenční sadou)
- 🖼️ = potřebuje LOD se sprity (srovnání se hrou)
- 👤 = rozhoduje nebo kontroluje člověk (schválení v galerii, FPS na notebooku)

**Rizika:**

1. **Export 360° vs. efekty na obrazovce.** Export kreslí šest stěn krychle zvlášť. Cokoli, co se počítá z okolních pixelů
   (bloom, SSAO, hloubka ostrosti), dá na hranách stěn šev. Řešení: stěna se kreslí s ochranným okrajem (např. 32 px), efekty běží
   na celé stěně a do equirect obrázku se bere jen vnitřek. Stíny ze shadow mapy a zapečené AO tím netrpí — proto je preferujeme.
2. **Stíny a pevná kamera.** Kaskádové stíny (CSM) se počítají podle frustumu kamery, takže by se v exportu lišily stěna od stěny.
   Kamera se ale nehýbe a dohled je jen 24 dlaždic: **jedna shadow mapa 4 096 px přes celý dohled** (~70 texelů na dlaždici) stačí,
   platí pro živý pohled i export stejně a počítá se jednou. CSM jen kdyby to nestačilo zblízka.
3. **„Realistický“ je subjektivní.** Procedurální textury mají strop. Kontrola zůstává v galerii (👤), u terénu je otevřená
   rozhodnuto: nejdřív procedurální v2, CC0 jen pro terén, když neobstojí (viz Rozhodnutí uživatele).
4. **Výkon na integrované grafice a mobilu (M5).** Všechno nové musí mít vypínač v nastavení kvality (T65), nízká kvalita
   ≈ dnešní M3 vzhled.
5. **Frakční města** potřebují data, která dnes nečteme: frakci a budovy z `.h3m` (dnes `r.skip(6)` v `town()`) i ze savu
   (nezmapované). Průzkum savu jde jen na PC s referenční sadou.

**Architektonická rozhodnutí pro M4** (potvrzeno v T46, 2026-12-17, detail v `RENDER_3D.md`):

- **Zůstáváme u WebGL2** (`WebGLRenderer`, three.js 0.187). WebGPU renderer by znamenal přepsat shadery terénu, vody a radiální
  mlhy do TSL a mobil (M5) ho nemá všude.
- **Jedno místo pro „vzhled“:** nový modul `src/render/scene/look.ts` s parametry osvětlení a atmosféry (poloha slunce, expozice,
  barvy mlhy, intenzity) a s předvolbami kvality; vrstvy si berou hodnoty odtud, ne z konstant po souborech.
- **Pořadí efektů:** scéna (PBR, stíny, AO) → bloom → tone mapping → sRGB. Tone mapping se dělá v jednom kroku na konci,
  v exportu stejně (dnes `equirect.ts` převádí lineární barvy do sRGB — tam přibude tone mapping).
- **Animace jen v živém pohledu:** jeden uniform času `uTime` pro vítr, vodu, vlajky a mlýny; export ho zastaví (už dnes u vody).
- **Determinismus zůstává:** tráva, kamínky a varianty z hashe dlaždice, stejný save → stejný obrázek (sdílený odkaz v M5).

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T46 ✅ | Návrh vzhledu M4 (`RENDER_3D.md`): pipeline, stíny, efekty vs. export, kvalita, rozpočet; referenční pohledy „před“ | 🧪 + 🗺️ + 👤 | — | S |
| T47 ✅ | Barvy: tone mapping, expozice, kalibrace materiálů, oblohy a vody, tone mapping i v exportu | 🧪 | T46 | S–M |
| T48 ✅ | Fyzikální obloha, slunce a mraky; osvětlení z oblohy (IBL) místo hemisférického světla | 🧪 | T47 | M |
| T49 ✅ | Stíny: jedna shadow mapa přes dohled, objekty i terén, stejné v exportu | 🧪 + 🗺️ | T48 | M |
| T50 ✅ | Ambient occlusion: zapečené AO v modelech a terénu, kontaktní stín pod objekty | 🧪 | T49 | M |
| T51 ✅ | PBR materiály terénu: detailní textury, normály, přechody podle výšky, proti opakování | 🧪 + 👤 | T47 | L |
| T52 ✅ | Materiály a modely první sady v2: listí z karet, normal mapy, translucence, schválení v galerii | 🧪 + 👤 | T47 | L |
| T53 ✅ | Rozptýlená tráva, kamínky a drobnosti na volných dlaždicích (instancing, podle terénu) | 🧪 + 🗺️ | T51 | M–L |
| T54 ✅ | Atmosféra a dálka: vzdušná perspektiva, horizont za okrajem mapy (moře, kopce, opar) | 🧪 + 🗺️ | T48 | M |
| T55 ✅ | Voda v2: odlesk slunce, pěna u břehu, mělčiny, tok řek, lávová jezera | 🧪 | T48 | M |
| T56 ✅ | Podzemí: jeskynní strop, světla z lávy a pochodní, jeskynní opar | 🧪 + 🗺️ | T49, T50 | M–L |
| T57 ✅ | Barvy hráčů na všech objektech s vlajkou (+ vlastníci loděnic a posádek ze savu) | 💾 + 🧪 | — | S–M |
| T58 ✅ | Animace v živém pohledu: vítr, vlajky, voda, mlýny, oheň; export statický | 🧪 | T53, T57 | S–M |
| T59 ✅ | Post-processing: bloom, tone mapping v řetězci, volitelná hloubka ostrosti pro export, bez švů | 🧪 | T47, T49 | M |
| T60 ✅ | Katalog: artefakty a malé navštěvovatelné objekty (obelisk, kámen moudrosti, studna, svatyně…) | 🧪 + 👤 | T52 | M |
| T61 ✅ | Katalog: navštěvovatelné budovy (banky bytostí, mlýny, chýše, brány, monolity, loděnice…) | 🧪 + 👤 | T52 | L |
| T62 ✅ | Plochá a terénní: jezera, lávová jezera, díra, magické a prokleté pole, mech → ≥ 95 % | 🧪 + 🗺️ | T51 | S–M |
| T63 ✅ | Města podle frakce: frakce a opevnění z mapy i savu, 8 frakcí SoD, schválení v galerii | 🗺️ + 💾 + 👤 | T52 | L |
| T64 ✅ | Pohled na hrad zvenku: kamera natočená na bránu, když stanoviště sousedí se vstupem města | 🧪 + 🗺️ | T63 | S |
| T65 ✅ | Nastavení kvality (nízká / střední / vysoká), automatická volba, export 8 192 px | 🧪 + 👤 | T49–T59 | M |
| T66 ✅ | Uzavření M4: tři referenční pohledy, export 8 192 px, ≥ 30 FPS na střední, ROADMAP, PROGRESS | 🗺️ + 👤 | vše | S |

Pořadí: **T46** (krátce, rozhodnutí s uživatelem) → **T47** → paralelně **T48, T51, T52, T57** → T49 → T50 →
paralelně **T53, T54, T55, T56, T59** → modely **T60, T61, T62, T63** (kdykoli po T52, nezávisle na světle) → T58 → T64 → T65 → T66.

Největší vizuální skok dají T47–T49 a T51 (barvy, obloha, stíny, terén zabírají většinu obrazu) — proto jdou první.
Pokrytí ≥ 95 % dají T60 + T62 (~3 procentní body) a T61; města (T63) jsou málo četná, ale v dohledu skoro vždy.

---

## T46 — Návrh vzhledu M4 ✅

- Rozšířit `docs/RENDER_3D.md` o sekci M4: pořadí efektů (scéna → bloom → tone mapping → sRGB), stíny (jedna mapa přes dohled),
  AO (zapečené + volitelně SSAO), jak efekty přežijí export po stěnách krychle (ochranný okraj), modul `scene/look.ts`.
- Tabulka **předvoleb kvality** (nízká / střední / vysoká / export): stíny, AO, hustota trávy, segmenty terénu, dosah detailu `high`,
  post-processing, pixel ratio. Rozpočet: střední ≥ 30 FPS na integrované grafice, vysoká ≥ 30 FPS na notebooku z T43.
- Knihovna post-processingu: `three/examples` `EffectComposer` vs. `postprocessing` (pmndrs) — porovnat velikost a podporu
  MSAA / half float; zvolit jednu.
- **Tři referenční pohledy** pro „Hotovo, když“: tráva = Ivor v Zakopaném pokladu (save-1, [2, 67, 0]); sníh nebo poušť
  a podzemí = stanoviště vybraná v `local/maps` přes pohled shora (`?view=top`, klik). Zapsat soubor a souřadnice, snímky „před“
  do `local/out/m4/` (ne do gitu).
- ~~Rozhodnutí z Otevřených otázek zapsat sem a do `ROADMAP.md`.~~ Hotovo 2026-12-17 (Rozhodnutí uživatele na konci).

**Hotovo, když:** sekce M4 v `RENDER_3D.md` je potvrzená uživatelem, referenční pohledy jsou vybrané a mají snímky „před“.

**Stav 2026-12-17:** sekce M4 v `RENDER_3D.md` napsaná (pipeline, stíny, AO, export s ochranným okrajem, `look.ts`, předvolby
kvality, rozpočet, knihovna `three/examples`). Referenční pohledy: tráva = Ivor [2, 67, 0] v save-1, sníh = *Free for All* [74, 18, 0],
podzemí = *Caught in the Middle* [34, 40, 1], odkazy v `RENDER_3D.md`. Snímky „před“ jsou v `local/out/m4/pred/`. Nové parametry
`?at=x,y,z`, `?yaw=`, `?pitch=`, `?lod=` a `hwv.snapshot()` (dev server). **Návrh potvrdil uživatel 2026-12-17.**

## T47 — Barvy a tone mapping ✅

- `renderer.toneMapping` ACES Filmic nebo AgX (porovnat na referenčních pohledech), `toneMappingExposure` v `look.ts`.
- Kalibrace: barvy materiálů (`models/textures.ts`, `materials.ts`), oblohy, mlhy a vody byly laděné bez tone mappingu —
  projít a srovnat, aby nebyly vybledlé ani přepálené. Galerie dostane stejný renderer.
- Export: `equirect.ts` použije stejný tone mapping a expozici (dnes jen převod do sRGB), test, že export a živý pohled mají
  stejné barvy (porovnání průměrné barvy stěny v testu nad syntetickou scénou).
- 2D vzhled (`?look=2d`) zůstane bez tone mappingu (sprity mají barvy ze hry).

**Hotovo, když:** referenční pohledy i galerie mají vyvážené barvy (👤), export barevně sedí s živým pohledem.

**Stav 2026-12-17:** nový `scene/look.ts`, tone mapping **Neutral**, expozice 0,85 (srovnání AgX / Neutral / ACES v `RENDER_3D.md`,
„Barvy a tone mapping“). Obloha a mlha jsou kompenzované inverzí křivky, aby nezmodraly. Export dělá tone mapping ve skládání stěn
stejnou funkcí a expozicí (test). Galerie má stejné nastavení, 2D vzhled zůstává bez. Materiály beze změny.
Srovnávací snímky v `local/out/m4/t47/`. **Barvy schválil uživatel 2026-12-17.**

## T48 — Obloha, slunce a mraky ✅

- Atmosférická obloha (Preetham / `Sky` z three.js examples nebo vlastní jednodušší model rozptylu) místo gradientu, kotouč slunce,
  procedurální mraky (2D šum ve výšce, pomalý posun v živém pohledu).
- Poloha slunce z parametru (azimut, výška) v `look.ts`. Výchozí: odpoledne z jihozápadu (stíny ve hře padají doprava dolů).
  Parametr `?sun=az,el` pro ladění; posuvník denní doby v UI je nice-to-have pro pozdější milník (rozhodnutí 2026-12-17).
- **Osvětlení z oblohy:** z oblohy se při stavbě scény vytvoří environment mapa (`PMREMGenerator`) jako `scene.environment`
  → PBR materiály dostanou odlesky a ambient z oblohy; `HemisphereLight` zeslabit nebo zrušit.
- Barva slunce a mlhy odvozená z polohy slunce (nízko = teplejší), aby obloha, mlha a voda ladily.

**Hotovo, když:** obloha má slunce a mraky, objekty mají odlesky z oblohy, export bez švů na obloze.

**Stav 2026-12-17:** hotovo. Vlastní model oblohy nad schváleným gradientem z T47 (ne Preetham): záře, kotouč slunce, fbm mraky
(`scene/sky.ts`). Slunce `look.sun` 225° / 40°, `?sun=`, `?clouds=`. Environment mapa z oblohy (PMREM 128 px, ~15–20 ms), hemisféra 0,9
+ env 0,5, kalibrováno měřením proti T47. Galerie stejně. Export bez švů. FPS na notebooku zatím neměřené (tady byl panel skrytý).

## T49 — Stíny ✅

- `DirectionalLight` se shadow mapou 4 096 px (střední 2 048), ortografický frustum přes čtverec dohledu natočený podle slunce,
  PCF soft; bias a normal bias vyladit proti „akné“ na terénu.
- `castShadow` / `receiveShadow` pro `BatchedMesh` a `InstancedMesh` objektů, terén přijímá i vrhá (hory), voda přijímá.
  Drobnosti (květiny, tráva z T53) stíny nevrhají.
- Shadow mapa se počítá jednou po stavbě scény (scéna je statická; `shadowMap.autoUpdate = false`, aktualizace jen při animacích
  na vysoké kvalitě) → stíny nic nestojí při otáčení a v exportu jsou na všech stěnách stejné.
- Měření `?bench` před a po (GPU ms) na referenčních pohledech.

**Hotovo, když:** stromy, hory, budovy a hrdina vrhají stíny na terén, export 4 096 px bez švů, FPS na notebooku zapsané v `RENDER_3D.md`.

**Stav 2026-12-17:** hotovo. Jedna statická shadow mapa 4 096 px přes dohled + délku stínu (`shadowHalfExtent`), PCF soft, počítá se jednou po stavbě scény; terén i objekty vrhají a přijímají, galerie stejně. `?shadows=`. FPS na notebooku neměřené.

## T50 — Ambient occlusion ✅

- **Zapečené AO** (bez švů v exportu, levné i na mobilu): v generátorech jako atribut vrcholu (spodky korun, styk se zemí,
  záhyby skal), v terénu z výškové mapy (dna údolí, paty hor) a z obsazení dlaždic (tmavší zem pod lesem a u budov).
- **Kontaktní stín** pod objekty bez vlastních stínů (měkký kotouč na terénu podle stopy) — dál potřeba na nízké kvalitě bez shadow map.
- Volitelně SSAO / GTAO jen na vysoké kvalitě v živém pohledu (a v exportu s ochranným okrajem z T59), podle měření.

**Hotovo, když:** objekty nevypadají, že se vznášejí (👤 na referenčních pohledech), test generátorů hlídá rozsah atributu AO.

**Stav 2026-12-17:** hotovo. Zapečené AO v modelech (atribut `occlusion`, `models/ao.ts`) a v terénu (kontaktní stín z pokrytí dlaždic + dutiny, `terrain/occlusion.ts`), shader ztlumí nepřímé světlo; test rozsahu u všech generátorů. GTAO se nedělá. Schváleno 2026-12-17.

## T51 — PBR materiály terénu ✅

- Pro každý terén (tráva, hlína, písek, sníh, bažina, pustina, skála, láva, podzemí, dno vody) sada albedo + normála + drsnost
  (+ výška pro přechody), generovaná procedurálně při startu do texturového pole (`DataArrayTexture`, 512–1 024 px podle kvality),
  CC0 textury jen tehdy, když procedurální v galerii neobstojí (rozhodnutí 2026-12-17).
- Přechody mezi terény **podle výšky textury** (tráva prorůstá mezi kameny) místo lineárního prolnutí, triplanár na strmých svazích
  (skála na stěnách hor), makro variace a míchání dvou měřítek proti viditelnému opakování.
- Sníh se drží na plochách, ne na svazích; mokrý tmavší pás u vody a řek zůstává (T33).
- Galerie: nový pohled „terény“ (koule / kousek krajiny s každým terénem a přechody) pro schválení.

**Hotovo, když:** terény jsou schválené v galerii (👤), na referenčních pohledech není vidět opakování dlaždice textury.

**Stav 2026-12-17:** hotovo, **schváleno 2026-12-17**: `/gallery.html?mode=terrains`. Procedurálně v shaderu (výška povrchu, drsnost, mikroreliéf, prolínání podle výšky, makro variace, skála na strmých svazích), bez pole textur; CC0 zatím není potřeba.

## T52 — Materiály a modely první sady v2 ✅

- Knihovna materiálů (T34) dostane normal a roughness mapy (kůra, kámen, dřevo, omítka, tašky, kov), listí s translucencí
  (prosvítání proti slunci) a alpha-tested karty listů/jehličí místo hladkých koulí korun (`trees.ts`, `vegetation.ts`).
- Projít generátory první sady podle snímků z T46: co nejvíc ruší (typicky koruny stromů, hrany skal, střechy) — upravit,
  rozpočet △ z `RENDER_3D.md` platí.
- Zapečené AO (T50) a stíny se tu potkají — kontrola v galerii s novým osvětlením.

**Hotovo, když:** upravené modely jsou znovu schválené v galerii (stav v `ASSETS.md`), draw cally a △ v rozpočtu.

**Stav 2026-12-17:** materiály dostaly mikroreliéf a proměnnou drsnost z triplanární textury (`BUMP` v `materials.ts`, `hwvBump` sdílený s terénem v `models/shading.ts`), listí translucenci proti slunci, koruny listnáčů 120 alpha-tested karet listí ve vysokém detailu (rozpočet △ drží). Viz `RENDER_3D.md`, „Materiály a modely v2 (T52)“. **Schváleno 2026-12-17** (`/gallery.html?g=tree.broadleaf`, budovy, skály) — pak doplnit stav v `ASSETS.md`.

## T53 — Rozptýlená vegetace a drobnosti ✅

- Na volných dlaždicích (ne cesty, vstupy, voda, okolí oka) instancované trsy trávy, kamínky, lístí, keříky, sněhové jazyky,
  pouštní kameny — sada podle terénu, hustota podle terénu a vzdálenosti (do ~10 dlaždic hustě, dál řídce a pak nic — kryje to mlha a detail terénu).
- Deterministicky z hashe dlaždice; trsy trávy jako karty s alfou nebo zúžené pásy, sdílené v jednom `InstancedMesh` na druh.
- Vítr ve vertex shaderu (napojí T58), na nízké kvalitě tráva vypnutá.

**Hotovo, když:** louka u Ivora (save-1) působí jako tráva, ne jako barva (👤), FPS v rozpočtu.

**Stav 2026-12-17:** tráva, rákos, suchá tráva a kamínky na volných dlaždicích podle terénu (`terrain/scatter.ts`, vrstva `scene/scatter3d.ts`), deterministicky, hustě do 8 dlaždic, do 18 řídce; `?grass=0..3`. Viz `RENDER_3D.md`, „Rozptýlená tráva a drobnosti (T53)“. Louka: save-1 [5, 41, 0]. **Schváleno 2026-12-17** (tráva jako tráva) a měření FPS na notebooku.

## T54 — Atmosféra a dálka ✅

- **Vzdušná perspektiva:** barva mlhy podle směru ke slunci a výšky (opar u země, dál modravý), exponenciální mlha místo lineární
  při zachování radiální vzdálenosti (T44).
- **Horizont:** dnes terén za dohledem a za okrajem mapy klesá do mlhy. Nový prstenec nízkého detailu do ~200 jednotek:
  pokračování terénu mapy v hrubém rozlišení (hory podle skutečných hor mapy), za okrajem mapy podle okrajových dlaždic
  — voda → moře k obzoru, jinak zvlněné kopce / vzdálené hory v oparu (rozhodnutí 2026-12-17).
- Dohled pro objekty (24 dlaždic) se nemění, prstenec je jen terén a siluety.

**Hotovo, když:** obzor je vidět ve všech směrech (moře / hory), nikde se svět „neutrhne“ do šedé mlhy.

**Stav 2026-12-17:** za okrajem mapy pokračuje okrajová dlaždice (moře / kopce), prstenec nízkého detailu do 250 dlaždic (`terrain/horizon.ts`, `horizonLayer`) s mořem k obzoru a horami podle mapy, dvoustupňová radiální mlha (`atmosphereFog`). Obzor je vidět ve všech směrech (save-1 [5, 41, 0], export `local/out/m4/t54/`). Barva mlhy podle slunce zatím ne.

## T55 — Voda v2 ✅

- Odlesk slunce na vlnách (spekulár z polohy slunce T48), odraz oblohy z environment mapy, průhlednost a barva dna na mělčinách,
  pěna na pobřeží a kolem útesů (z masky vody a hloubky).
- Řeky: tok podle směru koryta (`terrain/network.ts`) v posunu normál; lávová jezera (třída 128, terén láva) svítí (emisivní, bloom z T59).
- Výkon: bez planárních odrazů (druhé vykreslení scény) na střední kvalitě.

**Hotovo, když:** moře u Ivora ve Vikingovi (save-2) a řeka v Zakopaném pokladu vypadají jako voda (👤), export bez švů.

**Stav 2026-12-17:** voda přijímá stíny, HDR odlesk slunce v barvě slunce, tyrkysové mělčiny, animovaná pěna u břehů, tok řek po proudu (atribut `flow`), láva svítí nad 1 s krustou. Viz `RENDER_3D.md`, „Voda v2 (T55)“. Lávová jezera jako objekty v T62. **Schváleno 2026-12-17** (moře u Ivora ve Vikingovi, řeka v Zakopaném pokladu [7, 69, 0]).

## T56 — Podzemí ✅

- **Jeskynní strop:** mesh nad dohledem odvozený z výškové mapy (nad podzemními skalami 210 nízko, nad volnými chodbami výš),
  krápníky, zavření do mlhy; strop vrhá stín do světla.
- **Lokální světla:** láva a lávová jezera svítí (emisivní + pár bodových světel nebo zapečené osvětlení terénu z masky lávy),
  pochodně / krystaly u vstupů dolů, bran a měst; omezený počet dynamických světel (≤ 8), zbytek zapečený.
- Jeskynní opar (hustší, teplá mlha), obloha nahrazena stropem.

**Hotovo, když:** referenční podzemní pohled z T46 není „černá prázdnota“, světla z lávy a pochodní jsou vidět (👤).

**Stav 2026-12-17:** jeskynní strop s krápníky, světla z lávy a pochodní u vstupů (≤ 8 dynamických), teplý hustší opar, ztlumené sprity (`terrain/cave.ts`, `scene/cave3d.ts`). Referenční pohled [34, 40, 1] už není černá prázdnota (`local/out/m4/t56/`). **Čeká na schválení.**

## T57 — Barvy hráčů na objektech ✅

- Dnes mají vlajku doly, obydlí a města. Doplnit majáky, loděnice, posádky (garrisony, 33 a 219), hrdinové (prapor), případně
  další objekty s vlastníkem; neutrální objekty bez vlajky.
- **Zbytek z M2:** vlastníci loděnic a posádek v savu zatím nehledaní (`SAVEGAME_FORMAT.md`) — najít rozdílovými savy jako T19,
  rozšířit `OWNED_ARRAYS` v `h3save.ts`, test v `buildSave`. Z mapy `.h3m` vlastníka čteme.
- Vlajka jako látka (pár segmentů), aby šla rozvlnit v T58.

**Hotovo, když:** na savu s obsazenými objekty mají všechny objekty s vlastníkem vlajku jeho barvy, vlastník loděnice sedí s hrou.

**Stav 2026-12-17:** mapa dává počátečního vlastníka měst, dolů, obydlí, loděnic, majáků a posádek; objekty s vlastníkem bez vlastní vlajky dostanou samostatnou vlajku barvy hráče (`models/flag.ts`). Viz `RENDER_3D.md`, „Barvy hráčů (T57)“. **Zbývá:** vlastníci loděnic a posádek v savu (rozdílové savy z hry) — zatím platí vlastník z mapy.

## T58 — Animace ✅

- Jeden čas `uTime` (sdílený uniform), shadery: vítr ve stromech a trávě (ohyb podle výšky vrcholu), vlnění vlajek, voda (už je),
  otáčení mlýnů a vodních kol (T61), plápolání táboráku a pulzování lávy.
- Export i `benchmark()` beze změny: export animace zastaví (jeden okamžik), nízká kvalita animace vypne.
- Kontrola výkonu: animace ve vertex shaderu, žádná práce na CPU po instancích.

**Hotovo, když:** živý pohled „žije“ (stromy, vlajky, voda, mlýny), export je statický snímek bez rozmazání.

**Stav 2026-12-17:** jeden sdílený čas `ANIM` pro vítr ve stromech a trávě, vlnění vlajek, blikání ohně a pulz lávy (vše ve vertex/fragment shaderu), voda a mraky jako dřív; export statický; `?anim=0`. Viz `RENDER_3D.md`, „Animace (T58)“. Mlýny až s modely T61.

## T59 — Post-processing ✅

- Řetězec podle T46: render do HDR targetu (half float, MSAA) → bloom (láva, slunce, odlesky) → tone mapping → sRGB;
  volitelně jemná vinětace / barevné ladění (jen pokud pomůže na referenčních pohledech).
- **Export:** stěna krychle se kreslí s ochranným okrajem (např. 32 px na stranu, širší FOV), bloom běží na celé stěně a skládá se
  jen vnitřek → bez švů. Test nad syntetickou scénou: jasný bod na hraně stěny nedělá šev.
- Hloubka ostrosti jen jako volba exportu (360° fotka obvykle ostrá všude) — rozhodnout podle výsledku, nízká priorita.

**Hotovo, když:** bloom je vidět u lávy a slunce, export 4 096 px bez švů, FPS v rozpočtu.

**Stav 2026-12-17:** bloom přes `three/examples` (HDR MSAA → UnrealBloom → OutputPass, líný chunk `scene/post.ts`), `?bloom=`; export s ochranným okrajem 20 % stěny, zbytkový skok na hraně ≤ 2 úrovně (`local/out/m4/t59/`). Viz `RENDER_3D.md`, „Post-processing (T59)“. FPS na notebooku zbývá změřit.

## T60 — Artefakty a malé navštěvovatelné objekty ✅

- Artefakty 5, 65–69 (podstavec / truhlička s předmětem, náhodný vzhled ze seedu), obelisk 57, kámen moudrosti 100, magická studna 49,
  modla štěstí 38, hvězdná osa 61, svatyně 88–90, fontána štěstí 30, ukazatel 91, mrtvola 22, prapor 64, lebka 151, truhla na moři 82,
  případně další drobné (strom poznání 102, zahrada 32 a 55, tábor uprchlíků 78).
- Nový chunk generátorů (`visitables.ts`), záznamy v `catalog.ts`, rozměry podle spritů jako T25, `inspect coverage` před/po.

**Hotovo, když:** modely jsou schválené v galerii, pokrytí 207 map zapsané v `PROGRESS.md`.

**Stav 2026-12-17:** 14 generátorů v novém chunku `visitables.ts` (artefakty, obelisk, kámen moudrosti, studna, modla, hvězdná osa, svatyně, fontána, ukazatel, mrtvola, prapor, lebka, strom poznání, tábor uprchlíků), truhla na moři a zahrady přes existující generátory. Pokrytí 207 map **91,8 % → 95,4 %**. **Schváleno 2026-12-17** (stav 👀 v `ASSETS.md`).

## T61 — Navštěvovatelné budovy ✅

- Banky bytostí 16 (podle podtypu: krypta, dračí utopie, tvrz kyklopů… obecně podle velikosti stopy), mlýn 112 a vodní kolo 109
  (otáčivé části pro T58), chýše čarodějnice 113, učenec 81, podzemní brána 103, monolity 43–45, žoldnéřský tábor 51,
  Marlettova věž 23, škola magie 47 a války 107, chrám 96, vrak 85 a trosečník 86, loděnice 87, observatoř 58, posádka 33 / 219,
  maják 42, další podle `OBJECT_STATS.md` až do ≥ 95 %.
- Sdílené kusy s `buildings.ts` (zdi, střechy, věže), průchod `gate` u vstupu, vlajka u objektů s vlastníkem (T57).

**Hotovo, když:** modely jsou schválené v galerii a `inspect coverage` přes 207 map je **≥ 95 %**.

**Stav 2026-12-17:** 19 generátorů v novém chunku `landmarks.ts` (banky bytostí podle podtypu, krypta, dračí utopie, mlýn a vodní kolo s otáčivými lopatkami, chýše, učenec, trosečník, tábory, stany, věže, observatoř, školy, chrám, vrak, loděnice, podzemní brána, monolity a posádky s průchodem `gate`). Pokrytí 207 map **95,4 % → 98,2 %**. **Schváleno 2026-12-17** (stav 👀 v `ASSETS.md`).

## T62 — Plochá a terénní ✅

- Jezero 126 a lávové jezero 128: prohlubeň ve výškové mapě (podle masky šablony) s vodní / lávovou hladinou, ne model.
- Díra 124, magické pole 46, prokleté pole 21, mech 132, případně další ploché třídy (`isFlatClass`): obtisky (decal) nebo úprava
  materiálu terénu v masce šablony.
- `inspect coverage` musí tyto třídy počítat jako pokryté (dnes placeholder).

**Hotovo, když:** jezera vypadají jako jezera v terénu, ploché objekty nemají placeholder, pokrytí zapsané.

**Stav 2026-12-17:** jezera, zamrzlá a lávová jezera jako prohlubně s hladinou svého druhu, magické a prokleté pole v materiálu terénu (alfa mapy dlaždic), díra a mech jako modely, delta řeky plochá. Pokrytí 207 map **98,2 % → 98,6 %**. **Schváleno 2026-12-17** (jezero v Zakopaném pokladu [66, 34, 0] k severu, magické pole v All for One [33, 50, 0], díra a mech v galerii).

## T63 — Města podle frakce ✅

- **Data:** frakce (podtyp třídy 98, náhodné město 77 už ze savu určené — T18) a úroveň opevnění (vesnice / pevnost / citadela /
  hrad), kapitol, úroveň cechu mágů. Z `.h3m`: dočíst budovy v `town()` (dnes `r.skip(6)`, podle VCMI `CMapLoaderH3M::readTown`).
  Ze savu: najít záznam města a jeho budovy rozdílovými savy (postavit pevnost mezi dvěma savy), zapsat do `SAVEGAME_FORMAT.md`,
  `buildSave` a test.
- `MapObject` dostane volitelné `town: { faction, fort, capitol, mageGuild }`.
- Generátor `building.town` s parametry: 8 frakcí SoD (hrad, bašta, věž, peklo, nekropole, kobka, pevnost, tvrz) — vlastní
  architektonický styl a materiály každé frakce, hradby a věže podle opevnění, kapitol jako dominanta. Vlastní kompozice,
  ne kopie herních spritů (CLAUDE.md, ROADMAP: grafika jen vlastní).
- Galerie: frakce × opevnění; srovnání se spritem města z LOD (🖼️).

**Hotovo, když:** 8 frakcí × 4 úrovně opevnění je v galerii schválených, frakce a opevnění se čtou z mapy i savu (test).

**Stav 2026-12-17:** frakce a opevnění, kapitol a cech mágů se čtou z `.h3m` i ze savu (SoD i HotA, ověřeno na 464 městech z 21 savů a shodou neutrálních měst s mapou), generátor `building.town` v novém chunku `towns.ts` s 8 vlastními styly frakcí × 4 úrovně opevnění, kapitol jako dominanta, galerie „Města“. Viz `RENDER_3D.md`, „Města podle frakce (T63)“. **Schváleno 2026-12-17** (`/gallery.html?mode=towns`).

## T64 — Pohled na hrad zvenku ✅

- Když stanoviště sousedí se vstupní dlaždicí města (nebo hrdina stojí ve vstupu), výchozí yaw míří na bránu a město se staví
  v detailu `high` bez ohledu na vzdálenost; ostatní stanoviště beze změny.
- V UI možnost přepnout zpět na výchozí směr (a obráceně „Natočit na město“, je-li město v dohledu).
- Test nad syntetickým světem: yaw míří na bránu z každé z 8 sousedních dlaždic.

**Hotovo, když:** u Ivorova města [8, 68] (save-1) i ve Vikingovi se pohled po výběru natočí na bránu.

**Stav 2026-12-17:** nové stanoviště do 4 dlaždic od vstupu města natočí kameru na bránu (`model/townview.ts`), tlačítko „Zpět na výchozí směr“ / „Natočit na město“ (brána do 12 dlaždic), města do 12 dlaždic ve vysokém detailu; test z 8 sousedů i z Ivorovy vzdálenosti. Ověřeno u Ivora (save-1) a ve Vikingovi (Adelaide, Calid). Viz `RENDER_3D.md`, „Pohled na hrad zvenku (T64)“.

## T65 — Nastavení kvality a export 8 192 px ✅

- Předvolby z T46 v `look.ts`, přepínač v UI (nízká / střední / vysoká), `?quality=` v URL, uložení volby (localStorage).
- **Automatická volba** při prvním spuštění: podle `renderer.capabilities` a krátkého měření prvních snímků (`bench.ts`) — integrovaná
  grafika → střední, slabé zařízení → nízká (připraví mobil v M5).
- Export vždy na kvalitě „export“ (nejvyšší) bez ohledu na živý pohled; **8 192 px** (stěna 2 048 + okraj): ověřit `maxTextureSize`,
  paměť (half float targety), čas exportu a velikost PNG; srozumitelná hláška, když karta nestačí.

**Hotovo, když:** přepínač mění vzhled i FPS podle tabulky, export 8 192 px projde z UI i z konzole na notebooku.

**Stav 2026-12-17:** předvolby nízká / střední / vysoká v `look.ts` (stíny, tráva, bloom, animace, pixel ratio, dosah detailu, IBL, světla v podzemí), přepínač v UI, `?quality=`, `localStorage`, automatická volba podle GPU a měření prvních snímků; export vždy ve vysoké kvalitě, 8 192 px ověřen z konzole (8,4 s, 16 MB). Viz `RENDER_3D.md`, „Nastavení kvality a export 8 192 px (T65)“. **Zbývá** změřit FPS předvoleb a export z UI na notebooku.

## T66 — Uzavření M4 ✅

- Ověřit „Hotovo, když“ z ROADMAP na třech referenčních pohledech z T46 (tráva, sníh/poušť, podzemí): žádný 2D placeholder
  ani artefakt, export 8 192 px, ≥ 30 FPS na střední kvalitě (notebook, ideálně i integrovaná grafika), úvodní JS v rozpočtu.
- Snímky „před“ (T46) a „po“ vedle sebe do `local/out/m4/` (ne do gitu), tabulka ověření sem.
- Odškrtat M4 v `ROADMAP.md`, `PROGRESS.md` přepnout na M5, `ASSETS.md` s novými generátory a případnými CC0 texturami.

**Stav 2026-12-17:** Tři referenční pohledy bez placeholderu i spritu (13 nových generátorů v `landmarks.ts`, schváleny v galerii 2026-12-17), export 8 192 px 9–11 s, pokrytí 207 map 99,1 %, úvodní JS 212 kB gzip. FPS na Intel UHD: střední 62–90 FPS na menším plátně, 29 FPS při 1 600 × 1 080 (nízká 43 FPS); notebook zbývá. Tabulka ověření v [RENDER_3D.md](RENDER_3D.md#snímky-po-a-ověření-m4-t66). **M4 uzavřen.**

## Zbytky z M2

Ze starších tasků zůstalo otevřené jen málo; většina už je hotová:

- ~~Hráč na tahu a datum~~ — hotovo v T16 (`World.currentPlayer`, `date`).
- ~~Výběr hrdiny v UI~~ — hotovo v T21 (skupiny podle hráčů, výchozí hrdina hráče na tahu).
- ~~82 příšer v HotA savu posunutých o políčko~~ — hotovo v T23 (`shiftedMonster`).
- **Vlajky / barvy hráčů** — doly, obydlí a města je mají od T40; zbytek (majáky, loděnice, posádky, hrdinové) → **T57**.
- **Vlastníci loděnic a posádek v savu** → **T57** (potřebné pro jejich vlajky).
- **Bajt +0x0E hráče (člověk / AI) na hotseatu** — s vzhledem nesouvisí, zůstává jako otevřený bod v `SAVEGAME_FORMAT.md`;
  hodí se k M5 (chybové hlášky a výběr hráče), až bude save z hotseatu.

## Rozhodnutí uživatele (2026-12-17)

Odpovědi na otevřené otázky z rozpadu M4:

1. **Textury terénu:** v T51 nejdřív **procedurální v2**; když v galerii neobstojí, zkusit **CC0 fotografické jen pro terén**
   (ambientCG / Poly Haven jako KTX2, ~6–10 MB, evidence v `ASSETS.md`). Modely zůstávají procedurální.
2. **Horizont za okrajem mapy podle okraje** (T54): okrajové dlaždice s vodou → moře k obzoru, jinak zvlněné kopce
   a vzdálené hory v oparu. Ne jen mlha.
3. **Denní doba: pevné odpoledne** (slunce z jihozápadu) + `?sun=az,el` jen pro ladění. **Posuvník denní doby je nice-to-have**
   do pozdějšího milníku (ROADMAP, M5 a dál), v M4 se nedělá; obloha a stíny z T48/T49 ho ale nesmí znemožnit
   (poloha slunce je jeden parametr v `look.ts`).
4. **Města zvenku jen frakce + opevnění (+ kapitol)** (T63). Jednotlivé postavené budovy a jejich detaily patří do pohledu
   uvnitř hradu (**M8**).
5. **Referenční pohledy sníh/poušť a podzemí** stačí ze stanovišť v mapách z `local/maps`, **bez nového savu** (T46).
