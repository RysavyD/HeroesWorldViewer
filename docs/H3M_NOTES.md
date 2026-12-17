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
- Třídy 139–142, 144–146, 165–198, 200–205 VCMI pro RoE/AB/SoD nezná (139–142 a 144–146 jsou na HotA mapách, viz „HotA rev. 10“) → v katalogu chybí, hlásí se jako `Class N` (144–146 mají od T79 obecné jméno).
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
| GOG HotA | HotA | 69 | 69 | 0 | — (od T79, 2026-12-17; dřív SKIP) |
| HD Edition | RoE | 48 | 48 | 0 | — |

- **Všech 207 map RoE/AB/SoD projde striktně, parser nepotřeboval žádnou opravu.** Mezi nimi 15 map
  144×144 s podzemím; nejvíc objektů má „Myth and Legend“ (7327). Velikosti 36, 72, 108 i 144.
- Mapy HD Edition jsou všechny ve formátu RoE (i když hra je SoD) — jsou to původní scénáře.
- Za seznamem objektů zbývá 4 B až 48 kB (`trailing`): to jsou časované události, které parser nečte.
  Minimum 4 B = prázdný seznam událostí (u32 0), takže konec objektů sedí na všech mapách.
- Regresní test nad těmito mapami: `tests/local/maps.test.ts` (`npm run test:local`; od T80 i HotA mapy a kontrola konce dat).
- Editory map jsou k dispozici: `mapEditor.exe` v HD Edition a `h3hota_maped.exe` v GOG HotA.

## HotA rev. 10 — formát map 0x20 (2026-12-17, T79)

Zdroj: VCMI větev `develop` (`lib/mapping/MapFormatH3M.cpp`, `MapFeaturesH3M.cpp`, `HotaScriptConverter.cpp`), stažené jen
k nahlédnutí do `local/vcmi/` (do gitu nejde, kód jsme nepřebírali, jen pořadí a velikosti polí). Ověřeno na **všech 69 HotA
mapách z `local/maps/gog`**: `h3m.ts` je přečte striktně **až na poslední bajt** (za globálními událostmi jen nuly), stejně jako
207 map RoE/AB/SoD. `npm run inspect -- local/maps --strict` → 276/276 OK.

**Revize:** za `u32 0x20` následuje `u32 hotaVersion`. Všech 69 map má revizi **10** a verzi HotA **1.8.1** (zapsanou v hlavičce).
VCMI zná revize 0–10 a pro revizi n zapíná příznaky `levelHOTA0`…`levelHOTA10` (= revize ≥ n); `h3m.ts` má totéž jako `h(n)`.
Novější revize → chyba „HotA map revision N is newer than supported“ (`MAX_HOTA_REVISION = 10`).

Počty v HotA podle revize (pro představu, parser je nepotřebuje — bitové masky mají v HotA vlastní počet):

| Od revize | Frakce | Bytosti | Hrdinové | Artefakty | Dovednosti | Poznámka |
|---|---|---|---|---|---|---|
| 0 | 10 (+ Cove) | 171 | 178 | 163 | 29 | 12 terénů (+ vysočina 10, pustina 11) |
| 3 | 10 | 171 | 179 | 165 | 29 | |
| 5 | 11 (+ Factory) | 186 | 198 | 166 | 29 | |
| 7 | **12 (+ Bulwark)** | 200 | **215** | 166 | 30 | 215 hrdinů = 215 záznamů v HotA savu |

Velikosti identifikátorů se proti SoD nemění: hrdina u8, artefakt u16, bytost u16, kouzlo u8.

### Hlavička a sekce před terénem

