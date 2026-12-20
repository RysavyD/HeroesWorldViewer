# M6 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-17. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m6--hota).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M5 (T67–T78).

## Shrnutí analýzy

**Co už máme (stav po T78):**

- **HotA savy ze SoD map fungují celé:** hlavička (0x5A), hrdinové (0x488 B, 215 záznamů včetně hrdinů HotA 156–214),
  dlaždice, šablony a objekty, hráči (0x95 B), vlastníci, města (s `u16` jménem), posunuté příšery (T23).
  Ověřeno na `save-2` a `t15/hota/h1a`–`h5` (vše mapa Viking, která je SoD).
- **HotA mapy (`.h3m` 0x20) se jen rozpoznají:** `h3m.ts` vyhodí chybu, `loader.ts` hlásí `LoadError('hota-map')`.
- Třídy hrdinů HotA 18–23 (Cove 18–19, Factory 20–21, 22–23 třetí frakce) jsou v savu vidět, v UI jen čísly.
- `saveTileOk` v `h3save.ts` už pouští terén až do 11 (vysočina, pustina HotA), model `Terrain` v `world.ts` ale končí skálou (9).
- Snapshot `v1` nové hodnoty unese (terén u8, souhrn bloku 4 bity, třída u8, podtřída u16, frakce u8) → **`v2` netřeba**.

**Zjištění, která mění zadání:**

1. **Všech 69 HotA map v `local/maps/gog` má stejnou revizi: `u32 0x20`, pak `u32 hotaVersion = 10`.** Bajty za ní jsou
   na všech mapách stejné až na masku obtížností a velikost:
   `01000000 08000000 01000000 | 00 00 | 0c000000 | 0c000000 | 1f | 00 | 00000000 00 01 | u32 velikost …`.
   Pravděpodobný význam (podle VCMI `CMapLoaderH3M::readHeader`, větve `levelHOTA*`): podrevize, zrcadlová / arénová
   mapa, **počet terénů 12** (10 SoD + vysočina + pustina), **počet typů měst 12** (9 Complete + Cove + Factory + třetí
   frakce, nejspíš Bulwark), maska obtížností, „najímat poražené hrdiny“. Přesné rozložení ověří T79. Pokud VCMI revizi 10
   ještě nezná, zbytek (objekty HotA) zmapujeme sami z 69 map a z editoru `h3hota_maped.exe`.
2. **Soutok (Conflux, frakce 8) nemá model města** — `towns.ts` zná jen 8 stylů SoD, Soutok dostane náhodný styl.
   Rozhodnutí 2026-12-17: dodělá se v M6 spolu s městy HotA (T88).
3. **Grafika HotA je v zašifrovaném `HotA.lod`** a šifru prolamovat nebudeme (obcházení ochrany, autorská práva).
   Nové objekty HotA tedy nemají sprite ani jako zálohu (billboard), ani jako referenci v galerii. Reference jsou screeny
   uživatele z editoru nebo hry v `local/reference/m6/` (do gitu nepatří, rozhodnutí 2026-12-17). Bez 3D modelu se kreslí
   obecný zástupný tvar → proto je cíl pokrytí přísný.
4. **Chybí savy z HotA map.** Save `hmap` z M2 (T15) nevznikl, v `local/reference/t15/hota/` jsou jen savy mapy Viking (SoD).
   Bez nich nejde ověřit terén 10/11, objekty 144–146 ani města HotA v savu → T82 na PC s hrou.
5. **Názvy terénů:** `TERRAIN_NAMES` už používá „pustina“ pro hrbolatý terén (Rough, 5). Návrh: Rough → „hrbolatina“,
   HotA Highlands → „vysočina“, HotA Wasteland → „pustina“ (jako česká HotA, ověří T82 ve hře).

**Značky:**

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje HotA mapy nebo savy z `local/` (obě PC, savy z HotA map až po T82)
- 🎮 = PC s hrou (`C:\Prace`, HotA z GOG a editor map)
- 👤 = rozhoduje nebo kontroluje člověk

**Rizika:**

1. ~~**Revize 10 je novější, než zná VCMI**~~ (odpadá, T79: VCMI revizi 10 zná a parser čte všech 69 map) → objekty HotA (podtypy 144–146, nové artefakty, příšery, náhodné objekty
   s parametry) se mapují ručně. Zmírnění: `inspect --strict` nad 69 mapami po každé změně, kontrola konce souboru
   (parser musí skončit přesně na posledním bajtu), porovnání pozic s editorem.
2. **Budoucí revize HotA (11+)** → přesná chyba „novější verze HotA, než umíme“ místo pádu uprostřed čtení (T89).
3. **Pokrytí ≥ 99 % na HotA mapách** znamená desítky nových generátorů (HotA přidává hodně navštěvovatelných objektů,
   dolů a obydlí). Rozdělené do dvou vln (T85, T86) podle četnosti; nejvzácnější třídy (≤ 0,1 %) jdou na konec.
