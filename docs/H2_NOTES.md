# HoMM2 — poznámky k formátům a mapování (M7)

Zdroje: vlastní průzkum souborů z instalace uživatele (nikdy do gitu), popis formátů ve zdrojích fheroes2 (GPL, čteme jako
dokumentaci, kód nekopírujeme). Rozpad tasků: [M7_TASKS.md](M7_TASKS.md).

## Kde jsou data (PC `C:\Prace`)

| Co | Kde |
|---|---|
| původní HoMM2 Gold (DOSBox, Ubisoft) | `C:\Program Files (x86)\Ubisoft\Ubisoft Game Launcher\games\Heroes of Might and Magic 2\` — `DATA\HEROES2.AGG`, `DATA\HEROES2X.AGG`, `MAPS\*.mp2|*.MX2`, editor `EDITOR2.EXE`, savy `GAMES\*.GM1` |
| fheroes2 1.1.14 | `C:\Program Files\fheroes2\` — stejná AGG v `data\`, stejné mapy v `maps\` + 6 × `.fh2m`, kampaně `.h2c`/`.hxc` |
| savy fheroes2 | `%APPDATA%\fheroes2\files\save\*.sav|*.savc` |
| kopie map pro vývoj | `local/maps/h2/` (97 map, 2026-12-20; `.gitignore` chrání `.mp2`, `.mx2`, `.agg`, `.icn`, `.til`, `.savc`…) |

## Mapa `.mp2` / `.mx2` — ověřeno na 97 mapách (2026-12-20, T91)

- Hlavička **428 B**, na **+420 `u32` šířka, +424 `u32` výška** (little-endian). Všech 97 map je čtvercových 36/72/108/144.
- Za hlavičkou `šířka × výška` dlaždic po **20 B**, pak `u32` počet addonů a addony po **15 B**, pak (T93, `mp2.ts`):
  - tabulka měst **72 × 3 B** (x, y, typ: bit 7 = hrad, 0–5 rasa, 6 náhodná; `ff ff` = prázdné) — x, y je vstup;
  - tabulka obsaditelných objektů **144 × 3 B** (0 pila, 1 alchymistická laboratoř, 2–6 důl rudy, síry, krystalů, drahokamů, zlata,
    `0x64` maják, `0x65` dračí město, `0x67` opuštěný důl);
  - `u8` počet obelisků; páry bajtů (l, h) do `00 00`, poslední nenulový dává počet bloků `256·h + l − 1`;
  - bloky `u16` délka + data: blok *i* patří první dlaždici s metadaty *i + 1* (13 bitů z bajtů množství) a typem město / hrdina /
    vězení / cedule / láhev / událost / sfinga; ostatní jsou zvěsti a denní události. Město 70 B (+0 vlastník, +6 cech mágů,
    +24/+25 vlastní jméno, +38 rasa, +39 hrad postaven), hrdina 76 B (+1 vlastní armáda, +2 typy a +7 počty 5 slotů,
    +45/+46 vlastní jméno, +60 rasa vězně);
  - na konci `u32` poslední UID. **Všech 97 map se přečte přesně do posledního bajtu** (lokální test).
- **Hrdina** na mapě: sprite dlaždice ICN 21 (MINIHERO), snímek = **barva × 7 + rasa** (568 hrdinů, barva vždy mezi hráči mapy).
- Barvy HoMM2 v pořadí modrá, zelená, červená, žlutá, oranžová, fialová → H3 1, 3, 0, 2 (žlutohnědá), 4, 5.
- Dlaždice (podle fheroes2 `MP2::mp2tile_t`, ověří T93): `u16` index obrázku terénu (TIL), `u8` ICN objektu 1, `u8` snímek,
  `u8` množství 1, `u8` množství 2, `u8` ICN objektu 2, `u8` snímek, `u8` příznaky (zrcadlení), `u8` typ objektu,
  `u16` další addon, `u32` UID objektu vrstvy 1, `u32` UID vrstvy 2.
- **Terén = rozsah indexu obrázku** (všech 6 657 064 dlaždic 97 map má index < 432):

| Index | Terén HoMM2 | Dlaždic (97 map) | → `Terrain` (H3) |
|---|---|---|---|
| 0–29 | voda (oceán) | 235 046 | `Water` 8 |
| 30–91 | tráva | 192 963 | `Grass` 2 |
| 92–145 | sníh | 59 990 | `Snow` 3 |
| 146–207 | bažina | 70 016 | `Swamp` 4 |
| 208–261 | láva | 50 605 | `Lava` 7 |
| 262–320 | poušť | 50 248 | `Sand` 1 |
| 321–360 | hlína | 123 863 | `Dirt` 0 |
| 361–415 | pustina (wasteland) | 63 481 | `Wasteland` 11 (HotA pustina — popraskaná suchá zem, vzhledem nejblíž) |
| 416–431 | pláž | 18 220 | `Sand` 1 (případně vlastní odstín v T101) |

HoMM2 nemá podzemí ani skálu jako terén → `levels = 1`. Pustina HoMM2 → HotA pustina (11) je návrh; alternativa je
hrbolatina (Rough 5), rozhodne vzhled v T101.

## Frakce → styly měst

| HoMM2 | → styl města H3 (`towns.ts`) |
|---|---|
| rytíř (Knight) | hrad (Castle, 0) |
| barbar (Barbarian) | tvrz (Stronghold, 6) |
| čarodějka (Sorceress) | bašta (Rampart, 1) |
| černokněžník (Warlock) | kobka (Dungeon, 5) |
| kouzelník (Wizard) | věž (Tower, 2) |
| nekromant (Necromancer) | nekropole (Necropolis, 4) |

Vlastní modely měst HoMM2 jen pokud se uživateli sdílené styly nebudou líbit (T100).

## Objekty → třídy H3 (T94, `src/formats/mp2objects.ts`)

Objekt HoMM2 nemá záznam s typem jako H3, skládá se z **dílů spritů po dlaždicích**: spodní díl dlaždice + addony
(vrstva `q1 & 3`: 0 objekt, 1 pozadí — obě blokují, 2 stín, 3 terén) a horní díly (střechy, koruny stromů, nad hrdiny).

- **ICN addonu** je v souboru uložené **poloviční**: `icn = ((b · 2) & 0xff) >> 2` (jinak vychází neexistující typy 13, 15…).
- **Seskupení podle UID**: díly se stejným UID tvoří jeden objekt. Typ dlaždice (`MP2::MapObjectType`, akční = základ + 128)
  patří jejímu **hlavnímu dílu** — spodní díl s nejnižší vrstvou, poslední v pořadí, nikdy vlajka (`FLAG32`), překryv dolu
  (`EXTRAOVR`) ani duchové (`OBJNHAUN`).
  1. průchod: akční typ na hlavním dílu určí akční dlaždici objektu;
  2. průchod: neakční typ T hlasuje pro objekt na dlaždici s akčním typem T + 128 (střecha budovy přes strom nebo horu
     dá dlaždici typ budovy), jinak pro hlavní díl; objekty bez akční dlaždice berou typ podle většiny hlasů.
- Objekt bez typu, jehož všechny díly jsou ve vrstvě terénu (praskliny, detaily břehu), je **terén**, ne objekt.
- **Cesty a potoky** jsou vlastnost dlaždice: `ROAD` (pevná sada snímků), `OBJNTOWN` snímky 13 + 16k, `OBJNTWRD` 13 a 29;
  potok `STREAM` nebo `OBJNMUL2` snímky < 14 a 218–231.
- Třídy: suroviny (`OBJNRSRC` snímek → (snímek − 1) / 2), příšery (`MONS32` snímek + 1 = id fheroes2 → bytost H3), doly
  (surovina z tabulky obsaditelných objektů), obydlí → třída 17 s podtypem = typ, stromy podle ICN, dekorace podle ICN
  (hory 134, kameny ve vodě 161, láva 127, praskliny 117, poušť 148, bažina 211, ostatní kameny 147). Bez ekvivalentu
  v H3 je **9 tříd 300–308** (sfinga, Xanadu, věštírna, démonova jeskyně, hřbitov, altán, šaman, menhiry, objekt
  rozšíření) s náhradními modely H3 v `catalog.ts`. Objekty větší než 8 × 6 se dělí na kusy (šablona H3 má 8 × 6).
- Pokrytí 3D modely na 97 mapách: **100 %** (160 285 objektů + 1 805 plochých), `npm run inspect -- coverage local/maps/h2 --h2`.

## Grafika (T92, T101, `src/formats/agg.ts`)

- **AGG**: `u16` počet, počet × (`u32` hash jména, `u32` offset, `u32` velikost), data, na konci počet × 15 B jmen.
  Hash přes jméno velkými písmeny odzadu: `hash = (hash << 5) + (hash >>> 25); sum += c; hash += sum + c` (sčítání,
  ne rotace — bity 5–6 se překrývají). `HEROES2X.AGG` (Price of Loyalty) má přednost před `HEROES2.AGG`.
- **ICN**: `u16` počet, `u32` velikost, hlavičky po 13 B (`i16` x, y, `u16` š, v, `u8` typ, `u32` offset od bajtu 6),
  RLE: `00` konec řádku, `01–7F` n pixelů, `80` konec, `81–BF` přeskok, `C0` stín (úroveň v bitech 2–5), `C1` počet + barva,
  `C2–FF` (n − C0) × barva; typ & `0x20` = jednobarevný sprite. Paleta `KB.PAL` 256 × RGB po 6 bitech.
- **TIL** `GROUND32.TIL`: `u16` počet (432), `u16` 32, `u16` 32, indexy palety. **Příznaky terénu: bit 1 zrcadlí
  vodorovně, bit 0 svisle** (opačně než H3; zjištěno podle švů mezi sousedními dlaždicemi na 10 mapách, `h2Mirror`).
- **2D vzhled HoMM2** (T101): šablona objektu nese `h2Parts` (díly vůči kotvě, bez stínů, horní díly poslední), města
  dostanou díly hradu podle vstupní dlaždice; `World.h2Ground` = co se maluje na zem po terénu (cesty, potoky, stíny,
  terénní detaily). `AssetProvider` s `AggLibrary` z dílů složí sprite stejně velký jako DEF v H3, hrdina na koni je
  `KNGT32`…`NECR32` snímek 18 (bokem). Grafika se načte v kroku 1 (složka `DATA` nebo `HEROES2.AGG`).
- Minimapa a zástupné barvy terénu HoMM2: průměry dlaždic `GROUND32.TIL` (`H2_TERRAIN_COLORS`). Pláž zůstává pískem
  (H3 nemá pláž a formát odkazu je zmrazený); 3D materiál terénu používá barvy H3.

## Audit herní nezávislosti (T91 → změny v T95)

- `World.source` zná jen `'h3m' | 'h3save' | 'demo' | 'snapshot'`; `main.ts` větví podle `'h3m'`/`'h3save'` (spojení savu
  s mapou) → přidat `'mp2' | 'fh2save'` a `World.game`.
- `Terrain` (`world.ts`) i `TERRAIN_NAMES` (`tileinfo.ts`) HoMM2 pokryjí beze změny (tabulka výše).
- Objekty: `OBJ.*` a katalog `h3objects.ts` / `catalog.ts` klíčují podle třídy H3 → HoMM2 objekty dostanou šablonu
  s třídou H3 (nebo `h2:*` v novém rozsahu) už v parseru, render se nemění.
- Hrdinové: `heroes.ts` (`heroMapDef`, `heroClassName`) zná třídy 0–15 H3 → HoMM2 má 6 tříd podle frakce; potřeba
  `heroClassName` podle hry.
- Snapshot `v1`: terén u8, třída u8 / podtřída u16, frakce u8 → HoMM2 data se vejdou (ověří T102).
- Grafika 2D (`assets.ts`, `layers2d.ts`) čte LOD/DEF → pro HoMM2 nová větev AGG/ICN (T92, T101) — hotovo, viz Grafika.

## Savy

- **fheroes2** (`.sav` / `.savc`): `ff 03`, verze formátu text `"10032"` (fheroes2 1.1.14), big-endian `u32` délky řetězců,
  jméno mapy (`SKIRMISH.MX2`, `CAMPG03.H2C`), název hry; celý popis v [FH2SAVE_FORMAT.md](FH2SAVE_FORMAT.md) (T97).
- Referenční sada (T96, `local/reference/m7`, `notes.txt`): fheroes2 `h2a`–`h2c.sav`, DOSBox `o2a.GX1`, `o2b.GX1`, `o2c.GM1`
  (Skirmish za rytíře, River Crossing). Mapy Price of Loyalty ukládá původní hra jako `.GX1`.
- **Původní HoMM2** (`GAMES\*.GM1`, jen `TUTORIAL.GM1`, 45 kB) — podpora podle rozhodnutí uživatele (M7_TASKS, T91).
