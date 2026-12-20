# Roadmapa — Heroes World Viewer

Milníky jdou zhruba v tomto pořadí; M3 lze začít souběžně s M2 (nad mapami z M1).
Hotové úkoly odškrtávej a datum dokončení milníku zapiš i do `docs/PROGRESS.md`.

Obecná podmínka každého milníku: `npm test` a `npm run build` projdou, nová logika formátů má test
nad syntetickými daty v `tests/builders.ts`, zjištění o formátech jsou zapsaná v `docs/`.

## Rozhodnutí (2026-12-14)

- **Primární verze hry: HoMM3 Complete** (GOG/Steam Complete edice). Ostatní verze (SoD z CD, HD mod)
  podporujeme, jen když vyjdou „zadarmo“; HotA až v M6.
- **Nasazení: Netlify** — statický build (`netlify.toml` v repu), průběžný deploy z `main`.
  Herní soubory zůstávají jen v prohlížeči uživatele, na server se nic neposílá.
- **Grafika: plné 3D, realistický vzhled.** 2D sprity z LOD slouží jen jako reference a dočasná záloha
  (billboard) pro objekty, které zatím nemají 3D model. 3D modely a textury jsou vlastní nebo s licencí
  umožňující redistribuci (CC0/CC-BY) — nikdy ne extrahovaná herní data. Licence evidujeme v `docs/ASSETS.md`.

## Rozhodnutí (2026-12-16): bytosti z AI text→3D jako GLB

