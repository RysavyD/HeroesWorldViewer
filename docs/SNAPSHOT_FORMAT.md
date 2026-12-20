# Snapshot `v1` — formát sdíleného odkazu

Odkaz `https://heroesworldviewer.netlify.app/#v1=<data>` nese výřez světa v dohledu a kameru (T72, `src/model/snapshot.ts`).
Data jsou v **hashi** — prohlížeč je neposílá na server, Netlify je nevidí.

`<data>` = base64url (bez `=`) z **deflate-raw** (`CompressionStream('deflate-raw')`) z binárních dat níže. Limit délky
`<data>` je **8 192 znaků**; když se pohled nevejde, kodér zmenšuje dohled po 2 dlaždicích (nejméně na 8).

**Formát je zmrazený.** Test `golden v1 link still decodes` (`tests/snapshot.test.ts`) dekóduje pevný řetězec z 2026-12-17
a kontroluje, že kodér pro stejný svět zapíše stejné bajty (porovnává se před kompresí, protože výstup zlib se může mezi
prohlížeči lišit). Změna formátu = nová verze `v2`, dekodér `v1` zůstává.

## Bajty (little endian)

| Pole | Typ | Poznámka |
|---|---|---|
| magie | 2 × u8 | `48 57` („HW“) |
| verze | u8 | `1` |
| příznaky | u8 | bit 0 = svět z HoMM2 (T102), ostatní 0 |
| velikost mapy | u8 | 36–252 |
| úrovně | u8 | 1 nebo 2 |
| z | u8 | úroveň kamery |
| x, y | 2 × u8 | dlaždice kamery |
| yaw | u16 | desetiny stupně, 0 = sever, 0–3 599 |
| pitch | u8 | stupně + 128 |
| výška očí | u8 | × 20 (1,1 → 22) |
| dohled | u8 | dlaždice (uložený, po případném zmenšení) |
| FOV | u8 | stupně |
| denní doba | u8 | 0–254 = 0–1 (T77), 255 = výchozí odpoledne |
| název mapy | u8 délka + UTF-8 | nejvýš 60 bajtů |
| výřez x0, y0, w, h | 4 × u8 | dohled + 4 dlaždice (`CROP_MARGIN`) kolem kamery, oříznuto na mapu |
| terén | w·h × u8 | po řádcích; pak celé pole řek, pak celé pole cest (planárně, lépe se komprimuje) |
| řeky | w·h × u8 | 0 žádná, 1–4 |
| cesty | w·h × u8 | 0 žádná, 1–3 |
| počet šablon | u16 | šablony objektů bez duplicit |
| šablona | u8 třída, u16 podtřída, 6 B průchodnost, 6 B vstupy, u8 příznaky | příznak 1 = jezero (`avlflk*`, `heightmap.ts`); v HoMM2 třída 232–240 = třídy jen HoMM2 300–308 (− 68) |
| počet objektů | u16 | objekty s kotvou ve výřezu nebo až 7 vpravo / 5 pod ním (zasahují do výřezu) |
| objekt | u8 Δřádek, u8 sloupec, u16 šablona, u8 vlastník (255 = nikdo) | seřazeno po řádcích a sloupcích; Δřádek od předchozího objektu (první od y0), sloupec od předchozího v témže řádku, jinak od x0 |
| … město (třída 98, 77) | u8 frakce (255 = náhodná), u8 `0x80 \| opevnění \| kapitol << 2 \| cech mágů << 3` | 0 = bez údajů |
| počet hrdinů | u8 | hrdinové ve výřezu |
| hrdina | x, y, vlastník, třída (255), typ (255) | 5 × u8 |
| souhrn úrovně | ⌈size / 4⌉² × u8 | blok 4 × 4: převládající terén (dolní 4 bity) a počet hor 0–3 (horní 4 bity) |

## Co se z toho postaví

`decodeSnapshot()` vrátí běžný `World` (`source: 'snapshot'`), scéna se staví stejně jako ze savu:

- **výřez je přesný** — terén, řeky, cesty, objekty i hrdinové v absolutních souřadnicích, takže seedy modelů
  (hash x, y, z, třídy) a tedy stromy, skály a varianty jsou stejné jako v původním pohledu;
- **zbytek úrovně ze souhrnu** — terén bloků 4 × 4 a hory na středech bloků mimo výřez, jen pro prstenec horizontu
  (`terrain/horizon.ts` čte až 250 dlaždic daleko). Vzdálený obzor je tedy jen přibližně stejný;
- druhá úroveň (ta, kde kamera není) je skála; snímky spritů (`terrainFrame` …) se neukládají — 3D je nepotřebuje.

V odkazu nejsou herní soubory (LOD), jména hrdinů ani nic mimo dohled a souhrn.

## Velikost (T72, 2026-12-17)

`npm run inspect -- snapshot local/maps` (207 map RoE/AB/SoD, stanoviště všech hrdinů, dohled 24):

| | znaků |
|---|---|
| medián | 3 506 |
| 95 % | 5 283 |
| maximum | 5 834 |
| zmenšený dohled | 0 z 466 |

Bez rozdílového kódování pozic objektů byl medián 4 843 a 5 stanovišť se nevešlo (dohled zmenšen na 22).

## Interiér města (t1, M8 T113, 2026-12-20)

`#t1=<base64url>` — pohled z náměstí uvnitř města (`src/model/townlink.ts`). Mapa není potřeba, takže je odkaz
samostatný a krátký: 17 B bez komprese (deflate by ho prodloužil) → 23 znaků. Formát `v1` se nemění.

| Offset | Typ | Obsah |
|---|---|---|
| 0 | u8 | verze = 1 |
| 1 | u8 | příznaky (0 = HoMM3; HoMM2 interiér až v M9) |
| 2 | u8 | frakce 0–11 |
| 3 | u8 | barva vlastníka 0–7, 255 = nikdo |
| 4 | u64 LE | postavené budovy, bit = id v pořadí hry (`townbuildings.ts`) |
| 12 | u16 LE | yaw × 100 (0–35 999) |
| 14 | u8 | pitch + 128 |
| 15 | u8 | FOV ve stupních |
| 16 | u8 | denní doba × 250, 255 = výchozí odpoledne |

Při čtení se budovy normalizují (`normalizeBuildings`: nižší stupně, jen budovy dané frakce). Neplatný odkaz →
hláška jako u `v1` (T75). Zlatý řetězec v `tests/interior.test.ts`: Bašta s rychtou, krčmou, pevností, cechem 1
a stájemi kentaurů = `AQAB_6EEAEAAAAAAAACAS_8`.
