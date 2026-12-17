# Poznámky k formátu `.h3m` a DEF/LOD — ověřeno na skutečných datech

Zdroj pravdy pro M1. Jen fakta a odvozená čísla, nikdy herní grafika ani bajty map.

## Masky šablon — ověřeno (2026-12-14)

Mapa „Zakopaný poklad“ (`Buried Treasure.h3m` z HD Edition, RoE, 72×72×2, 1930 objektů).

Šablona má dvě masky po 6 bajtech (`passable`, `visitable`), 6 řádků × 8 sloupců:

- **bajt 5 = řádek kotvy** (spodní), bajt `5 + dy` je `dy` řádků nad ní,
- **bit 0x80 = sloupec kotvy** (pravý), bit `0x80 >> n` je `n` dlaždic vlevo od kotvy,
- `passable`: **bit 0 = blokováno**, `visitable`: bit 1 = vstup.

Shodné s VCMI (`ObjectTemplate::readMap`). Kód čte masky jen přes `templateTiles()` v `src/model/world.ts`.

| Objekt | `passable` (řádky 0–5) | `visitable` | Výsledek |
|---|---|---|---|
| Zdroj (`AVTwood0`, třída 79) | `FF FF FF FF FF 7F` | `… 00 80` | 1×1, vstup = kotva |
| Důl (`AVMore0`, třída 53) | `FF FF FF FF 1F 1F` | `… 00 40` | 3×2, vstup dole uprostřed (dx −1) |
| Náhodné město (`AVCrand0`, třída 77) | `FF FF FF 8F 07 07` | `… 00 20` | 5×3, vstup dole dx −2, horní řada jen dx −3…−1 |

Statistika rozměrů na celé mapě po opravě: zdroje 31× 1×1, města 10× 5×3, doly 3×2 / 3×1 / 4×2,
žádný objekt široký 8 dlaždic.

**Původní chyba:** `templateFootprint()` bral jako sloupec kotvy bit 0x01, takže každý 1×1 objekt
vycházel 8 dlaždic široký a v 360° pohledu zakrýval výhled. Builder v `tests/builders.ts` chybu zrcadlil
(`FC FC` místo `3F 3F`), proto testy procházely.

## Třídy objektů — ověřeno (2026-12-15)

Katalog `src/model/h3objects.ts` (T2) podle VCMI: výčet `Obj` v `lib/constants/EntityIdentifiers.h`
a překážky 116–211 z `config/objects/generic.json`. Ověřeno na párech třída → DEF z „Zakopaného pokladu“
a „A Viking We Shall Go“ (SoD, 144×144): **všechny třídy z obou map jsou v katalogu**, žádná „other“.

- **135 = Oak Trees** (`AVLautr*`, `AVLsptr*`), ne hory — dřív se kreslily jako hory.
- Stromy: 135, 137 (Pine), 155 a **199** (obě „Trees“, 199 = `AVLtrro*` na hrubém terénu), 159, 160, 211 (Swamp Foliage).
- Kopce a skály 206–210 (`AVLxds*`, `AVLxdt*`, `AVLxgr*`, `AVLxro*`, `AVLxsu*`) → kategorie `mountain`.
- 126 a 177 jsou obě Lake; 126 obsahuje i DEF zamrzlých jezer (`AVLflk*`, jako třída 121).
- Třídy 139–142, 144–146, 165–198, 200–205 VCMI pro RoE/AB/SoD nezná (144–146 = HotA) → v katalogu chybí, hlásí se jako `Class N`.
- Kategorie počet objektů (obě mapy): mountain 1176, tree 1139, terrain-decor 865, resource 697,
  water-decor 370, visitable 254, monster 189, dwelling 109, mine 90, artifact 88, town 45.

## LOD a DEF ze skutečných instalací — ověřeno (2026-12-15, T5)

`npm run lod -- check` nad oběma instalacemi na PC s hrou:

