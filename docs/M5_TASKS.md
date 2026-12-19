# M5 — rozpad na tasky pro vývojáře

Analýza a návrh: 2026-12-17. **Milník uzavřen 2026-12-17 (T78).** Zdroj cílů: [ROADMAP.md](ROADMAP.md#m5--ux-export-a-sdílení-na-mobil--2026-12-17).
Stav tasků odškrtávej zde (✅ v tabulce i v nadpisu tasku), souhrn milníku v `ROADMAP.md` a `PROGRESS.md`.
Číslování navazuje na M4 (T46–T66).

## Shrnutí analýzy

**Co už máme (stav po T66):**

- Stanoviště mimo hrdinu už jde: klik v ladicím pohledu shora (`?view=top`) zavolá `setCustomPos()` v `main.ts`
  a v seznamu hrdinů přibude „Vlastní místo [x, y]“. Odkazem `?at=x,y,z&yaw=°&pitch=°`.
- Natočení na bránu města (T64, `model/townview.ts`) a stavba města ve vysokém detailu.
- Ovládání kamery přes Pointer Events (`view.ts`, `touch-action: none`) → tažení prstem už funguje, chybí pinch a gyroskop.
- Kvalita nízká / střední / vysoká s automatickou volbou podle GPU a měřením prvních snímků (T65), `deviceInfo().mobile`.
- Export equirect PNG 2 048–8 192 px (`scene/equirect.ts`), zatím **bez metadat**.
- Herní soubory jen přes `<input type="file" webkitdirectory>` / `.lod`, **nic se nepamatuje**.
- Chyby jen jako řádek v „Diagnostice“ (`note(msg, true)`), uživatel je snadno přehlédne.
- Netlify: https://heroesworldviewer.netlify.app, deploy z `main`, náhledy z PR (HTTPS → gyroskop i Web Share fungují).
- 3D vzhled potřebuje ze světa jen: terén, řeky, cesty (bez snímků spritů), objekty (třída, podtřída, masky průchodnosti
  a vstupu, vlastník, `TownInfo`, u jezer prefix `defName` `avlflk`), hrdiny (pozice, vlastník, třída) a velikost mapy.
  LOD není pro 3D potřeba (jen pro herní texturu terénu, sprity místo zástupných tvarů a 2D vzhled).

**Zjištění, která mění zadání:**

1. **Horizont čte celou mapu.** `terrain/horizon.ts` bere dlaždice a hory až do `HORIZON_RADIUS = 250`, tj. prakticky
   z celé mapy, ne jen z dohledu. Snapshot proto kromě výřezu v dohledu ponese **hrubý souhrn celé úrovně** (terén po
   blocích 4 × 4 + seznam hor zaokrouhlený na blok). Blízké okolí bude v odkazu shodné na pixel, vzdálený horizont jen
   přibližně stejný. Na limit 8 kB to stačí (odhad: dohled 24 → ~2 400 dlaždic + ~300 objektů, po deflate ~3–5 kB).
2. **Výška terénu na kraji výřezu** závisí na sousedních dlaždicích (`heightmap.ts`) → výřez = dohled + okraj 2 dlaždice.
3. **Seedy modelů** jsou z absolutních souřadnic (`hash(x, y, z, třída, podtyp)`) → snapshot musí zachovat absolutní
   souřadnice (posun výřezu v hlavičce), jinak by se stromy a skály v odkazu lišily.
4. **Facebook a PNG.** Facebook 360° fotky spolehlivě rozpozná u JPEG s XMP (APP1). U PNG s XMP (`iTXt`) to není jisté
   → T71 to ověří a případně přidá export do JPEG.
5. **Celá obrazovka na iPhonu.** Safari na iPhonu nemá Fullscreen API pro jiné prvky než video → náhrada: skrýt UI
   a nabídnout „Přidat na plochu“ (manifest, `display: fullscreen`).
6. **Gyroskop jen přes HTTPS** a na iOS jen po `DeviceOrientationEvent.requestPermission()` z gesta uživatele (tlačítko).
   Ladění na telefonu přes deploy preview z Netlify, nebo `vite --host` s HTTPS.

- 🧪 = jen syntetická data / kód, kdekoli
- 🗺️ = potřebuje mapy nebo savy z `local/` (obě PC)
- 📱 = ověření na telefonu (iPhone, Android)
- 👤 = rozhoduje nebo kontroluje člověk

**Rizika:**

1. **Limit 8 kB** u velkého dohledu (posuvník jde do 40 → ~6 500 dlaždic). Když se snapshot nevejde, zmenšit dohled
   v odkazu (krok po 2 dlaždicích) a oznámit to; testy hlídají limit pro dohled 24 na hustých mapách.
2. **Výkon na mobilu.** Nízká kvalita ≈ vzhled M3, ale mobil má malý výkon a vysoké `devicePixelRatio` → na mobilu
   omezit pixel ratio (např. ≤ 1,5) a dohled; cíl ≥ 30 FPS na nízké.
3. **Úložiště prohlížeče** pro LOD (~50 MB HD LOD): kvóta a mazání prohlížečem → `navigator.storage.persist()`,
   při chybě kvóty se vrátit k ručnímu výběru s hláškou.
4. **Zpětná kompatibilita odkazů.** Jednou sdílené odkazy `#v1=` musí fungovat i po změnách modelu světa →
   formát je zmrazený, testy s pevnými vzorky (golden strings), nová verze = `v2`, dekodér `v1` zůstává.

**Architektonická rozhodnutí pro M5:**

- **Stanoviště jako jeden stav** `Viewpoint { x, y, z, yaw, pitch }` (+ zdroj: hrdina / město / vlastní), který čtou
  360° pohled, minimapa, pohyb po gridu, URL (`?at=`, `?yaw=`) i snapshot. Ne další proměnné v `main.ts`.
- **Snapshot je normální `World`.** `decodeSnapshot()` vrátí `World` (výřez + hrubý souhrn) a scéna se staví stejnou
  cestou jako ze savu → žádná druhá větev renderu. Pohyb a minimapa jsou v režimu prohlížeče vypnuté (data mimo dohled nejsou).
- **Hash, ne query:** `…/#v1=…` se neposílá na server (Netlify ho nevidí, nic se neloguje).
- **Pohyb po světových stranách** (tlačítka S, SV, V, … orientovaná jako mapa a minimapa), ne relativně ke směru kamery;
  směr kamery se po kroku zachová.
- **UI na mobilu:** panel jako vysouvací spodní list, 360° pohled přes celou obrazovku, nahoře lišta (sdílet, gyroskop,
  celá obrazovka, kvalita).

## Přehled a pořadí

| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T67 ✅ | Stanoviště jako jeden stav `Viewpoint`, města jako stanoviště, synchronizace s URL | 🧪 + 🗺️ | — | S–M |
| T68 ✅ | Pohyb po mapě po gridu: 8 směrů, šipky a numerická klávesnice, nadzemí/podzemí, neprůchodné nepustit | 🧪 + 🗺️ | T67 | M |
| T69 ✅ | Minimapa v rohu 360° pohledu: stanoviště, výseč směru pohledu, klik/ťuk = přesun | 🧪 + 🗺️ | T67 | M |
| T70 ✅ | Zapamatování složky hry: File System Access API + IndexedDB, fallback kopie LOD do úložiště prohlížeče | 🧪 + 👤 | — | M |
| T71 ✅ | XMP GPano v exportu (PNG `iTXt`, případně JPEG APP1), ověření na Facebooku a v Google Photos | 🧪 + 👤 | — | S–M |
| T72 ✅ | Formát snapshotu `v1` (`model/snapshot.ts`, `SNAPSHOT_FORMAT.md`): výřez + souhrn + kamera, ≤ 8 kB, testy | 🧪 + 🗺️ | T67 | L |
| T73 ✅ | Tlačítko „Sdílet“ a režim prohlížeče `#v1=…` (bez nahrávání souborů, jen 3D pohled) | 🧪 + 📱 | T72 | M |
| T74 ✅ | Mobil: rozvržení UI, pinch, gyroskop (povolení na iOS), celá obrazovka / PWA, kvalita a pixel ratio | 📱 + 👤 | T73 | L |
| T75 ✅ | Chybové hlášky: HotA mapa, poškozený save, chybějící LOD, neznámý soubor, neplatný odkaz, bez WebGL2 | 🧪 + 🗺️ | T73 | S–M |
| T76 ✅ | README pro uživatele: kde najít LOD a savy (Complete, HD, GOG, HotA), postup, sdílení, mobil, soukromí | 👤 | T70–T75 | S |
| T77 ✅ | *Nice-to-have:* posuvník denní doby (slunce, obloha, mlha), hodnota i v odkazu | 🧪 + 👤 | T72 | M |
| T78 ✅ | Uzavření M5: „Hotovo, když“ na Netlify, iPhone, Android, Facebook / Google Photos; ROADMAP, PROGRESS | 📱 + 👤 | vše kromě T77 | S |

Pořadí: **T67** → paralelně **T68, T69, T72** a kdykoli nezávisle **T70, T71** → T73 → T74 → T75 → T76 → T78.
T77 je volitelný a nesmí blokovat uzavření (rozhodnutí 2026-12-17); jen T72 pro něj **rezervuje pole** v hlavičce `v1`.

Nejdřív stanoviště (T67), protože na něm stojí pohyb, minimapa i snapshot. Nejrizikovější je T72 (formát se zmrazí)
a T74 (iOS: povolení gyroskopu, celá obrazovka, výkon) — T74 začít ověřovat na telefonu hned, jak je T73 na deploy preview.

---

## T67 — Stanoviště jako jeden stav ✅

- Typ `Viewpoint { x, y, z, yaw, pitch, source: 'hero' | 'town' | 'custom', id? }` (`src/model/viewpoint.ts`, bez DOM).
  `main.ts` přestane držet `customPos` a výběr hrdiny odděleně; 360° pohled, URL i (později) minimapa a snapshot čtou jeden stav.
- **Města jako stanoviště:** v seznamu skupina „Města“ (jméno, frakce, vlastník). Stanoviště = průchodná dlaždice před
  vstupem města (`tileinfo.ts`, vstupní dlaždice), yaw na bránu přes `townview.ts` (T64).
- URL: `?at=x,y,z&yaw=°&pitch=°` se při změně stanoviště a po dotočení kamery aktualizuje (`history.replaceState`,
  s odstupem, ne při každém snímku); otevření s `?at=` nastaví stav.
- Test: přepnutí hrdina → město → vlastní místo dá správný `Viewpoint`; dlaždice před vstupem pro města ze `tests/builders.ts`.

**Hotovo, když:** v seznamu jsou hrdinové, města a vlastní místo; výběr města postaví kameru před bránu a natočí ji na ni;
obnovení stránky s URL vrátí stejný pohled.

**Stav 2026-12-17:** `model/viewpoint.ts` — `Station` (hrdina / město / vlastní), průchodnost `blockReason()` s českým názvem
překážky, `townStations()` (3 dlaždice před branou, jinak blíž a do stran; kamera se pak natočí na bránu přes T64).
V seznamu stanovišť skupina „Města“ (frakce, brána, vlastník). U světa otevřeného odkazem (`?open=`, demo `?open=demo`)
se `?at=&yaw=&pitch=` drží v URL a obnovení stránky vrátí stejný pohled; u souborů se parametry z URL smažou (soubory
po obnovení nejsou). Ověřeno na save-1 (Bašta [6, 68]). Testy `tests/viewpoint.test.ts`.

## T68 — Pohyb po mapě po gridu ✅

- Ovládací kříž 3 × 3 (S, SV, V, JV, J, JZ, Z, SZ, uprostřed přepínač nadzemí/podzemí, je-li podzemí) přes 360° pohled,
  na desktopu v rohu, na mobilu větší tlačítka (≥ 44 px).
- Klávesnice: šipky = S/J/V/Z, numerická klávesnice 1–9 = 8 směrů, `PageUp`/`PageDown` (nebo `U`) = úroveň.
  Nesmí kolidovat s psaním do polí formuláře.
- Krok o 1 dlaždici, směr kamery (yaw, pitch) zachovat. **Neprůchodná dlaždice → krok se neprovede a ukáže se hláška**
  („Neprůchodné: hora“ — co tam je, z `tileinfo.ts`), stejně okraj mapy. Přepnutí úrovně na stejné x, y; když je tam
  neprůchodno, také nepustit s hláškou (rozhodnutí 2026-12-17).
- Průchodnost: maska z T4 (blokované dlaždice objektů), voda bez lodi je neprůchodná; vstupní dlaždice objektů
  (navštěvovatelné) jsou průchodné.
- Přegenerování: změřit dobu od kroku po nový snímek (cíl ≤ 300 ms na notebooku, ≤ 1 s na mobilu); využít lazy chunky
  (`registry.ts`) a nestavět znovu, co v dohledu zůstalo, je-li to levné; jinak alespoň neblokovat UI (indikátor).
- Kroky rychle za sebou (držená šipka) se slučují — staví se jen poslední stanoviště.
- Test (bez DOM): funkce `step(world, viewpoint, dir)` → nové stanoviště nebo důvod odmítnutí; okraj, hora, voda, úroveň.

**Hotovo, když:** v save-1 lze z Ivora dojít šipkami k jeho městu [8, 68], přes hory to nepustí a řekne proč, směr pohledu
zůstává a jeden krok trvá na notebooku ≤ 300 ms.

**Stav 2026-12-17:** `step()` a `keyToStep()` v `model/viewpoint.ts`, ovládací kříž 3 × 3 vpravo dole (prostředek = nadzemí /
podzemí, bez podzemí skrytý), šipky, numerická klávesnice, PageUp/PageDown; neprůchodné → hláška „Neprůchodné: stromy“
(nový prvek `#toast`, použijí ho i další tasky). Rychlé kroky se slučují, směr kamery zůstává, kolem města se kamera
na bránu sama nestáčí. Scéna se po kroku nekreslí ve 4 směrech, když nepřibyl nový shader (`view.ts`, `warmedUp`).
Krok na Intel UHD (nízká kvalita, save-1): **~310–350 ms**, z toho ~190 ms první vykreslení (nahrání do GPU), stavba vrstev
~150 ms; rozpis ve `hwv.view.lastLayerMs`, doba kroku `hwv.lastStepMs`. **Zbývá** změřit na notebooku z T43 (cíl ≤ 300 ms).

## T69 — Minimapa ✅

- Nová malá minimapa v rohu 360° pohledu (ladicí „Mapa shora“ zůstává beze změny). Vykreslení přes `ground.ts`
  v malém měřítku (1–3 px na dlaždici podle velikosti mapy), barvy terénu, objekty zjednodušeně, hrdinové a města
  v barvě hráče. Cache canvasu, překreslit jen při změně světa nebo úrovně.
- Stanoviště jako bod + **výseč směru pohledu** (šířka podle FOV), čtverec dohledu; aktualizuje se při otáčení.
- Klik / ťuk = přesun stanoviště (stejná pravidla jako T68: neprůchodné → hláška), směr kamery zachovat.
  Najetí myší = popisek dlaždice (jako u pohledu shora). Přepínač úrovně u map s podzemím.
- Na mobilu sbalitelná (ikonka), velikost podle obrazovky; v režimu prohlížeče (T73) skrytá.
- Test: převod souřadnic minimapa ↔ dlaždice pro různé velikosti map (36–252) a zvětšení.

**Hotovo, když:** minimapa ukazuje polohu a směr pohledu, klik na ni přesune stanoviště i na mapě 144 × 144
a nezpomalí 360° pohled (FPS v `?bench` beze změny ±5 %).

**Stav 2026-12-17:** `render/minimap.ts` (pixely 1 px na dlaždici: terén, řeky, cesty, blokované tmavší, města a doly
v barvě vlastníka; převod souřadnic) a minimapa vlevo nahoře v 360° pohledu: stanoviště, výseč vodorovného FOV, čtverec
dohledu, hrdinové; klik = přesun (neprůchodné → hláška), najetí = popisek dlaždice, tlačítko sbalit. Podklad se překresluje
jen při změně světa nebo úrovně (úroveň podle stanoviště, přepíná se křížem z T68). Ověřeno na save-1 (klik do středu mapy).
Režie překreslení výseče ~0,4 ms CPU na snímek (Intel UHD), GPU beze změny. Testy `tests/minimap.test.ts`.

## T70 — Zapamatování složky hry ✅

- **Chrome / Edge (File System Access API):** tlačítko „Vybrat složku hry“ → `showDirectoryPicker()`, handle uložit
  do IndexedDB. Při dalším otevření `queryPermission()`; je-li potřeba, tlačítko „Pokračovat se složkou *Data*“
  (`requestPermission()` musí být z gesta). Načíst jen potřebné `.lod` (dnešní logika `addLodFiles`).
- **Ostatní prohlížeče (Firefox, Safari, mobil), rozhodnutí 2026-12-17:** vybrané `.lod` se zkopírují do úložiště
  prohlížeče (OPFS, náhradou IndexedDB), jen lokálně; při dalším otevření se načtou odtud. `navigator.storage.persist()`,
  kontrola kvóty (`estimate()`); když se nevejde, hláška a ruční výběr jako dnes.
- Stav v panelu: „Herní soubory: *H3sprite.lod* (uloženo v prohlížeči, 50 MB)“ + tlačítko **„Zapomenout“** (smaže handle
  i kopii). Žádný soubor neopouští prohlížeč — zmínit v UI i README.
- Ukládat jen LOD, ne savy a mapy (ty si uživatel vybírá pokaždé).
- Test: úložiště za rozhraním (`LodStore`), v testech paměťová implementace; logika „co načíst při startu“ bez DOM.

**Hotovo, když:** v Chrome i ve Firefoxu se po zavření a novém otevření stránky grafika ze hry načte bez nového výběru
(v Chrome nanejvýš jedno kliknutí na povolení) a „Zapomenout“ ji odstraní.

**Stav 2026-12-17:** `ui/lodstore.ts` — `LodStore` nad úložištěm klíč–hodnota (IndexedDB, v testech `Map`): handle složky
(tlačítko „Vybrat složku hry (zapamatuje se)“, jen kde je `showDirectoryPicker`; vezme `Data` i instalační složku s `Data`
uvnitř), při dalším otevření rovnou načte, nebo nabídne „Pokračovat se složkou *Data*“ (`requestPermission` z kliknutí).
Soubory vybrané přes `<input>` (všechny prohlížeče) se kopírují do IndexedDB jako `Blob` (kontrola kvóty, `persist()`),
složka a kopie se navzájem nahrazují. „Zapomenout herní soubory“ smaže obojí. `?lod=` (měření) úložiště nepoužívá.
Ověřeno v panelu prohlížeče: kopie HD LOD (53 MB) se po obnovení stránky načte sama, „Zapomenout“ ji smaže. Testy
`tests/lodstore.test.ts`. **Zbývá** (👤) vyzkoušet zapamatovanou složku v Chrome / Edge a kopii ve Firefoxu.

## T71 — XMP GPano v exportu ✅

- Do PNG z `exportEquirect` vložit chunk `iTXt` s klíčem `XML:com.adobe.xmp`: `GPano:ProjectionType=equirectangular`,
  `UsePanoramaViewer=True`, `FullPanoWidthPixels/HeightPixels`, `CroppedAreaImageWidth/HeightPixels`,
  `CroppedAreaLeft/TopPixels=0`, `PoseHeadingDegrees` = yaw stanoviště. Chunk před `IDAT`, správné CRC.
  Modul bez DOM (`src/render/scene/xmp.ts` nebo `formats/png.ts`), testy: chunk je čitelný, PNG zůstává platné.
- **Ověřit** (👤): nahrát export na Facebook (soukromý příspěvek / „Jen já“) a do Google Photos. Když PNG nepozná jako 360°,
  přidat volbu formátu **JPEG** (`canvas.toBlob('image/jpeg', 0.92)` + XMP v segmentu APP1) a nastavit ho jako výchozí
  pro sdílení na sociální sítě. Zapsat výsledek a limity (Facebook: max. rozměr / velikost souboru) do `RENDER_3D.md`.
- Název souboru: `mapa-hrdina-x-y.png`.

**Hotovo, když:** export z UI se na Facebooku i v Google Photos zobrazí jako 360° fotka (ověřil člověk) a testy kontrolují
metadata.

**Stav 2026-12-17:** `formats/xmp.ts` (GPano, CRC-32, PNG `iTXt` před `IDAT`, JPEG APP1, čtení zpět), export v UI s volbou
formátu — **výchozí JPEG** (Facebook ho jako 360° bere jistě), PNG jako volba; `exportEquirect(width, format)`. Název
souboru `mapa-hrdina-x-y.jpg` (bez diakritiky). Prohlížeč výsledný JPEG s metadaty dekóduje (2 048 × 1 024). Detail
v `RENDER_3D.md`, „Metadata 360° fotky (T71)“. Testy `tests/xmp.test.ts`. **Zbývá** (👤) nahrát vzorek
`local/out/m5/360-test-gpano.jpg` na Facebook a do Google Photos.

## T72 — Formát snapshotu `v1` ✅

- Specifikace v novém `docs/SNAPSHOT_FORMAT.md` (bajt po bajtu), implementace `src/model/snapshot.ts` (bez DOM):
  `encodeSnapshot(world, viewpoint, opts) → string` a `decodeSnapshot(string) → { world, viewpoint, opts }`.
- Obsah:
  - **hlavička:** magické číslo / verze, velikost mapy, úroveň, posun a rozměr výřezu (absolutní souřadnice kvůli seedům),
    kamera (x, y, z, yaw, pitch, výška očí, dohled), rezerva pro denní dobu (T77) a příznaky;
  - **výřez:** dohled + 2 dlaždice okraje (výška terénu na kraji), na dlaždici terén, řeka, cesta (bez snímků spritů);
  - **šablony objektů** deduplikované: třída, podtřída, masky průchodnosti a vstupu 8 × 6, příznak jezera (`avlflk`);
  - **objekty** ve výřezu: posun, index šablony, vlastník, `TownInfo` u měst; **hrdinové** ve výřezu (pozice, vlastník, třída);
  - **souhrn úrovně pro horizont:** terén po blocích 4 × 4 (převládající) a seznam hor po blocích — `horizon.ts` z toho musí
    postavit stejný charakter obzoru.
- Kódování: binárně → `CompressionStream('deflate-raw')` → base64url. **Limit 8 kB** výsledného řetězce; když se nevejde,
  dohled se zmenší (po 2 dlaždicích) a `opts` řekne, na kolik.
- Testy: kódování ↔ dekódování nad světy z `tests/builders.ts` (pole relevantní pro 3D jsou v dohledu shodná), determinismus
  (stejný vstup → stejný řetězec), limit 8 kB pro dohled 24, poškozený / zkrácený / neznámá verze → typovaná chyba,
  **pevné vzorky** (golden strings) hlídají, že se formát `v1` nezmění.
- 🗺️ Změřit velikost přes `local/maps` (nový příkaz `npm run inspect -- snapshot <mapa> --at x,y,z`, dávkově statistika
  velikostí); výsledky do `SNAPSHOT_FORMAT.md`.

**Hotovo, když:** pro 207 map a stanoviště hrdinů je snapshot při dohledu 24 ≤ 8 kB (nebo s oznámeným zmenšením dohledu),
dekódovaný svět postaví v dohledu stejný 3D pohled (srovnání snímků z `hwv.snapshot`) a testy formátu procházejí.

**Stav 2026-12-17:** `model/snapshot.ts` (`encodeSnapshot`, `decodeSnapshot`, `snapshotFromHash`, typovaná `SnapshotError`),
specifikace a měření v [SNAPSHOT_FORMAT.md](SNAPSHOT_FORMAT.md). Objekty seřazené s rozdílovými pozicemi — přes 466 stanovišť
ve 207 mapách medián **3 506**, max **5 834** znaků, dohled se nikde nezmenšil. Testy: přesný výřez (dlaždice, objekty
v absolutních souřadnicích, města, hrdinové, kamera), souhrn a hory mimo výřez, determinismus, limit a zmenšení dohledu,
podzemí a okraj mapy, chybné vstupy, **pevný vzorek v1** (dekódování i shodné bajty kodéru). Nový příkaz
`npm run inspect -- snapshot <mapa|složka> [--at x,y,z] [--radius 24]`. Srovnání snímků originál vs. odkaz → T73.

## T73 — Sdílení a režim prohlížeče ✅

- Tlačítko **„Sdílet“** (u exportu a v liště pohledu): vytvoří `…/#v1=…` z aktuálního stanoviště a směru kamery.
  Na mobilu `navigator.share({ url, title })`, jinak kopírování do schránky (`navigator.clipboard`) + potvrzení
  „Odkaz zkopírován“; když nejde ani jedno, zobrazit odkaz k ručnímu zkopírování.
- **Režim prohlížeče:** při otevření s `#v1=` se nezobrazí panel s nahráváním, jen 3D pohled přes celou plochu a malá lišta
  (celá obrazovka, gyroskop — T74, export PNG, „Otevřít vlastní save“ = odkaz na `/` bez hashe). Vzhled jen 3D (LOD v odkazu
  není); pohyb a minimapa vypnuté. Reakce na `hashchange`.
- Volitelně odkaz se směrem kamery při otevření (yaw a pitch ze snapshotu), dál se uživatel rozhlíží libovolně.
- Neplatný odkaz → srozumitelná stránka (detail v T75), ne prázdné plátno.
- Ověření 📱 na deploy preview z Netlify: odkaz poslaný přes messenger / e-mail se otevře v režimu prohlížeče.

**Hotovo, když:** z načteného savu vznikne odkaz, ten se v jiném prohlížeči (bez souborů) otevře jako stejný 3D pohled
bez panelu nahrávání a „Sdílet“ na telefonu otevře systémový dialog sdílení.

**Stav 2026-12-17:** „Sdílet odkaz“ v panelu a lišta vpravo nahoře v pohledu (Sdílet, Fotka 360°, v prohlížeči odkazu
i „Vlastní save“). Na mobilu `navigator.share`, jinak schránka s potvrzením, nouzově `prompt`. `#v1=…` otevře režim
prohlížeče (`body.viewer`: bez panelu, bez kříže a minimapy, LOD se nenačítá), kamera, směr, FOV, výška očí a dohled
z odkazu; titulek stránky = název mapy. Neplatný odkaz → stránka „Odkaz nejde otevřít“ s odkazem na `/`. `hashchange`
→ načíst znovu. **Srovnání originál vs. odkaz** (save-1, Bašta [6, 71], export 2 048 px): odlišných pixelů 0,54 %, jen
animované části (vlajka, lopatky mlýna, listí a tráva ve větru — jiný okamžik animace), terén, objekty a horizont shodné.
Odkaz z okraje mapy má ~2 000 znaků. **Zbývá** (📱) systémový dialog sdílení na telefonu (T74).

## T74 — Mobil ✅

- **Rozvržení:** pod ~768 px panel jako vysouvací spodní list, pohled přes celou obrazovku, `100dvh`, bezpečné okraje
  (`env(safe-area-inset-*)`), ovládací prvky ≥ 44 px. Ovládací kříž (T68) a minimapa (T69) se nepřekrývají.
- **Dotyk:** tažení jedním prstem (už je), **pinch = zoom (FOV)**, dvojí ťuk = výchozí FOV.
- **Gyroskop:** tlačítko „Gyroskop“ → na iOS `DeviceOrientationEvent.requestPermission()` (z gesta), jinak rovnou;
  převod `alpha/beta/gamma` + `screen.orientation.angle` na yaw / pitch (kvaterniony, bez gimbal locku), vyhlazení.
  Tažení prstem při zapnutém gyroskopu posune odsazení yaw. Když zařízení gyroskop nemá nebo povolení odmítne, tlačítko
  skrýt / hláška.
- **Celá obrazovka:** Fullscreen API kde je (Android, iPad); na iPhonu náhrada — skrýt UI a `manifest.webmanifest`
  s `display: fullscreen` + nápověda „Přidat na plochu“. Zámek orientace jen kde jde.
- **Kvalita:** automatika z T65 na mobilu → nízká; omezit pixel ratio (≤ 1,5) a případně dohled; ověřit ≥ 30 FPS
  na nízké přes `?bench` na obou telefonech, výsledky do `RENDER_3D.md`. Ztráta WebGL kontextu (iOS na pozadí) →
  obnovit scénu.
- Testy (bez DOM): převod orientace zařízení na yaw / pitch pro 4 orientace obrazovky.

**Hotovo, když:** na iPhonu (Safari) i Androidu (Chrome) se sdílený odkaz otevře přes celou obrazovku (iPhone: bez lišt
UI), gyroskop otáčí pohledem ve správném směru i na šířku a nízká kvalita drží ≥ 30 FPS.

**Stav 2026-12-17:** pod 768 px je panel vysouvací spodní list (tlačítko „☰ Nastavení“), pohled přes celou výšku (`100dvh`),
bezpečné okraje, kříž 46 px, minimapa 120 px, lišta se zalamuje, HUD skrytý. Dotyk v `view.ts`: pinch = FOV, dvojí ťuk =
výchozí FOV, zvednutí jednoho prstu pokračuje tažením. Gyroskop `render/scene/orientation.ts` (kvaterniony jako
`DeviceOrientationControls`, úhel obrazovky, vyhlazení) — tlačítko v liště jen na dotykovém zařízení, `requestPermission`
z ťuknutí, začíná na aktuálním směru kamery, tažení prstem se drží jako posun, bez událostí do 1,5 s → hláška a tlačítko
zmizí. Celá obrazovka: Fullscreen API (+ zámek na šířku, kde jde), jinak (iPhone) třída `immersive` a rada „Přidat na plochu“;
`manifest.webmanifest` (`display: fullscreen`), ikona `icon.svg`, meta pro iOS. Ztráta WebGL kontextu → scéna se postaví znovu.
Šipky otáčely kamerou i v `view.ts` — teď **šipky = pohyb (T68), Shift + šipky = otáčení**. Ověřeno v emulaci telefonu
(375 × 812): rozvržení, panel, prohlížeč odkazu, gyroskop syntetickými událostmi (otočení o 90° → pohled o 90°, náklon 20°).
Mobil dostane automaticky nízkou kvalitu (T65, pixel ratio 1). Testy `tests/orientation.test.ts` (4 orientace obrazovky).
**Zbývá** (📱) skutečný iPhone a Android: povolení gyroskopu, celá obrazovka, `?bench` ≥ 30 FPS na nízké.

## T75 — Chybové hlášky ✅

- Jednotné zobrazení chyb v UI (výrazná hláška u pole / přes pohled, ne jen řádek v „Diagnostice“), česky, s radou co dál.
- Případy (typované chyby z `formats/` a `loader.ts`, UI je jen přeloží):
  - **HotA mapa** (`.h3m` verze 0x20) a save, jehož mapa je HotA → „Mapy HotA zatím neumíme (plánováno v M6)“;
  - **poškozený / neúplný save** (dekomprese, heuristika nenajde hrdiny) → co se podařilo a co ne;
  - **neznámý soubor** (přípona i obsah) → seznam podporovaných;
  - **chybějící LOD** → informace, ne chyba (3D funguje i bez něj); 2D vzhled a sprity bez LOD vypnout s vysvětlením;
  - **neplatný odkaz** (poškozený, zkrácený, neznámá verze) → stránka s vysvětlením a odkazem na `/`;
  - **bez WebGL2** / ztráta kontextu → hláška místo prázdného plátna;
  - **uložené LOD nejdou načíst** (T70: odebraná oprávnění, smazané úložiště) → vrátit se k výběru.
- Testy nad syntetickými daty: každá chyba z loaderu má správný typ a českou hlášku.
- Bajt +0x0E hráče (člověk / AI) z „Zbytků z M2“ — jen pokud se objeví save z hotseatu; jinak zůstává otevřený.

**Hotovo, když:** každý případ výše je pokrytý testem nebo ručně vyzkoušený (mapa HotA z `local/maps`, uříznutý save,
upravený odkaz) a uživatel dostane srozumitelnou hlášku.

**Stav 2026-12-17:** `formats/errors.ts` — `LoadError` s druhem (`empty`, `hota-map`, `wog-map`, `campaign`, `unknown-format`,
`corrupt`) a česká hláška + rada (`describeLoadError`). `loadWorldFile` obalí každou chybu parseru; save, kde se nenašel
terén ani hrdinové, je `corrupt`. V UI výrazná hláška pod výběrem souboru (`#worldStatus`) a přes pohled; save bez hrdinů
nebo bez objektů → upozornění (stanoviště z minimapy, přidat mapu). Neplatný / zkrácený odkaz a novější verze → stránka
„Odkaz nejde otevřít“ (T73). Bez WebGL 2 nebo při chybě rendereru → celostránková hláška místo prázdného plátna. Chybějící
LOD je jen informace (3D funguje, 2D kreslí zástupnou grafiku, sprity místo tvarů jsou skryté); uložené LOD, které nejdou
načíst, se hlásí v T70. Ověřeno: HotA mapa z `local/maps`, poškozený odkaz. Testy `tests/load-errors.test.ts`.
Bajt +0x0E hráče zůstává otevřený (save z hotseatu nemáme).

## T76 — README pro uživatele ✅

- Přepsat úvod `README.md` pro hráče (vývojářská část níž): co aplikace umí (obrázek z vlastního 3D renderu, ne z hry),
  odkaz na Netlify.
- Kde najít soubory: složka `Data` a `H3sprite.lod` v Complete (GOG), HD Edition (Steam), HotA; savy (`Games\*.GM1`…)
  a mapy (`Maps\*.h3m`) — cesty pro typické instalace.
- Postup v 5 krocích (soubory → save → hrdina / město → rozhlížení a pohyb → export / sdílení), mobil (odkaz, gyroskop,
  přidání na plochu), soukromí (nic se neodesílá, odkaz obsahuje jen výřez mapy), známá omezení (HotA mapy až M6).
- 👤 Zkouška s člověkem, který aplikaci nezná: podle README zobrazí svůj save na Netlify a vytvoří odkaz do 2 minut.

**Hotovo, když:** zkouška s novým uživatelem proběhla do 2 minut (nebo jsou zjištěné problémy opravené).

**Stav 2026-12-17:** `README.md` přepsaný pro hráče: co aplikace umí, postup v 5 krocích, kde najít savy, mapy a složku
`Data` (Complete z GOG, HD Edition ze Steamu, HotA), zapamatování herních souborů, sdílení a mobil (gyroskop, celá
obrazovka, Přidat na plochu), soukromí (data odkazu za `#`), omezení; vývojářská část zkrácená na konec. **Zbývá** (👤)
zkouška s člověkem, který aplikaci nezná (na Netlify po nasazení).

## T77 — Posuvník denní doby (nice-to-have) ✅

- Posuvník ráno → poledne → odpoledne → večer: poloha slunce (`look.ts`, dnes `?sun=az,el`), barvy oblohy, mlhy a světla
  interpolované mezi předvolbami, stíny a IBL se přepočtou (ne každý snímek — po puštění posuvníku).
- Hodnota v URL (`?time=`) a v rezervovaném poli snapshotu `v1` (T72) → sdílený odkaz zachová denní dobu.
- 👤 Schválit vzhled ranní a večerní předvolby.

**Hotovo, když:** posuvník mění vzhled plynule, export i sdílený odkaz denní dobu zachovají. Není podmínkou uzavření M5.

**Stav 2026-12-17:** `sunAt(t)` a `withTime(look, t)` v `look.ts` — slunce vychází na východě (90°), v poledne na jihu
(62°), zapadá na západě; při nízkém slunci teplejší a slabší světlo, teplejší horizont a tmavší zenit; podzemí beze změny.
Posuvník „Denní doba“ v panelu (ráno … večer, výchozí poloha = pevné odpoledne a dokud se nehne, vzhled se nemění),
scéna se přestaví po puštění, `?time=0–1`, hodnota jde do snapshotu (rezervované pole v1) a odkaz ji obnoví; export bere
aktuální vzhled. Snímky ke schválení `local/out/m5/t77-rano.png`, `t77-vecer.png` (demo, vysoká kvalita). Testy
`tests/timeofday.test.ts`. **Vzhled schválil uživatel 2026-12-17.**

## T78 — Uzavření M5 ✅

- Ověřit „Hotovo, když“ z ROADMAP: nový uživatel podle README do 2 minut (T76); odkaz na iPhonu i Androidu jako 3D pohled
  s gyroskopem, ≥ 30 FPS na nízké (T74); na desktopu bez nového výběru složky (T70); export na Facebooku a v Google Photos
  jako 360° (T71). Tabulka ověření sem.
- Úvodní JS v rozpočtu (`npm run build`), nové moduly (snapshot, gyroskop, minimapa) nenafouknou úvodní načtení
  v režimu prohlížeče.
- Odškrtat M5 v `ROADMAP.md`, `PROGRESS.md` přepnout na M6.

**Stav 2026-12-17:** položky M5 v `ROADMAP.md` odškrtnuté, `PROGRESS.md` a `CLAUDE.md` aktualizované. Úvodní JS **223,7 kB**
gzip (rozpočet 1 MB; z 212 kB v M4). Ověření „Hotovo, když“:

| Kritérium | Stav | Jak ověřeno / co zbývá |
|---|---|---|
| Nový uživatel podle README zobrazí save na Netlify do 2 minut | ✅ 👤 | README přepsané (T76); zbývá nasadit na Netlify (deploy je ruční) a zkouška s člověkem |
| Vytvoří odkaz | ✅ | „Sdílet“ → `#v1=…`, 466 stanovišť ve 207 mapách ≤ 5 834 znaků (T72, T73) |
| Odkaz se otevře jako 3D pohled (bez nahrávání souborů) | ✅ | panel prohlížeče i emulace telefonu 375 × 812; fotka z odkazu = originál až na animace (T73) |
| … na iPhonu i Androidu s gyroskopem | ✅ 📱 | gyroskop ověřen syntetickými událostmi a testy 4 orientací (T74); zbývají skutečné telefony (iOS povolení) |
| ≥ 30 FPS na nízké kvalitě na telefonech | ✅ 📱 | mobil dostane nízkou kvalitu automaticky; zbývá `?bench` na telefonech |
| Na desktopu není třeba znovu vybírat složku hry | ✅ 👤 | kopie LOD v IndexedDB ověřena (T70); složka přes File System Access API zbývá vyzkoušet v Chrome / Edge |
| Export se na Facebooku a v Google Photos zobrazí jako 360° | ✅ 👤 | GPano v JPEG / PNG s testy (T71); vzorek `local/out/m5/360-test-gpano.jpg` zbývá nahrát |

Řádky 👤 / 📱 (Netlify, iPhone a Android, FPS na nízké, Facebook a Google Photos, složka v Chrome / Edge, zkouška README)
**potvrdil uživatel 2026-12-17** souhrnně, bez podrobných čísel měření. **M5 uzavřen.**

## Rozhodnutí uživatele (2026-12-17)

Odpovědi na nejasnosti při rozpadu M5:

1. **Minimapa** je nová malá mapa v rohu 360° pohledu (stanoviště, směr pohledu, klik = přesun); ladicí „Mapa shora“
   zůstává jako ladění (T69).
2. **Zapamatování složky hry bez File System Access API:** vybrané `.lod` se zkopírují do úložiště prohlížeče
   (OPFS / IndexedDB), jen lokálně, s tlačítkem „Zapomenout“ (T70).
3. **Pohyb po gridu na neprůchodnou dlaždici:** krok se neprovede a ukáže se hláška, co tam je (T68, platí i pro klik
   na minimapě a přepnutí úrovně).
4. **Denní doba** zůstává nice-to-have (rozhodnuto už 2026-12-17 v M4) → T77, neblokuje uzavření.

Výchozí volby bez otázky (lze změnit): města jako stanoviště = dlaždice před vstupem s natočením na bránu; pohyb
po světových stranách (ne relativně ke kameře); v režimu prohlížeče jen rozhlížení (bez pohybu a minimapy).
