# M2 — rozpad na tasky pro vývojáře ✅ (uzavřeno 2026-12-16)

Analýza a návrh: 2026-12-15. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m2--savegamy-z-complete-edice--2026-12-16).
Stav tasků odškrtávej zde, souhrn milníku v `ROADMAP.md` a `PROGRESS.md`. Číslování navazuje na M1 (T1–T13).

## Shrnutí analýzy

**Co už máme:** `h3save.ts` čte ze savu hlavičku mapy a pole hrdinů ve dvou layoutech (SoD/HD Edition
0x429 B, HotA 0x488 B), ověřeno na `save-1.gm1` (HD Edition, Zakopaný poklad) a `save-2.GM1` (HotA, Viking).
Terén a objekty se berou z původní `.h3m` (`mergeSaveWithMap`). `inspect` umí `--dump` a `--find`.
UI má základní `<select>` hrdinů.

**Rychlá sonda při analýze (2026-12-15, ne ověřený formát):**

- Rozbalený save obsahuje **seznam záznamů objektů se jmény DEF**: `save-1` 680 jmen `*.def` mezi offsety
  ~0x431E2 a ~0x4AE03, `save-2` 881 jmen mezi ~0x8455E a ~0x8E656. Záznam vypadá jako šablona z h3m, jen
  jméno má **délku `u16`** (ne `u32`) a za jménem jsou rovnou maska průchodnosti/návštěvy, třída, podtyp…
- Šablony se v seznamu **opakují** (např. `AVWmon3.def` několikrát) → vypadá to spíš na seznam po objektech
  než na tabulku unikátních šablon jako v h3m. To je dobrá zpráva pro „stačí jen save“.
- V `save-2` jsou šablony **už určených měst** (`AVCtowx0`, `AVCstrx0`, `AVCcasx0`), zatímco mapa má náhodná
  města → ze savu půjde zjistit skutečný typ města (dnes se kreslí obecný hrad).
- Pole dlaždic se při hledání 2026-12-14 nenašlo (krok 1–64 B, viz `SAVEGAME_FORMAT.md`). Leží nejspíš před
  seznamem objektů, jako v h3m; hledat znovu s volnějšími hypotézami (jiné pořadí bajtů v záznamu, sloupce
  místo řádků, vrstvy terén/řeka/cesta zvlášť, záznam 38 B jako v paměti hry).

**Data:** referenční savy jsou v `local/reference/` na **obou PC** (na `C:\Dusan` jako kopie), takže tasky
nad savy jdou kdekoli. Nové savy (rozdílové páry, další mapy) umí vyrobit jen PC se hrou (`C:\Prace`).

- 💾 = potřebuje savy z `local/reference/` (obě PC)
- 🎮 = potřebuje hru (vyrobit nové savy) — jen `C:\Prace`
- 🧪 = jen syntetická data, kdekoli

**Rizika:**

1. Formát savu není zdokumentovaný nikde veřejně (VCMI savy ze hry nečte). Všechno se zjišťuje sondami
   a rozdílovými savy → odhady velikostí jsou nejistější než v M1.
2. Bez rozdílových savů (stejná hra, jediná změna) se stav objektů (sebrané, poražené, vlajky) hledá těžko.
   T15 je proto brzy a dělá ho člověk.
3. Cílová verze je Complete, ale máme savy z HD Edition (SoD) a HotA. Předpoklad: HD Edition ukládá jako
   Complete (SoD 3.2). Rozdíly zapisujeme, až je potkáme.

**Architektonická rozhodnutí pro M2:**

- Čtení savu zůstává v `src/formats/h3save.ts` (bez DOM). Každá nalezená sekce = samostatná funkce
  (`findTiles`, `readObjects` …) vracející data + poznámku pro UI, aby šlo hlásit „terén ze savu, objekty z mapy“.
- `World` se nemění: save naplní `tiles`, `objects`, `heroes` stejně jako h3m. Stav objektů (vlastník,
  určený typ) přibude jako volitelná pole `MapObject`.
