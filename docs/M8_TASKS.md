# M8 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-20. Zdroj cílů: [ROADMAP.md](ROADMAP.md#m8--pohled-uvnitř-hradu-přidáno-2026-12-15).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M7 (T91–T106).

## Shrnutí analýzy

**Co už máme (main 5051b1b):**

- **Savy HoMM3 (SoD i HotA)** čtou celé pole budov města: `readSaveTown()` v `h3save.ts` najde dvě `u64` (postavené
  a postavené včetně nižších stupňů, pořadí VCMI `BuildingID`, ověřeno na 55 městech). Do modelu se ale propíše jen
  zhuštěný `TownInfo` (`townFromBuildings`: opevnění, kapitol, cech mágů) — celé pole se zahodí.
- **Mapa `.h3m`:** vlastní budovy města jsou 6 B postavených + 6 B zakázaných v pořadí mapy; převod `h3mBuildings()`
  zná jen 13 bitů (radnice, opevnění, krčma, cech), obydlí, tržiště, kovárna, sklad, loděnice ani speciální budovy ne.
  Město bez vlastních budov má jen příznak „má fort“; výchozí budovy si hra dopočítá až při startu hry.
- **Pohled zvenku (T63, T88):** `towns.ts` má styly 12 frakcí (materiály, střechy, věže, palisády), `townview.ts`
  natočení na bránu, `viewpoint.ts` stanoviště typu město. Na tom se dá stavět (materiály, styl frakce).
- **Reference ze hry:** obrazovky měst SoD a Soutoku jsou v GOG HotA i HD Edition — pozadí `TB??BACK.pcx`
  v `h3bitmap.lod` (9 frakcí), budovy `TB????.def` v `h3sprite.lod` (≈ 360 DEF). Města HotA (Přístav, Továrna, Bulwark)
  jsou v zašifrovaném `HotA.lod` → jen screeny uživatele. Grafika HoMM2 (`TWN*.ICN`, `TOWNBKG*.ICN`) je v AGG, ale
  HoMM2 interiér je v M9.

**Zjištění, která mění zadání:**

1. **Budovy se liší frakci od frakce i u společných typů** (grál, tržiště, cech mágů) → podle rozhodnutí uživatele
   vlastní model pro každou budovu každé frakce, ne společné typy obarvené stylem. To je zhruba 20 modelů na frakci,
   ≈ 240 modelů pro 12 frakcí → modely po vlnách, frakce po frakci, každá vlna se schvaluje v galerii.
2. **Pole budov je v modelu potřeba celé** → `TownInfo.buildings` (seznam ID v pořadí VCMI), společný pro mapu i save.
3. **Pro mapu je nutný úplný převod pořadí bitů `.h3m` → herní ID** (podle VCMI `CMapLoaderH3M`, včetně HotA) a pevné
   výchozí budovy pro město bez vlastních budov.
4. **Sdílený odkaz `v1` je zmrazený** → interiér dostane vlastní krátký odkaz `#t1=` (frakce, budovy, kamera).

**Značky:**

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje mapy nebo savy z `local/`
- 🎮 = PC s hrou (`C:\Prace`, GOG HotA, HD Edition)
- 👤 = rozhoduje nebo kontroluje člověk

**Rizika:**

1. **Objem modelů (≈ 240)** → vlny po frakcích, první frakce (Bašta) ustálí konvence (měřítko, sloty na náměstí, stupně
   radnice / cechu / hradeb), další vlny je jen použijí. Pokud se schvalování zadrhne, lze M8 uzavřít s frakcemi SoD
   a HotA dokončit samostatně.
2. **Rozpočet JS** (≤ 1 MB gzip): interiér a modely každé frakce jako líný `import()` až při vstupu do města.
3. **Výkon uvnitř** (všechny budovy plně postaveného města najednou, blízko kamery) → instancování, LOD podle kvality,
   cíl stejný jako M4: ≥ 30 FPS na střední kvalitě.
4. **HotA budovy** (Přístav, Továrna, Bulwark) — čísla speciálních budov a jejich význam ověřit na savech a screenech (T109).

**Architektonická rozhodnutí pro M8 (potvrdil uživatel 2026-12-20):**

- **Kruhové náměstí:** kamera stojí uprostřed, budovy v prstenci kolem ní, za nimi hradby podle opevnění, uprostřed kašna
  nebo socha. Vlastní kompozice, ne kopie herní obrazovky města.
- **Každá budova má pevný slot** podle typu (radnice, cech, obydlí 1–7…), takže přidání budovy nehýbe ostatními.
  Vylepšená budova (obydlí, radnice, cech) nahradí model ve stejném slotu.
