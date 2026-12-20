# Savy původní HoMM2 (T105, průzkum)

Ověřeno na savech HoMM2 Gold (Ubisoft, DOSBox) z `local/reference/m7`: `o2a.GX1`, `o2b.GX1` (Skirmish, Price of Loyalty)
a `o2c.GM1` (River Crossing, The Succession Wars), 2026-12-20. Formát není nikde popsaný; vše níže je z porovnání savů
s mapami `.mp2` / `.mx2`. Vše **little-endian**, bez komprese.

**Pozor:** `o2a` a `o2b` nejsou ze stejné hry (hrdinové v nabídce mají jiné náhodné hodnoty), takže to není rozdílový pár
jako u HoMM3. Stačilo to ale na rozložení.

## Rozložení

| úsek | `.GX1` (PoL) | `.GM1` (SW) | obsah |
|---|---|---|---|
| prefix | `ff ff ff ff` | — | jen PoL |
| šířka, výška | `u32` × 2 | `u32` × 2 | 36, 36 |
| hlavička mapy | od 12 | od 8 | kopie hlavičky `.mp2` (`5c 00 00 00`, název, popis…) beze změny |
| království | ~757 | ~24 400 | záznamy ~207 B se surovinami (`u32` × 7: dřevo, rtuť, ruda, síra, krystaly, drahokamy, zlato) |
| hrdinové | od 1949, **250 B** | od 1944, **236 B** | 54 hrdinů ras + kampaňoví, pořadí jako ve hře (Lord Kilburn = 0) |
| hrady | od 15 507, **100 B** | od 14 746, **100 B** | 72 záznamů, prázdné mají vlastníka `ff` |
| dlaždice | od 26 517, **12 B** | od 25 973, **12 B** | `šířka × výška`, terén sedí s mapou na 100 % (3/3 savy) |
| zbytek | 2 948 B | 6 959 B | dosud nečteno (obsazené objekty, události…) |

Offsety se mezi mapami liší; čtečka je má najít podle obsahu (jako u HoMM3), ne napevno.

### Hrdina (od začátku záznamu)

| offset | typ | význam |
|---|---|---|
| 7 | `u8` | vlastník (index, viz níže), `ff` = nikdo |
| 14 | 13 B | jméno |
| 27 | `u8` | rasa (0 rytíř, 1 barbar, 2 čarodějka, 3 černokněžník, 4 kouzelník, 5 nekromant) |
| 28 | `u8` | číslo hrdiny |
| 29, 33 | `u32` × 2 | **x, y** |
| 37, 41 | `u32` × 2 | cíl cesty (`ff…` = žádný) |
| 49 | `u8` | typ objektu pod hrdinou (`a3` hrad, `97` důl) |

### Hrad

`u8` pořadí, `u8` vlastník (`ff` nikdo), `u8` ?, `u8` rasa, `u8` x, `u8` y (vstup, shodný s tabulkou měst v mapě), …

### Dlaždice (12 B)

`u16` obrázek terénu (stejný jako v `.mp2`), `u8` ICN objektu, `u8` snímek, `u8` × 2 množství, `u8` ICN 2, `u8` snímek 2,
`u8` příznaky, `u8` **typ objektu** (`MP2::MapObjectType`; sebraná surovina zmizí), `u16` další addon.

## Otevřená otázka: barvy vlastníků

Vlastník hrdiny a hradu není přímo barva HoMM2. V River Crossing (mapa: červená = člověk, modrá a žlutá počítač)
má červený hrad 5,17 vlastníka `00`, modrý 13,32 `01` a žluté `02`. Ve Skirmish (modrá člověk, žlutá) modrá `00`, žlutá `01`.
Hypotéza: index do pořadí království, člověk první. Potvrdí barva vlajek ve hře (dotaz na uživatele).