4. **Třetí frakce HotA** (12. typ města) — potvrdit ve hře (T82), než se kreslí její město a bytosti.
5. **Rozpočet JS** (≤ 1 MB gzip): nové generátory přes `import()` po kategoriích jako dosud; hlídá `npm run build`.

**Architektonická rozhodnutí pro M6:**

- **Jeden parser `h3m.ts`** s příznaky podle verze (`features.hota >= n`) jako VCMI, ne kopie loaderu pro HotA.
- **Herně nezávislý model zůstává:** nové terény jsou `Terrain.Highlands = 10`, `Terrain.Wasteland = 11`; třídy HotA
  zůstávají čísly z formátu (144–146 + podtyp) v katalogu `h3objects.ts`, frakce 9–11 v `TownInfo.kind`.
- **Katalog řízený podtypem:** třídy 144–146 jsou „kontejnery“ s mnoha podtypy → katalog `catalog.ts` mapuje `třída:podtyp`
  na generátor (stejně jako už mapuje doly a obydlí).
- **Bez HotA grafiky v aplikaci:** `?look=2d` pro objekty HotA kreslí zástupný tvar s popiskem, žádné sprity HotA.
- **Interiér měst HotA patří do M8** (rozhodnutí 2026-12-17); M6 řeší města jen zvenku.

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T79 ✅ | Průzkum formátu HotA map rev. 10: hlavička, hráči, podmínky, hrdinové, šablony, objekty → `H3M_NOTES.md` | 🗺️ | — | M |
| T80 ✅ | Parser `.h3m` 0x20 v `h3m.ts`, syntetická HotA mapa v `tests/builders.ts`, 69/69 map OK (čtení hotové v T79) | 🧪 + 🗺️ | T79 | M |
| T81 ✅ | Katalog HotA: terény 10/11, třídy 144–146 a podtypy, frakce 9–11, bytosti, statistika četnosti HotA map | 🗺️ | T80 | M |
| T82 ✅ | Referenční sada HotA na PC s hrou: savy z HotA map, screeny objektů, verze HotA, pozice proti editoru | 🎮 + 👤 | — (souběžně s T79) | M |
| T83 ✅ | HotA savy z HotA map: terén 10/11, objekty 144–146, města HotA, vlastníci, spojení s mapou | 🗺️ | T80, T82 | L |
| T84 ✅ | Terény vysočina a pustina: reliéf, materiál, přechody, rozptýlené drobnosti, minimapa, 2D, galerie | 🧪 + 👤 | T81 | M |
| T85 ✅ | Modely objektů HotA, 1. vlna podle četnosti (doly, obydlí, navštěvovatelné) → pokrytí ≥ 95 % | 🗺️ + 👤 | T81, T82 | L |
| T86 ✅ | Modely objektů HotA, 2. vlna (vzácné třídy, příšery na mapě) → pokrytí ≥ 99 % | 🗺️ + 👤 | T85 | L |
| T87 ✅ | Bytosti a hrdinové HotA: frakce bytostí, procedurální záloha, kůň/výbava pro třídy 18–23, jména tříd | 🧪 + 👤 | T81 | S–M |
| T88 ✅ | Města frakcí 8–11: Soutok, Přístav (Cove), Továrna (Factory), třetí frakce HotA — zvenku, z mapy i savu | 🗺️ + 👤 | T81, T83 | L |
| T89 ✅ | UI a texty: chybové hlášky (HotA mapy pryč, novější revize), README, názvy, snapshot `v1` s HotA daty | 🧪 + 🗺️ | T80, T84 | S–M |
| T90 ⏳ | Uzavření M6: kritéria M1, M2, M4 na reálné HotA mapě a savu, referenční pohledy, ROADMAP/PROGRESS | 🗺️ + 👤 | vše | S |

Doporučené pořadí: **T82 hned** (jen PC s hrou, nic neblokuje) souběžně s T79 → T80 → T81, pak paralelně
T83 / T84 / T85 / T87, nakonec T86, T88, T89 a T90.

---

## T79 — Průzkum formátu HotA map rev. 10 ✅

