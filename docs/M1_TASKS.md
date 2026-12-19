# M1 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-14. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m1--skutečná-data-z-complete-edice--nasazení--2026-12-15).
Stav tasků odškrtávej zde, souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.

## Shrnutí analýzy

**Co už máme:** parser `.h3m` (RoE/AB/SoD), LOD + DEF dekodér, `npm run inspect` (jeden soubor),
billboard renderer, testy jen nad syntetickými daty. Nic z toho nebylo spuštěno nad skutečnými soubory.

**Revize kódu proti VCMI (bez herních dat):**

- `h3m.ts` — hlavička, hráči, podmínky výhry/prohry, předdefinovaní hrdinové, dlaždice, šablony
  a těla objektů odpovídají `CMapLoaderH3M`. Riziko je spíš v okrajových případech (vzácné typy
  objektů, WoG mapy, poškozené mapy) než v hlavní cestě.
- **Podezření na chybu — pořadí bitů v maskách šablon.** `templateFootprint()` (`src/model/world.ts`)
  bere pro sloupec `col` bit `1 << (7 - col)`, tj. kotevní sloupec (col 7) = **nejnižší** bit.
  Ve VCMI (`ObjectTemplate::readMap` + `isWithin`) odpovídá `usedTiles[i][j]` bitu `j` a posunu
  `X = 7 - j` od kotvy, tj. kotevní sloupec = **nejvyšší** bit (0x80). Tomu odpovídají i typické
  masky z map (jednodlaždicový objekt: visit `… 00 80`, block `… FF 7F`). Pokud se potvrdí, dnešní
  kód u skutečných map počítá šířku objektu špatně (např. 8 místo 1) a builder v `tests/builders.ts`
  (`… FC FC`) tu chybu jen zrcadlí. Řádky (bajt 5 = řádek kotvy) jsou v pořádku. → task **T4**.
- `def.ts` — formáty 0–3 odpovídají VCMI. Neřešené: hráčské barvy (indexy palety 224–231)
  a animace palety vody/lávy (patří do M4, v M1 jen zapsat).
