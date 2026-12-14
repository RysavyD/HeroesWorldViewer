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
- [ ] HotA: odlišnosti (víc hrdinů, nové terény a objekty)
