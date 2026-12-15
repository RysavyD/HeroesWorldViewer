# Formát savegamu HoMM3 — poznámky z průzkumu

Formát `.GM1` (SoD) není veřejně zdokumentovaný. Tady sbíráme ověřená fakta a hypotézy.
**Každé zjištění na skutečném savu sem zapiš (s verzí hry a názvem savu), ať ho má i druhý počítač.**

## Co víme (spolehlivé)

- Save je gzip stream; po rozbalení začíná magií `H3SVG`.
- Mapy `.h3m` jsou také gzip; formát je dobře popsán (VCMI `lib/mapping/MapFormatH3M.cpp`).

## Ověřeno 2026-12-14 — HD Edition (Steam, SoD), mapa „Zakopaný poklad“ (RoE, 72×72×2), `save-1.gm1`

Save ze hry v 1. měsíci, 1. týdnu, 3. dni; po rozbalení 487 875 B. Ověřeno proti screenshotu ze hry.

- Magie `H3SVG` na offsetu 0. Hlavička mapy začíná na **0x2C**: `u32 verze` (0x0E = RoE), `u8`,
  `u32 velikost` (72), `u8 dvěÚrovně`, **`u16` délka názvu** (ne `u32` jako v h3m), název v cp1250,
  potom popis. Kolem 0x188 je název souboru mapy (`Buried Treasure.h3m`), kolem 0x305 název savu.
- **Pole hrdinů:** záznamy po **0x429 B** (ne 0x492), seřazené podle id hrdiny (0 = Orrin);
  v tomto savu začíná na 0x4F23F. Nalezeno 128 platných záznamů (id 0–127), za nimi jsou jiná data.
  Offsety uvnitř záznamu:

  | Offset | Typ | Význam | Ověření |
  |---|---|---|---|
  | +0x00 | i16 ×3 | x, y, z (−1 = hrdina není na mapě) | Ivor (2, 67, 0) stojí na cestě vlevo od svého města; **x je dlaždice, na které hrdina stojí** (žádné −1 jako v h3m) |
  | +0x06 | u8 | 1 = na mapě | 7 hrdinů na mapě |
  | +0x07 | u8, u8, u8, u8 | kopie x, y; z v horních bitech? | Merist (z=1) má na +0x0A `04` |
  | +0x14 | u8 | vlastník (0 = červený, 0xFF = nikdo) | Ivor 0, AI hrdinové 1–3 |
  | +0x1E | u8 | id hrdiny | = index v poli |
  | +0x1F | u8 | třída hrdiny (0 Knight … 15 Witch) | Ivor 2 Ranger, Alagar 3 Druid, Vokial 8 Death Knight, Aislinn 9 Necromancer, Voy 15 Witch |
  | +0x85 | i32 ×7 | typy jednotek v armádě (−1 = prázdný slot) | Ivor: 14, 19, −1, 14 |
  | +0xA1 | i32 ×7 | počty jednotek | Ivor: 20, 12, 0, 14 = kentauři, lesní elfové, kentauři (sedí se screenem) |
  | +0xBD | char[13] | jméno | |
  | +0x102 | u8 ×4 | útok, obrana, síla kouzel, znalosti | Ivor 2, 3, 1, 1 (sedí se screenem) |

- Původní heuristika (krok 0x492, jméno na +0x23, název mapy s `u32` délkou) na skutečném savu selhala;
  `h3save.ts` je od 2026-12-14 přepsaný podle tabulky výše (pole hrdinů se hledá podle jména a id = index).
- **Pole dlaždic se v savu nepodařilo najít.** Hledáno: terén i snímek terénu z původní mapy s krokem
  1–64 B, řádkově i po sloupcích — bez shody. Buď je uložené jinak (komprimované, jiné pořadí polí),
  nebo jinde. Zatím se terén bere z původní mapy (terén se během hry nemění).

## Ověřeno 2026-12-15 — HotA (GOG), mapa „Viking We Shall Go! (Allies)“ (SoD, 144×144×1), `save-2.GM1`

Save ze hry v 1. měsíci, 4. týdnu, 7. dni; po rozbalení 950 954 B. Ověřeno proti screenshotu (Ivor).
Mapa je v instalaci HotA jako `Maps\A Viking We Shall Go Allied.h3m`. **Od 2026-12-15 `h3save.ts` tento save čte**
(`HERO_LAYOUTS.HotA`): hlavičku mapy, 215 záznamů hrdinů, 10 hrdinů na mapě; `inspect` ukazuje formát `HotA`.

- Hlavička: magie `H3SVG`, ale mapa nezačíná na 0x2C jako u HD Edition. Na **0x5A** je `u32 velikost`
  (0x90), na 0x5E `u8 dvěÚrovně` (0), na 0x5F `u16` délka názvu (0x1C) a na 0x61 název.
  Před velikostí jsou bajty `00 1f 00 00 01` (u SoD tam je `u32 verze` a `u8`); význam `0x1f` je zatím nejasný.
  Verze mapy (0x1C = SoD) je na **0x40**, na 0x50 `u32 0xD7`. Parser hledá hlavičku HotA jen podle `u32 velikost`,
  `u8 dvěÚrovně` a `u16` délky názvu (bez verze těsně před ní).