- Po zkušebních procedurálních bytostech (T41) se uživatel rozhodl **zkusit modely z externího AI nástroje text→3D**
  (Meshy, Tripo, Rodin… — volí uživatel). Model vygeneruje a exportuje uživatel, do projektu přijde jako GLB
  s manifestem; postup, požadavky a evidence licencí v [ASSETS.md](ASSETS.md#bytosti-z-glb-t41).
- Procedurální bytosti (`creatures.ts`) zůstávají jako **záloha**: kde GLB chybí (nebo se nenačte), použije se
  procedurální model. Krajina, stromy, skály a budovy zůstávají procedurální.
- Prompty popisují obecné fantasy bytosti vlastními slovy; **sprity ani snímky ze hry se do nástroje nedávají**
  (byla by to odvozenina herní grafiky).

## Rozhodnutí (2026-12-14, druhá část)

- **3D modely generuje AI (Claude) jako kód.** Každý model je parametrický generátor v TypeScriptu
  (`src/render/models/…`), který postaví Three.js geometrii a materiál; varianty se tvoří seedem
  (každý strom/skála jiná, ale deterministicky). Textury jsou procedurální (šum v shaderu nebo canvas
  generovaný při startu). Výhody: žádné binární soubory v gitu, žádné licenční problémy, minimální velikost
  dat, model lze upravit popisem v chatu. Kontrolu kvality dělá člověk v **galerii modelů** (dev stránka).
  Externí AI nástroje text/obrázek→3D (Meshy, Tripo…) jsou jen záložní varianta pro objekty, kde
  procedurální přístup nestačí (bytosti) — výstup by uživatel vygeneroval a dodal jako GLB.
- **Datový rozpočet** (navrženo):
  - úvodní JS ≤ 1 MB gzip; generátory modelů načítané po kategoriích (`import()`) až když jsou v dohledu,
  - vygenerovaná geometrie se cachuje v paměti, instancing pro opakované objekty (stromy, skály, tráva),
  - jediné binární assety (pokud vůbec): GLB s meshopt kompresí, textury KTX2/Basis, celkem ≤ 20 MB,
    servírované s dlouhou cache (`/assets/*` v `netlify.toml`),
  - sdílený pohled (viz níže) ≤ 8 kB, aby se vešel do odkazu.
- **Mobil = prohlížeč sdílených pohledů.** Nahrávání map/savů a herních LOD je jen na desktopu.
  Na mobilu se otevře odkaz, který někdo poslal: plný 3D pohled s gyroskopem / dotykem, nižší kvalita.
  Sdílený pohled je **snapshot světa v okolí stanoviště** (dlaždice + typy a pozice objektů v dohledu,
  pozice a směr kamery, denní doba), zkomprimovaný a uložený ve fragmentu URL (`#v1=…`) — fragment
  se neposílá na server, takže nepotřebujeme backend. Neobsahuje žádnou herní grafiku, proto je sdílený
  pohled vždy 3D. Krátké odkazy (Netlify Functions + Blobs) až případně později.
- **Klasický 2D vzhled (billboardy ze spritů) zůstává jako volitelný přepínač** — jen na desktopu
  s načtenými LOD; nízká priorita, ale kód neodstraňujeme.

---

## Rozhodnutí (2026-12-14, třetí část)

- **Referenční data:** na PC s hrou je **HD Edition ze Steamu** (vychází ze SoD), ne Complete.
  Referenční sada je v `local/reference/` (není v gitu): mapa „Zakopaný poklad“ (`Buried Treasure.h3m`,
  RoE, 72×72, podzemí), `save-1.gm1` ze 3. dne a `screen-1.png` ze hry (hrdina Ivor). Na ní ověřujeme
  M1 a M2. Complete zůstává cílovou verzí; rozdíly mezi HD a Complete zapisujeme, až je potkáme.
- Savy HD Edition: `Dokumenty\Ubisoft\Heroes of Might & Magic III - HD Edition\pref\games\`,
  mapy: `<Steam>\steamapps\common\Heroes of Might & Magic III - HD Edition\data\maps\CZ\`.

---

## Rozhodnutí (2026-12-16) — 3D svět (M3)

- **Měřítko = herní proporce:** modely ve stopě šablony, výška podle spritu (px / 32 = dlaždice), ne realistické metry.
- **Hory = hybrid:** dlaždice hor zvednou terén, skalní model stojí navrch.
- **Herní textura terénu na 3D reliéfu** jen jako volba s načtenými LOD; výchozí terén je procedurální.
- **Galerie modelů veřejně na Netlify** (`/gallery`).

Podrobnosti v [M3_TASKS.md](M3_TASKS.md#rozhodnutí-uživatele-2026-12-16).

---

## M0 — Kostra aplikace ✅ (2026-12-07)

LOD/DEF, parser h3m (RoE/AB/SoD), heuristický save, 360° scéna s billboardy, export PNG, demo svět.

---

## M1 — Skutečná data z Complete edice + nasazení ✅ (2026-12-15)

Cíl: z originálních map a LOD souborů Complete edice správně vznikne model světa; aplikace běží na Netlify.

Rozpad na tasky T1–T13: [M1_TASKS.md](M1_TASKS.md).

- [x] Netlify: propojit repo, deploy z `main`, náhledy z PR (deploy previews) — T1, 2026-12-15, https://heroesworldviewer.netlify.app
- [x] Načíst `H3sprite.lod`, `H3bitmap.lod` z instalace Complete a ověřit DEF dekodér (formáty 0–3, stíny, průhlednost) — T5, T6, 2026-12-15
- [x] Projít několik map (malá/obří, s podzemím, RoE/AB/SoD) přes `npm run inspect` — parser nesmí spadnout — T7, T8: 207 map, 2026-12-15
- [x] Ověřit kotvy objektů (pravý dolní roh) a masky průchodnosti/obsazení dlaždic (potřeba pro rozmístění 3D modelů) — T4, 2026-12-14
- [x] Ověřit terén, řeky, cesty včetně zrcadlení a přechodů — T11, 2026-12-15
- [x] Ověřit pozici hrdiny (`x-1`) a směr pohledu (yaw 0 = sever) — T12, 2026-12-15
- [x] Statistika četnosti typů objektů přes všechny dostupné mapy (`npm run inspect -- --stats`) → pořadí, v jakém dělat 3D modely — T9, `docs/OBJECT_STATS.md`
- [x] Opravit zjištěné chyby, každou pokrýt testem; poznámky do `docs/H3M_NOTES.md`

**Hotovo, když:** 3+ reálné mapy (včetně jedné s podzemím) se načtou bez chyby, objekty stojí na správných
dlaždicích (porovnáno s editorem map), aplikace je dostupná na Netlify URL a existuje seznam typů objektů
seřazený podle četnosti.

---

## M2 — Savegamy z Complete edice ✅ (2026-12-16)

Cíl: z `.GM1` se správně zobrazí aktuální stav světa, ne jen původní mapa.

Rozpad na tasky T14–T24: [M2_TASKS.md](M2_TASKS.md).

- [x] Potvrdit gzip + magii `H3SVG` a strukturu hlavičky na savu z Complete — **na savu z HD Edition (SoD) ověřeno 2026-12-14**; HD Edition bereme jako Complete (rozhodnuto 2026-12-15)
- [x] Najít pole hrdinů a ověřit layout (souřadnice, vlastník, jméno) — 2026-12-14 na savu z HD Edition: pozice, vlastník, třída, armáda, jméno (porovnáno se screenshotem); `h3save.ts` je čte
- [x] Najít pole dlaždic a jeho krok; ověřit terén/řeky/cesty proti mapě — 2026-12-16 (T17): záznamy proměnné délky, 100 % shoda s mapou
- [x] Najít seznam objektů: sebrané artefakty/zdroje, poražené příšery, vlastníci dolů a měst — 2026-12-16 (T18, T19)
- [x] **Stačí jen save (bez `.h3m`)** (2026-12-16, T20) — rozhodnuto 2026-12-14, priorita: ze savu číst terén/řeky/cesty
      (pole dlaždic) a seznam objektů se šablonami, aby uživatel nemusel hledat původní mapu.
      Krok 1 terén (pohled bez objektů), krok 2 objekty. Do té doby, když mapa chybí: terén + hrdinové
      nebo srozumitelná hláška. Potřebuje referenční save → jen PC s hrou.
- [x] **Výběr hrdiny ze savu na webu** (přidáno 2026-12-15) — seznam všech hrdinů ze savu (jméno, třída,
      barva hráče, pozice), seskupený podle hráče, výchozí = hrdina hráče na tahu; po výběru se přegeneruje
      360° pohled. Hotovo 2026-12-16 (T16, T21): výchozí je hrdina vybraný ve hře, ověřeno na save-2 (Ivor).
- [x] Builder syntetického savu v `tests/builders.ts` podle zjištěného formátu — `buildSave` (SoD i HotA), 2026-12-16 (T22)
- [x] Aktualizovat `docs/SAVEGAME_FORMAT.md` (ověřeno vs. hypotéza) — 2026-12-16 (T24)

**Hotovo, když:** na 2+ reálných savech z Complete (různé mapy, různá fáze hry) jsou všichni hrdinové
na správných pozicích, sebrané objekty zmizí, vlastnictví budov odpovídá hře a otevřené otázky
v `SAVEGAME_FORMAT.md` pro Complete jsou uzavřené.

---

## M3 — 3D svět: základ ✅ (2026-12-17)

Cíl: místo plochých kulis stojí hrdina v 3D krajině s 3D objekty. Ještě ne „krásné“, ale prostorově správné.

Rozpad na tasky T25–T45: [M3_TASKS.md](M3_TASKS.md) (2026-12-16).

- [x] Návrh 3D architektury (`docs/RENDER_3D.md`): měřítko (1 dlaždice = ? m), výška oka, LOD/instancing, rozpočet výkonu — T25, 2026-12-16
- [x] 3D terén: výšková mapa odvozená z typu terénu a objektů (hory/kopce → reliéf, voda → hladina níž), plynulé přechody mezi terény — T31, T32, 2026-12-16
- [x] Voda jako samostatný povrch (odraz, vlnky), řeky a cesty jako zahloubené/vydlážděné pásy v terénu — T33, 2026-12-16
- [x] Rozhraní generátoru modelu: `(params, seed) → Object3D` + metadata (stopa v dlaždicích, výška, kategorie) — T27, 2026-12-16
- [x] Katalog „typ/podtyp objektu → generátor + parametry + měřítko + natočení“, lazy načítání po kategoriích — T28, 2026-12-16
- [x] Galerie modelů (dev stránka `/gallery.html`): všechny modely vedle sebe, otáčení, přepínání seedu,
      srovnání se spritem ze hry (pokud jsou načtené LOD) — slouží ke schvalování modelů — T35, 2026-12-16
- [x] Procedurální materiály: kůra, listí, kámen, dřevo, omítka, střešní tašky, kov — T34, 2026-12-16
- [x] Rozmístění modelu podle masky obsazení dlaždic (víc dlaždic = větší model / skupina modelů) — T29, 2026-12-16
- [x] Záloha: objekt bez modelu → neutrální placeholder (nebo billboard ze spritu, je-li načtený LOD) — T30, 2026-12-17
- [x] První sada modelů pro nejčastější objekty dle statistiky z M1: stromy, hory/skály, zdroje, doly,
      města, hrdina na koni, příšery (obecná postava) — T36–T42, 2026-12-16 (příšera schválená 2026-12-17 jako procedurální záloha, GLB podle T41)
  Pořadí generátorů podle `docs/OBJECT_STATS.md` (207 map RoE/AB/SoD, 485 774 objektů; T9).
  Procenta = podíl všech objektů, v závorce kumulativně:
  1. hory a skály (134, 147, 136, 210) — 19,3 % (19,3 %)
  2. listnaté stromy (135, 155, 199) — 17,6 % (36,9 %)
  3. jehličnany (137) — 7,7 % (44,6 %)
  4. zdroje a truhly (76, 79, 101, 29, 12) — 11,3 % (55,9 %)
  5. keře (150, 211) — 5,8 % (61,7 %)
  6. odumřelá vegetace a pařezy (119, 153) — 5,5 % (67,2 %)
  7. květiny, houby, mandragora, hrbolky (120, 129, 131, 133) — 4,9 % (72,1 %)
  8. kopce (206–209) — 3,6 % (75,7 %)
  9. příšera, obecná postava (54, 71–75, 162–164) — 3,5 % (79,2 %)
  10. kráter, lávový proud, sopka (118, 127, 158) — 3,0 % (82,2 %)
  11. útesy a řasy ve vodě (161, 125) — 3,0 % (85,2 %)
  12. kaktusy a duny (116, 148) — 2,1 % (87,3 %)
  13. doly (53) — 1,6 % (88,9 %)
  14. jezero (126, plochý objekt) — 0,9 %
  15. artefakty (5, 65–69) — 0,9 %
  16. obydlí (17, 20, 216–218) — 0,8 %
  17. banky, obelisk, kámen moudrosti (16, 57, 100) — 0,9 %
  18. města (98, 77) — 0,2 % četností, ale velká a v dohledu skoro vždy
  19. hrdina na koni (34) — stanoviště kamery, v dohledu vždy
  20. loď, brány a ostatní navštěvovatelné objekty — zbytek

  Prvních 8 skupin pokryje ~76 % objektů, což stačí na cíl „70 % objektů v dohledu“.
- [x] `docs/ASSETS.md`: seznam generátorů a případných externích assetů (zdroj, licence) — T27, T45, 2026-12-17
- [x] Přepínač „klasický 2D vzhled“ zachovat funkční (nízká priorita) — T26, T44, 2026-12-17

**Hotovo, když:** na referenční mapě má 3D model aspoň 70 % objektů v dohledu (dle statistiky četnosti),
modely první sady jsou schválené v galerii, terén má reliéf a vodu, výkon je ≥ 30 FPS na běžném notebooku,
export 4096 px funguje a úvodní JS se vejde do rozpočtu (≤ 1 MB gzip).

**M3 uzavřený 2026-12-17 (T45):** pokrytí v dohledu 93,0 % (Ivor, save-1) a 91,7 % (Ivor, save-2), 119,7 FPS na notebooku,
export 4096 px ze 3D ~3 s, úvodní JS 191 kB gzip. 3D je výchozí vzhled. Ověření v [M3_TASKS.md](M3_TASKS.md#-t45--uzavření-m3).

---

## M4 — Realistický vzhled ✅ (2026-12-17)

Cíl: pohled působí jako fotografie / moderní hra, ne jako schéma.

Rozpad na tasky T46–T66: [M4_TASKS.md](M4_TASKS.md) (2026-12-17).
Rozhodnutí 2026-12-17 ([M4_TASKS.md](M4_TASKS.md#rozhodnutí-uživatele-2026-12-17)): terén nejdřív procedurální v2 (CC0 jen
pro terén, když neobstojí), horizont podle okraje mapy, **pevné odpoledne** (bez posuvníku denní doby), města zvenku jen
frakce + opevnění + kapitol (budovy v M8), referenční pohledy ze stanovišť v `local/maps`.

- [x] PBR materiály terénu (tráva, písek, sníh, bažina, láva, podzemí…) s detailními texturami a blendingem — T47, T51
- [x] Osvětlení: slunce + obloha (fyzikální model atmosféry), stíny (cascaded shadow maps), ambient occlusion — T48–T50
- [x] Vegetace: rozptýlená tráva, keře a kameny na volných dlaždicích (instancing), varianty stromů — T52, T53
- [x] Atmosféra a dálka: vzdušná perspektiva, mlha, horizont za okrajem mapy (moře / hory / mlha) — T54, T55
- [x] Podzemí: jeskynní strop, světla z lávy a pochodní — T56
- [x] Barvy hráčů na vlajkách měst a dolů, animace (vlajky, voda, mlýny) — export bere statický snímek — T57, T58
- [x] Post-processing: tone mapping, bloom, případně hloubka ostrosti pro export — T59
- [x] Rozšířit katalog modelů na ≥ 95 % výskytů objektů v Complete mapách — T60–T62
- [x] Nastavení kvality (nízká/střední/vysoká) a vysoká kvalita pro export (8192 px) — T65
- [x] **Pohled na hrad zvenku** (přidáno 2026-12-15) — když stanoviště sousedí se vchodem města,
      kamera se natočí na bránu a město má 3D model podle frakce a opevnění (hradby, věže, kapitol —
      u savu ze stavu města, u mapy z definice města v `.h3m`); jednotlivé budovy až v M8 — T63, T64

**Uzavřeno 2026-12-17 (T66)** — ověření v [RENDER_3D.md](RENDER_3D.md#snímky-po-a-ověření-m4-t66); modely z T66 schváleny
2026-12-17, FPS na notebooku z T43 zbývá.

**Hotovo, když:** na 3 referenčních pohledech (tráva, sníh/poušť, podzemí) neruší žádný 2D placeholder ani
artefakt, export 8192 px vypadá realisticky a interaktivní pohled drží ≥ 30 FPS na střední kvalitě.

---

## M5 — UX, export a sdílení na mobil ✅ (2026-12-17)

Rozpad na tasky T67–T78: [M5_TASKS.md](M5_TASKS.md) (2026-12-17).
Rozhodnutí 2026-12-17 ([M5_TASKS.md](M5_TASKS.md#rozhodnutí-uživatele-2026-12-17)): nová minimapa v rohu pohledu,
bez File System Access API se LOD ukládá do úložiště prohlížeče, neprůchodnou dlaždici pohyb nepustí a upozorní.

- [x] Zapamatovat složku hry (File System Access API + IndexedDB), fallback pro prohlížeče bez API — T70, 2026-12-17
- [x] XMP metadata GPano v PNG (Facebook, Google Photos poznají 360°) — T71 (i JPEG, výchozí), 2026-12-17
- [x] Volba stanoviště i mimo hrdinu (klik na minimapu), města jako stanoviště — T67, T69, 2026-12-17
- [x] *Nice-to-have:* posuvník denní doby (poloha slunce, barva oblohy a mlhy; M4 má pevné odpoledne a `?sun=` pro ladění)
      — rozhodnutí 2026-12-17: není podmínkou M5 — T77, 2026-12-17 (vzhled schválen)
- [x] **Pohyb po mapě na webu** (přidáno 2026-12-15) — tlačítka (a šipky na klávesnici) pro posun
      stanoviště o 1 dlaždici po čtvercovém gridu (8 směrů, případně i přepnutí nadzemí/podzemí);
      po posunu se přegeneruje 360° pohled se zachovaným směrem kamery. Neprůchodné dlaždice
      (maska z T4) přeskočit nebo upozornit — T68, 2026-12-17 (neprůchodné nepustí a upozorní)
- [x] Formát snapshotu `v1` (`src/model/snapshot.ts`): výřez světa v dohledu + kamera, binárně, deflate,
      base64url; verzovaný, s testy kódování/dekódování a limitem velikosti (≤ 8 kB) — T72, 2026-12-17
- [x] Tlačítko „Sdílet“: vytvoří odkaz `…/#v1=…` (Web Share API na mobilu, jinak kopírování do schránky) — T73, 2026-12-17
- [x] Režim prohlížeče: při otevření odkazu se nezobrazí nahrávání souborů, jen 3D pohled — T73, 2026-12-17
- [x] Mobil: dotyk a gyroskop (DeviceOrientation, žádost o povolení na iOS), celá obrazovka,
      automaticky nižší kvalita podle výkonu zařízení — T74, 2026-12-17
- [x] Chybové hlášky pro nepodporované soubory (HotA, poškozený save, chybějící LOD) a neplatný odkaz — T75, 2026-12-17
- [x] README s návodem pro uživatele (kde v Complete najít LOD a savy, jak sdílet) — T76, 2026-12-17

**Hotovo, když:** nový uživatel podle README zobrazí svůj save na Netlify verzi do 2 minut a vytvoří odkaz;
ten odkaz se na iPhonu i Androidu otevře jako 3D pohled ovládaný gyroskopem (≥ 30 FPS na nízké kvalitě);
při dalším otevření na desktopu není třeba znovu vybírat složku hry a export se na Facebooku/Google Photos
zobrazí jako 360° fotka.

**Uzavřeno 2026-12-17 (T78)** — ověření na telefonech, Facebooku / Google Photos, Netlify a zkoušku README potvrdil
uživatel; tabulka v [M5_TASKS.md](M5_TASKS.md), T78.

---

## M6 — HotA ✅ (2026-12-20)

Rozpad na tasky T79–T90: [M6_TASKS.md](M6_TASKS.md) (2026-12-17). Stav 2026-12-20: hotovo (T79–T90).
Rozhodnutí 2026-12-17 ([M6_TASKS.md](M6_TASKS.md#rozhodnutí-uživatele-2026-12-17)): Soutok (Conflux) do M6, reference
= screeny uživatele v `local/` (`HotA.lod` se nedešifruje), pokrytí HotA map ≥ 99 %, interiér měst HotA až v M8.

- [x] Parser `.h3m` verze 0x20 (rozšířená hlavička, nové objekty a terény) — všech 69 HotA map je revize 10 — T79, T80, T81
- [x] Průzkum HotA savů — odlišnosti od Complete, zapsat do `SAVEGAME_FORMAT.md` (hlavička, hrdinové, dlaždice a objekty;
      savy ze SoD i HotA map, ověřeno na `hm1a`–`hm2b` 2026-12-20) — T82, T83
- [x] 3D modely a materiály pro nové HotA terény a objekty (pokrytí ≥ 99 % výskytů na HotA mapách) — T84–T87
- [x] **Hrady z HotA** (přidáno 2026-12-15) — nové frakce (Cove, Factory, …): rozpoznat v mapě i savu,
      3D modely měst zvenku (navazuje na „pohled na hrad zvenku“ z M4); i chybějící Soutok; interiér v M8 — T88
- [x] UI, hlášky, README a sdílený odkaz s HotA daty — T89; uzavření — T90

**Hotovo, když:** reálná HotA mapa a HotA save splní kritéria M1, M2 a M4.

**Uzavřeno 2026-12-20 (T90)** — savy z HotA map ověřené (T83), galerii schválil uživatel, FPS ⌀ 139,7 na střední kvalitě
(GTX 1660 Ti); tabulka v [M6_TASKS.md](M6_TASKS.md#t90--uzavření-m6).

---

## M7 — Heroes of Might and Magic II ✅ (2026-12-20)

Rozpad na tasky T91–T106: [M7_TASKS.md](M7_TASKS.md) (2026-12-20). Data: fheroes2 1.1.14 s HEROES2.AGG a HEROES2X.AGG,
97 map `.mp2`/`.mx2`, savy fheroes2 `.sav` i původní HoMM2 `.GM1`/`.GX1` z DOSBoxu.

- [x] Ověřit, že model `World` a katalog 3D modelů jsou herně nezávislé — T91, T95
- [x] Čtení `.AGG` archivů a ICN spritů (reference / záloha, 2D vzhled HoMM2) — T92, T101
- [x] Parser map `.MP2`/`.MX2` (podle fheroes2), savy fheroes2 i původní hry — T93, T97, T98, T105, T106
- [x] Mapování objektů HoMM2 na 3D katalog + nové modely (symbolické, finální z 3D programu přes klíče `h2.*`
      manifestu GLB) — T94, T99, T100; sdílený odkaz a galerie — T102
- T104 (mapy `.fh2m` z editoru fheroes2) přesunuto do M9 jako nice-to-have (rozhodnutí uživatele 2026-12-20)

**Hotovo, když:** mapa i save z HoMM2 splní kritéria M1, M2 a M4 a UI rozpozná hru automaticky.

**Uzavřeno 2026-12-20 (T103)** — 97 map bez chyby, savy fheroes2 i původní HoMM2 (datum potvrdil uživatel), FPS ⌀ 141,7
na střední kvalitě (GTX 1660 Ti), modely T99/T100 schválil uživatel; tabulka v [M7_TASKS.md](M7_TASKS.md#t103--uzavření-m7).

---

## M8 — Pohled uvnitř hradu (přidáno 2026-12-15)

Cíl: z hrdiny stojícího ve městě (nebo kliknutím na město) se lze přepnout do 360° pohledu uvnitř hradeb.
Rozpad na tasky T107–T126: [M8_TASKS.md](M8_TASKS.md) (2026-12-20). Rozhodnutí 2026-12-20
([M8_TASKS.md](M8_TASKS.md#rozhodnutí-uživatele-2026-12-20)): kruhové náměstí, všech 12 frakcí HoMM3, vlastní model každé
budovy každé frakce (začíná Bašta), okolí stylizované podle frakce, sdílení odkazem `#t1=`; interiér HoMM2 v M9.

- [x] Rozhodnout pojetí: 3D náměstí uvnitř hradeb s budovami kolem (vlastní kompozice), ne kopie
      herní obrazovky města — kruhové náměstí, rozhodnutí 2026-12-20
- [ ] Číst seznam postavených budov a frakci města (mapa `.h3m` i save) — T107, T108, T109
- [ ] Scéna interiéru: kruhové náměstí, hradby podle opevnění, okolí podle frakce; galerie s přepínáním budov — T110, T111
- [ ] Generátory budov pro 12 frakcí HoMM3 (SoD 8, Soutok, HotA 3) — vlastní modely po vlnách — T114–T125
- [ ] Přepínač „venku / uvnitř“ v UI, export PNG funguje i uvnitř, sdílený odkaz `#t1=` — T112, T113

**Hotovo, když:** pro každou frakci HoMM3 (SoD, Soutok, HotA) se ve městě s plně i minimálně postavenými budovami
zobrazí interiér, který odpovídá postaveným budovám — T126.

---

## M9 — Nice-to-have (přidáno 2026-12-20)

Volitelné úkoly bez termínu; dělají se, až o ně uživatel požádá.

- [ ] Mapy `.fh2m` z editoru fheroes2 (dřív T104 v M7; uživatel editor zatím nepoužívá)
- [ ] Interiér měst HoMM2 (6 frakcí; přesunuto z M8 rozhodnutím uživatele 2026-12-20): budovy z `.mp2` a savů,
      reference `TWN*.ICN` v AGG

---

## Otevřené otázky

- Má sdílený snapshot obsahovat jméno hrdiny a název mapy? (Výchozí návrh: ano, název mapy a jméno hrdiny
  jsou v odkazu viditelné jen tomu, kdo ho dostane.)
- Krátké odkazy přes Netlify Functions + Blobs — jen pokud budou dlouhé `#v1=…` odkazy vadit (např. v SMS).