- `assets.ts` — sprite hrdiny je natvrdo `ah00_`; Complete má kromě `H3sprite.lod`/`H3bitmap.lod`
  i `H3ab_spr.lod`/`H3ab_bmp.lod` (objekty z Armageddon's Blade) — UI to má zvládnout.
- `inspect.ts` — umí jen jeden soubor; pro průzkum desítek map chybí dávkový režim, striktní režim
  (dnes parser chybu „spolkne“ do `notes`) a výpis objektů/šablon/statistik.

**Rizika:**

1. Herní data jsou jen na jednom PC (`local/` není v gitu) → tasky označené 🎮 se dají dělat jen tam.
   Tasky 🧪 jdou kdekoli (syntetická data).
2. „Porovnat s editorem map“ je ruční krok — usnadní ho debug pohled shora (T11), aby šlo srovnávat
   obrázek vedle obrázku.
3. Netlify vyžaduje propojení repa pod účtem uživatele — to musí udělat člověk (T1).

**Architektonická rozhodnutí pro M1:**

- Nástroje pro průzkum zůstávají v `tools/` (Node, `--experimental-strip-types`, bez nových závislostí;
  PNG zapisujeme vlastním minimálním encoderem přes `node:zlib`).
- Výstupy průzkumu nad skutečnými daty jdou do `local/out/` (ignorováno). Do `docs/` jdou jen fakta:
  počty typů objektů, poznámky k formátům, názvy map — nikdy herní grafika ani bajty map.
- Testy nad skutečnými daty: samostatný vitest projekt `tests/local/`, který se **přeskočí**, když
  `local/maps` neexistuje → `npm test` projde na obou PC i na Netlify.
- Masky šablon dostanou jedno API (`templateTiles()`), které použije renderer, statistiky i budoucí
  rozmisťování 3D modelů (M3). Nikdo jiný bity masek nečte.

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T1 ✅ | Netlify deploy + deploy previews | — | — | S |
| T2 ✅ | Katalog tříd objektů (id → název, kategorie) | 🧪 | — | S |
| T3 ✅ | `inspect` v2: podpříkazy, dávka nad složkou, striktní režim, JSON | 🧪 | — | M |
| T4 ✅ | Masky šablon: ověřit pořadí bitů, `templateTiles()`, opravit builder | 🧪 + 🎮 ověření | — | S |
| T5 ✅ | `tools/lod.ts`: výpis LOD, export DEF → PNG, kontrola všech DEF | 🎮 | — | M |
| T6 ✅ | UI: načtení všech LOD z Complete (`H3ab_*`), pořadí, hlášky | 🧪 | T5 (zjištění) | S |
| T7 ✅ | Lokální regresní testy nad skutečnými mapami (`tests/local/`) | 🎮 | T3 | S |
| T8 ✅ | Průzkum map Complete + opravy parseru | 🎮 | T3, T7 | M–L |
| T9 ✅ | Statistika četnosti objektů → `docs/OBJECT_STATS.md` | 🎮 | T2, T3, T4 | S |
| T10 ✅ | Debug pohled shora (celá mapa, kotvy, masky, souřadnice) | 🧪 | T4 | M |
| T11 ✅ | Ověřit terén, řeky, cesty (zrcadlení, přechody, pobřeží) | 🎮 | T5, T10 | M |
| T12 ✅ | Ověřit pozici hrdiny, yaw, sprite hrdiny podle třídy | 🎮 | T10 | S |
| T13 ✅ | Uzavření M1: `H3M_NOTES.md`, ROADMAP, PROGRESS | — | vše | S |

Paralelně lze hned: **T1, T2, T3, T4**. Na PC s hrou pak T5 → T7 → T8; T10 kdekoli po T4.

---

## T1 — Netlify deploy + deploy previews ✅ (2026-12-15)

Hotovo: repo propojil uživatel ručně, produkce na https://heroesworldviewer.netlify.app.
Ověřeno `curl -I`: `/` má `X-Content-Type-Options: nosniff`, `/assets/*` má `immutable`; nasazený build
odpovídá `main`. `.nvmrc` sladěno na Node 24. Deploy previews z PR zatím neověřeny na testovacím PR.

**Kdo:** člověk (propojení účtu) + vývojář (ověření).

1. Uživatel: Netlify → *Add new site → Import from Git* → GitHub repo, větev `main`.
   Build nastavení se vezme z `netlify.toml` (nic neměnit v UI). Zapnout *Deploy Previews* pro PR.
2. Vývojář: ověřit, že build na Netlify projde (Node 24 z `netlify.toml`, `.nvmrc` sladit na stejnou verzi).
3. Ověřit hlavičky (`curl -I`): `/assets/*` má `immutable`, `/` má `nosniff`.
4. Přidat odkaz na produkční URL do `README.md` a `docs/PROGRESS.md`.

**Hotovo, když:** produkční URL otevře aplikaci, „Načíst demo svět“ funguje, testovací PR dostal náhled.

## T2 — Katalog tříd objektů ✅ (2026-12-15)

Hotovo: `src/model/h3objects.ts` (`OBJECT_CLASSES`, `objectClass`, `describeObject`, `isFlatClass`,
`isHiddenClass`), `OBJ` přesunuto z `h3m.ts`, renderer místo odhadnutých množin ptá katalog.
Ploché objekty jsou příznak `flat` (ne kategorie): magické terény + jezera 121, 126, 128, 177.
Ověřeno na obou referenčních mapách → `H3M_NOTES.md`, test `tests/h3objects.test.ts`.

**Proč:** statistika i debug pohled musí ukazovat „Mine / Pine tree“, ne „53 / 137“; v M3 se na katalog
navěsí generátory 3D modelů.

- Nový `src/model/h3objects.ts`: `OBJECT_CLASSES: Record<number, { name: string; category: Category }>`
  pro všechny třídy RoE/AB/SoD (podle výčtu `Obj` ve VCMI; jména tříd jsou fakta, ne herní data).
- `Category` = `'terrain-decor' | 'tree' | 'mountain' | 'water-decor' | 'resource' | 'artifact' |
  'mine' | 'dwelling' | 'town' | 'hero' | 'monster' | 'visitable' | 'hidden' | 'other'`.
- Přesunout `OBJ` konstanty z `h3m.ts` sem (h3m je importuje) a nahradit odhadnuté
  `TREE_CLASSES`/`MOUNTAIN_CLASSES` v `assets.ts` a `HIDDEN_CLASSES`/`FLAT_CLASSES` v `panorama.ts`
  dotazem na kategorii.
- Funkce `describeObject(cls, sub)` → čitelný text (u dolů/zdrojů i podtyp: „Mine: Ore“).

Zjištěno 2026-12-14: `MOUNTAIN_CLASSES` v `assets.ts` obsahuje třídu 135, ale na reálné mapě jsou
135 stromy (`AVLAUTR*`, `AVLSPTR*`) → v 360° pohledu se kreslí jako hory. Opravit v rámci T2.

**Hotovo, když:** test pokrývá pár známých tříd (5 artefakt, 53 důl, 98 město, 34 hrdina) a
mapování kategorií; renderer se chová stejně jako dřív na demo světě.

## T3 — `inspect` v2 ✅ (2026-12-15)

Hotovo: logika v `tools/inspect/lib.ts` (čisté funkce, test `tests/inspect.test.ts`), CLI `tools/inspect.ts`.
Parser: `parseH3m(data, { strict })` vyhazuje `H3mParseError` (offset, index objektu, třída, DEF),
`parseH3mDetailed` vrací i `endOffset`. Dávka: OK/FAIL/SKIP + souhrn, exit 1 při FAIL; HotA, `.h3c` a savy
bez nalezených hrdinů (HotA save) = SKIP. `templates` slučuje záznamy lišící se jen povolenými terény.
`stats` je hotové v základu (třída, u dolů/zdrojů/měst podtyp, DEF, kumulativní podíl) — T9 ho jen spustí
nad mapami a doplní váhu podle viditelnosti. Skript běží s `--experimental-strip-types` (od T5 kód nemá `enum`).
Na referenčních mapách: obě projdou striktně, za objekty zbývá 524 B (Zakopaný poklad) a 4809 B (Viking) — události.

Rozšířit `tools/inspect.ts` (případně rozdělit do `tools/inspect/*.ts`). Rozhraní:

```
npm run inspect -- <soubor|složka> [--strict] [--json local/out/x.json]
npm run inspect -- objects <mapa> [--class 53] [--near x,y,z,r]   # seznam objektů s pozicí, def, třídou, maskou
npm run inspect -- templates <mapa>                                # šablony + masky jako 8×6 ASCII
npm run inspect -- tiles <mapa> [--level 0] [--layer terrain|river|road|mirror]   # ASCII mapa
npm run inspect -- stats <složka> [--md docs/OBJECT_STATS.md]      # viz T9
```

- **Dávkový režim:** složka → rekurzivně `*.h3m` (a `.h3c` kampaně: zatím jen „přeskočeno“),
  pro každý soubor řádek `OK/FAIL/SKIP verze velikost úrovně #objektů #hrdinů` + souhrn.
  HotA a neznámé verze = `SKIP` s důvodem, ne pád.
- **Striktní režim:** parser dostane volbu `{ strict: true }` → chyba v těle objektu se vyhodí
  i s offsetem v souboru, třídou a indexem objektu (dnes se jen přidá do `notes` a parsování skončí).
  V dávce se striktní chyba počítá jako `FAIL`.
- Parser vrací i offset konce dat; dávka hlásí, když za objekty zbývá podezřele mnoho bajtů
  (události mapy čteme jen orientačně — nesmí to ale být stovky kB).
- Výstup s `--json` pro další zpracování (T7, T9).

**Hotovo, když:** syntetické mapy z `tests/builders.ts` projdou všemi podpříkazy (test volá funkce, ne CLI),
dávka nad složkou s jedním poškozeným souborem vypíše `FAIL` a skončí kódem ≠ 0.

## T4 — Masky šablon a obsazené dlaždice ✅ (2026-12-14)

Hotovo: chyba potvrzena a opravena, ověřeno na „Zakopaném pokladu“ → `H3M_NOTES.md`.

1. V `src/model/world.ts` zavést:
   ```ts
   interface TemplateTile { dx: number; dy: number; blocked: boolean; visitable: boolean } // dx,dy ≤ 0 vůči kotvě
   function templateTiles(t: ObjectTemplate): TemplateTile[]
   ```
   a `templateFootprint()` odvodit z ní. Bit pro posun `dx` (0 = kotevní sloupec) je `0x80 >> -dx`,
   řádek `dy` je bajt `5 + dy` — **dle VCMI, viz Shrnutí**.
2. Opravit `tests/builders.ts` (2×2 blok = `… 3F 3F`, ne `… FC FC`) a přidat testy:
   1×1, 2×2, 3×2 s visit v prostředku (důl), nesouvislá maska.
3. 🎮 Ověření na skutečné mapě přes `inspect templates`: jednodlaždicový zdroj musí mít masku jen
   v kotvě, důl 3×2 s visit dole uprostřed, město 5×3 (kotva = pravý dolní roh, vstup v dolní řadě).
   Výsledek zapsat do `docs/H3M_NOTES.md` (sekce „Masky šablon — ověřeno“).
4. Upravit komentář u `ObjectTemplate.passable` (dnes tvrdí „bit set = blocked“, ve skutečnosti 0 = blokováno).

**Hotovo, když:** testy procházejí, ověření na reálné mapě je zapsané, renderer na demo světě beze změny.

## T5 — `tools/lod.ts` ✅ (2026-12-15)

**Hotovo:** `check` nad HD Edition (Steam) i HotA (GOG) — 0 chyb, 10 DEF vizuálně zkontrolováno. Opraveno:
průhledné pozadí řek a cest (index 0 u DEF 0x45), prázdné `h3ab_*.lod` a zašifrovaný `HotA.lod` se přeskočí
s hláškou, `D32F` z HotA se počítá jako nepodporovaný formát. Zjištění v `H3M_NOTES.md` (sekce LOD a DEF).
Nástroje běží s `--experimental-strip-types` (Node 26 už nemá `--experimental-transform-types`), proto kód
nesmí používat `enum` ani parametrové vlastnosti (`erasableSyntaxOnly` v `tsconfig.json`).


**Stav 2026-12-15: nástroj hotový, chybí běh nad skutečnými LOD** (na PC `C:\Dusan` hra není, jen kopie
`local/reference/`). Hotovo: `tools/lod.ts` + `tools/lod/lib.ts`, `tools/png.ts`, buildery DEF (formáty 0–3)
a LOD v `tests/builders.ts`, test `tests/lod.test.ts`. Dekodér DEF hlásí u snímku `format`, `clipped`
a `overrun` (RLE čte za koncem dat → chyba v `check`). Zbývá na PC s hrou:

```
npm run lod -- check "<Data>/H3sprite.lod" "<Data>/H3bitmap.lod" "<Data>/H3ab_spr.lod" --json local/out/lod-check.json
npm run lod -- def "<Data>/H3sprite.lod" avlautr4 --png local/out/def      # ~10 DEF různých typů, porovnat se hrou
```

a výsledek (počty DEF, formáty, chyby, ořezané snímky) zapsat do `H3M_NOTES.md`.

```
npm run lod -- list <H3sprite.lod> [--filter "*.def"]
npm run lod -- def <lod> <jméno.def> --png local/out/def/       # všechny skupiny a snímky do PNG
npm run lod -- check <lod...>                                     # dekóduje všechny DEF, souhrn podle formátu
```

- Minimální PNG encoder (`tools/png.ts`, `node:zlib` deflate + CRC32) — žádná nová závislost.
- `check`: pro každý DEF typ, počet skupin/snímků, použité formáty 0–3, chyby; souhrn
  „N DEF, M chyb, formáty: …“. Snímky přesahující plátno (ořez v `decodeFrame`) počítat a hlásit.
- Volba `--shadows`/`--no-special` pro export, ať jdou vizuálně zkontrolovat stíny a průhlednost.

**Hotovo, když:** `check` nad `H3sprite.lod`, `H3bitmap.lod`, `H3ab_spr.lod` doběhne s 0 chybami
(nebo jsou chyby zapsané a opravené s testem), vizuálně zkontrolováno ~10 DEF různých typů
(terén, řeka, cesta, strom, hora, důl, město, hrdina, příšera, artefakt) proti hře/editoru.
Zjištění do `docs/H3M_NOTES.md` (sekce DEF/LOD).

## T6 — UI: všechny LOD z Complete ✅ (2026-12-15)

**Hotovo:** tlačítko „Složka Data“ (`webkitdirectory`), ze složky jen `*.lod`. Každý LOD se nejdřív ověří jen
z hlavičky a tabulky souborů (`lodTableEnd`, pár set kB) — prázdné `h3ab_*`, šifrovaný `HotA.lod` a
`H3bitmap.lod` bez DEF se vůbec nečtou celé (ušetří ~214 MB paměti u GOG HotA). `LodLibrary` řadí podle
`lodPriority` (SoD < AB < HotA < HotA jazyk < ostatní), stejné jméno souboru nahradí starý archiv.
Stav LOD ukazuje načtené archivy, přeskočené soubory s důvodem a DEF, které mapa používá a v LOD nejsou
(max. 10 + počet). Ověřeno v prohlížeči: složka `Data` z GOG HotA + save-2 + Viking → načte se
`HotA_lng.lod` a `h3sprite.lod`, 0 chybějících DEF, 360° pohled i pohled shora bez zástupných objektů.
Test: `tests/lod.test.ts` (`LodLibrary`).


- Výběr souborů i celé složky `Data` (`<input webkitdirectory>`), ze složky brát jen `*.lod`.
- Pořadí přednosti: `H3ab_spr.lod`/`H3ab_bmp.lod` nad `H3sprite.lod`/`H3bitmap.lod` (T5: v GOG HotA jsou
  `h3ab_*` prázdné a AB grafika je v `h3sprite.lod`; `HotA_lng.lod` přepisuje 82 jmen, `HotA.lod` je šifrovaný); `LodLibrary` dnes řadí podle pořadí přidání — udělat to explicitní.
- Hláška, když chybí `grastl.def` (už je) nebo AB grafika (mapa používá DEF, který v LOD není →
  seznam chybějících DEF v poznámkách, max. 10 + počet).
- Velké LOD (~80 MB) číst bez kopírování (`subarray`), ověřit spotřebu paměti v prohlížeči.

**Hotovo, když:** po výběru složky `Data` z Complete se reálná mapa vykreslí bez placeholderů
pro standardní objekty; test `LodLibrary` na přednost archivů.

## T7 — Lokální regresní testy nad skutečnými mapami ✅ (2026-12-15)

**Hotovo:** `tests/local/maps.test.ts` projde všechny `local/maps/**/*.h3m` (276, HotA přeskočí):
striktní parse, velikost, terén/řeky/cesty v rozsahu, objekty se šablonou a kotvou nejvýš 8 dlaždic za
okrajem, hrdinové na mapě. Bez složky se celý `describe` přeskočí (ověřeno s `HWV_MAPS=local/none`).
`npm run test:local` spustí jen tyto testy; s daty prodlouží `npm test` asi na minutu.


- `tests/local/maps.test.ts`: pro každý soubor v `local/maps/**/*.h3m` (pokud složka existuje)
  `parseH3m(…, { strict: true })` nesmí vyhodit, `objects.length > 0`, všechny objekty uvnitř mapy,
  každý objekt má šablonu, hrdinové na platných dlaždicích. Jinak `describe.skip`.
- Volitelně snapshot souhrnu (`local/out/maps.snapshot.json`, ne v gitu) pro detekci regresí.
- Skript `npm run test:local`; `npm test` lokální testy pustí taky, ale bez dat jen přeskočí.

**Hotovo, když:** na PC bez dat `npm test` projde a hlásí „skipped“, na PC s daty prochází nad všemi mapami.

## T8 — Průzkum map Complete a opravy parseru ✅ (2026-12-15)

**Hotovo:** 207 map RoE/AB/SoD z GOG HotA a HD Edition projde `inspect --strict` bez jediné opravy
parseru, včetně 15 map 144×144 s podzemím. Tabulka v `H3M_NOTES.md`. 69 map HotA = SKIP (M6).


1. Zkopírovat mapy z `<Complete>/Maps` do `local/maps/` (nejsou v gitu). Doplnit pár SoD/AB/RoE map
   z jiných zdrojů, pokud jsou po ruce; WoG mapy jen pokud „vyjdou zadarmo“.
2. `npm run inspect -- local/maps --strict` → každý `FAIL` analyzovat (offset, třída objektu, VCMI).
3. Každá oprava = vlastní commit s testem v `tests/` (syntetický builder reprodukuje strukturu,
   kvůli které parser padal). Builder rozšířit o potřebná těla objektů.
4. Výslednou tabulku (mapa, verze, velikost, úrovně, OK/FAIL) zapsat do `docs/H3M_NOTES.md`.

**Hotovo, když:** všechny mapy Complete (RoE/AB/SoD) projdou striktně, včetně obří mapy s podzemím.

## T9 — Statistika četnosti objektů ✅ (2026-12-15)

**Hotovo:** `docs/OBJECT_STATS.md` ze 207 map (485 774 objektů), tabulky podle třídy a podle DEF.
Návrh pořadí 20 skupin 3D modelů s pokrytím je v `ROADMAP.md` u M3. Vážení podle viditelnosti (volitelné)
neděláno — první dvě skupiny (hory, stromy) mají 37 %, pořadí by se nezměnilo.


- `inspect stats local/maps --md docs/OBJECT_STATS.md`: přes všechny mapy počet výskytů podle
  třídy (a u hlavních tříd i podtypu), kategorie z T2, počet map, ve kterých se vyskytuje,
  kumulativní podíl (pro cíl „70 % objektů v dohledu“ v M3). Druhá tabulka podle DEF jména
  (odhalí vizuální varianty: druhy stromů, hor).
- Volitelně vážit podle viditelnosti: objekty ve vzdálenosti ≤ R od hrdinů/měst (blíž realitě
  pohledu z první osoby).

**Hotovo, když:** `docs/OBJECT_STATS.md` existuje, je seřazený a z něj je odvozený návrh pořadí 3D modelů
(prvních ~20 položek) zapsaný do `ROADMAP.md` u M3.

## T10 — Debug pohled shora ✅ (2026-12-15)

Hotovo: tlačítko „Mapa shora“ nebo `?view=top`. Zem kreslí sdílený `src/render/ground.ts` (stejně jako 360° pohled),
celá úroveň v `src/render/topview.ts`, obsah dlaždice `src/model/tileinfo.ts` (`TileIndex`, `describeTile`, testy).
Překryvy: objekty, obsazené dlaždice / vstupy, kotvy, mřížka se souřadnicemi po 10, hrdinové; skryté objekty
(události, grál) jako fialové kosočtverce. Klik → „Vlastní místo“ v 360° pohledu, export PNG celé úrovně (1 dlaždice = 32 px).
Ověřeno na demo světě a na „Zakopaném pokladu“ (obě úrovně): tooltip sedí s `inspect objects` (Learning Stone 2,70; Ivor 2,67).

- Nový režim v UI (přepínač „Pohled shora“ nebo `?view=top`): celá úroveň mapy jako 2D canvas
  z existujícího `paintGround` (terén/řeky/cesty), přes ni objekty jako sprity (nebo placeholdery)
  na pozici kotvy, volitelně překryvy: mřížka se souřadnicemi, obsazené dlaždice (červeně),
  vstupní dlaždice (žlutě), kotva (tečka), hrdinové (barva hráče).
- Najetí myší → tooltip `x,y,z`, terén, objekty na dlaždici (třída, def, podtyp z T2).
- Klik na dlaždici → nastaví stanoviště 360° pohledu (užitečné hned i pro M5).
- Export obrázku celé mapy pro porovnání se snímkem z editoru.

**Hotovo, když:** na demo světě i syntetické mapě se zobrazí shora; souřadnice v tooltipu sedí s `inspect objects`.

## T11 — Terén, řeky, cesty ✅ (2026-12-15)

**Hotovo:** porovnáno se snímky ze hry na obou referenčních mapách, bez rozdílů a bez oprav. Význam bitů 6–7
`mirror` zjištěn na 207 mapách (bit 6 = pobřeží, bit 7 nikdy). Zjištění v `H3M_NOTES.md`. Editor map
k porovnání nebyl potřeba, snímky ze hry stačily.


- 🎮 Na 2–3 reálných mapách porovnat pohled shora (T10) se snímkem editoru: přechody terénů
  (snímek `terrainFrame`), zrcadlení (bity 0–5 v `mirror`), řeky a cesty včetně křižovatek.
- Zjistit význam bitů 6–7 `mirror` (pobřeží, „favourable winds“) a zapsat; voda u pobřeží.
- Pořadí vykreslování: terén → řeka → cesta → ploché objekty (`printPriority`) — ověřit proti editoru.
- Každá oprava s testem (např. výpočet zrcadlení na syntetické dlaždici, unit test funkce,
  která z `Tile` určí sprite + flip).

**Hotovo, když:** na referenčních mapách nejsou viditelné rozdíly proti editoru; zjištění v `H3M_NOTES.md`.

## T12 — Pozice hrdiny a směr pohledu ✅ (2026-12-15)

**Hotovo:** pozice hrdinů ze savů sedí se hrou, yaw ověřen v 360° pohledu, `src/model/heroes.ts`
(typ → třída → `AH00_`…`AH15_`) s testem `tests/heroes.test.ts`, ověřeno proti třídám v savech (16/16).
Ostatní hrdinové v 360° pohledu se kreslí spritem své třídy. Ověřeno na 2 mapách se savem; ruční porovnání
s editorem odpadlo (pozice v savu je přímo dlaždice hrdiny).


- 🎮 Mapa s hrdinou u známého objektu: v editoru zjistit dlaždici, na které hrdina stojí, a porovnat
  s `x - 1` z parseru (`inspect objects --class 34`). Stejně pro hrdinu ve vězení a náhodného hrdinu.
- Ověřit yaw: pohled na sever = objekty s menším `y` jsou před kamerou; kompas ukazuje správně;
  export PNG má střed v aktuálním směru.
- Sprite hrdiny podle třídy (`heroType` → třída → `AH00_`…`AH17_`); tabulku typů hrdinů → třída
  vzít z VCMI (fakta). Náhodný hrdina/neznámý typ → `ah00_`.

**Hotovo, když:** ověřeno na 2 mapách (zapsat do `H3M_NOTES.md`), test na převod `heroType` → DEF.

## T13 — Uzavření M1 ✅ (2026-12-15)

**Hotovo:** `H3M_NOTES.md` má všechny sekce, M1 odškrtnutý v `ROADMAP.md`, `PROGRESS.md` přepnuto na M2.
Kritéria: 207 reálných map včetně podzemí projde, objekty a hrdinové sedí se hrou, Netlify běží,
`OBJECT_STATS.md` existuje.


- `docs/H3M_NOTES.md` obsahuje: masky šablon, DEF/LOD zjištění, tabulku map z T8, terén/řeky/cesty,
  pozici hrdiny, otevřené otázky.
- Odškrtat M1 v `ROADMAP.md`, zapsat datum do `PROGRESS.md`, „Další kroky“ přepnout na M2.
- Ověřit kritéria „Hotovo, když“ z ROADMAP: 3+ reálné mapy včetně podzemí, objekty na správných
  dlaždicích, Netlify URL, seznam typů objektů podle četnosti.

## Otevřené otázky (k rozhodnutí uživatele)

- ~~Na kterém PC je instalace Complete a mapy?~~ Na PC s hrou je HD Edition (Steam), viz ROADMAP — tam poběží T5, T7, T8, T9, T11, T12.
- ~~Je k dispozici editor map?~~ Ano: `mapEditor.exe` (HD Edition) a `h3hota_maped.exe` (GOG HotA).
- Kampaně (`.h3c`, gzip s několika mapami) — chceme je v M1 alespoň rozbalit do jednotlivých map,
  nebo odložit? Návrh: odložit, v T3 jen hlásit `SKIP`.