- **Okolí za hradbami je stylizované podle frakce** (podloží, horizont, např. láva u Pekla, bažina u Tvrze), ne skutečná
  mapa kolem města — měřítko uvnitř je jiné.
- **Samostatná scéna** `src/render/interior/` nad stávajícím `PanoramaView` (obloha, světla, denní doba, kvalita, export
  PNG se sdílí).
- **Rozsah:** všech 12 frakcí HoMM3 (SoD 8 + Soutok + HotA 3); **interiér HoMM2 přesunut do M9**.

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T107 | Model budov: `TownInfo.buildings`, katalog budov po frakcích (ID, český název, stupně, vylepšení), save propíše celé pole | 🧪 | — | M |
| T108 | Budovy z mapy `.h3m`: úplný převod bitů → ID (i HotA), pevné výchozí budovy, `inspect towns` | 🧪 + 🗺️ | T107 | M |
| T109 | Referenční sada M8: savy s městy všech 12 frakcí (minimum, rozestavěné, plné) + screeny obrazovek měst | 🎮 + 👤 | — (souběžně s T107) | M |
| T110 | Scéna interiéru: kruhové náměstí, sloty, hradby podle opevnění, kašna, okolí podle frakce, zástupné bloky | 🧪 | T107 | L |
| T111 | Galerie, režim „interiér“: frakce, zaškrtávání budov, „vše“ / „minimum“, srovnání se spritem `TB*.def` | 🧪 + 🎮 | T110 | M |
| T112 | UI: přepínač „venku / uvnitř“, export PNG uvnitř, `?inside=1` | 🧪 | T110 | M |
| T113 | Sdílený odkaz `#t1=` pro interiér (formát, testy, `SNAPSHOT_FORMAT.md`, režim prohlížeče) | 🧪 | T107, T112 | S |
| T114 | Modely: Bašta (Rampart) — vzor, ustálí konvence | 🧪 + 👤 | T110, T111 | L |
| T115 | Modely: Hrad (Castle) | 🧪 + 👤 | T114 | L |
| T116 | Modely: Věž (Tower) | 🧪 + 👤 | T114 | L |
| T117 | Modely: Peklo (Inferno) | 🧪 + 👤 | T114 | L |
| T118 | Modely: Nekropole (Necropolis) | 🧪 + 👤 | T114 | L |
| T119 | Modely: Kobka (Dungeon) | 🧪 + 👤 | T114 | L |
| T120 | Modely: Pevnost (Stronghold) | 🧪 + 👤 | T114 | L |
| T121 | Modely: Tvrz (Fortress) | 🧪 + 👤 | T114 | L |
| T122 | Modely: Soutok (Conflux) | 🧪 + 👤 | T114 | L |
| T123 | Modely: Přístav (Cove) | 🧪 + 👤 | T114, T109 | L |
| T124 | Modely: Továrna (Factory) | 🧪 + 👤 | T114, T109 | L |
| T125 | Modely: Bulwark | 🧪 + 👤 | T114, T109 | L |
| T126 | Uzavření M8: všech 12 frakcí s plným i minimálním městem, savy z T109, výkon, ROADMAP / PROGRESS | 🗺️ + 👤 | vše | S |

Pořadí: T107 → T108 a T110 souběžně (T109 dělá uživatel kdykoli) → T111, T112, T113 → T114 (Bašta) → další frakce
v pořadí tabulky (SoD, Soutok, HotA) → T126.

**Stav (2026-12-20):** ✅ T107, T108, T110–T113; ✅ T114 Bašta (schválena uživatelem). 🧪 T115–T125 — modely všech budov
zbylých 11 frakcí (`src/render/interior/factions/*.ts`, sdílené díly `kit.ts`, loděnice a loď `shared.ts`), čekají na
kontrolu v galerii (`/gallery.html?mode=interior&faction=N`). T109 (savy a screeny) připraví uživatel, nejspíš
naklikané v editoru map. Pak T126.

Zjištění při realizaci:
- Bity budov `.h3m` (včetně speciálních po frakcích a hord) podle VCMI `config/gameConfig.json`
  (`mapFormat.restorationOfErathia.buildingsCommon` + `buildings` frakcí); `inspect towns local/maps`: 2 548 měst,
  0 neznámých id. V savech se objevují id 23 a 27–29 (zatím ignorovány, viz `townbuildings.ts`).
- Rozložení slotů: vnitřní kruh (r 13) radnice, cech, krčma, tržiště, sklad, kovárna, speciální 1–3; vnější kruh
  (r 21) obydlí 1–7 a hordy prokládané mezi mezery vnitřního; speciální 4 a loděnice sdílí slot (žádná frakce nemá obojí),
  loď za ním u hradeb. Modely se vejdou do slotu `fitToSlot` (jednotné měřítko, max 1,8×).

