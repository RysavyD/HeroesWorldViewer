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
  `u16` délka názvu, název. Dlaždice a objekty stejné jako u jednorázové hry (viz níže), `h3save.ts` `.cgm` čte.

## Ověřeno 2026-12-16 — dlaždice a objekty (T17, T18), HD Edition i HotA

Ověřeno na 21 savech: `save-1`, `save-2`, rozdílové páry T15 z HD Edition (`p1a`–`p5`, Zakopaný poklad)
a z HotA (`h1a`–`h5`, Viking), dva savy kampaně (`.cgm`). Terén ze savu sedí s `.h3m` na 100 % dlaždic.

Mapa sekcí (`npm run inspect -- save map <save>`):

| Sekce | SoD (`p1a`) | HotA (`h1a`) | Kampaň (`kampan1.cgm`) |
|---|---|---|---|
| hlavička mapy | 0x2C | 0x5A | 0x2C |
| dlaždice | 0x5D5 | 0x9F2 | 0x6BE6 |
| šablony objektů | 0x432E5 (680) | 0x85116 (870) | 0x97A5E (520) |
| objekty | 0x4723D (1930) | 0x8F03B (3092) | 0x9D98A (2706) |
| hrdinové | 0x4F33F | 0x9C22D | nenalezeno (T16) |

Dlaždice a objekty leží hned za sebou, začátek dlaždic se hledá od hlavičky mapy.

**Dlaždice:** `size²·levels` záznamů **proměnné délky**, řádek po řádku, nejdřív povrch:

| Offset | Typ | Význam |
|---|---|---|
| +0 | 7 × u8 | jako v h3m: terén, sprite, řeka, sprite, cesta, sprite, zrcadlení (bity 0–5 shodné s mapou) |
| +7 | 11 B | stav hry (zatím nerozluštěno, bity 6–7 zrcadlení se liší od mapy) |
| +18 | u32 | počet odkazů `n` |
| +22 | n × 4 B | `u16 index objektu`, `u8`, `u8` (druh vztahu objektu k dlaždici: blokuje, vstup, kreslí se …) |

**Šablony:** `u32 počet`, pak `u16 délka` + jméno DEF a 33 B: `u8 šířka`, `u8 výška`, 4 masky po 6 B
(maska 2 = průchodnost jako v h3m, maska 4 = vstupy), `u16 třída`, `u32 podtyp`, `u8 plochý`.
Šablon je víc než v mapě: náhodné objekty jsou už **určené** (náhodné město → konkrétní hrad,
náhodný zdroj → zlato, náhodná příšera → konkrétní příšera s vlastním DEF).

**Objekty:** `u32 počet`, pak 5 B na objekt: `u8 x`, `u8 y`, `u8 z`, `u16 index šablony`. Pořadí a pozice
jsou stejné jako v `.h3m` (index objektu = index v mapě). **Sebraný nebo poražený objekt v seznamu zůstává**,
jen na něj přestane odkazovat dlaždice (p2a → p2b: zmizel jediný odkaz na objekt 1272 = sebraný zdroj).
`h3save.ts` proto bere jen objekty, na které odkazuje aspoň jedna dlaždice; lodě nemají odkaz nikdy
a berou se vždy.

Ve HotA savu mají náhodné příšery z mapy Viking (82 z nich) `x` o 1 větší než v `.h3m` (u SoD savu žádný rozdíl).
Zřejmě jiná šířka spritu konkrétní příšery proti `AVWmon*`; ověřit vizuálně.

## Ověřeno 2026-12-16 — hráči, hráč na tahu, datum (T16)

Ověřeno na stejných 21 savech; suroviny a datum porovnány se screeny `p5` (HD) a `h5` (HotA).

| Sekce | SoD (`p1a`) | HotA (`h1a`) | Kampaň (`kampan1.cgm`) |
|---|---|---|---|
| hráči | 0x4DE7C (8 × 0x8F B) | 0x96F12 (8 × 0x95 B) | 0xA1AF6 (8 × 0x8F B) |
| datum | 0x70852 | 0xD921E | 0xC432B |

Pořadí v souboru: … objekty → (nerozluštěno) → **hráči** → (nerozluštěno) → hrdinové → **datum** hned za polem hrdinů.

**Hráči:** 8 záznamů za sebou (barvy 0–7), SoD 0x8F B, HotA 0x95 B (HotA má 6 B navíc až na konci).
Hledá se podle barev 0–7 a kontroly seznamů hrdinů a měst (`findSavePlayers`).

