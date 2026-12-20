# Stav projektu

Aktualizuj na konci každé session (na kterémkoli počítači) a pushni.

## Hotovo

- 2026-12-07 — Kostra aplikace (Vite + TypeScript + Three.js), testy (vitest, syntetická data).
  - Čtení LOD archivů a DEF spritů (formáty 0–3, stíny).
  - Parser `.h3m` map RoE/AB/SoD (terén, šablony, objekty, hrdinové).
  - Heuristické čtení savegamu (hlavička, dlaždice, pole hrdinů) — hrdinové a hlavička později ověřeni (viz níže).
  - Spojení savu s původní mapou (objekty z mapy, terén a hrdinové ze savu).
  - 360° pohled: zem jako canvas textura (terén, řeky, cesty, ploché objekty), objekty jako billboardy,
    obloha, mlha, rozhlížení myší a šipkami, zoom kolečkem, kompas.
  - Export equirectangular PNG (2048–8192 px), střed = aktuální směr pohledu.
  - Demo svět se zástupnou grafikou (funguje bez herních souborů).

- 2026-12-14 — Referenční data na PC s hrou (HD Edition ze Steamu) v `local/reference/`: mapa
  „Zakopaný poklad“ (`Buried Treasure.h3m`), `save-1.gm1`, `screen-1.png`. Savy HD Edition jsou
  v `Dokumenty\Ubisoft\Heroes of Might & Magic III - HD Edition\pref\games\`.
  Na savu ověřena hlavička a pole hrdinů (pozice, vlastník, třída, armáda, jméno) — viz `SAVEGAME_FORMAT.md`.
  `h3save.ts` podle toho přepsaný: ze savu se načtou hrdinové na mapě včetně třídy a armády,
  terén a objekty zatím z původní mapy. 360° pohled na reálné mapě je zatím nepoužitelný
  (obří zástupné objekty) — nejspíš chyba masek šablon, řeší T4.
- 2026-12-14 — **T4 hotovo:** chyba v pořadí bitů masek šablon potvrzena na reálné mapě a opravena
  (`templateTiles()`, opravený builder i demo, testy). 360° pohled u Ivora už dává smysl: cesta,
  stromy a budovy na správných místech. Zjištění v `H3M_NOTES.md`, ROADMAP doplněna o referenční data.
  Další: T2 (stromy třídy 135 se kreslí jako hory), T3, T10.

- 2026-12-15 — **Stránka s roadmapou** `/roadmap` (`roadmap.html`): milníky, tasky a procenta plnění.
  Generuje se při každém buildu z `docs/ROADMAP.md` a `docs/M*_TASKS.md` (Vite plugin
  `tools/vite-roadmap.ts`, parser `src/roadmap/parse.ts`). Stav se tedy mění odškrtáváním `- [x]`
  v ROADMAP a značkou `✅` u tasku v tabulce `M1_TASKS.md` — nic se nekopíruje ručně.
- 2026-12-15 — Druhá referenční sada v `local/reference/`: `save-2.GM1` + `screen-2.png` z **HotA (GOG)**
  a mapa `A Viking We Shall Go Allied.h3m` (SoD, 144×144) z `…\GOG Galaxy\Games\Heroes of Might and Magic III
  - Horn of the Abyss\Maps`. Save HotA má jinou hlavičku a záznam hrdiny 0x488 B (zmapováno
  v `SAVEGAME_FORMAT.md`, Ivor na (57,102,0) ověřen proti screenu). `h3save.ts` ho zatím nenačte.
- 2026-12-15 — **T1 hotovo** (uživatel ručně propojil Netlify): https://heroesworldviewer.netlify.app,
  hlavičky ověřeny, `.nvmrc` = 24. Deploy previews z PR zatím neověřeny.
- 2026-12-15 — **T2 hotovo:** katalog tříd objektů `src/model/h3objects.ts` podle VCMI, ověřený na obou
  referenčních mapách. Třída 135 (duby) se už kreslí jako stromy, jezera 126/177 leží na zemi.
  Skill `/navazat` pro začátek session.
- 2026-12-15 — **T3 hotovo:** `inspect` v2 — dávka nad složkou, `--strict`, `--json`, podpříkazy
  `objects`, `templates`, `tiles`, `stats` (viz CLAUDE.md). Obě referenční mapy projdou striktně.
- 2026-12-15 — **T5 nástroj hotový** (`npm run lod -- list|def|check`, export DEF → PNG), otestovaný na syntetických
  LOD/DEF. Běh nad skutečnými LOD chybí — na tomto PC (`C:\Dusan`) hra nainstalovaná není.
- 2026-12-15 — **Save z HotA se načte:** `h3save.ts` zná dva layouty záznamu hrdiny (SoD 0x429 B, HotA 0x488 B)
  a hlavičku HotA savu; save-2 → 215 záznamů, 10 hrdinů na mapě, Ivor (57,102) sedí se screenem. Hrdinové bez
  vlastníka se starou pozicí se vynechávají. Ověřeno v 360° pohledu i pohledu shora s mapou Viking.
- 2026-12-15 — **T10 hotovo:** ladicí pohled na mapu shora (`?view=top`) s překryvy masek a kotev, tooltipem
  dlaždice, klikem pro stanoviště 360° pohledu a exportem PNG celé úrovně.

- 2026-12-15 — **T5 hotovo** na PC s hrou (`C:\Prace`): `lod check` nad HD Edition (Steam) a HotA (GOG),
  0 chyb, 10 DEF zkontrolováno proti hře. Oprava průhlednosti řek a cest, přeskočení prázdných `h3ab_*.lod`
  a šifrovaného `HotA.lod`, `D32F` jako nepodporovaný formát. Nástroje (`inspect`, `lod`) běží i na Node 26
  (`--experimental-strip-types`, bez `enum`). Detaily v `H3M_NOTES.md`.
- 2026-12-15 — **T6 hotovo:** v UI výběr celé složky `Data`, pořadí přednosti LOD jako ve hře, přeskočení
  prázdných, šifrovaných a nepotřebných LOD bez čtení celého souboru, seznam chybějících DEF. Ověřeno
  v prohlížeči s GOG HotA a mapou Viking.
- 2026-12-15 — **M1 uzavřen.** T7 (regresní testy nad `local/maps`, `npm run test:local`), T8 (207 map
  RoE/AB/SoD z GOG HotA a HD Edition projde striktně), T9 (`OBJECT_STATS.md`, pořadí 3D modelů v ROADMAP M3),
  T11 (terén, řeky, cesty sedí se hrou; bit 6 `mirror` = pobřeží), T12 (pozice a yaw ověřeny, sprite hrdiny
  podle třídy), T13.
- 2026-12-16 — **M2: stačí jen save.** T14 (nástroje `inspect save`), T15 (rozdílové savy HD i HotA od uživatele),
  T17 (dlaždice ze savu), T18 (objekty ze savu, náhodné už určené, sebrané/poražené zmizí), T20 (svět jen ze savu,
  i kampaň `.cgm`). Ověřeno na 21 skutečných savech a v prohlížeči. Formát v `SAVEGAME_FORMAT.md`.
- 2026-12-16 — **T16 a T21 hotové** (PC `C:\Dusan`): ze savu se čtou hráči (8 záznamů, SoD 0x8F / HotA 0x95 B:
  hrdinové, vybraný hrdina, města, suroviny, člověk/AI), hráč na tahu a datum → `World.players`, `currentPlayer`, `date`.
  U map se čte, které barvy může hrát člověk. Výběr hrdiny v UI je seskupený podle hráčů (`<optgroup>` v barvě hráče,
  hráč na tahu první) a ukazuje jméno, třídu a pozici. Výchozí je hrdina, kterého má hráč na tahu vybraný ve hře (save-2 → Ivor).
  Ověřeno na 21 savech (`npm run test:local`) a v prohlížeči; v tabulce `M2_TASKS.md` dopsané ✅ i u T14, T15, T17, T18, T20.
- 2026-12-16 — **T19 a T23 hotové:** vlastníci dolů (i majáků), obydlí a měst ze savu → `MapObject.owner` (popis dlaždice
  v pohledu shora), ověřeno rozdílovými páry p4/h4. Příšery v HotA savu posunuté o dlaždici vrácené na místo (sedí se screenem
  `h3a`). Oprava: savy HotA s chybným CRC gzipu se v prohlížeči rozbalily jen z části, teď celé.
- 2026-12-16 — **M2 uzavřen** (T22, T24). `buildSave` v `tests/builders.ts` staví syntetický save SoD i HotA se všemi
  čtenými sekcemi, testy `tests/h3save.test.ts`. V savech kampaně se teď najdou i hrdinové (jméno „Gen. Kendal“ s tečkou
  rozbíjelo hledání), lokální test bere i `.cgm` (24 savů). `SAVEGAME_FORMAT.md` má tabulku ověřeno vs. hypotéza.
- 2026-12-16 — **Rozpad M3 na tasky** T25–T45 v `docs/M3_TASKS.md` (analýza rendereru, architektonický návrh, pořadí modelů).
  Rozhodnutí k M3: herní proporce, hybridní hory, herní textura jen s LOD, galerie na Netlify.
- 2026-12-16 — **T25:** `docs/RENDER_3D.md` — rozměry modelů změřené ze spritů, oko 1,1, terén, voda, instancing,
  rozpočet výkonu (na referenčních stanovištích 253 a 406 objektů v okruhu 24). Rozpočet potvrzený a uvolněný:
  pevné jen ≥ 30 FPS a úvodní JS ≤ 1 MB gzip, ostatní vodítka (≤ 500 draw callů, ≤ 2,5 M trojúhelníků), rezerva pro M4. **T25 ✅.**
- 2026-12-16 — **T26 a T27 hotové:** renderer rozdělený na jádro a vrstvy (`src/render/scene/`), přepínač vzhledu 2D/3D
  (výchozí zatím 2D, `?look=3d`), 3D vzhled se světly a instancovanými placeholdery, `?stats` (FPS, draw cally, trojúhelníky).
  Rozhraní generátoru modelů, RNG, cache a ukázkový balvan (`src/render/models/`), `docs/ASSETS.md`.
- 2026-12-16 — **T28 a T29 hotové:** katalog třída → generátor pro celou první sadu (`catalog.ts`), lazy chunky generátorů
  (`registry.ts`), rozmístění podle masky (`placement.ts`: jeden model / skupina, natočení ke vstupu, volné vstupy a stanoviště),
  `npm run inspect -- coverage` (Ivor 8,4 %, 207 map 6,3 % — zatím jen balvany). 3D vrstva staví modely i placeholdery přes katalog.
- 2026-12-16 — **T31 hotový:** výšková mapa terénu (`src/render/terrain/heightmap.ts`): hory a kopce zvednou zem, voda níž
  (hladina na hraně dlaždice), šum, vyrovnané stanoviště, cesty a budovy. Ve 3D je textura země natažená na reliéf, kamera,
  objekty i hrdinové stojí na `heightAt`. Ověřeno na Zakopaném pokladu a Vikingovi.
- 2026-12-16 — **T32 a T33 hotové:** procedurální shader terénu s plynulými přechody mezi typy (`terrain/material.ts`), cesty
  jako pásy a mokré břehy, vodní hladina s vlnkami, odrazem oblohy a barvou podle hloubky (`terrain/water.ts`), řeky ve vyhloubeném
  korytě (`terrain/network.ts`), volba „Herní textura terénu“ s LOD. Export 4096 px ze 3D trvá 7,5 s (limit 8 s).
- 2026-12-16 — **T34 a T35 hotové:** procedurální textury materiálů (`models/textures.ts`, 14 druhů, ~175 ms všechny) s triplanárním
  mapováním (`models/materials.ts`). Galerie modelů `/gallery` (`gallery.html`, `src/gallery/`): mřížka variant, detail se seedem,
  parametry, terénem a statistikami, materiály na kouli/kvádru, srovnání se spritem z LOD, stav schválení z `ASSETS.md`.
  Na dev serveru: `/gallery.html?g=rock.boulder&lod=/local/gogdata/H3SPRITE_HD.LOD`.
- 2026-12-16 — **T36 a T37 hotové:** modely schválené uživatelem v galerii (2026-12-16). Stromy (`trees.ts`: listnáč s podzimními korunami,
  jehličnan, bažinný strom), skály (`rocks.ts`: štít hory, shluk skal, balvan), varianty podle terénu (sníh, poušť, láva, podzemí),
  nové materiály `stone-rust`, `moss`, `snow`, `leaves-autumn`, `needles-snow`. Pokrytí modely: Ivor 58,6 %, 207 map 49,4 %;
  Ivor 169 draw callů a 299 k trojúhelníků. Textury: 19 druhů, ≤ 20 ms na druh (test s `HWV_PERF=1`).
- 2026-12-16 — **T38 a T39 hotové:** modely schválené uživatelem v galerii (2026-12-16). Drobná vegetace (`vegetation.ts`: keř, odumřelý strom,
  pařez, květiny, houby, mandragora, hrbolek, kmen), zdroje (`resources.ts`: 7 typů hromad podle podtřídy, náhodný zdroj ze seedu,
  truhla, trosky na hladině, táborák). **Pokrytí: Ivor 82,4 %, 207 map 77,1 % — cíl M3 ≥ 70 % splněn.** Ivor 220 draw callů, 302 k trojúhelníků.
- 2026-12-16 — **T40 hotové:** modely schválené uživatelem v galerii (2026-12-16); doly podle podtypu, obydlí bytostí a obecné město (`buildings.ts`),
  průchod u vstupu (`gate` z placementu, test výhledu z oka hrdiny), vlajka v barvě vlastníka. Ivorovo město [8, 68] stojí na stopě
  s bránou na vstupu. Pokrytí: Viking 78,9 %, 207 map 80,0 %.
- 2026-12-16 — **T41 zkušební modely:** hrdina na koni (`creature.hero`, barva vlastníka na plášti, čabrace a korouhvi; ve scéně místo
  válců) a příšera (`creature.monster`, tvar a materiál podle id bytosti). Čeká na hodnocení v galerii a rozhodnutí
  „procedurální postavy, nebo AI text→3D (GLB)“. Pokrytí: Viking 81,6 %, 207 map 83,6 %.
- 2026-12-16 — **T41 rozhodnutí: bytosti z AI text→3D jako GLB** (procedurální jako záloha). Pipeline `glb.ts` + manifest,
  ve scéně i v galerii, postup a požadavky v `ASSETS.md` „Bytosti z GLB“. Zkoušení s `?models=/local/models/`.
- 2026-12-16 — **T42 hotové:** modely schválené uživatelem v galerii (2026-12-16); kráter, lávový proud, sopka, útes, řasy, kaktus, duna
  (`features.ts`). Pokrytí: Viking 92,6 %, 207 map 91,8 %.
- 2026-12-16 — **T41: první GLB z Meshy** (rytíř na koni, prompt z `ASSETS.md`, Meshy 6 Lite free, CC BY 4.0), zpracovaný na 5,5 k △
  a 0,36 MB (postup v `ASSETS.md`), zatím jen v `local/models/` na PC `C:\Prace`. Nové `ownerHue` v manifestu: modré plochy
  zapečené textury se přebarví na barvu vlastníka (galerie i scéna). Ověřeno v galerii a v demo světě.
- 2026-12-16 — **T41 uzavřené:** i mág (`hero.magic`, Meshy 6 Lite, 5,1 k △, 0,31 MB). Oba hrdinové nasazení v `public/models/`
  (CC BY 4.0, autor Meshy, zápis v `ASSETS.md`), na webu se kreslí místo procedurálních.
- 2026-12-16 — **T43 (bez měření na notebooku):** objekty se stejným materiálem v jednom `BatchedMesh` → draw cally 551 → 48
  (Ivor, Viking). Měření FPS při otočce 360° s GPU časem (`?bench`, tlačítko „Změřit výkon“), `?open=<url>` / `?open=demo`,
  kontrola rozpočtu JS při buildu (`tools/budget.ts`), pixel ratio ≤ 1,5. Postup v `RENDER_3D.md`, „Měření (T43)“.
- 2026-12-17 — **T43 hotové:** změřeno na notebooku (GTX 1660 Ti): 119,7 FPS ⌀, GPU 2,4 ms, draw cally ≤ 48. Zásek 1,6 s
  při první otočce (nahrání textur) řeší zahřátí scény do 4 směrů po stavbě — ověřit dalším měřením. Na notebooku `C:\Prace` git pull potřebuje `http.sslBackend schannel`.
- 2026-12-17 — **T30 hotové:** záloha pro objekty bez modelu — tlumený zaoblený kvádr / kužel podle kategorie s výškou z tabulky T25,
  s LOD volitelně sprite jako billboard na reliéfu (přepínač v UI, výchozí zapnuto). `?stats`: `placeholdery`, `billboardy`;
  popisek dlaždice v pohledu shora označí objekty bez modelu. Detaily v `M3_TASKS.md`.
- 2026-12-17 — **T44 hotové:** export 360° po stěnách krychle s MSAA 4× a okrajem 1 px (bez švů), radiální mlha
  (šev na hranách stěn dělala mlha z hloubky; platí i pro živý pohled). 4096 px ze 3D i 2D projde z UI i z konzole,
  demo 3D 2,9 s. Volby „Herní textura terénu“ a „Sprity místo zástupných tvarů“ jen ve 3D s LOD. Ověřit na notebooku s LOD a referenčním savem.
- 2026-12-17 — **M3 uzavřen (T45).** Pokrytí 3D modely v dohledu 24 dlaždic: Ivor v Zakopaném pokladu 93,0 %, Ivor ve Vikingovi 91,7 %;
  119,7 FPS na notebooku (T43); export 4096 px ze 3D s `H3SPRITE_HD.LOD` a referenčními savy ~3 s; úvodní JS 191 kB gzip. **3D je výchozí
  vzhled**, klasický 2D přes přepínač nebo `?look=2d`. `ASSETS.md` doplněný o GLB hrdinů (CC BY 4.0, Meshy). `creature.monster`
  uživatel schválil jako procedurální zálohu, dokud příšery nemají GLB. Tabulka ověření v `M3_TASKS.md`, T45.
- 2026-12-17 — **Rozpad M4 na tasky** T46–T66 v `docs/M4_TASKS.md` (analýza vzhledu po M3, rizika exportu po stěnách krychle,
  návrh: jedna shadow mapa přes dohled místo CSM, zapečené AO, efekty s ochranným okrajem stěny). Zbytky z M2 rozřazené
  (vlajky a vlastníci loděnic/posádek → T57, hotseat bajt zůstává v `SAVEGAME_FORMAT.md`). Stránka `/roadmap` teď bere
  i řádek tabulky „✅ T43“ (dřív v ní T43 chyběl), test hlídá souvislé číslování T1–T66.
- 2026-12-17 — **T46 hotové** (návrh potvrdil uživatel): sekce „M4 — realistický vzhled“ v `RENDER_3D.md`: pipeline scéna → HDR (MSAA) → bloom →
  `OutputPass` (tone mapping AgX/Neutral, vybere T47), jedna statická shadow mapa přes dohled, zapečené AO + kontaktní stín, efekty
  v exportu s ochranným okrajem stěny, modul `scene/look.ts`, tabulka kvality nízká/střední/vysoká/export, rozpočet GPU, post-processing
  z `three/examples` (ne pmndrs: blokoval by upgrade three). Referenční pohledy tráva / sníh / podzemí a snímky „před“ v `local/out/m4/pred/`.
  Nové v UI: `?at=x,y,z&yaw=&pitch=` (stanoviště a směr odkazem), `?lod=` (LOD z URL), `hwv.snapshot(jméno, šířka?)` uloží snímek
  do `local/out/` (dev plugin `tools/vite-snapshot.ts`).
- 2026-12-17 — **T47 hotové** (barvy schválil uživatel): tone mapping **Neutral**, expozice 0,85, nový modul `scene/look.ts` (světla a barvy oblohy
  na jednom místě). Srovnání AgX / Neutral / ACES na referenčních pohledech v `RENDER_3D.md`. Obloha a mlha kompenzované inverzí
  Neutral křivky (jinak zmodrají), podzemí světlejší výplň. Export i galerie mají stejný tone mapping, 2D vzhled bez. `?tone=`,
  `?exposure=`, `hwv.tone()`. Snímky v `local/out/m4/t47/`.
- 2026-12-17 — **T48 hotové:** obloha se sluncem, září a mraky (`scene/sky.ts`, vlastní model nad gradientem z T47), slunce jako jeden
  parametr `look.sun` (225° / 40°, `?sun=az,el`, `?clouds=`), osvětlení z oblohy přes environment mapu (PMREM), hemisféra zeslabená;
  jas kalibrovaný měřením exportů proti T47. Galerie stejné světlo. Export bez švů. Snímky `local/out/m4/t48/`. FPS ověřit na notebooku.
- 2026-12-17 — **T49:** stíny: jedna statická shadow mapa 4 096 px přes dohled (PCF soft, kreslí se jednou po stavbě scény), terén a objekty vrhají i přijímají, galerie taky; `?shadows=`.
- 2026-12-17 — **T50:** zapečené AO: atribut `occlusion` v modelech (země, spodky korun) a v terénu (kontaktní stín pod objekty, dutiny), bez nákladů za běhu.
- 2026-12-17 — **T51:** terén v2 v shaderu: prolínání podle výšky, drsnost, mikroreliéf, makro variace, skála na strmých svazích; galerie má pohled Terény. Čeká na schválení v galerii.
- 2026-12-17 — **T52:** materiály v2 — bump a drsnost z textury, translucence listí, karty listí na korunách listnáčů; čeká na schválení v galerii.
- 2026-12-17 — **T53:** rozptýlená tráva a kamínky podle terénu (instancing, `?grass=`); čeká na schválení a FPS.
- 2026-12-17 — **T54:** obzor za okrajem mapy (moře, kopce), prstenec terénu do 250 dlaždic, dvoustupňová mlha.
- 2026-12-17 — **T55:** voda v2 — stíny, odlesk slunce, mělčiny, pěna, tok řek; čeká na schválení.
- 2026-12-17 — **T56:** podzemí — strop, světla z lávy a pochodní, opar; čeká na schválení.
- 2026-12-17 — **T57:** vlastníci z mapy (loděnice, majáky, posádky…), samostatné vlajky barvy hráče; savy loděnic/posádek zbývají.
- 2026-12-17 — **T58:** animace — vítr, vlajky, oheň, láva na jednom čase; `?anim=0`.
- 2026-12-17 — **T59:** bloom (slunce, odlesky, láva) a export s ochranným okrajem stěn; FPS zbývá změřit.
- 2026-12-17 — **T60:** artefakty a malé navštěvovatelné objekty (14 generátorů), pokrytí 91,8 → 95,4 %; čeká na galerii.
- 2026-12-17 — **T61:** navštěvovatelné budovy (19 generátorů, otáčivé lopatky mlýnů a vodních kol), pokrytí 95,4 → 98,2 %; čeká na galerii.
- 2026-12-17 — **T62:** plochá a terénní: jezera v reliéfu, magické a prokleté pole v terénu, díra a mech, pokrytí 98,6 %; čeká na schválení.
- 2026-12-17 — **T63:** města podle frakce — budovy z mapy i savu, 8 stylů × 4 opevnění, kapitol, cech mágů; čeká na schválení.
- 2026-12-17 — **T64:** pohled na hrad zvenku — natočení na bránu, přepínač v UI.
- 2026-12-17 — **T65:** kvalita nízká / střední / vysoká, automatická volba, export 8 192 px; FPS předvoleb na notebooku.
- 2026-12-17 — **T66:** uzavření M4 — referenční pohledy bez spritů (13 nových generátorů, schváleny 2026-12-17), export 8 192 px, pokrytí 99,1 %, FPS na Intel UHD (střední na hraně v plném okně).
- 2026-12-17 — **T67:** stanoviště jako jeden stav (`model/viewpoint.ts`), města jako stanoviště (3 dlaždice před branou), `?at=&yaw=` v URL u světů z odkazu.
- 2026-12-17 — **T68:** pohyb po gridu — kříž 3 × 3, šipky, numerická klávesnice, PageUp/Down; neprůchodné s hláškou; krok ~330 ms na Intel UHD. Shift + šipky otáčí.
- 2026-12-17 — **T69:** minimapa vlevo nahoře — stanoviště, výseč pohledu, dohled, klik = přesun.
- 2026-12-17 — **T70:** zapamatování herních souborů — složka (File System Access API) nebo kopie LOD v IndexedDB, „Zapomenout“.
- 2026-12-17 — **T71:** XMP GPano v exportu, JPEG výchozí (Facebook), PNG volba; název souboru podle stanoviště.
- 2026-12-17 — **T72:** snapshot `v1` (`model/snapshot.ts`, `SNAPSHOT_FORMAT.md`) — medián 3,5 k znaků, max 5,8 k přes 207 map, pevný vzorek.
- 2026-12-17 — **T73:** „Sdílet“ a režim prohlížeče `#v1=…`; fotka z odkazu = originál až na animace.
- 2026-12-17 — **T74:** mobil — spodní panel, pinch, dvojí ťuk, gyroskop, celá obrazovka / PWA, obnova WebGL kontextu.
- 2026-12-17 — **T75:** chybové hlášky — `LoadError` (HotA, WoG, kampaň, prázdný, neznámý, poškozený), odkaz, bez WebGL 2.
- 2026-12-17 — **T76:** README pro hráče. **T77:** posuvník denní doby (`?time=`, i v odkazu); vzhled schválen 2026-12-17.
- 2026-12-17 — **T78:** uzavření M5 — ověření na telefonech, Facebooku / Google Photos, Netlify a README potvrdil uživatel.
- 2026-12-17 — **Rozpad M6** (T79–T90, [M6_TASKS.md](M6_TASKS.md)): všech 69 HotA map je revize 10 (12 terénů, 12 typů měst); Soutok bez modelu města → T88; chybí savy z HotA map → T82.
- 2026-12-17 — **T79:** formát HotA map rev. 10 (HotA 1.8.1, 12. frakce Bulwark) v `H3M_NOTES.md`; `h3m.ts` čte HotA mapy i globální události, 276/276 map striktně až na konec dat (3 mapy se skripty přeskočeny k dlaždicím). Aplikace HotA mapy zatím dál odmítá.
- 2026-12-17 — **T80:** syntetická HotA mapa (`buildHotaMap`, revize 0–10) a `tests/hota-map.test.ts`; nový `tests/local/maps.test.ts` (276 map až na konec dat); frakce měst z mapy 0–11.
- 2026-12-17 — **T81:** katalog HotA (terény 10/11, jména podtypů 139–146, frakce bytostí, třídy hrdinů 156–214 ze savu), katalog modelů podle `třída:podtyp`, `OBJECT_STATS_HOTA.md`; pokrytí HotA map 79,1 %.
- 2026-12-17 — **T84:** terény vysočina a pustina (shader, reliéf, drobnosti, barvy, galerie 12 pásů); čeká na schválení v galerii.
- 2026-12-17 — **T87:** bytosti HotA 151–199 s modelem podle frakce (Přístav / Továrna / Bulwark), hrdinové s třídou z mapy i pro HotA typy; galerie má HotA bytosti; čeká na schválení.
- 2026-12-17 — **T88:** města Soutoku, Přístavu, Továrny a Bulwarku (styl, opevnění, kapitol), galerie Města má 12 frakcí; čeká na schválení.
- 2026-12-17 — **T89:** HotA mapy se načtou v aplikaci (chyba jen pro revizi > 10), README, snapshot v1 s HotA daty, `inspect snapshot --hota`.
- 2026-12-17 — **T85 + T86:** pokrytí 3D modely 100,0 % na HotA mapách (z 79,1 %) i na SoD (z 99,1 %); 10 nových generátorů (rákos, masožravá rostlina, praskliny/louže, led, plot, náklad, zvířata, ruiny, bóje, sklad), pravidla po podtypech HotA; oprava zdvojeného hrdiny; čeká na schválení v galerii.
- 2026-12-17 — **T83 (část):** frakce měst 9–11 ze savu, HotA save + HotA mapa se spojí (syntetické testy); ověření na `hm*` čeká na T82.
- 2026-12-17 — **T90 (příprava):** tabulka ověření M6, referenční snímky vysočina / pustina / Přístav v `local/out/m6/`, export 8 192 px ověřen; zbytek čeká na uživatele.
- 2026-12-18 — **Kolo úprav M6:** praskliny bez zubatého okraje (řez po izočáře), louže s rovnou hladinou; vlastní modely koloseum mágů, napajedlo a vetešník (HotA 144/2, 144/3, 144/7); čeká na schválení v galerii.
- 2026-12-20 — **T82:** referenční sada HotA 1.8.1 v `local/reference/m6/` (savy `hm1a`, `hm1b`, `hm2a`, `hm2b`, screeny, editor,
  `notes.txt`); Bulwark ve hře je, oficiální čeština HotA není → pracovní názvy zůstávají; pozice z editoru sedí s `h3m.ts`.