| Sekce | Co HotA přidává (revize) |
|---|---|
| hlavička | za `hotaVersion`: verze HotA `u32 × 3` (8+), zrcadlová a arénová mapa `bool × 2` (1+), počet terénů `u32` = 12 (2+), počet typů měst `u32` = 12 a maska obtížností `u8` (5+), najímat poražené hrdiny `bool` (7+), vynutit verzi HotA `bool` (8+), proměnné sdílené s kampaní `u32 n × (str, i32, u8)` (9+). Pak `areAnyPlayers`, velikost, … jako SoD |
| hráči | beze změny (maska frakcí 2 B stačí na 12 frakcí) |
| vítězství | nové typy **11** (zabít všechny příšery, bez dat) a **12** (přežít N dní, `u32`) |
| povolení hrdinové | maska s počtem: `u32 počet` + ⌈počet / 8⌉ B (0+); pak zástupci jako AB |
| volby mapy | za 31 nulami: speciální měsíce `bool` + 3 B (0+), zakázané kombinace artefaktů `i32 počet` + ⌈počet / 8⌉ B (1+), limit kol boje `i32` (3+), zákaz najímání hrdinů `bool × 8` (5+) |
| skripty událostí | `bool` (9+); když je true, následuje celý systém událostí HotA (seznamy událostí s akcemi a podmínkami, proměnné, mapování na objekty) |
| povolené artefakty | maska s počtem (0+); kouzla 9 B a dovednosti 4 B jako SoD (30 dovedností se vejde) |
| předdefinovaní hrdinové | `u32 počet` místo pevných 156 (0+); každý artefakt v sadě hrdiny má navíc `u16` kouzlo svitku (5+); za všemi hrdiny ještě `počet × 6 B` (vždy přidat dovednosti, bez zkušeností, `i32` úroveň) (5+) |
| terén | beze změny, terén 0–11 |
| šablony | beze změny |

**Skripty (3 mapy z 69: „Help!“, „Ice Assault“, „Invasion“):** gramatiku skriptů nečteme. `h3m.ts` místo toho najde začátek dlaždic:
hledá podpis seznamu šablon (`u32 počet`, `u32 délka`, jméno končící „.def“), před ním je pevný blok dlaždic (`size² × úrovně × 7 B`)
a každá dlaždice musí mít platný terén, řeku a cestu. Přeskočí se tím i povolené artefakty, pověsti a předdefinovaní hrdinové
(prohlížeč je nepotřebuje). Na všech 3 mapách pak šablony, objekty i globální události sedí až na konec souboru. Poznámka ve světě:
„Mapa používá skripty událostí HotA; přeskočeno až k dlaždicím.“

### Těla objektů

Odkaz na obsluhu události (`eventHandler`) = `i32 id události` + `bool synchronizace` (5 B), jen když předchozí `bool` je true.

| Třídy | Co HotA přidává (revize) |
|---|---|
| artefakt v sadě hrdiny, v odměně (událost, pandořina skříňka, věštec), v úkolu „přines artefakty“ | `u16` kouzlo svitku za každým artefaktem (5+) |
| 26 událost | lidé aktivují `bool` (3+), pak dodatek odměny: pohyb `i32 × 2` (5+), obtížnosti `i32` (6+), skript `bool` + obsluha (9+) |
| 6 pandořina skříňka | `u8` (5+, vždy 0), pak stejný dodatek odměny |
| 54, 71–75, 162–164 příšery | agresivita `i32`, jen za peníze `bool`, procento přidání `i32`, vylepšený oddíl `i32`, počet oddílů `i32` (3+); velikost podle hodnoty `bool` + `i32` (5+) |
| 34, 70, 62 hrdina, náhodný hrdina, vězení | za 16 nulami `6 B` (vždy přidat dovednosti, bez zkušeností, `i32` úroveň) (5+) |
| 83 chýše věštce | `u32` počet úkolů (3+, dřív vždy 1), za nimi `u32` počet opakovatelných úkolů a ty (3+); jméno věštce `bool` + str (10+); každý úkol se zadáním má za úkolem zprávu o vypršení str (10+) |
| úkoly (věštec, 215 strážce, 212:1000 brána s úkolem) | nový typ úkolu **10**: `u32` podtyp — 0 třída hrdiny (maska s počtem), 1 dny `u32`, 2 obtížnost `i32`, 3 skript (obsluha); strážce a brána mají za úkolem vždy zprávu o vypršení (10+) |
| 5, 65–69 artefakty (ne 93 svitek) | režim sebrání `u32` + příznaky `u8` (5+) |
| 98, 77 město | výzkum kouzel `bool` (1+); speciální budovy `u32 n` + `n × i8` (5+); časované události: obtížnosti `i32` (7+) a skript (9+) jako u globálních, růst 8. bytosti `i32` + speciální budovy `i32` + maska 6 B (5+), neutrálové `bool` (7+) |
| 53 důl | podtyp < 7 jako SoD (vlastník `u32`); podtyp ≥ 7 a 220 opuštěný důl: maska surovin 4 B a vlastní stráž `bool` + 12 B (5+) |
| 36 grál | podtyp ≥ 1000 = místo bitvy HotA, **bez těla** |
| 214 zástupce hrdiny | vlastní jednotky `bool` + `7 × (i32 počet, u32 bytost)` + `i32 n` artefaktů × 4 B (5+) |
| 16, 24, 25, 84, 85 banky | stráže `i32`, vylepšený oddíl `i8`, `u32 n` artefaktů × 4 B (3+) |
| 63, 101, 22, 108, 86, 82, 29, 102, 104 pyramida, truhla, mrtvola, hrobka, trosečník, mořská truhla, trosky, strom poznání, univerzita | obsah `i32` + artefakt/kouzlo `i32` (5+) |
| 12, 39, 105 táborák, přístřešek, vůz | blok odměny HotA 18 B: obsah `i32`, artefakt `i32`, množství `i32` + surovina `i8` × 2 (5+) |
| 212 hraniční brána | podtyp 1000 = brána s úkolem (jako strážce), 1001 = hrob (blok odměny) |
| 7 černý trh | `7 × (u16 artefakt, u16 kouzlo)` (5+) |
| **144** | podtyp 12 = lovecká chata (obsah, zlato, počet, bytost — 16 B) (9+), ostatní bez těla |
| **145** | podtyp 0 starobylá lampa, 1 mořský sud: blok odměny 18 B; ostatní (2 trosky, 3 lahvička many…): obsah 8 B (5+) |
| **146** | podtyp 0 námořní akademie: jako univerzita (8 B) (5+), ostatní bez těla |
| globální události | obtížnosti `i32` (7+), skript (9+); u revizí 5–6 ještě 14 B |