## T107 — Model budov

- `TownInfo.buildings?: number[]` — postavené budovy v pořadí VCMI `BuildingID` (0–4 cech 1–5, 5 krčma, 6 loděnice,
  7–9 fort / citadela / hrad, 10–13 radnice až kapitol, 14 tržiště, 15 sklad surovin, 16 kovárna, 17 a 21–23 speciální,
  18, 19, 24, 25 hordy, 20 loď, 26 grál, 30–36 obydlí 1–7, 37–43 vylepšená obydlí); `fort`, `capitol`, `mageGuild`
  zůstávají (odvozené, pohled zvenku a snapshot `v1` se nemění).
- `src/model/townbuildings.ts` (bez DOM): pro každou frakci 0–11 seznam budov, které v ní existují, český název, typ slotu,
  stupeň (radnice 1–4, cech 1–5, hradby 1–3) a co nahrazuje (vylepšení). Názvy podle české verze hry, kde je známe.
- `readSaveTown()` vrátí i celé pole; `townFromBuildings()` ho uloží.
- Testy: syntetický save s městem v `tests/builders.ts`, rozklad pole → seznam.
- **Hotovo, když:** save-1 / save-2 a savy z M6 mají u měst seznam budov a ten odpovídá screenům, které už máme.

## T108 — Budovy z mapy `.h3m`

- Úplný převod pořadí bitů `.h3m` → herní ID (VCMI `CMapLoaderH3M::readTown`, mapa `H3M_BUILDING` v `h3m.ts`), i pro HotA
  (rev. 10) a speciální budovy frakcí.
- **Pevné výchozí budovy** pro město bez vlastních budov (rozhodnutí 2026-12-20, bez náhody): radnice, krčma, obydlí
  1. úrovně, fort podle příznaku. Náhodné město (frakce neznámá) dostane frakci stejně jako pohled zvenku.
- `npm run inspect -- towns <mapa|složka>`: výpis měst s frakcí a budovami; statistika, kolik měst má vlastní budovy.
- **Hotovo, když:** všech 276 map + 69 HotA projde, vlastní budovy 3 měst sedí s editorem map (👤, PC s hrou).

## T109 — Referenční sada M8 (PC s hrou) 👤

Udělá uživatel na `C:\Prace`, výsledek do `local/reference/m8/` (gitem ignorováno), zkopírovat i na `C:\Dusan`.

| Co | Jak |
|---|---|
| `i1a`–`i1l` | pro každou z 12 frakcí save s městem (stačí víc frakcí v jednom savu) + screenshot obrazovky města |
| minimum | aspoň jedno město hned 1. den (výchozí budovy) |
| plné | aspoň 2 města s (skoro) všemi budovami — editor map s vlastními budovami nebo pozdní hra |
| HotA | Přístav, Továrna, Bulwark: screen obrazovky města s popisem budov (reference pro modely, `HotA.lod` se nedešifruje) |
| `notes.txt` | které město je kde (souřadnice, frakce, co je postavené) |

- **Hotovo, když:** v `local/reference/m8/` jsou savy, screeny a `notes.txt`.

## T110 — Scéna interiéru

- `src/render/interior/`: `layout.ts` (bez DOM) — kruhové náměstí, sloty budov v prstenci (úhel, vzdálenost, velikost
  podle typu; vysoké budovy dozadu, obydlí v pořadí úrovní), hradby podle opevnění (0 bez hradeb / 1–3 vyšší a s věžemi),
  brána na jihu za kamerou; `scene.ts` — dlažba, kašna nebo socha uprostřed, budovy ze slotů.
- **Okolí podle frakce:** podloží a horizont (např. lesy u Bašty, láva u Pekla, bažina u Tvrze, jeskyně u Kobky — upřesní každá vlna), obloha a slunce
  z `sky.ts` / `look.ts`, denní doba `?time=`, kvalita, export PNG z `PanoramaView`.
- Budova bez modelu (než projde její vlna) = zástupný blok se jménem, aby šlo testovat celé město hned.
- Napojení na manifest GLB: klíč `town.<frakce>.<budova>` (stejný mechanismus jako `h2.*`, `ASSETS.md`).
- Líný `import()` interiéru i modelů frakce; rozpočet JS hlídá `npm run build`.
- **Hotovo, když:** město s plnými i minimálními budovami (syntetické) se zobrazí se zástupnými bloky, export funguje.

## T111 — Galerie, režim „interiér“