- `mergeSaveWithMap` zůstává jako záloha: co ze savu nepřečteme, doplní mapa, a UI řekne, odkud co je.
- Zjištění o formátu jdou do `docs/SAVEGAME_FORMAT.md` (offsety, ověření na kterém savu), nikdy bajty savu.

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T14 ✅ | Nástroje na průzkum savu: mapa sekcí, `diff` dvou savů, hledání vzorů | 🧪 | — | S |
| T15 ✅ | Sada referenčních savů: rozdílové páry a další mapy (s podzemím) | 🎮 člověk | — | S |
| T16 ✅ | Mapa sekcí savu: hlavička, hráči, hráč na tahu, datum, hrdinové, objekty | 💾 | T14 | M |
| T17 ✅ | Pole dlaždic v savu: terén, řeky, cesty → `World.tiles` | 💾 | T16 | M–L |
| T18 ✅ | Seznam objektů v savu: šablony a pozice → `World.objects` | 💾 | T16 | M–L |
| T19 ✅ | Stav objektů: sebrané/poražené, vlastníci dolů a měst, určený typ měst | 💾 + T15 | T18 | M |
| T20 ✅ | „Stačí jen save“: svět jen ze savu, mapa jako záloha, hlášky v UI | 🧪 | T17, T18 | S |
| T21 ✅ | Výběr hrdiny v UI: skupiny podle hráče, popisky, výchozí hrdina hráče na tahu | 🧪 + 💾 ověření | (T16) | S |
| T22 ✅ | Builder syntetického savu (SoD i HotA) a testy `h3save.ts` | 🧪 | T16–T18 | M |
| T23 ✅ | HotA save: dlaždice a objekty ve variantě HotA | 💾 | T17, T18 | M |
| T24 ✅ | Uzavření M2: `SAVEGAME_FORMAT.md`, ROADMAP, PROGRESS | — | vše | S |

Hned paralelně: **T14, T15, T21**. Pak T16 → T17 a T18 (lze souběžně) → T19, T20, T23 → T22 → T24.

---

## ✅ T14 — Nástroje na průzkum savu

**Stav 2026-12-16:** hotovo, `npm run inspect -- save map|diff|find|strings`, testy `tests/inspect-save.test.ts`.

Rozšířit `tools/inspect` o podpříkaz `save` (logika v `tools/inspect/save.ts`, čisté funkce, test):

```
npm run inspect -- save map <save>                 # sekce s offsety: hlavička, hrdinové, šablony objektů …
npm run inspect -- save diff <save-a> <save-b>     # rozdílné rozsahy bajtů (sloučené, s kontextem)
npm run inspect -- save find <save> --hex "0c 00 41 56" | --u16 72 | --str "AVCtowx0"
npm run inspect -- save strings <save> [--min 4]   # řetězce s offsety (jména, DEF)
```

- `diff` musí zvládnout posun dat (vložené bajty): hlásit i „blok X se posunul o N B“.
- Výstupy do `local/out/`, nic z bajtů savu do `docs/`.

**Hotovo, když:** nad `save-1` a `save-2` vypíše mapu sekcí, kterou už známe (hlavička, hrdinové, oblast
šablon), a `diff` na dvou syntetických savech najde vložení i změnu.

## ✅ T15 — Sada referenčních savů (člověk na PC se hrou)

**Stav 2026-12-16:** části A a B hotové (`t15/hd/p1a`–`p5`, `t15/hota/h1a`–`h5` se snímky), `pod`, `hmap` a C zbývají.

Rozdílové savy: stejná hra, uložit, udělat **jednu** akci, uložit znovu. Ke každému savu „b“ snímek obrazovky
(PrtScn, uložit jako PNG se stejným jménem). Názvy savů jsou krátké, aby se vešly do okna hry.