| Offset | Typ | Význam | Ověření |
|---|---|---|---|
| +0x00 | u8 | barva (= index) | |
| +0x01 | u8 | počet hrdinů | |
| +0x02 | u8 | **vybraný hrdina** (typ, 0xFF = žádný) | má ho jen hráč na tahu: save-2 zelený → Ivor (sedí se screenem), `p*` Clancy, `h*` Tyraxor (sedí s `h5`) |
| +0x03 | u8 × 8 | typy hrdin hráče, 0xFF = prázdné | sedí s vlastníky v poli hrdinů |
| +0x0B | u8 × 2 | dva další typy hrdinů (nabídka v hospodě?) | hypotéza |
| +0x0E | u8 | 3 = člověk, 0–2 = počítač (typ AI?) | v každém z 21 savů přesně jeden hráč se 3, vždy ten na tahu; **hypotéza** |
| +0x18 | u8 | počet měst | |
| +0x1A | u8 × 48 | indexy měst, 0xFF = prázdné | |
| +0x62 | i32 × 7 | suroviny: dřevo, rtuť, ruda, síra, krystaly, drahokamy, zlato | `p5`: 15, 13, 22, 10, 10, 10, 17 940; `h5`: 38, 15, 34, 15, 15, 15, 24 700 (sedí se screeny) |

**Hráč na tahu** (`currentPlayerOf`): hráč s vybraným hrdinou, jinak jediný člověk. Samostatný bajt „hráč na tahu“
se nenašel; u savu jednoho hráče je to vždy člověk, u hotseatu zatím neověřeno.

**Datum:** `u16 den, u16 týden, u16 měsíc` (od 1) kousek za polem hrdinů. Před ním je blok `00 08 ?? ?? ?? ?? ?? 7F ?? ?? ??`
(SoD `00 08 2d 00 3a 00 00 7f 01 00 00`, HotA `00 08 ff ff ff ff ff 7f 00 02 00`, význam neznámý), podle kterého
se datum hledá (`findSaveDate`). save-1 m1 t1 d3, save-2 m1 t4 d7, `p5`/`h5` m1 t1 d2 — vše sedí se screeny.

## Ověřeno 2026-12-16 — vlastníci dolů, obydlí a měst (T19), příšery v HotA (T23)

Tři pole objektů s vlajkou, záznamy **v pořadí seznamu objektů** (index k = k-tý objekt dané třídy). Hledají se podle
pozic objektů ze savu (`findOwnedArray`), protože velikosti záznamů se mezi SoD a HotA liší.

| Pole | Třídy | Kde | Záznam SoD | Záznam HotA | Obsah |
|---|---|---|---|---|---|
| doly | 53, 220, **42 maják** | za objekty (po textech událostí) | 8 B | 0x3E B | +0 vlastník, +1 druh suroviny, … poslední 3 B x, y, z (vstup, kotva − 1 u dolu) |
| obydlí | 17, 20 | hned za doly, `u16` počet | 0x4B B | 0x4B B | +0 vlastník, +1 třída, +2 podtyp, +0x0F x, y, z (kotva) |
| města | 98 | hned za hráči, `u8` počet | 0x1A1 B | proměnná (jméno s `u16` délkou) | +0 index, +1 vlastník, +4 frakce, +5 x, y, z (vstup, kotva − 2), SoD jméno na +0x49 |

Ověření: `p4a → p4b` (obsazen Rudný důl 70,58) změní jen bajt vlastníka 0xFF → 0; `h4a → h4b` totéž v HotA.
Počty měst podle vlastníka sedí s +0x18 záznamů hráčů ve všech 20 savech. Majáky jsou v poli dolů (mapa Viking: 57 dolů + 1 maják).
Ostatní objekty s vlajkou (loděnice, posádky) zatím nehledáno.

**Příšery v HotA savu (T23):** určená náhodná příšera má kotvu x + 1 proti `.h3m` a šablonu s jedinou dlaždicí na dx = −1,
takže stojí na stejném místě (`h3a`: gnoll na 82,30, na screenu 1 vpravo a 2 nahoru od Tyraxora na 81,32). `h3save.ts`
takovou šablonu posune zpět (`shiftedMonster`), aby seděl sprite ze SoD. 82 příšer v `h1a`–`h5`, 30 v save-2.

**Gzip HotA savů `h1a`–`h5`:** chybný CRC32 v patičce (ISIZE sedí). Řeší `maybeGunzip` (raw deflate bez kontroly).

## Ověřeno 2026-12-17 — budovy měst (T63)

V záznamu města jsou za sebou dvě pole budov `u64` v pořadí budov hry (VCMI `BuildingID`, stejné v paměti hry):
**postavené** a **postavené včetně odvozených nižších úrovní** (cech mágů 3 ⇒ 1 a 2, radnice ⇒ obecní dům). Čte se to druhé.

| Hra | Kde | Ověřeno |
|---|---|---|
| SoD / HD Edition | +0xC4 a +0xCC (záznam 0x1A1 B) | save-1, p1a–p5, 2× kampaň: 124 měst |
| HotA | 0x59 B za koncem jména (`u16` délka na +0x46, text od +0x48) | save-2, h1a–h5: 340 měst |

