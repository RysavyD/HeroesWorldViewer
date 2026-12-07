# Formát savegamu HoMM3 — poznámky z průzkumu

Formát `.GM1` (SoD) není veřejně zdokumentovaný. Tady sbíráme ověřená fakta a hypotézy.
**Každé zjištění na skutečném savu sem zapiš (s verzí hry a názvem savu), ať ho má i druhý počítač.**

## Co víme (spolehlivé)

- Save je gzip stream; po rozbalení začíná magií `H3SVG`.
- Mapy `.h3m` jsou také gzip; formát je dobře popsán (VCMI `lib/mapping/MapFormatH3M.cpp`).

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

- [ ] Potvrdit magii a hlavičku na skutečném savu (SoD, Complete, HotA)
- [ ] Ověřit layout struktury hrdiny (souřadnice: stojí hrdina na `x` nebo `x-1`?)
- [ ] Najít pole dlaždic a jeho krok
- [ ] Najít seznam objektů (sebrané předměty, poražené příšery, vlajky dolů)
- [ ] HotA: odlišnosti (víc hrdinů, nové terény a objekty)