**Kam s tím:** `C:\Prace\HeroesWorldViewer\local\reference\t15\hd\` a `…\t15\hota\` (složky už existují),
k tomu řádek na každý save do `local\reference\notes.txt` (mapa, hrdina, co se stalo). Pak celou složku `t15`
zkopírovat i na `C:\Dusan\HeroesWorldViewer\local\reference\`.

**Kde hra savy ukládá:**
- HD Edition: `Dokumenty\Ubisoft\Heroes of Might & Magic III - HD Edition\pref\games\`
- HotA (GOG): `C:\Program Files (x86)\GOG Galaxy\Games\Heroes of Might and Magic III - Horn of the Abyss\games\`
  (HotA dělá podsložku podle jména mapy)

**Část A — HD Edition**, nová hra (jeden hráč), mapa **Zakopaný poklad**, hrát za červeného, výchozí nastavení:

| Save | Co udělat před uložením |
|---|---|
| `p1a` | hned na začátku 1. dne, nic nedělat |
| `p1b` | jeden hrdina popojde **o jedno políčko** (klik na sousední dlaždici dvakrát); zapsat směr (např. „o 1 vpravo“) |
| `p2a` | dojít hrdinou **vedle** hromádky zdroje nebo truhly, nesebrat |
| `p2b` | sebrat ji (zapsat co a kolik) |
| `p3a` | dojít **vedle** slabé příšery |
| `p3b` | porazit ji (rychlý boj je v pořádku), zapsat jakou |
| `p4a` | dojít **vedle** neobsazeného dolu |
| `p4b` | obsadit ho (zapsat jaký) |
| `p5`  | **Konec tahu** a uložit hned na začátku dalšího dne |
| `pod` | (nepovinné) když najdeš podzemní bránu, projít jí do podzemí a uložit |

**Část B — HotA (GOG)**: totéž na mapě **A Viking We Shall Go! (Allies)**, savy `h1a` … `h5`, `pod`.
Navíc **jeden save z mapy HotA** (v seznamu map HotA, ne SoD), jméno `hmap`, hned 1. den — pro pozdější M6.

**Část C — kampaň**: v HD Edition začít kampaň SoD (Nová hra → Kampaň), uložit `k1a` hned na začátku
prvního scénáře a `k1b` po jednom kroku hrdiny. Savy kampaně mají příponu `.cgm`.

Dva savy kampaně už jsou: `kampan_start.cgm` a `kampan1.cgm` z HD Edition jsem zkopíroval do `t15\hd\`.

**Hotovo, když:** v `local/reference/t15/` je část A a B (aspoň páry 1–4), ideálně i C, zkopírované i na `C:\Dusan`.

## ✅ T16 — Mapa sekcí savu

**Stav 2026-12-16:** hotovo, hráči (`findSavePlayers`), hráč na tahu (`currentPlayerOf`) a datum (`findSaveDate`) v `h3save.ts`,
`World.players/currentPlayer/date`, `inspect save map` vypíše i hráče a datum. Ověřeno na 21 savech proti screenům
(datum, suroviny). Pole hrdinů v `kampan1.cgm` zůstává nenalezené (otevřená otázka).

- Pro save jednorázové hry (`H3SVG`) i kampaně (`H3SVC`, `.cgm`) — co mají společné a co kampaň přidává.
- Od hlavičky po konec: hlavička mapy, hráči (barvy, kdo je člověk, **hráč na tahu**), datum (den/týden/měsíc,
  na screenech je známé), hrdinové (hotovo), oblast šablon/objektů (sonda výše), co je mezi nimi.
- Pro každou sekci: začátek, délka nebo jak se najde (magie, počet + krok), ověření na obou savech.
- `h3save.ts`: `locateSections(data)` → offsety, použité dalšími tasky.

**Hotovo, když:** `SAVEGAME_FORMAT.md` má tabulku sekcí pro SoD i HotA save a `inspect save map` ji vypíše.

## ✅ T17 — Pole dlaždic

**Stav 2026-12-16:** hotovo, záznamy proměnné délky (`SAVEGAME_FORMAT.md`), 100 % shoda na SoD i HotA. Podzemí ověřeno na `p*` (72×72×2).

- Hledat terén z původní mapy (máme ji k oběma savům) s volnějšími hypotézami (viz Shrnutí): jiné pořadí
  polí v záznamu, `u16`/`u32` místo `u8`, sloupce místo řádků, vrstvy odděleně, záznam 38 B (`H3MapItem`).
- Ověřit i řeky, cesty, zrcadlení a podzemí (save s podzemím z T15).
- `readSaveTiles()` v `h3save.ts` → `World.tiles`; test s builderem (T22).

**Hotovo, když:** terén ze savu se na obou referenčních savech shoduje s mapou na 100 % dlaždic.

## ✅ T18 — Seznam objektů

**Stav 2026-12-16:** hotovo, `findSaveMap()` v `h3save.ts`; náhodné objekty jsou v savu určené, sebrané a poražené se vynechají (část T19).

- Rozluštit záznam objektu v oblasti šablon: `u16` délka + DEF, masky, třída, podtyp, … a hlavně **pozice**
  (x, y, z). Ověřit proti objektům z původní mapy (stejné šablony na stejných dlaždicích).
- Zjistit, jestli jsou v seznamu i objekty, které hra přidala (lodě, náhodné → určené) a jestli chybí sebrané.
- `readSaveObjects()` → `World.objects` (stejná `ObjectTemplate` jako z h3m, takže renderer se nemění).

**Hotovo, když:** objekty ze savu na obou referenčních savech odpovídají mapě (stejné šablony na stejných
dlaždicích, rozdíly vysvětlené), náhodná města mají určený typ.

## ✅ T19 — Stav objektů

**Stav 2026-12-16:** hotovo, `findOwnedArray` + `OWNED_ARRAYS` v `h3save.ts`: vlastníci dolů (s majáky), obydlí a měst
→ `MapObject.owner`, v pohledu shora v popisu dlaždice. Ověřeno: `p4a→p4b` a `h4a→h4b` přibude jeden důl hráče na tahu,
počty měst na hráče sedí se záznamy hráčů ve všech 20 savech, Stronghold v `h3a` červený jako na screenu.
Vlajky se zatím nekreslí (barvy hráčů na objektech jsou odložený nápad).

- Pomocí rozdílových savů z T15: co se změní, když objekt zmizí, když se změní vlastník dolu nebo města.
- `MapObject` dostane volitelné `owner` (barva vlajky) a renderer vlajku zatím jen zapíše do popisu dlaždice
  (barvy hráčů na objektech jsou odložený nápad po M1).

**Hotovo, když:** sebraný zdroj a poražená příšera ze savu zmizí, vlastník dolu odpovídá hře.

## ✅ T20 — „Stačí jen save“

**Stav 2026-12-16:** hotovo, save má přednost před mapou, `.cgm` se načte; ověřeno v prohlížeči jen se `save-1`. Lokální test `tests/local/saves.test.ts`.

- `loadWorldFile` u savu: když najde dlaždice i objekty, vrátí celý svět bez mapy; jinak jako dnes
  doplní z mapy a do poznámek napíše, co odkud je.
- UI: krok „Původní mapa“ jen jako volitelný doplněk; hláška, když save sám nestačí.
- Načíst i save kampaně (`.cgm`, magie `H3SVC`) — mapy kampaní jsou zabalené v `.h3c`, takže tam je
  „stačí jen save“ jediná rozumná cesta.

**Hotovo, když:** `save-1` i `save-2` se zobrazí bez `.h3m` a pohled je stejný jako s mapou.

## ✅ T21 — Výběr hrdiny v UI

**Stav 2026-12-16:** hotovo, `heroGroups`, `heroLabel`, `defaultHeroIndex` v `src/model/heroes.ts`. Výchozí je hrdina,
kterého má hráč na tahu vybraný ve hře; u mapy první hrdina barvy, kterou může hrát člověk. Ověřeno v prohlížeči na save-2.

- `<select>` se skupinami (`<optgroup>`) podle hráče v barvě hráče; popisek: jméno, třída, pozice, podzemí.
- Výchozí = hrdina hráče na tahu (z T16); dokud to nevíme, první hrdina lidského hráče, jinak první.
- Po změně se přegeneruje 360° pohled (už funguje), stav výběru přežije přepnutí 360°/shora.

**Hotovo, když:** na `save-2` (10 hrdinů, 5 hráčů) je seznam čitelný a výchozí je Ivor (na screenu je na tahu jeho zelený hráč).

## ✅ T22 — Builder syntetického savu a testy

**Stav 2026-12-16:** hotovo, `buildSave` v `tests/builders.ts` (SoD i HotA, kampaň, hlavička, dlaždice, šablony, objekty,
doly, obydlí, hráči, města, hrdinové, datum), testy `tests/h3save.test.ts`; staré ruční savy v `formats.test.ts` a
`h3save-hota.test.ts` zrušené. Lokální test nad savy bere i `.cgm` (24 savů).

- `buildSave({ layout: 'SoD' | 'HotA', heroes, tiles, objects })` v `tests/builders.ts` podle zjištěného formátu,
  gzip jako skutečný save. Testy `h3save.ts` jen nad builderem (CLAUDE.md: žádné skutečné savy v gitu).
- Lokální regresní test nad `local/reference/*.gm?` jako `tests/local/maps.test.ts` (přeskočí se bez dat).

**Hotovo, když:** testy pokrývají hlavičku, hrdiny, dlaždice a objekty v obou layoutech.

## ✅ T23 — HotA save

**Stav 2026-12-16:** hotovo. Posun `x` u příšer: HotA ukládá určenou příšeru s kotvou o dlaždici vpravo a šablonou, jejíž
jediná dlaždice je na dx = −1, takže příšera stojí na stejném místě jako v `.h3m` (ověřeno na `h3a` proti screenu).
`shiftedMonster` takovou šablonu vrátí na kotvu (x − 1, masky +1), aby seděl sprite ze SoD. Navíc oprava: savy `h1a`–`h5`
mají chybný CRC gzipu a prohlížeč z nich rozbalil jen 128 kB — `maybeGunzip` je teď rozbalí jako raw deflate celé.
Dlaždice a objekty HotA savu se čtou od T17/T18; nové terény a objekty HotA jen rozpoznáváme (grafika je v šifrovaném `HotA.lod`).

- Projít T17 a T18 na `save-2` (HotA, posun +6 B v záznamu hrdiny už známe). Nové terény a objekty HotA
  jen rozpoznat a označit (grafika HotA je v zašifrovaném `HotA.lod`, mapy HotA jsou M6).

**Hotovo, když:** `save-2` jde zobrazit bez mapy stejně jako `save-1`.

## ✅ T24 — Uzavření M2

**Stav 2026-12-16:** hotovo. „Hotovo, když“ z ROADMAP: 21 skutečných savů (2 mapy SoD, kampaň, HD i HotA, 1. den až 4. týden),
hrdinové na pozicích podle screenů, sebrané objekty zmizí, vlastnictví dolů a měst sedí s rozdílovými savy. Save přímo z Complete
nemáme — HD Edition bereme jako Complete (rozhodnuto 2026-12-15). Zbylé otevřené otázky v `SAVEGAME_FORMAT.md` zobrazení nebrání.

- `SAVEGAME_FORMAT.md`: ověřená fakta vs. hypotézy, uzavřené otevřené otázky.
- Odškrtat M2 v `ROADMAP.md`, `PROGRESS.md` přepnout na další milník.
- Ověřit „Hotovo, když“ z ROADMAP: 2+ reálné savy, hrdinové na pozicích, sebrané objekty zmizí, vlastnictví sedí.

## Otevřené otázky (k rozhodnutí uživatele)

- ~~Stačí savy z HD Edition a HotA místo Complete?~~ Ano, rozhodnuto 2026-12-15 (Complete ukládá jako SoD).
- ~~Kdo udělá rozdílové savy?~~ Uživatel podle návodu v T15 (2026-12-15).
- **Liší se save kampaně od savu jednorázové hry?** (otázka uživatele 2026-12-15) První pohled: save kampaně
  (`.cgm`) má magii `H3SVC` místo `H3SVG`, hlavička mapy je na stejném offsetu 0x2C a stejně stavěná
  (`kampan1.cgm`: RoE, 108×108, 2 úrovně). Dnes ho `inspect` odmítne jako neznámý formát. Zbytek (hrdinové,
  objekty, data kampaně) zjistí T16 → podporu `.cgm` přidat v T20.