| Instalace | Archiv | DEF | Chyby | Snímky | Poznámka |
|---|---|---|---|---|---|
| HD Edition (Steam) `…\steamapps\common\Heroes of Might & Magic III - HD Edition\data` | `H3SPRITE.LOD` | 2105 | 0 | 29 393 | jen SoD, žádné `H3ab_*` |
| | `H3BITMAP.LOD` | 0 | — | — | pcx 1927, txt 61, fnt, h3c, pal |
| HotA (GOG) `…\GOG Galaxy\Games\Heroes of Might and Magic III - Horn of the Abyss\Data` | `h3sprite.lod` | 2565 | 0 | 34 324 | **AB grafika je sloučená sem** (+460 DEF proti HD) |
| | `h3bitmap.lod` | 0 | — | — | pcx 4809, txt 71 … |
| | `h3ab_spr.lod`, `h3ab_bmp.lod` | — | — | — | **prázdné soubory (0 B)**, jen zástupci |
| | `HotA.lod` (111 MB) | — | — | — | **zašifrovaná tabulka souborů**, nečitelné |
| | `HotA_ext.lod`, `HotA_l_ext.lod` | 0 | — | — | prázdný LOD (92 B, 0 položek) |
| | `HotA_lng.lod` | 92 | 0 | 163 | 16 DEF ve formátu `D32F`, 82 jmen přepisuje `h3sprite.lod` |

- Formáty snímků v `h3sprite.lod` (GOG): 0: 665, 1: 22 459, 2: 187, 3: 11 013. Všechny čtyři se dekódují bez
  čtení za koncem dat. Typy DEF: 0x43 mapa 1380, 0x47 rozhraní 797, 0x40, 0x42, 0x44 hrdinové 56, 0x45 terén 21,
  0x49, 0x46.
- Ořezané snímky jsou jen v `SGTWMTA.def` a `SGTWMTB.def` (pozadí obléhání, ne mapa), 12 snímků. Neřešit.
- `HotA.lod` má správnou hlavičku `LOD\0` a 5232 položek, ale jména i offsety jsou šum. Grafiku HotA (nové
  objekty, hrady) z něj nepřečteme; `LodArchive` ho odmítne hláškou a UI ho přeskočí.
- `D32F` (magic místo typu DEF) jsou 32bitové sprity HotA, v `HotA_lng.lod` jen tlačítka menu a kampaní.
  Nedekódujeme; `check` je počítá zvlášť, ne jako chybu.
- `HotA_lng.lod` přepisuje 82 jmen z `h3sprite.lod` (náhodné objekty `AVArnd*`, `AVWmon*`, tlačítka menu);
  jde o jazykové verze, pro mapu nepodstatné.
- **Pro T6:** v Complete/HotA od GOG stačí `h3sprite.lod` (obsahuje SoD i AB). Pořadí přednosti `H3ab_*`
  nad `H3sprite` má smysl jen u instalací, kde `H3ab_*` nejsou prázdné.
- **Průhlednost DEF typu 0x45:** terénní dlaždice index 0–7 vůbec nepoužívají, ale řeky a cesty (také 0x45)
  mají index 0 (azurová) jako průhledné pozadí. `frameToRgba` ho teď u všech DEF bere jako průhledný; dřív se
  řeky a cesty kreslily s azurovým okrajem.
- Vizuálně zkontrolováno proti hře: `GRASTL`, `Clrrvr`, `dirtrd`, `AVLAUTR0` (strom), `AVLMTDR1` (hora),
  `AVMgems0` (důl), `AVCCAST0` (hrad), `AH00_` (hrdina), `AvWAngl` (anděl), `AVA0001` (artefakt). Vše sedí,
  stíny průsvitné.

## Mapy z instalací — striktní průchod (2026-12-15, T8)

Mapy zkopírované do `local/maps/gog` (GOG HotA, `…\Maps`, 228 souborů) a `local/maps/hd` (HD Edition,
`…\data\maps\CZ`, 48 souborů). `npm run inspect -- local/maps --strict --json local/out/maps.json`:

| Zdroj | Verze | Map | OK | FAIL | SKIP |
|---|---|---|---|---|---|
| GOG HotA | RoE | 48 | 48 | 0 | — |
| GOG HotA | AB | 55 | 55 | 0 | — |
| GOG HotA | SoD | 56 | 56 | 0 | — |
| GOG HotA | HotA | 69 | — | — | 69 (formát HotA zatím ne, M6) |
| HD Edition | RoE | 48 | 48 | 0 | — |

- **Všech 207 map RoE/AB/SoD projde striktně, parser nepotřeboval žádnou opravu.** Mezi nimi 15 map
  144×144 s podzemím; nejvíc objektů má „Myth and Legend“ (7327). Velikosti 36, 72, 108 i 144.