- **Pole hrdinů:** záznamy po **0x488 B**. Seřazené podle id: Orrin (id 0) začíná na 0x9B8A2,
  pak RoE/SoD hrdinové 0–155 a za nimi hrdinové HotA (Corkes 156 … Haugir 214) — **215 záznamů bez děr**,
  id = index u všech (dřívější „díry“ u id 36 a 150 byla chyba hledání jmen). Za id 214 jsou jiná data.
  Třídy hrdinů jdou až do 23 (HotA: 18–19 Corkes…Astra = Cove, 20–21 Henrietta…Frederick = Factory, 22–23 Dhuin…Haugir).
- Offsety relativně k začátku záznamu (= kde jsou souřadnice). Vůči SoD je všechno za souřadnicemi
  posunuté o **+6 B**:

  | Offset HotA | (SoD) | Význam | Ověření |
  |---|---|---|---|
  | +0x00 | (+0x00) | i16 ×3 x, y, z | Ivor (57, 102, 0); vlevo od něj pila `AVMsawd0` (56,102), pod ní dřevo (54,103) |
  | +0x1A | (+0x14) | u8 vlastník | Ivor 3 (zelený, sedí se screenem) |
  | +0x24 | (+0x1E) | u8 id hrdiny | Ivor 21 |
  | +0x25 | (+0x1F) | u8 třída | Ivor 2 Ranger |
  | +0x8B | (+0x85) | i32 ×7 typy jednotek | 15, 19, 153, 19 |
  | +0xA7 | (+0xA1) | i32 ×7 počty | 84, 25, 3, 26 (sedí se screenem) |
  | +0xC3 | (+0xBD) | char[13] jméno | |
  | +0x108 | (+0x102) | u8 ×4 primární dovednosti | 6, 7, 5, 3 (sedí se screenem) |

- Na mapě v tomto savu (vlastník ≠ 255): Valeska (43,102), Adelaide (131,113), Ivor (57,102),
  Ayden (136,10), Calid (121,41), Ash (136,32), Isra (93,54), **Sir Mullich (128,90)**, Kilgor (114,40), Dargem (86,26).
- **Hrdina bez vlastníka (255) s platnou pozicí:** Thant (124,56) — na té dlaždici je truhla, vězení na mapě
  není. Hypotéza: hrdina v hospodě / poražený si nechává starou pozici → `h3save.ts` takové hrdiny vynechává
  (počet hlásí v poznámkách). Platí pro SoD i HotA; v save-1 žádný takový není.

## První pohled 2026-12-15 — save kampaně (HD Edition, `.cgm`)

- `kampan_start.cgm` a `kampan1.cgm` (SoD kampaň): gzip, po rozbalení 357 847 a 853 312 B.
- Magie **`H3SVC`** (místo `H3SVG` u jednorázové hry). Na 0x08 `u32 0x12`, pak nuly.
- Hlavička mapy na **0x2C** jako u SoD savu: `u32 verze` (0x0E), `u8`, `u32 velikost` (0x48 / 0x6C), `u8 dvěÚrovně`,
  `u16` délka názvu, název. Dál zatím nezkoumáno (T16). `h3save.ts` dnes `.cgm` nečte.

## Hypotézy, na kterých stojí `src/formats/h3save.ts` (NEOVĚŘENO na skutečném savu)

| Co | Hypotéza | Zdroj |
|---|---|---|
| Hlavička mapy | Někde v prvních ~4 kB je h3m-like hlavička: `u32 verze, u8, u32 velikost, u8 dvěÚrovně, string název` | odhad |
| Hrdinové | Pole 156 struktur `_Hero_` po 0x492 B; `+0 x i16, +2 y i16, +4 z i16, +0x22 vlastník u8, +0x23 jméno[13]` | layout `H3Hero` z HD-mod/ERA SDK (paměť hry) |
| Dlaždice | `size*size*levels` záznamů s pevným krokem, prvních 7 bajtů jako v h3m (terén, sprite, řeka, sprite, cesta, sprite, zrcadlení) | odhad (v paměti je `H3MapItem` 38 B) |
| Objekty | Zatím nečteme; berou se z původní `.h3m` mapy | — |

## Jak zkoumat

```
npm run inspect -- local/saves/hra.GM1
npm run inspect -- local/saves/hra.GM1 --find "Orrin"
npm run inspect -- local/saves/hra.GM1 --dump local/hra.bin
```

Tipy: udělej dva savy těsně po sobě s jediným krokem hrdiny a porovnej dumpy (`fc /b` nebo hex editor):
změní se souřadnice hrdiny → potvrdí offset a layout struktury.

## Otevřené otázky

- [x] Potvrdit magii a hlavičku na skutečném savu — SoD (HD Edition) ověřeno; Complete a HotA zbývá
- [x] Ověřit layout struktury hrdiny — viz výše; v savu je `x` dlaždice, na které hrdina stojí
- [ ] Najít pole dlaždic a jeho krok
- [ ] Najít seznam objektů (sebrané předměty, poražené příšery, vlajky dolů)
- [x] HotA: hlavička a pole hrdinů — zmapované výše a `h3save.ts` je čte (2026-12-15)
- [ ] HotA: nové terény a objekty v savu, pole dlaždic, HotA mapy (`.h3m` verze 0x20)
- [ ] Význam `1f 00 00 01` před velikostí mapy v HotA savu a `0xD7` na 0x50