### Obsah 69 HotA map (statistika T79)

- 296 291 objektů, 49 map s podzemím. Terén: vysočina (10) 25 114 dlaždic, pustina (11) 25 508 (každá ≈ 1,6 % dlaždic).
- Města podle podtypu: Cove (9) 57, Factory (10) 12, **Bulwark (11) 6**, Soutok (8) 46; náhodných měst 273.
- Třídy 144–146: 2 870 výskytů (1,0 % objektů), 21 podtypů. Nejčastější: 145:2 (665, `AVAcratw`), 145:1 (578, `AVAbrrlw`),
  145:3 (327), 145:0 (200, `avtglam`), 144:3 (155), 144:6 (137), 144:2 (121). Úplnou tabulku s ostatními třídami
  a podtypy dá `inspect stats` v T81.
- Většina novinek HotA jsou **staré třídy s novými podtypy** (porovnáno s podtypy na 207 mapách RoE/AB/SoD): obydlí 17
  (60, 91–117), příšery 54 (32 podtypů, až 199), banky 16 (21–32), artefakty 5 (46 podtypů, až 165), třídy hrdinů 34 (16–23),
  monolity a portály 43–45 (8–24), lodě 8 (3–5, 100), chýše věštce 83 (3–7), města 98 (8–11), náhodné obydlí 218 (0–1),
  po jednom novém podtypu 35, 47, 58, 62, 87, 88, 106.
- **Nové třídy dekorací 139–142** (139 až 31 podtypů, 140 15, 141 3, 142 7) — na mapách RoE/AB/SoD nejsou, VCMI je pro SoD nezná
  (viz výše). Spolu s 144–146 a podtypy výše je vyjmenuje a pojmenuje T81 (`inspect stats`).

### Otevřené body

- Pozice objektů porovnat s editorem `h3hota_maped.exe` (T82) — parser na pozice nic nemění, ale HotA šablony mohou mít jiné kotvy.
- Gramatika skriptů událostí se nečte (3 mapy); kdyby bylo potřeba (např. pro jména objektů ze skriptů), je v `HotaScriptConverter.cpp`.
- Aplikace (`loader.ts`) HotA mapy zatím dál odmítá hláškou `hota-map`: zapne se, až budou terény 10/11 a katalog (T80, T84, T89).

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