- 2026-12-20 — **T83:** savy z HotA map se čtou celé — snímky terénu vysočiny a pustiny do 117, datum bez bajtu `7F`, obydlí mimo
  pořadí; terén 100 %, hrdinové, obsazené doly, sebrané suroviny a frakce Cove / Factory ověřeny (lokální test nad `hm*`).
- 2026-12-20 — **Galerie M6 schválena:** terény vysočina a pustina, bytosti HotA, města 8–11, nové generátory T85/T86 a z kola úprav.
- 2026-12-20 — **T90, M6 uzavřen:** FPS ⌀ 139,7 / 1% low 54,3 na střední kvalitě (GTX 1660 Ti, viditelné okno, vysočina Daggerwin Valley).
- 2026-12-20 — **Rozpad M7** (T91–T104, [M7_TASKS.md](M7_TASKS.md)): HoMM2 přes fheroes2 1.1.14 — AGG nešifrované, 97 map `.mp2`/`.mx2`, savy ve formátu fheroes2 (verze `10032`, big-endian); terény HoMM2 se vejdou do `Terrain`; `.gitignore` chrání nové přípony.
- 2026-12-20 — **T91:** `H2_NOTES.md` (terény, frakce, audit); uživatel chce savy fheroes2 i původní HoMM2 (T105, T106).
- 2026-12-20 — **T93:** `mp2.ts` čte 97/97 map HoMM2 do posledního bajtu; v aplikaci terén, města, doly a hrdinové (zbytek objektů T94).
- 2026-12-20 — **T96, T97, T98 (část):** referenční savy HoMM2 v `local/reference/m7`; `fh2save.ts` čte savy fheroes2 (terén, hrdinové, datum), objekty z mapy; `FH2SAVE_FORMAT.md`.
- 2026-12-20 — **T98:** vlastníci dolů a měst ze savu fheroes2. **T105 (průzkum):** rozložení savů původní HoMM2 v `H2SAVE_FORMAT.md` (hrdinové, hrady, dlaždice); otevřené barvy vlastníků.
- 2026-12-20 — **T106 (část):** `h2save.ts` čte savy původní HoMM2 (.GM1/.GX1): terén, hrdinové, vlastníci měst; barvy = pořadí království, člověk první (potvrdil uživatel).
- 2026-12-20 — **T94:** katalog objektů HoMM2 (`mp2objects.ts`): díly spritů podle UID, typ i pod střechou budovy, třídy H3 + 9 tříd jen HoMM2 (300–308); pokrytí 3D 100 % na 97 mapách.
- 2026-12-20 — **T98 / T106:** savy HoMM2 se spojí s mapou — sebrané a poražené objekty zmizí, náhodné se určí ze savu; původní hra: datum a vlastníci dolů, pil, laboratoří a majáků z vlajek.
- 2026-12-20 — **T92:** `agg.ts` + `npm run agg` — AGG, ICN, TIL, paleta; 885 ICN z obou AGG bez chyby.
- 2026-12-20 — **T95:** UI pro HoMM2 (třídy hrdinů a města podle rasy, chyba verze savu fheroes2, README).
- 2026-12-20 — **T101:** 2D vzhled HoMM2 z `HEROES2.AGG` (krok 1 nebo `&lod=`), minimapa v barvách HoMM2. **T102:** odkaz `v1` s příznakem HoMM2, galerie se sprity ICN, 3 referenční pohledy.
- 2026-12-20 — **T103 připraveno:** tabulka ověření M7 v [M7_TASKS.md](M7_TASKS.md#t103--uzavření-m7) čeká na potvrzení uživatele (FPS ⌀ 141,7 / 1% low 68,2 a datum původních savů ověřil uživatel).
- 2026-12-20 — **T99:** vlastní modely objektů jen HoMM2 (altán, hřbitov, chýše šamana, menhiry, sfinga, Xanadu, věštírna, ďáblova jeskyně, 7 objektů Price of Loyalty rozlišených podle spritu), schváleno jako symbolické. **T100:** města, bytosti a hrdinové převzaté z HoMM3 (varianta A); manifest GLB má klíče `h2.*` pro budoucí modely z 3D programu.
- 2026-12-20 — **M7 uzavřen** (HoMM2); T104 `.fh2m` přesunut do nového M9 — Nice-to-have.
- 2026-12-20 — **M8 (větev `claude/project-thread-9yrwma`):** T107/T108 budovy měst ze savu i mapy (`townbuildings.ts`,
  `inspect towns`), T110 scéna interiéru (`src/render/interior/`), T112 tlačítko Do města / Ven a `?inside=1`, T113 odkaz
  `#t1=`, T111 galerie režim Interiér; T114 Bašta schválena; T115–T125 modely všech ostatních frakcí čekají na kontrolu.

## Další kroky

Úplný plán po milnících: [ROADMAP.md](ROADMAP.md). **M0–M7 jsou uzavřené** (M7 — HoMM2: T91–T103, T105, T106, 2026-12-20,
tabulka ověření v [M7_TASKS.md](M7_TASKS.md#t103--uzavření-m7)); T104 (`.fh2m`) je v M9 jako nice-to-have.

Pořadí pro příští session:

1. **M8 — pohled uvnitř hradu** ([M8_TASKS.md](M8_TASKS.md), stav tamtéž): všech 12 frakcí má modely; čeká se na
   kontrolu uživatele v galerii a savy s městy (T109, nejspíš z editoru map) — pak ověřit čísla budov HotA a T126.
   Větev zatím není v `main`. Finální modely HoMM2 z 3D programu, až budou, napojit klíči
   `h2.*` v manifestu GLB (`ASSETS.md`).
   Grafika HoMM2 pro dev server: zkopírovat `HEROES2.AGG` a `HEROES2X.AGG` do `local/h2data/`.
2. Na notebooku z T43: `?bench&quality=low|medium|high` na třech referenčních pohledech a export 8 192 px z UI.
3. Příšery z GLB podle potřeby (procedurální `creature.monster` je schválená záloha) (`creature.<id>`, postup v `ASSETS.md`).
4. Drobnosti z M2, kdykoli: vlastníci loděnic a posádek v savu, bajt +0x0E hráče ověřit na hotseatu (save ze hry → PC `C:\Prace`).

Odložené nápady (po M1): HotA mapy (M6), HoMM2 (M7).

Nové úkoly od uživatele (2026-12-15), zařazené v ROADMAP: výběr hrdiny ze savu na webu (M2), pohyb
po mapě tlačítky po gridu (M5), pohled na hrad zvenku (M4), pohled uvnitř hradu (nový M8), hrady z HotA (M6).

## Předání mezi počítači

- **Herní data a referenční sada jsou jen na PC s hrou** (HD Edition ze Steamu), ve
  `C:\Prace\HeroesWorldViewer\local\reference\` — mapa `Buried Treasure.h3m`, `save-1.gm1`, `screen-1.png`
  a `README.txt` / `notes.txt`. Do gitu nepatří. Na druhém PC jdou jen tasky 🧪 (syntetická data),
  pokud tam sadu nezkopíruješ ručně (USB / vlastní cloud) do stejné složky `local/reference/`.
- PC `C:\Dusan\HeroesWorldViewer` má **kopii** `local/reference/` (obě sady i `t15/`), 276 map v `local/maps` a od 2026-12-16
  i `local/gogdata/H3SPRITE_HD.LOD` (jen tento LOD, hra nainstalovaná není) — jdou tam tasky nad mapami, savy i grafikou spritů.
- Referenční situace: Ivor (červený, Ranger) na [2, 67, 0], 20 kentaurů, 12 lesních elfů, 14 kentaurů,
  1. měsíc 1. týden 3. den. Kotva jeho města [8, 68].
- PC s hrou je `C:\Prace\HeroesWorldViewer` (Node 26): HD Edition ze Steamu
  (`C:\Program Files (x86)\Steam\steamapps\common\Heroes of Might & Magic III - HD Edition\data`) i HotA z GOG
  (`C:\Program Files (x86)\GOG Galaxy\Games\Heroes of Might and Magic III - Horn of the Abyss\Data`).
  Na tomto PC git potřebuje `http.sslBackend=schannel`, jinak hlásí chybu certifikátu.
- Pomocné skripty v Node: `--experimental-strip-types` (Node 22.6+); kód nesmí mít `enum` ani parametrové
  vlastnosti (hlídá `erasableSyntaxOnly`). Absolutní cestu k importu na Windows zadej jako `file:///C:/…`.
- Ověření 360° pohledu na reálných datech bez LOD: načíst `save-1.gm1` a k němu `Buried Treasure.h3m`,
  vybrat Ivora; zástupná grafika (bez `H3sprite.lod`) je v pořádku.

## Známá omezení

- Billboardy jsou svislé ploché sprity z pohledu shora → budovy působí jako kulisy.