Bity, které model města potřebuje: 0–4 cech mágů 1–5, 7 pevnost, 8 citadela, 9 hrad, 10 obecní dům (je vždy), 11 radnice,
12 městská radnice, 13 kapitol, 30+ obydlí. Frakce je na +4.

Ověření bez rozdílových savů: na všech 464 městech z 21 savů projde kontrola „postavené ⊆ odvozené, obecní dům je, nic nad
obydlími“ (bit 23 bývá jen v postavených — dvě města hradu v kampani, význam neznámý, kontrola ho toleruje),
a neutrální města, na která nikdo nesáhl, mají stejné budovy jako v `.h3m`. Například Věž [89, 82] ve Vikingovi má v mapě
i v savu hrad, kapitol a cech mágů 5; v Zakopaném pokladu má peklo [22, 45] cech 3, radnici a žádnou pevnost. Mapa je ve
starším stavu, save-2 je o několik týdnů dál (barbar Oslo [86, 34] má hrad i kapitol). Když první pole na očekávaném místě
neprojde kontrolou, `readSaveTown` hledá první vyhovující dvojici v záznamu (`h3save.ts`, `TOWN_RECORD`).

## Ověřeno vs. hypotéza (uzavření M2, 2026-12-16)

Vše, co `src/formats/h3save.ts` čte, je ověřené na skutečných savech (21 savů: HD Edition, HotA, 2× kampaň; lokální test
`npm run test:local`) a syntetický save z `buildSave` (`tests/builders.ts`) ho kopíruje pro testy v gitu (`tests/h3save.test.ts`).

| Co | Stav | Kde ověřeno |
|---|---|---|
| gzip, magie `H3SVG` / `H3SVC`, hlavička mapy (SoD 0x2C, HotA 0x5A) | ověřeno | všechny savy |
| dlaždice, šablony, objekty, sebrané/poražené | ověřeno | 100 % terénu, p2a→p2b, p3a→p3b |
| hrdinové (SoD 0x429 B, HotA 0x488 B) | ověřeno | screeny save-1, save-2; kampaň od opravy jména s tečkou |
| hráči, hráč na tahu, datum, suroviny | ověřeno | screeny p5, h5, save-1, save-2 |
| vlastníci dolů, majáků, obydlí, měst | ověřeno | p4a→p4b, h4a→h4b, počty měst |
| budovy měst (opevnění, kapitol, cech mágů) | ověřeno | 464 měst ve 21 savech, shoda neutrálních měst s `.h3m` |
| bajt +0x0E hráče = 3 → člověk | **hypotéza** | v každém savu jeden člověk; hotseat neověřen |
| Complete = HD Edition (SoD) | **předpoklad** | rozhodnuto 2026-12-15, save z Complete nemáme |

Původní odhady z paměti hry (záznam hrdiny 0x492 B, jméno na +0x23, název mapy s `u32` délkou) na skutečném savu neplatily
a z kódu zmizely; `u32` délka názvu se v hlavičce dál přijímá.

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
- [x] Najít pole dlaždic — záznamy proměnné délky (2026-12-16)
- [x] Najít seznam objektů a sebrané/poražené (2026-12-16); vlastníci dolů, obydlí a měst (T19, 2026-12-16)
Zbylé otevřené otázky nebrání zobrazení světa (M2 uzavřen 2026-12-16), řešit až bude potřeba:

- [ ] Význam 11 B stavu dlaždice a dvou bajtů v odkazu na objekt
- [x] Kampaň `kampan1.cgm`: pole hrdinů nenalezeno — kvůli jménu „Gen. Kendal“ s tečkou, opraveno (2026-12-16)
- [x] HotA: hlavička a pole hrdinů — zmapované výše a `h3save.ts` je čte (2026-12-15)
- [x] HotA: pole dlaždic a objekty (T17, T18, T23)
- [ ] HotA: nové terény a objekty jen rozpoznat a nakreslit (grafika v šifrovaném `HotA.lod`), HotA mapy `.h3m` 0x20 → M6.
  Částečně (2026-12-17, T83): dlaždice savu berou terén ≤ 11, záznam města frakci ≤ 11, HotA save se spojí s HotA mapou
  (syntetické testy). Ověření na skutečných savech z HotA map (`hm1a`, `hm1b`, `hm2`) čeká na T82.
- [x] Hráči, hráč na tahu, datum (2026-12-16, T16)
- [ ] Bajt +0x0E záznamu hráče (3 = člověk?) ověřit na hotseatu nebo savu se dvěma lidmi
- [ ] Vlastníci dalších objektů s vlajkou (loděnice, posádky) a barvy vlajek v rendereru (odložený nápad)
- [ ] Význam `1f 00 00 01` před velikostí mapy v HotA savu a `0xD7` na 0x50
