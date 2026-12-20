# M7 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-20. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m7--heroes-of-might-and-magic-ii).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M6 (T79–T90).

## Shrnutí analýzy

**Co je k dispozici (PC `C:\Prace`, 2026-12-20):**

- **fheroes2 1.1.14** (24. 2. 2026) v `C:\Program Files\fheroes2\` — open-source engine HoMM2, uživatel hraje přes něj.
  Data z původní hry: `data\HEROES2.AGG` (43 MB, The Succession Wars) a `data\HEROES2X.AGG` (2,6 MB, The Price of Loyalty).
- **Mapy:** `maps\` — 50 × `.mp2` (SW), 47 × `.mx2` (PoL), 6 × `.fh2m` (nový formát editoru fheroes2), kampaně `.h2c` / `.hxc`.
- **Savy:** `%APPDATA%\fheroes2\files\save\` — `.sav` a `.savc` (Skirmish, kampaň Good, autosave). Jsou to **savy fheroes2**,
  ne savy původní hry: hlavička `ff 03`, verze formátu jako text `"10032"`, délky řetězců jako **big-endian `u32`**, pak
  jméno souboru mapy (`SKIRMISH.MX2`, `CAMPG03.H2C`) a název. Zbytek je serializace fheroes2 (`.savc` nejspíš komprimovaná).

- **Původní HoMM2 Gold** (Ubisoft, DOS přes DOSBox) v `C:\Program Files (x86)\Ubisoft\Ubisoft Game Launcher\games\Heroes of Might and Magic 2\`:
  stejná `DATA\HEROES2.AGG` / `HEROES2X.AGG` i mapy (50 `.mp2`, 47 `.mx2`), **původní editor `EDITOR2.EXE`** (pozice objektů
  pro T96) a savy původní hry `GAMES\*.GM1` (zatím jen `TUTORIAL.GM1`).

**Zjištění, která mění zadání:**

1. **Savy jsou ve formátu fheroes2**, který se mění s verzemi fheroes2 (číslo `10032`). Je veřejně popsaný jen zdrojovým
   kódem fheroes2 (GPL) — čteme ho jako dokumentaci formátu, kód nekopírujeme (stejně jako u VCMI). Podporovat budeme
   verze, které máme v `local/`, a pro jiné dáme přesnou hlášku („save z jiné verze fheroes2“).
2. **Terény HoMM2 se vejdou do současného `Terrain`:** oceán → voda, tráva, sníh, bažina, láva, poušť → písek, hlína,
   pustina → hrbolatý terén (Rough), pláž → písek. HoMM2 nemá podzemí (vždy 1 úroveň). Snapshot `v1` tedy unese i HoMM2
   (ověří T102), `v2` nejspíš netřeba.
3. **Objekty HoMM2 nemají třídy jako H3:** mapa `.mp2` popisuje objekty přes sprity (ICN) dlaždic a „addony“. Většina má
   ekvivalent v H3 (doly, pila, mlýny, obydlí, poklady, artefakty, příšery, města, hrdinové) → mapovat na třídy H3 a sdílet
   3D modely; jen to, co v H3 není (např. stany, oáza, vodní kolo HoMM2, specifické dekorace), dostane vlastní třídu `h2:*`.
4. **Grafika HoMM2 není šifrovaná** (`AGG` → `ICN`, `TIL`, paleta `KB.PAL`) → stejně jako u LOD ji umíme číst z instalace
   uživatele za běhu pro 2D vzhled a jako referenci v galerii; nikdy do gitu.
5. **`.gitignore` nechránil nové přípony** (`.mx2`, `.savc`, `.fh2m`, `.h2c`, `.hxc`, `.icn`, `.til`) → doplněno v T91.

**Značky:**

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje mapy nebo savy HoMM2 z `local/` (zkopírovat z instalace fheroes2)
- 🎮 = PC s hrou (`C:\Prace`, fheroes2 s daty HoMM2)
- 👤 = rozhoduje nebo kontroluje člověk

**Rizika:**

1. **Formát savů fheroes2 se mění s každou verzí** → číst jen ověřené verze, testy nad savy z `local/`, jasná hláška
   pro neznámou verzi. Při aktualizaci fheroes2 nové savy do `local/reference/m7/`.
2. **Objekty v `.mp2` jsou definované sprity** (ICN + index snímku), ne třídou → tabulka ICN → druh objektu je velká
   a chyby se projeví jako špatný model. Zmírnění: statistika četnosti, porovnání s editorem fheroes2 a screeny.
3. **Pokrytí ≥ 99 %** znamená nové generátory jen pro objekty bez ekvivalentu v H3; dvě vlny podle četnosti (T99, T100).
4. **Rozpočet JS** (≤ 1 MB gzip): parser a katalog HoMM2 jako líný `import()` až po rozpoznání souboru.

**Architektonická rozhodnutí pro M7 (návrh, potvrdí 👤 v T91):**

- **Model `World` zůstává společný**, přibude `game: 'h3' | 'h2'` a `source` `'mp2' | 'fh2save'`; terény HoMM2 se mapují
  na `Terrain`, objekty na třídy H3, nové jen kde ekvivalent chybí (`h2:*`).
- **Vlastní parsery** `src/formats/agg.ts`, `icn.ts`, `mp2.ts`, `fh2save.ts` (bez DOM, testovatelné v Node), loader rozpozná
  hru podle obsahu souboru.
- **Jeden 3D vzhled pro obě hry**, sdílené modely; HoMM2 může mít vlastní barevnou paletu terénu.
- **Mapy `.fh2m`** (editor fheroes2) až po `.mp2`/`.mx2` — volitelný task T104.
- **Savy obou her** (rozhodnutí uživatele 2026-12-20): savy fheroes2 (T97, T98) i savy původní HoMM2 `.GM1` z DOSBoxu (T105, T106).
  Formát `.GM1` popsaný není, zmapujeme ho rozdílovými savy jako u HoMM3 (T14–T19).

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T91 ✅ | Inventura a rozhodnutí: `.gitignore`, audit nezávislosti `World` a katalogu, mapování terénů a objektů → `H2_NOTES.md` | 🧪 + 👤 | — | S–M |
| T92 ✅ | Čtení `AGG` (`agg.ts`), spritů `ICN` a dlaždic `TIL` s paletou (`icn.ts`), CLI `npm run agg -- list\|icn` | 🗺️ | T91 | M |
| T93 ✅ | Parser map `.mp2` / `.mx2` (`mp2.ts`): hlavička, dlaždice, objekty a addony, města, hrdinové; syntetická mapa v `builders.ts` | 🧪 + 🗺️ | T91 | L |
| T94 ✅ | Katalog HoMM2: sprity ICN → druh objektu → třída H3 nebo `h2:*`, terény, 6 frakcí; `inspect stats\|coverage --h2` | 🗺️ | T92, T93 | M |
| T95 ✅ | Model a UI pro dvě hry: `World.game`, loader rozpozná HoMM2, hlášky, názvy terénů a frakcí, README | 🧪 | T93 | S–M |
| T96 ✅ | Referenční sada na PC s hrou: savy `h2a` / `h2b`, screeny, verze fheroes2, pozice z editoru fheroes2 | 🎮 + 👤 | — (souběžně s T91) | M |
| T97 ✅ | Průzkum formátu savů fheroes2 (verze `10032`, komprese `.savc`, big-endian) → `FH2SAVE_FORMAT.md` | 🗺️ | T96 | M |
| T98 🟡 | Čtení savů fheroes2 (`fh2save.ts`): mapa, objekty, hrdinové, hráči, datum, vlastníci, spojení s mapou | 🧪 + 🗺️ | T93, T97 | L |
| T99 | Modely HoMM2, 1. vlna podle četnosti (objekty bez ekvivalentu v H3) → pokrytí ≥ 95 % | 🗺️ + 👤 | T94 | L — ✅ 2026-12-20: 1. vlna altán (305), hřbitov (304), chýše šamana (306), menhiry (307) schváleny pro začátek (uživatel 2026-12-20: „není to profesionálně detailní, ale je vidět, o co jde“); četnost na 97 mapách: 305 734×, 304 384×, 306 301×, 307 283×, 308 461×, 303 254×, 302 171×, 300 82×, 301 74×; 2. vlna (schválena 2026-12-20): sfinga (300), Xanadu jako zámeček (301), věštírna (302), ďáblova jeskyně (303, poušť hnědě), Price of Loyalty rozlišené podle spritu (`expansionKind`): věž alchymisty, aréna, stáje, mořská panna, sirény, chýše a oko mágů. Pokrytí `inspect coverage --h2`: 100 % vlastními nebo převzatými modely. Uživatel: „symbolika je dobrá“; finální modely si nechá udělat v 3D programu (GLB přes manifest, viz T41) |
| T100 | Modely HoMM2, 2. vlna + města 6 frakcí zvenku + bytosti a hrdinové → pokrytí ≥ 99 % | 🗺️ + 👤 | T99 | L — ✅ 2026-12-20 (rozhodnutí uživatele, varianta A): města, bytosti a hrdinové zůstávají převzaté z HoMM3 (rasa → frakce, 66 bytostí → dvojníci, hrdina podle rasy); vlastní modely z 3D programu se napojí manifestem GLB klíči `h2.hero.<rasa>`, `h2.creature.<id>`, `h2.town.<rasa>`, `h2.object.<třída>[:<podtyp>]` (`ASSETS.md`, „Bytosti z GLB“) |
| T101 ✅ | Vzhled terénu HoMM2 (pláž, paleta), 2D vzhled ze spritů `ICN` / `TIL`, minimapa | 🧪 + 🗺️ + 👤 | T92, T94 | M |
| T102 ✅ | Sdílený odkaz `v1` s daty HoMM2, galerie (HoMM2 sprity jako reference), referenční pohledy | 🧪 + 🗺️ | T95, T101 | S |
| T103 | Uzavření M7: kritéria M1, M2, M4 na mapě i savu HoMM2, ROADMAP / PROGRESS | 🗺️ + 👤 | vše | S |
| T104 | (volitelné) Mapy `.fh2m` z editoru fheroes2 | 🗺️ | T93 | M — ➡️ přesunuto do M9 (nice-to-have, rozhodnutí uživatele 2026-12-20) |
| T105 ✅ | Průzkum savů původní HoMM2 `.GM1` (rozdílové páry z DOSBoxu) → `H2SAVE_FORMAT.md` | 🗺️ | T96 | M–L |
| T106 🟡 | Čtení savů původní HoMM2 (`h2save.ts`), spojení s mapou, loader rozliší `.GM1` HoMM2 od HoMM3 | 🧪 + 🗺️ | T93, T105 | L |

Doporučené pořadí: **T91** a souběžně **T96** (uživatel na PC s hrou), pak T92 → T93 → T94 / T95, savy T97 → T98,
modely T99 → T100 s T101, nakonec T102 a T103.

---

## T91 — Inventura a rozhodnutí

- `.gitignore`: `*.mx2`, `*.savc`, `*.fh2m`, `*.h2c`, `*.hxc`, `*.icn`, `*.til`, `*.pal` (velká i malá písmena) — **hotovo 2026-12-20**.
- Audit, kde kód předpokládá HoMM3 (`Terrain`, `h3objects.ts`, `catalog.ts`, `heroes.ts`, `TownInfo.faction`, UI texty,
  snapshot) → seznam změn pro T95.
- Tabulka mapování: terény HoMM2 → `Terrain`, frakce HoMM2 (rytíř, barbar, čarodějka, černokněžník, kouzelník, nekromant)
  → styly měst, hlavní objekty HoMM2 → třídy H3. Do `docs/H2_NOTES.md`.
- Zkopírovat mapy z `C:\Program Files\fheroes2\maps` do `local/maps/h2/` (gitem ignorováno).
- **Hotovo, když:** `H2_NOTES.md` má mapování a uživatel potvrdil rozhodnutí výše.

**Stav (2026-12-20):** hotovo až na rozhodnutí o savech — 2026-12-20 uživatel chce obojí (T105, T106). `H2_NOTES.md`: rozložení
`.mp2` ověřené na 97 mapách (hlavička 428 B, dlaždice 20 B, addony 15 B), terény podle indexu TIL → `Terrain`, frakce →
styly měst, audit herní nezávislosti; mapy zkopírované do `local/maps/h2/`.

## T92 — AGG, ICN a TIL

- `agg.ts`: tabulka souborů (SW i PoL; PoL přepisuje stejná jména), čtení položky podle jména.
- `icn.ts`: sprity ICN (RLE, paleta `KB.PAL`, průhlednost a stín) → RGBA; `TIL` dlaždice terénu.
- CLI `npm run agg -- list|icn|til <HEROES2.AGG> [--png dir]`, syntetické AGG/ICN v `builders.ts`.
- **Hotovo, když:** všechny ICN z obou AGG se dekódují bez chyby a vybrané sprity sedí se hrou.

**Stav (2026-12-20):** hotovo. Vše v jednom modulu `src/formats/agg.ts` (AGG, paleta, ICN, TIL — `icn.ts` zvlášť
nebylo třeba). Kontrolní součet jména: `hash = (hash << 5) + (hash >>> 25)` (sčítání, ne rotace). `npm run agg -- check`
na `HEROES2.AGG` + `HEROES2X.AGG`: 1 486 souborů, 885 ICN (15 765 snímků), 3 TIL, bez chyby. Suroviny, hory, města,
hrdinové, příšery, kouzla a dlaždice `GROUND32.TIL` vizuálně odpovídají hře. Testy `tests/agg.test.ts`,
`tests/local/agg.test.ts` (cesta `HWV_H2_DATA`, výchozí instalace fheroes2).

## T93 — Parser map `.mp2` / `.mx2`

- Hlavička (velikost 36–144, název, popis, hráči, podmínky výhry), dlaždice (index TIL → terén, zrcadlení), objekty přes
  ICN a addony (vrstvy), města a hrady, hrdinové, cedule, události, poklady s parametry.
- Syntetická mapa v `tests/builders.ts`, lokální test nad `local/maps/h2` (všech 97 map až na konec dat).
- **Hotovo, když:** 97/97 map bez chyby, pozice 3–5 objektů sedí s editorem fheroes2 (T96).

**Stav (2026-12-20):** hotovo až na srovnání pozic s editorem (čeká na T96). `src/formats/mp2.ts` čte hlavičku, dlaždice,
addony, tabulky měst a dolů, bloky měst a hrdinů až do posledního bajtu (97/97 map, `tests/local/maps.test.ts`), syntetická
mapa `buildMp2` a `tests/mp2.test.ts`. Aplikace mapu HoMM2 otevře (`?open=/local/maps/h2/Alteris.mp2`): terén, města se styly
H3 podle rasy, doly, majáky a hrdinové s barvou a rasou; ostatní objekty čekají na katalog T94.

## T94 — Katalog HoMM2

- Druh objektu podle ICN + snímku (doly, obydlí, navštěvovatelné, poklady, příšery, dekorace, stromy, hory…).
- Mapování na třídy H3 tam, kde ekvivalent existuje, jinak `h2:*`; `inspect stats --h2` → `OBJECT_STATS_H2.md`,
  `inspect coverage --h2`.
- **Hotovo, když:** každý objekt na 97 mapách má druh; známe pokrytí 3D modely před T99.

**Stav (2026-12-20):** hotovo. `src/formats/mp2objects.ts`: díly spritů z dlaždic a addonů se seskupí podle UID, druh
objektu z typu dlaždice (i pod střechou budovy, viz `H2_NOTES.md`), třída H3 nebo 9 nových tříd jen HoMM2 (300–308:
sfinga, Xanadu, věštírna, démonova jeskyně, hřbitov, altán, šaman, menhiry, objekt rozšíření), cesty a potoky jako
vlastnost dlaždice. `npm run inspect -- coverage local/maps/h2 --h2`: 97 map, 160 285 objektů, pokrytí 3D modely
**100 %** (náhradními modely H3 — vlastní tvary HoMM2 jsou T99/T100).

## T95 — Model a UI pro dvě hry

- `World.game`, `source: 'mp2' | 'fh2save'`; loader rozpozná `.mp2`/`.mx2`/`.sav`/`.savc` podle obsahu.
- Názvy terénů, frakcí a tříd hrdinů HoMM2 v UI, chybové hlášky (neznámá verze savu fheroes2), README.
- **Hotovo, když:** mapa HoMM2 se otevře v aplikaci a UI ukáže hru.

**Stav (2026-12-20):** hotovo. `World.game = 'h2'` a zdroje `mp2` / `fh2save` / `h2save` už byly z T93–T106; nově
`Hero.h2Race` a `TownInfo.h2Race` → v nabídce třídy HoMM2 (Rytíř, Barbar, Čarodějka, Černokněžník, Kouzelník, Nekromant)
a „Město rytířů“ … „Město nekromantů“, hrdina bez jména „Hrdina“; souhrn ukáže „Heroes II“. Chyba `fh2-version`
(neověřená verze savu fheroes2, která se nenačte), obecná chyba zmiňuje i soubory HoMM2, pole pro mapu bere `.mp2`/`.mx2`,
README má oddíl o HoMM2.

## T96 — Referenční sada HoMM2 (PC s hrou) 👤

Udělá uživatel na `C:\Prace` (fheroes2), výsledek do `local/reference/m7/` (gitem ignorováno), zkopírovat i na `C:\Dusan`.

| Co | Jak |
|---|---|
| verze fheroes2 | z hlavního menu nebo `changelog.txt` zapsat do `notes.txt` (dnes 1.1.14) |
| `h2a` | nová hra (Standard Game) na mapě The Price of Loyalty (`.mx2`), hned 1. den, save + screenshot + jméno hrdiny |
| `h2b` | po pár tazích: hrdina popojde, obsadí důl, sebere objekt (zapsat co a kde) |
| `h2c` | jiná mapa (`.mp2`, The Succession Wars), jiná frakce, město s pár budovami |
| `o2a`, `o2b`, `o2c` | totéž v původní HoMM2 (DOSBox, `GAMES\*.GM1`) na **stejných mapách** jako `h2a`–`h2c` — umožní porovnat oba formáty |
| pozice | u 3–5 objektů zapsat souřadnice z editoru fheroes2 |

- **Hotovo, když:** v `local/reference/m7/` jsou savy, screeny a `notes.txt`.

## T97 — Formát savů fheroes2

- Hlavička (`ff 03`, verze `"10032"`, mapa, název), komprese `.savc` vs `.sav`, pořadí sekcí (svět, dlaždice, objekty,
  hrdinové, hráči, datum) podle serializace ve zdrojích fheroes2 pro danou verzi → `docs/FH2SAVE_FORMAT.md`.
- **Hotovo, když:** popis sekcí je ověřený na savech z T96 a ze `%APPDATA%\fheroes2`.

## T98 — Čtení savů fheroes2

- `fh2save.ts`: terén a objekty ze savu (sebrané chybí), hrdinové s pozicí a armádou, hráči a hráč na tahu, datum,
  vlastníci dolů a měst; spojení s mapou `.mp2` podle jména souboru v hlavičce.
- Syntetický save v `builders.ts`, lokální test nad `local/reference/m7`.
- **Hotovo, když:** `h2a`, `h2b`, `h2c` se načtou, hrdinové stojí na pozicích ze screenů, sebraný objekt chybí,
  obsazený důl má vlastníka, terén sedí s mapou na 100 %.

**Stav (2026-12-20):** hlavička, datum a dlaždice se čtou přesně (formát v `FH2SAVE_FORMAT.md`), hrdinové na mapě
s pozicí, jménem, vlastníkem a třídou podle rasy, terén sedí s mapou na 100 %. Objekty se berou z původní mapy
(`?open=…h2b.sav&map=…SKIRMISH.MX2`), vlastníci dolů a měst ze savu (obsazený důl v h2b je modrý).
**Zbývá:** skrýt sebrané objekty — až mapa HoMM2 bude mít suroviny a truhly (T94).

## T99, T100 — Modely HoMM2

- 1. vlna podle četnosti (objekty bez ekvivalentu v H3) → ≥ 95 %, 2. vlna vzácné + města 6 frakcí zvenku + bytosti a
  hrdinové HoMM2 → ≥ 99 %; vše v galerii vedle spritu z AGG, schvaluje uživatel (👀 v `ASSETS.md`).

## T101 — Terén a 2D vzhled HoMM2

- Pláž a paleta HoMM2 v materiálu terénu, 2D vzhled (`?look=2d`) z TIL a ICN, minimapa s barvami HoMM2.

**Stav (2026-12-20):** hotovo až na 3D paletu. Krok 1 načte `HEROES2.AGG` (+ `HEROES2X.AGG`, i ze složky `DATA` a odkazem
`&lod=/local/h2data/HEROES2.AGG,/local/h2data/HEROES2X.AGG`); 2D vzhled i pohled shora kreslí terén z `GROUND32.TIL`
(se správným zrcadlením — bit 1 vodorovně), cesty, potoky, stíny a objekty z dílů ICN a hrdiny na koni podle rasy.
Minimapa a zástupné barvy mají průměrné barvy terénů HoMM2. **Nezměněno:** pláž je písek a 3D materiál terénu má barvy
H3 — pláž by potřebovala nový terén (formát odkazu `v1` je zmrazený), barvy 3D posoudí uživatel v T103.

## T102 — Sdílení a galerie

- Snapshot `v1` s mapou HoMM2 (zjištění 2: terény i třídy se vejdou), galerie se sprity HoMM2, 3 referenční pohledy.

**Stav (2026-12-20):** hotovo. Třídy 300–308 se do u8 třídy `v1` nevejdou → hlavička má příznak HoMM2 (bit 0 dříve
rezervovaného bajtu, starý dekodér ho přeskočí) a třídy jen HoMM2 se ukládají jako 232–240; hrdinové dostanou zpět rasu.
Zlatý odkaz H3 se nezměnil. 546 stanovišť na 97 mapách: medián 2 932, max 5 982 znaků (limit 8 192). Galerie zobrazí
sprite HoMM2, když se do pole DEF napíše jméno `.ICN` (načtené `HEROES2.AGG`). Tři referenční pohledy v `RENDER_3D.md`.

## T103 — Uzavření M7

- Kritéria na reálných datech: **M1** 3+ mapy HoMM2 bez chyby, objekty na dlaždicích z editoru; **M2** hrdinové, sebrané
  objekty, vlastníci ze savů fheroes2 i původní HoMM2; **M4** 3 referenční pohledy, export 8 192 px, ≥ 30 FPS na střední kvalitě.
- Odškrtat M7 v `ROADMAP.md`, `PROGRESS.md` přepnout na M8.
- **Hotovo, když:** uživatel potvrdí tabulku ověření.

**Tabulka ověření (2026-12-20, čeká na potvrzení uživatele 👤):**

| Kritérium | Jak ověřeno | Výsledek |
|---|---|---|
| M1: 3+ mapy HoMM2 bez chyby | `tests/local/maps.test.ts` nad `local/maps/h2` | ✅ 97/97 map do posledního bajtu |
| M1: objekty na dlaždicích | katalog T94, `inspect coverage --h2`, pohled shora s AGG proti hře | ✅ 160 285 objektů, 100 % s modelem; 2D z AGG odpovídá rozložení mapy · srovnání s editorem fheroes2 (T93) zbývá 👤 |
| M2: hrdinové ze savu fheroes2 | `h2a`–`h2c.sav` (`tests/local/saves.test.ts`) | ✅ pozice ze screenů, jména, barvy, rasa |
| M2: hrdinové ze savu původní hry | `o2a`–`o2c` | ✅ pozice, jména, vlastníci |
| M2: sebrané objekty | h2b, o2b, o2c spojené s mapou | ✅ h2b −6 (ruda 19,13), o2b −7 (dřevo 27,9), o2c −9; náhodné objekty určené ze savu |
| M2: vlastníci | fheroes2 tabulka obsazených objektů, původní hra vlajky | ✅ důl 20,12 v h2b modrý, drahokamový důl 30,9 v o2b modrý |
| M2: datum | fheroes2 hlavička; původní hra 29 B za jménem savu | ✅ o2a 1/1/1, o2b den 7, o2c den 2 — sedí se hrou (uživatel 2026-12-20) |
| M4: 3 referenční pohledy | `RENDER_3D.md`, „Referenční pohledy HoMM2“ | ✅ mapa 3D, mapa 2D z AGG, save fheroes2 |
| M4: export 8 192 px | `hwv.view.exportEquirect(8192)` na Alteris | ✅ 8 192 × 4 096, 16 MB |
| M4: ≥ 30 FPS na střední kvalitě | `&bench` na Alteris [81, 53], viditelné okno, GTX 1660 Ti (uživatel 2026-12-20) | ✅ FPS ⌀ 141,7 · 1% low 68,2 · snímek p95 7,8 ms, 1 263 objektů |
| Sdílený odkaz | `inspect snapshot --h2`, otevření odkazu | ✅ max 5 982 znaků, save h2b 1 406 znaků, otevře stejný záběr |

Zbývá mimo kritéria: barvy 3D terénu, `.fh2m` (T104). Modely HoMM2: T99 a T100 hotové 2026-12-20 (symbolické, finální z 3D programu přes klíče `h2.*` manifestu GLB).

**Rozhodnutí uživatele 2026-12-20:** M7 se odškrtne až po dokončení všech tasků (včetně T99, T100), ne jen po této tabulce.

**M7 uzavřen 2026-12-20:** T99 a T100 hotové, T104 přesunut do M9 (nice-to-have).