- `/gallery?mode=interior`: výběr frakce, zaškrtávátka budov (vylepšení vypne / zapne základ), tlačítka „vše“ a „minimum“,
  denní doba; kamera z náměstí jako v aplikaci.
- Detail jedné budovy vedle spritu `TB*.def` z načteného LOD (SoD, Soutok) nebo screenu z `local/reference/m8/` (HotA).
- Stav schválení budov v `ASSETS.md` (👀 / ✅), stejně jako u modelů M6 a M7.
- **Hotovo, když:** uživatel v galerii přepne libovolnou kombinaci budov a vidí změnu.

## T112 — UI: venku / uvnitř

- Přepínač „Do města“ / „Ven“, nabídnutý, když stanoviště stojí v bráně města nebo vedle ní, a u stanoviště typu město.
- Uvnitř: skrýt pohyb po gridu a minimapu (nebo minimapu zašednout), směr kamery se po návratu obnoví; export PNG
  a denní doba fungují.
- Odkaz `?inside=1` (s `at=` stanoviště ve městě) pro ladění a referenční pohledy.
- **Hotovo, když:** na save-1 lze vejít do Ivorova města a vrátit se ven, export uvnitř dá správný panoramatický PNG.

## T113 — Sdílený odkaz `#t1=`

- Krátký binární formát: verze, hra, frakce, opevnění, pole budov (`u64`), barva vlastníka, kamera (yaw, pitch, zoom),
  denní doba → deflate + base64url (≈ 30–40 znaků). `v1` se nemění.
- Popis v `SNAPSHOT_FORMAT.md`, testy kódování / dekódování, neplatný odkaz → hláška z T75; režim prohlížeče (jen 3D).
- **Hotovo, když:** odkaz z interiéru se otevře na mobilu jako 3D pohled uvnitř města.

## T114–T125 — Modely budov po frakcích

Každá vlna = všechny budovy jedné frakce jako vlastní procedurální modely (rozhodnutí 2026-12-20: v každém městě vypadá
jinak i grál a tržiště), symbolicky jako v T99, finální z 3D programu později přes GLB.

- Typický seznam frakce (≈ 20 modelů): radnice 4 stupně, cech mágů 1–5 (v Soutoku a Kobce jiný tvar), krčma, tržiště,
  sklad surovin, kovárna, loděnice (jen pokud je postavená, s mólem), hradby a věže (fort / citadela / hrad), 7 obydlí
  + vylepšení (zdobnější varianta téhož), speciální budovy a hordy frakce, grál.
- Vzor **T114 Bašta** (přání uživatele): stáje kentaurů, chaloupka trpaslíků, usedlost, kouzelný pramen, oblouky dendroidů,
  mýtina jednorožců, dračí útesy, mystický rybník, fontána štěstí, pokladnice, sazenice dendroidů, cech horníků, grál
  (strážný duch). Ustálí měřítko, sloty a pravidla vylepšení pro ostatní frakce.
- U každé vlny: srovnání se spritem / screenem v galerii, schválení uživatele 👀 → ✅ v `ASSETS.md`.
- **Hotovo, když:** uživatel schválí vlnu v galerii a plné i minimální město frakce vypadá v aplikaci správně.

## T126 — Uzavření M8

- Pro každou z 12 frakcí: plné i minimální město (galerie + savy z T109) odpovídá postaveným budovám.
- Výkon uvnitř plného města: ≥ 30 FPS na střední kvalitě (GTX 1660 Ti), export 8 192 px; odkaz `#t1=` na mobilu.
- Odškrtat M8 v `ROADMAP.md`, `PROGRESS.md` přepnout na další milník.
- **Hotovo, když:** uživatel potvrdí tabulku ověření.

## Rozhodnutí uživatele (2026-12-20)

1. **Pojetí:** kruhové náměstí s budovami v prstenci kolem kamery.
2. **Rozsah:** HoMM3 komplet (SoD 8 + Soutok + HotA 3); interiér HoMM2 přesunut do M9.
3. **Vlastní model pro každou budovu každé frakce** (i grál a tržiště vypadají v každém městě jinak), po vlnách frakce
   po frakci; začíná se **Baštou** (oblíbená frakce uživatele).
4. **Okolí za hradbami stylizované podle frakce**, ne skutečná mapa.
5. **Město z mapy bez vlastních budov:** pevné výchozí budovy, bez náhody.
6. **Přepínač „venku / uvnitř“** u stanoviště v bráně nebo vedle ní a u stanoviště typu město; uvnitř se nechodí po gridu.
7. **Sdílení interiéru ano** — nový krátký odkaz `#t1=`.
8. **Ověření v galerii** s přepínáním budov („vše“ / „minimum“) + savy uživatele s rozestavěnými městy (T109).