**Stav 2026-12-17:** hotovo. Výsledek v [H3M_NOTES.md](H3M_NOTES.md#hota-rev-10--formát-map-0x20-2026-12-17-t79).

- **Riziko 1 odpadá:** aktuální VCMI (`develop`) revizi 10 zná (`levelHOTA0`–`levelHOTA10`). Všech 69 map je z HotA **1.8.1**
  a **12. frakce je Bulwark** (od revize 7: 12 frakcí, 200 bytostí, 215 hrdinů). Zbývá ji potvrdit ve hře (T82).
- Průzkum šel rovnou přes `h3m.ts` (příznak `h(n)` = revize ≥ n). Parser teď čte i globální události za objekty, takže
  `endOffset` je skutečný konec dat. **69/69 HotA map a 207/207 starších map projde striktně až na poslední bajt**,
  `inspect -- local/maps --strict` → 276 OK. `inspect` HotA mapy už nepřeskakuje (verze `HotA r10`).
- Skripty událostí HotA (3 mapy) se nečtou. Parser je přeskočí hledáním začátku dlaždic podle podpisu seznamu šablon.
- Aplikace (`loader.ts`) HotA mapy dál odmítá, dokud nebudou terény a katalog (T80/T84/T89).
- Nové podtypy ve starých třídách a nové dekorace 139–142 jsou vypsané v `H3M_NOTES.md` → podklad pro T81.

Původní zadání:


- Hlavička za `hotaVersion` (viz zjištění 1): ověřit význam každého pole proti VCMI (`MapFormatFeatures`, `levelHOTA0`–`levelHOTA9`
  nebo novější) a na mapách s odlišnými hodnotami (maska obtížností `10`/`1c`/`1f`, bool `01` u 4 map).
- Dál po sekcích jako u SoD (`H3M_NOTES.md`): hráči (12 typů měst → maska povolených měst je 2 B?), vítězné a prohrané podmínky
  (HotA přidává nové), týmy, povolení hrdinové (rozsah 0–214+), události, artefakty a kouzla (rozšířené seznamy),
  vlastnosti hrdinů, terén (12 typů), šablony, objekty a jejich těla podle tříd, globální události.
- Nástroj: `npm run inspect -- local/maps/gog/<HotA mapa> --dump` a hledání sekcí; zapsat, kde se HotA liší od SoD.
- **Hotovo, když:** `H3M_NOTES.md` má sekci „HotA rev. 10“ s pořadím a velikostmi všech sekcí a seznam tříd objektů s tělem
  odlišným od SoD; otevřené body jsou vyjmenované.

## T80 — Parser `.h3m` 0x20 ✅

**Stav 2026-12-17:** hotovo.

- `buildHotaMap` v `tests/builders.ts` staví HotA mapu libovolné revize: hlavičku, bitové masky s počtem, volby mapy,
  skripty, předdefinovaného hrdinu s artefakty a 25 typů objektů. Těla objektů dostávají revizi
  (`hotaTownBody`, `hotaSeerHutBody`, `hotaQuestGuardBody`, `hotaBankBody`, `hotaRewardBlockBody`, …).
- `tests/hota-map.test.ts`: revize 0, 1, 2, 3, 5, 6, 7, 8, 9 a 10 se přečtou až na konec dat. Dál testuje terény 10/11,
  město Cove, hrdinu a vlastníky, přeskok skriptů (i s falešným „.def“ v datech), odmítnutí revize 11, chybu tělesa
  ve striktním i tolerantním režimu a poškozený konec za objekty.
- `tests/local/maps.test.ts` (nový, `npm run test:local`): všech 276 map striktně, za koncem jen nuly, objekty na mapě,
  terén ≤ 9 (≤ 11 u HotA), HotA = revize 10, na HotA mapách jsou města frakcí 9, 10 i 11.
- `TownInfo.faction` z mapy bere frakce 0–11 (dřív jen < 8, takže i Soutok byl „náhodné město“). Pracovní jména
  frakcí HotA jsou v `FACTION_NAMES` (Přístav, Továrna, Bulwark) a ověří je T82. Modely měst 8–11 dodá T88,
  do té doby dostanou náhodný styl jako dosud. Frakce ze savu (`h3save.ts`, < 8) řeší T83.

Původní zadání:


- `h3m.ts`: příznaky podle `hotaVersion` (rev. < 10 číst tam, kde je to zadarmo; neznámá vyšší revize → typovaná chyba).
- Nové terény v dlaždicích, třídy 144–146 a jejich těla, rozšířená těla měst, hrdinů, příšer, pandořiných skříněk, událostí,
  náhodných dolů/obydlí (12 frakcí), seznamy artefaktů a kouzel.
- `tests/builders.ts`: syntetická HotA mapa (hlavička rev. 10, aspoň město frakce 9, objekt třídy 144, dlaždice terénu 10 a 11);
  test čtení a test, že parser skončí přesně na konci dat.
- `npm run inspect -- local/maps --strict` → HotA 69 OK (a dál 207 Complete OK); tabulka v `H3M_NOTES.md` přepsaná.
- **Hotovo, když:** všech 276 map z `local/maps` projde `--strict` bez FAIL i SKIP a testy projdou.
- **Stav po T79:** čtení je hotové a 276/276 map projde `--strict`. Zbývá: syntetická HotA mapa v `tests/builders.ts`
  s testy větví `h(n)` (hlavička, skripty se skokem na dlaždice, objekty 144–146, banky, úkol typu 10, město s událostí),
  test konce dat, `tests/local/maps.test.ts` rozšířit o HotA mapy, `TownInfo.faction` i pro podtypy 8–11 (dnes jen < 8).

## T81 — Katalog HotA a statistika ✅

**Stav 2026-12-17:** hotovo.

- `Terrain.Highlands = 10`, `Terrain.Wasteland = 11`. Názvy: vysočina, pustina, hrbolatý terén je teď „hrbolatina“ (ověřit T82).
- `h3objects.ts`: jména tříd 139–142, 144–146 a jejich podtypů (`HOTA_SUBTYPES`) podle VCMI HotA modu, porovnané přes DEF
  názvy z 69 map. Podtypy bez jména v modu mají „?“ (141:0–2, 144:4–8, 144:10–11). **140:2 jsou staré stromy (199)
  a 140:4 staré skály (147)** přesunuté do HotA třídy (stejné DEF). Frakce měst 9–11 (Cove, Factory, Bulwark) v `TOWNS`.
- `creatureFaction(id)`: 0–7 po 14, 8 Soutok, HotA 9 (153–166), 10 (171–185), 11 (186–199), jinak neutrální.
- `heroes.ts`: třída každého HotA hrdiny 156–214, přečtená ze záznamů hrdinů v `save-2` (záznam nese třídu). České pracovní
  názvy tříd 18–23: Kapitán, Navigátor, Žoldnéř, Artificer, Náčelník, Stařešina (ověřit T82).
- Katalog modelů umí pravidla podle `třída:podtyp` (`catalogEntry(cls, sub)`). Coverage a statistika dělí HotA třídy po podtypech.
- `inspect stats|coverage --hota|--sod`. Statistika HotA map je v [OBJECT_STATS_HOTA.md](OBJECT_STATS_HOTA.md).
- **Výchozí pokrytí HotA map: 79,1 %** (280 607 svislých objektů). Největší mezery: HotA stromy 140/2 (5,0 %),
  skály 140/4, rozsedliny 139/29, smrky 140/7, rákos 139/28, kameny pustiny 140/1, třída 141, staré dekorace
  138/115/160/152/157, které jsou na HotA mapách častější.

Původní zadání:


- `world.ts`: `Terrain.Highlands = 10`, `Terrain.Wasteland = 11`; `tileinfo.ts` názvy (viz zjištění 5).
- `h3objects.ts`: třídy 144–146 s podtypy (jména česky), nové doly a obydlí HotA, frakce 9–11 v `TOWNS`.
- `creatures.ts`: frakce bytostí HotA (id podle T79), `heroes.ts`: třídy 18–23 s českými jmény.
- `npm run inspect -- stats local/maps/gog --hota --md docs/OBJECT_STATS.md` → nová sekce „HotA mapy“ (četnost tříd i podtypů);
  `coverage` hlásí výchozí stav pokrytí pro HotA mapy.
- **Hotovo, když:** `OBJECT_STATS.md` má seřazenou tabulku HotA objektů a `coverage` nad HotA mapami vypíše výchozí pokrytí
  (cíl ≥ 99 %).

## T82 — Referenční sada HotA (PC s hrou) 👤

Udělá uživatel na `C:\Prace` (HotA z GOG), výsledek zkopírovat i na `C:\Dusan` do `local/reference/m6/` (gitem ignorováno).

| Co | Jak |
|---|---|
| verze HotA | z hlavního menu (vpravo dole) zapsat do `notes.txt` |
| `hm1a` | nová hra na HotA mapě s **vysočinou nebo pustinou a podzemím**, za frakci Cove, hned 1. den |
| `hm1b` | po pár tazích: hrdina popojde, obsadí důl, sebere objekt (zapsat co a kde) |
| `hm2` | jiná HotA mapa, za Factory (případně třetí frakci HotA, pokud je ve verzi), město s pár budovami |
| screeny objektů | editor `h3hota_maped.exe`: snímky nových objektů HotA (seznam podle T81), města Cove / Factory / třetí frakce i Soutoku zvenku, terény vysočina a pustina |
| pozice | u 3–5 objektů na HotA mapě zapsat souřadnice z editoru (kritérium M1 „objekty na správných dlaždicích“) |

- Screeny slouží jen uživateli ke srovnání v galerii, nikam se nenahrávají, do gitu nejdou.
- Ověřit české názvy terénů a frakcí ve hře (zjištění 5) a zda existuje 12. typ města.
- **Hotovo, když:** v `local/reference/m6/` jsou aspoň `hm1a`, `hm1b`, `hm2`, screeny a `notes.txt` s verzí a pozicemi, na obou PC.

**Stav (2026-12-20):** hotovo na `C:\Prace` (na `C:\Dusan` zkopírovat ručně, gitem ignorováno). V `local/reference/m6/`:
`hm1a`, `hm1b` (The Great Wasteland, Cove, Miriam; obsazena pila 17,67 a rudný důl 14,65, sebráno zlato a rtuť),
`hm2a`, `hm2b` (Paradise Lost, Factory, Agar; postaveno obydlí 1. a 3. úrovně), screeny `hm*.png`, `editor-wasteland.png`
a `notes.txt`.
- **Verze HotA 1.8.1**, 12. město **Bulwark** ve hře je (na Great Wasteland jako neutrální město).
- **Názvy:** hra je nainstalovaná anglicky a oficiální česká HotA neexistuje (jen fanouškovský překlad bez veřejného slovníku),
  takže pracovní názvy „vysočina“, „pustina“, „Přístav“, „Továrna“, „Bulwark“ zůstávají.
- **Pozice z editoru** (mřížka s pravítkem, The Great Wasteland): Cove zabírá x 2–6, y 63–67, kotva 6,67; pila 17,67;
  Redwood Observatory 12,62 — vše shodné s `h3m.ts` (kotva = pravá dolní dlaždice).
- Screeny jednotlivých nových objektů HotA z editoru zatím nejsou; další sdílené modely HotA počkají na ně.

## T83 — HotA savy z HotA map

- `h3save.ts`: dlaždice s terénem 10/11 (kontrola `saveTileOk` na skutečných datech), šablony a objekty tříd 144–146, města
  frakcí 9–11 (záznam města, budovy, opevnění), vlastníci nových dolů a obydlí, posun příšer (T23) i na HotA mapě.
- `loader.ts`: spojení HotA savu s jeho HotA mapou (dnes chyba `hota-map`), kontrola názvu mapy.
- Syntetické testy pro každou novou sekci, lokální test nad `hm*`; `SAVEGAME_FORMAT.md` doplnit a odškrtat řádek
  „HotA: nové terény a objekty“.
- **Hotovo, když:** `hm1a`, `hm1b`, `hm2` se načtou, hrdinové stojí na pozicích ze screenů, sebraný objekt v `hm1b` chybí,
  obsazený důl má vlastníka, terén ze savu sedí s mapou na 100 % dlaždic.

**Stav (2026-12-20):** hotovo. Na skutečných savech chyběly tři věci (podrobně `SAVEGAME_FORMAT.md`, „savy z HotA map“):
snímky terénu vysočiny a pustiny jdou do 117 (dlaždice savu se kvůli tomu vůbec nenašly), bajt `7F` před datem není vždy,
a obydlí nejsou vždy v pořadí seznamu objektů. Syntetický test v `h3save.test.ts`, lokální test „HotA saves from HotA maps“
(pozice hrdinů, obsazené doly, sebrané suroviny, terén, frakce Cove a Factory). Dřívější stav (2026-12-17):
- Hotovo bez savů: `readSaveTown` bere frakci 0–11 (dřív jen < 8, takže Přístav, Továrna a Bulwark ze savu neměly frakci);
  `saveTileOk` bere terén ≤ 11; `loader.ts` HotA mapy čte (T89), takže se HotA save spojí s HotA mapou. Testy jsou syntetické
  (`h3save.test.ts`: záznam města HotA s frakcí 9–11, save s vysočinou a pustinou spojený s mapou rev. 10).
- Čeká na `hm1a`, `hm1b`, `hm2` z T82: pozice hrdinů proti screenům, sebraný objekt, vlastník dolu, shoda terénu, posun
  příšer (T23) na HotA mapě a lokální test nad `hm*`.

## T84 — Terény vysočina a pustina ✅ (čeká na schválení v galerii)

**Stav 2026-12-17:** hotovo v kódu, vzhled čeká na schválení v galerii (pohled Terény).

- Shader (`material.ts`): **vysočina** = olivové vřesoviště, skvrny fialového vřesu, mech, prosvítající šedý kámen.
  **Pustina** = vyprahlá okrová zem, jemné polygonové praskliny, světlý prach, drť. Barvy skal na svazích jsou šedá žula
  a červenohnědé útesy.
- Reliéf (`heightmap.ts`): vysočina má výrazné zvlnění (šum 0,3, základ 0,12), pustina je rovná a nerovná (šum 0,12).
- Rozptýlené drobnosti (`scatter.ts`, `scatter3d.ts`): vřesová tráva, suché trsy a kameny na vysočině, suché trsy a drť
  na pustině. Barvy na obzoru, minimapě, v 2D a v pohledu shora (`TERRAIN_COLORS`).
- Galerie: pohled Terény má 12 pásů (vysočina vedle trávy a hlíny, pustina vedle hlíny a písku), výběr podkladu umí 10 a 11.
- Mapy z kamenů a stromů HotA řeší T85 (objekty).

Původní zadání:


- `terrain/heightmap.ts` (vysočina: zvlněné travnaté kopce s výchozy skály; pustina: suchá rozpraskaná pláň, nízké duny/terasy),
  `material.ts` (vlastní vrstvy a přechody k sousedům), `scatter3d.ts` (vřes a balvany / suché trsy a kamení),
  barvy v `minimap.ts`, `ground.ts` (2D a pohled shora), horizont, galerie Terény.
- Vzhled podle screenů z T82, vlastní procedurální textury (žádná herní data).
- **Hotovo, když:** uživatel v galerii schválí oba terény a přechody k trávě, hlíně a písku; mapa s nimi nemá díry ani švy.

## T85 — Modely objektů HotA, 1. vlna

- Podle tabulky četnosti z T81 od nejčastějších: nové doly a obydlí, navštěvovatelné budovy a drobné objekty HotA, nové
  dekorace (pokud mají třídy mimo dosavadní katalog), nové artefakty (sdílí `visitables.ts`).
- Generátory do existujících souborů podle kategorie (`buildings.ts`, `landmarks.ts`, `visitables.ts`, `features.ts`), katalog
  `třída:podtyp` v `catalog.ts`, `ASSETS.md` stav, galerie se screenem z T82 vedle (lokální soubor, ne sprite).
- **Hotovo, když:** `coverage local/maps/gog` ≥ 95 % výskytů a uživatel schválí nové modely v galerii.

## T86 — Modely objektů HotA, 2. vlna

- Zbytek tříd až do ≥ 99 % (vzácné objekty, příšery stojící na mapě s modelem podle frakce z T87).
- Zbylé třídy Complete bez modelu z `PROGRESS.md` (chýše věštce, aréna, bóje, labutí jezírko, hraniční stráž, oko mágů,
  hradiště, stáje) tady přirozeně zapadnou — vyskytují se i na HotA mapách.
- **Hotovo, když:** `coverage local/maps/gog` ≥ 99 % výskytů, Complete mapy neklesnou pod 99,1 %, modely schválené v galerii.

**Stav T85 + T86 (2026-12-17):** hotovo naráz, čeká na schválení nových modelů v galerii a srovnání se screeny z T82.
- `coverage local/maps --hota`: 79,1 % → **100,0 %** (280 555 z 280 607 stojících objektů; zbývá třída 40, 2×).
  `--sod`: 99,1 % → **100,0 %** (zbývá třída 50, 2×).
- Největší díra nebyla v HotA objektech, ale v třídách SoD, které jsou na mapách SoD vzácné a HotA editor je nabízí běžně:
  rostlina 138, keř 115, křoví 114, živý plot 122, vrby 159, juky 160 (a 204, pod kterou HotA dává `AVLyuc*`), stalagmity 152,
  sopečný průduch 157, kaňon 117, dehtová jáma 154, chýše věštce 83, Pandořina skříňka 6, hraniční stráž a brána 9, 212, bóje 11…
  Ty dostaly pravidla v `BY_CLASS` (převážně existující generátory).
- Kontejnery HotA mají pravidla po podtypech (`BY_SUBCLASS` = `hotaRules()` v `catalog.ts`): stromy, skály a smrky 140/2, 4, 7
  sdílejí pravidla SoD tříd 199, 147, 137; ostatní existující generátory, kde tvar sedí.
- Nové generátory (👀 v `ASSETS.md`): `vegetation.reeds`, `vegetation.carnivore`, `feature.fissure` (praskliny, louže, kaňon,
  vápencové terasy, dehet), `feature.ice` (kvádry, ledovec, kry; materiál `ice`), `visitable.fence`, `visitable.cargo` (bedny,
  pytle, sudy, lano), `visitable.critter` (žáby, slepice, kohout, prase), `visitable.ruin` (sloupy, stéla, pyramida, most,
  vodopád, skalní oblouk, sutiny), `visitable.buoy`, `landmark.warehouse` (sklad se surovinou podle podtypu).
- Skála na pustině je rezavá (`rockMaterial`), bez mechu.
- Oprava: objekty hrdinů (34, 70) se ve 3D i 2D kreslily navíc k hrdinovi ze seznamu (zástupný kužel hned vedle
  každého hrdiny, i vedle stanoviště). `uprightObjects` je vynechává, v katalogu mají `creature.hero` jen kvůli pokrytí.
- Test: každý pojmenovaný podtyp HotA má model (`hota-catalog.test.ts`), všechny varianty nových generátorů drží rozpočet
  a stopu (`models.test.ts`).
- Mnoho objektů HotA zatím sdílí obecný model (chrám pro koloseum, studnu pro napajedlo…). Vlastní modely pro ně patří
  do kola úprav po screenech z T82.

## T87 — Bytosti a hrdinové HotA

- `creatures.ts`: frakce 9–11 pro procedurální příšery (barevnost, silueta: piráti a mořské bytosti / mechanické a pouštní…),
  GLB podle manifestu dál volitelné (postup v `ASSETS.md`).
- Hrdina na koni pro třídy 18–23 (výbava a barvy podle frakce), české názvy tříd v `heroes.ts` a v UI.
- **Hotovo, když:** příšery a hrdinové HotA mají model podle frakce (žádná náhodná frakce) a uživatel je schválí v galerii.

**Stav (2026-12-17):** hotovo v kódu, čeká na schválení v galerii (výběr „creature“ má HotA bytosti 151–199).
- `creatureFaction` (h3objects.ts) dává 151 a 153–166 → Přístav, 171–185 → Továrna, 186–199 → Bulwark; `creatures.ts`
  bere materiál podle frakce (Přístav plátno, mořské bytosti v šupinách a s mečem; Továrna kov, červi a pásovci písková kůže;
  Bulwark kožešiny, yeti a mamuti bílí, obři s kyjem), tvary (zvíře / létavec / elementál) a velikosti pro HotA id.
- Neutrální HotA (167–170) mají vlastní vzhled, ocelový golem kov. Dřív se id nad 144 nahrazovalo náhodnou bytostí.
- Hrdina: třída z mapy, když ji save nedá (`heroClassOfType`, i HotA typy 156–214); třídy 18–23 drží konvenci sudá = síla,
  lichá = magie, takže kůň, přilba / klobouk a kopí / hůl sedí bez dalšího modelu. Výbava podle frakce hrdiny zatím není.

## T88 — Města frakcí 8–11

- `towns.ts`: styly pro Soutok (Conflux, 8), Přístav (Cove, 9), Továrnu (Factory, 10) a třetí frakci HotA (11, jen pokud ji T82
  potvrdí) × 4 stupně opevnění, kapitol, cech mágů; `FACTION_NAMES` ve `viewpoint.ts`.
- Data z mapy (T80) i savu (T83), natočení na bránu (`townview.ts`, T64) funguje i pro nové frakce; náhodné město bere 12 frakcí.
- Galerie: všechny frakce vedle sebe, srovnání se screeny z T82.
- **Hotovo, když:** všechny 4 nové frakce mají vlastní město zvenku ve všech stupních opevnění, schválené v galerii,
  a pohled „na hrad zvenku“ funguje na HotA mapě i v `hm2`.

**Stav (2026-12-17):** hotovo v kódu, čeká na schválení v galerii (záložka Města má 12 řádků) a na srovnání se screeny z T82.
- `towns.ts`: styly a kapitoly pro Soutok (mramor, modré krystaly, vznášející se koule se čtyřmi drahokamy živlů),
  Přístav (pískovec, červené tašky, rybník, maják se stěžněm a plachtou), Továrnu (rezavé zdivo, kovové jehlany,
  hala s komíny a ozubeným kolem) a Bulwark (šedý kámen se sněhem na cimbuří, roubené domy s mechovou střechou,
  kamenná síň s rohy a zasněžená věž). Dřív se Soutok (8) i HotA frakce kreslily jako náhodná frakce SoD.
- Náhodné město vybírá z 12 frakcí. Natočení na bránu (`townview.ts`) frakci neřeší, platí pro všechny.
- Ověření pohledu na město na HotA mapě v aplikaci až s T89 (UI do té doby HotA mapy odmítá).

## T89 — UI a texty

- `errors.ts`: zrušit `hota-map`, přidat „novější revize HotA (n), než umíme (≤ 10)“; `README.md`: HotA mapy podporované.
- Názvy terénů, frakcí a tříd v UI, dlaždicové info (`tileinfo.ts`), minimapa.
- Snapshot `v1`: test s HotA světem (terén 10/11, třída 144, frakce 9–11) — dekodér nesmí nic z toho odmítnout; formát se nemění.
- `inspect -- snapshot local/maps/gog` — velikost odkazů pro HotA mapy pod 8 kB.
- **Hotovo, když:** HotA mapa i save jdou načíst, sdílet a otevřít odkazem bez chyb a texty jsou česky.

**Stav (2026-12-17):** hotovo.
- `loader.ts` načítá HotA mapy přes `parseH3m`; chyba `hota-map` zmizela, místo ní `hota-revision` („mapa je z novější verze
  Horn of the Abyss, než umíme“) pro revizi > 10. README a nápověda chyb uvádějí HotA mapy jako podporované.
- Ověřeno v aplikaci: „[HotA] Bay of Broken Ships“ se otevře odkazem `?open=…&at=39,60,0`, město Přístavu stojí na svém místě,
  v seznamu stanovišť je „Přístav [39, 57]“, konzole bez chyb.
- Snapshot `v1` přenese terén 10/11, třídy 139–146 s podtypem, město frakce 9 i hrdinu HotA (typ 156, třída 18) beze změny
  formátu (test v `snapshot.test.ts`).
- `inspect -- snapshot local/maps --hota` (nový filtr): 357 stanovišť, medián 3 399, 95 % 6 492, max 8 148 znaků; třikrát se
  dohled zmenšil (na 20 a 16) — stejně jako u velkých map SoD, odkaz se vždy vejde.

## T90 — Uzavření M6

- Kritéria na reálných datech (`hm1a`, `hm1b`, `hm2` + jejich mapy):
  - **M1:** 3+ HotA mapy (jedna s podzemím) bez chyby, objekty na dlaždicích z editoru (T82), statistika četnosti (T81).
  - **M2:** všichni hrdinové na pozicích, sebrané objekty zmizí, vlastnictví sedí, otevřené otázky HotA v `SAVEGAME_FORMAT.md` uzavřené.
  - **M4:** 3 referenční pohledy HotA (vysočina, pustina, město Cove nebo Factory) bez rušivého zástupného tvaru,
    export 8 192 px, ≥ 30 FPS na střední kvalitě; zapsat do `RENDER_3D.md`.
- Odškrtat M6 v `ROADMAP.md`, `PROGRESS.md` přepnout na další milník.
- **Hotovo, když:** uživatel potvrdí tabulku ověření.

### Kolo úprav (2026-12-18)

- **Praskliny a louže** (`feature.fissure`): obrys spáry a lemu se řeže po izočáře vzdálenosti (`splitIso` ve `features.ts`)
  místo přiřazení celých trojúhelníků mřížky, takže zmizely pilovité zuby u kamery; mřížka 2 600 → 1 900 △ kvůli rozpočtu.
  Louže, vápencové terasy a dehet mají vodu jako rovnou hladinu pod stoupajícím lemem (dřív prorážely trojúhelníky dna).
- **Vlastní modely místo sdílených:** `landmark.colosseum` (HotA 144/2, dřív chrám), `visitable.watering-place`
  (144/3, dřív fontána), `landmark.junkman` (144/7, dřív černý trh). Čekají na schválení v galerii (👀 v `ASSETS.md`).
- Další sdílené modely HotA (minerální pramen, poustevník, lovec, altán…) zůstávají do screenů z T82.

### Tabulka ověření (připraveno 2026-12-17, T82 a T83 doplněny 2026-12-20, čeká na potvrzení uživatele)

| Kritérium | Stav | Doklad |
|---|---|---|
| M1: 3+ HotA mapy (s podzemím) bez chyby | ✅ | `inspect -- local/maps --strict`: 276/276, z toho 69 HotA rev. 10; lokální test `tests/local/maps.test.ts` |
| M1: objekty na dlaždicích z editoru | ✅ | `editor-wasteland.png`: Cove 6,67 (x 2–6, y 63–67), pila 17,67, Redwood Observatory 12,62 = `h3m.ts` |
| M1: statistika četnosti | ✅ | `docs/OBJECT_STATS_HOTA.md` (T81) |
| M2: hrdinové na pozicích, sebrané objekty, vlastníci | ✅ | `hm1a`→`hm1b`, `hm2a`→`hm2b`, terén 100 %; `npm run test:local` (T83) |
| M4: pokrytí ≥ 99 % | ✅ | `coverage --hota` 100,0 %, `--sod` 100,0 % (T85/T86) |
| M4: referenční pohled vysočina | ✅ snímek | `?open=/local/maps/gog/[HotA] Daggerwin Valley.h3m&at=64,50,0&yaw=0` → `local/out/m6/vysocina-daggerwin-64-50.png` |
| M4: referenční pohled pustina | ✅ snímek | `?open=/local/maps/gog/[HotA] Gold Rush.h3m&at=38,26,0&yaw=200` → `local/out/m6/pustina-goldrush-38-26.png`; zubatý okraj prasklin opraven 2026-12-18 (hladký obrys, snímek přegenerovat na PC s mapami) |
| M4: referenční pohled město Přístavu | ✅ snímek | `?open=/local/maps/gog/[HotA] Bay of Broken Ships.h3m&at=39,60,0&yaw=0` → `local/out/m6/pristav-bay-39-60.png` |
| M4: export 8 192 px | ✅ | `pristav-bay-39-60.png` (8 192 × 4 096, 16 MB) |
| M4: ≥ 30 FPS na střední kvalitě | ⏳ uživatel | měřeno jen ve skrytém panelu (omezený na 30 / 1 FPS): GPU 7,6 ms ≈ 131 FPS, 288 k △, 73 volání (vysočina, Intel UHD). Změřit s viditelným oknem: `?look=3d&bench&open=…` |
| Schválení v galerii | ⏳ uživatel | 👀 v `ASSETS.md`: terény (T84), bytosti HotA (T87), města 8–11 (T88), 10 nových generátorů (T85/T86), koloseum, napajedlo a vetešník (kolo úprav 2026-12-18) |
| Názvy terénů a frakcí, 12. typ města | ✅ | HotA 1.8.1 anglicky, oficiální čeština není → pracovní názvy zůstávají; Bulwark ve hře je |

---

## Rozhodnutí uživatele (2026-12-17)

- **Soutok (Conflux) do M6** — město Soutoku chybí od T63, dělá se spolu s městy HotA (T88).
- **Reference pro HotA modely = screeny uživatele** v `local/reference/m6/` (jen pro srovnání v galerii, nikdy do gitu);
  `HotA.lod` se nedešifruje.
- **Cíl pokrytí HotA map ≥ 99 % výskytů** (stejně jako Complete).
- **Interiér měst HotA patří do M8**, M6 řeší města jen zvenku.