- Mapy HD Edition jsou všechny ve formátu RoE (i když hra je SoD) — jsou to původní scénáře.
- Za seznamem objektů zbývá 4 B až 48 kB (`trailing`): to jsou časované události, které parser nečte.
  Minimum 4 B = prázdný seznam událostí (u32 0), takže konec objektů sedí na všech mapách.
- Regresní test nad těmito mapami: `tests/local/maps.test.ts` (`npm run test:local`), viz T7.
- Editory map jsou k dispozici: `mapEditor.exe` v HD Edition a `h3hota_maped.exe` v GOG HotA.

## Terén, řeky, cesty — ověřeno (2026-12-15, T11)

- Pohled shora (`?view=top`) s grafikou z LOD porovnán se snímky ze hry na obou referenčních mapách
  (Viking + save-2 u Ivora (57,102) s HotA grafikou; Zakopaný poklad + save-1 u Ivora (2,67) s HD grafikou).
  Pobřeží, přechody terénů, cesta od pily, řeka od mlýna i její odbočka sedí. Žádný viditelný rozdíl.
- Zrcadlení: bity 0–1 terén, 2–3 řeka, 4–5 cesta (H/V) — kreslí se správně, opravy netřeba.
- **Bit 6 `mirror` = pobřežní dlaždice:** ve 207 mapách je nastavený přesně na 126 026 suchozemských
  dlaždicích, které sousedí (i šikmo) s vodou, a na žádné jiné. Na kreslení nemá vliv.
- **Bit 7 = „favourable winds“** (jméno podle VCMI): v žádné z 207 map RoE/AB/SoD není nastavený.
- Pořadí kreslení terén → řeka → cesta (posunutá o půl dlaždice dolů) → ploché objekty odpovídá hře.
- Index 0 v DEF řek a cest je průhledný (opraveno v T5), dřív azurový okraj.

## Budovy měst (T63, 2026-12-17)

`readTown` (VCMI `CMapLoaderH3M`): po formaci `bool` vlastní budovy → 6 B postavené + 6 B zakázané, jinak `u8` „má pevnost“.
Bity jsou ve **vlastním pořadí mapy** (VCMI `buildings5.json`, homm3tools): 0 radnice, 1 městská radnice, 2 kapitol,
3 pevnost, 4 citadela, 5 hrad, 6 hostinec, 7 kovárna, 8 tržiště, 9 sklad, 11–15 cech mágů 1–5, 16 loděnice, 17 grál.
`h3mBuildings` je převádí do pořadí hry (jako v savu). Ověřeno shodou s budovami v savech (viz `SAVEGAME_FORMAT.md`).
Na mapách HD Edition (`local/maps/hd`): 346 měst; bez pevnosti 112, pevnost 217, citadela 6, hrad 11; kapitol 7; 138 náhodných měst bez frakce.

## Pozice hrdiny

V `.h3m` je u hrdiny uložené `x + 1` (parser odečítá 1). V savu je `x` přímo dlaždice, na které hrdina
stojí (viz `SAVEGAME_FORMAT.md`). Ivor v referenčním savu: [2, 67, 0], stojí na cestě vlevo od města,
jehož kotva je [8, 68].

**T12 (2026-12-15):** pozice z obou savů sedí se snímky ze hry (Ivor u města i u pily). Yaw ověřen
v 360° pohledu: při „V 90°“ je město Ivora (kotva [8,68]) před kamerou a stromy ze severu vlevo.
Typ hrdiny → třída (`src/model/heroes.ts`, podle VCMI): typy 0–127 po 8 na třídu, 128–135 Planeswalker,
136–143 Elementalist, 144–155 hrdinové z kampaní s vlastní třídou. Ověřeno proti třídě uložené v savech:
všech 16 hrdinů souhlasí (i Sir Mullich 144 a Kilgor 149). Sprite na mapě `AH00_`–`AH15_` podle třídy;
`AH16_`/`AH17_` (Conflux) ani sprity tříd HotA (např. Dargem, typ 171, třída 19) v LOD nejsou → `AH00_`.

## Otevřené otázky

- Náhodné město (třída 77) se kreslí jako obecný hrad, i když ve hře už je určené (save-1: Rampart).
  Vyřeší čtení objektů ze savu (M2).
- Směr, kterým hrdina na mapě kouká, h3m neukládá; sprite je vždy natočený na sever (skupina 0).
