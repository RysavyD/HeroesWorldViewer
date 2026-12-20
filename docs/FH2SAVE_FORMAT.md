# Savy fheroes2 (T97)

Ověřeno na savech fheroes2 **1.1.14, formát `10032`** (`local/reference/m7/h2a–h2c.sav` a `AUTOSAVE.sav`, 2026-12-20).
Zdrojový kód fheroes2 (GPL) slouží jen jako dokumentace pořadí polí, nic z něj nekopírujeme. Čte `src/formats/fh2save.ts`.

Vše je **big-endian**. Řetězec = `u32` délka + text v kódování jazyka hry (cp1250 u češtiny, „Není známo“).

## Hlavička (nekomprimovaná)

| pole | typ | poznámka |
|---|---|---|
| magie | `u16` `ff 03` | |
| verze text | řetězec | `"10032"` |
| verze | `u16` | 10032, musí se shodovat s textem |
| požadavky | `u16` | `0x4000` = potřebuje The Price of Loyalty |
| soubor mapy | řetězec | `SKIRMISH.MX2`, podle něj se páruje s mapou `.mp2` / `.mx2` |
| název, popis | řetězec × 2 | |
| šířka, výška | `u16` × 2 | |
| obtížnost, počet hráčů | `u8` × 2 | 6 |
| rasa a spojenci | 6 × (`u8`, `u8`) | |
| barvy království, pro lidi, pro počítač, náhodné rasy | `u8` × 4 | bitové masky barev (1 modrá, 2 zelená, 4 červená, 8 žlutá, 0x10 oranžová, 0x20 fialová) |
| podmínky vítězství a porážky | 12 B | |
| čas uložení | `u32` | unix |
| začít s hrdinou v hradu | `u8` | |
| verze hry | `u32` | 0 The Succession Wars, 1 The Price of Loyalty |
| den, týden, měsíc | `u32` × 3 | |
| jazyk, poznámky autora | `u8`, řetězec | |
| velikost dat po rozbalení, zabalená velikost | `u32` × 2 | zabalená velikost = zbytek souboru za 4 nulovými bajty |
| 4 B nuly, pak **zlib** (`78 9c`) | | |

## Svět (rozbalený, `World`)

`u32` šířka, `u32` výška, `u32` počet dlaždic a dlaždice po řadě. Dlaždice:

| pole | typ |
|---|---|
| index | `u32` (kontrola pořadí) |
| obrázek terénu | `u16` — stejný index jako v mapě `.mp2`, terén podle rozsahů (`h2Terrain`) |
| příznaky terénu (zrcadlení) | `u8` |
| průchodnost | `u16` |
| hlavní část objektu | vrstva `u8`, UID `u32`, ICN `u8`, snímek `u8` |
| typ objektu | `u16` (`MP2::MapObjectType`, 183 = hrdina) |
| mlha | `u8` (barvy, které dlaždici nevidí) |
| metadata | `u32` počet (3) + `u32` × počet |
| hrdina na dlaždici | `u8` index do pole hrdinů, `ff` = nikdo |
| cesta | `u8` |
| spodní a horní části objektů | 2 × (`u32` počet + části po 7 B jako výše) |
| vlastník lodi | `u8` |

Za dlaždicemi pole hrdinů: `u32` počet (73) a záznamy proměnné délky. Index 0 je zástupný „neznámý“ hrdina,
1–54 rasy po 9 (rytíř, barbar, čarodějka, černokněžník, kouzelník, nekromant), pak hrdinové kampaní a další zástupní.
Záznam obsahuje primární dovednosti, pozici (`i16` x, y), armádu, artefakty… a **jméno** následované **barvou vlastníka**
(`u8` bit, 0 = nikdo). `fh2save.ts` zatím hledá jen jméno a barvu; pozice bere z dlaždic (spolehlivější).

Dál následují města, království, zvěsti, události, obsazené objekty (`map_captureobj`), ultimátní artefakt, datum,
objekty se zprávami a seed. Pak `Settings`, výsledek hry a značka `ff 03`. **Zatím nečteno** (vlastníci dolů a měst,
sebrané objekty) — doplní další krok T98.
