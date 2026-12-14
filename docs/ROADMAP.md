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

---

## M0 — Kostra aplikace ✅ (2026-12-07)

LOD/DEF, parser h3m (RoE/AB/SoD), heuristický save, 360° scéna s billboardy, export PNG, demo svět.

---

## M1 — Skutečná data z Complete edice + nasazení

Cíl: z originálních map a LOD souborů Complete edice správně vznikne model světa; aplikace běží na Netlify.

- [ ] Netlify: propojit repo, deploy z `main`, náhledy z PR (deploy previews)
- [ ] Načíst `H3sprite.lod`, `H3bitmap.lod` z instalace Complete a ověřit DEF dekodér (formáty 0–3, stíny, průhlednost)
- [ ] Projít několik map (malá/obří, s podzemím, RoE/AB/SoD) přes `npm run inspect` — parser nesmí spadnout
- [ ] Ověřit kotvy objektů (pravý dolní roh) a masky průchodnosti/obsazení dlaždic (potřeba pro rozmístění 3D modelů)
- [ ] Ověřit terén, řeky, cesty včetně zrcadlení a přechodů
- [ ] Ověřit pozici hrdiny (`x-1`) a směr pohledu (yaw 0 = sever)
- [ ] Statistika četnosti typů objektů přes všechny dostupné mapy (`npm run inspect -- --stats`) → pořadí, v jakém dělat 3D modely
- [ ] Opravit zjištěné chyby, každou pokrýt testem; poznámky do `docs/H3M_NOTES.md`

**Hotovo, když:** 3+ reálné mapy (včetně jedné s podzemím) se načtou bez chyby, objekty stojí na správných
dlaždicích (porovnáno s editorem map), aplikace je dostupná na Netlify URL a existuje seznam typů objektů
seřazený podle četnosti.

---

## M2 — Savegamy z Complete edice

Cíl: z `.GM1` se správně zobrazí aktuální stav světa, ne jen původní mapa.

- [ ] Potvrdit gzip + magii `H3SVG` a strukturu hlavičky na savu z Complete
- [ ] Najít pole hrdinů a ověřit layout (souřadnice, vlastník, jméno) metodou „dva savy, jeden krok“
- [ ] Najít pole dlaždic a jeho krok; ověřit terén/řeky/cesty proti mapě
- [ ] Najít seznam objektů: sebrané artefakty/zdroje, poražené příšery, vlastníci dolů a měst
- [ ] Když původní mapa chybí: aspoň terén + hrdinové ze savu, nebo srozumitelná hláška
- [ ] Builder syntetického savu v `tests/builders.ts` podle zjištěného formátu
- [ ] Aktualizovat `docs/SAVEGAME_FORMAT.md` (ověřeno vs. hypotéza)

**Hotovo, když:** na 2+ reálných savech z Complete (různé mapy, různá fáze hry) jsou všichni hrdinové
na správných pozicích, sebrané objekty zmizí, vlastnictví budov odpovídá hře a otevřené otázky
v `SAVEGAME_FORMAT.md` pro Complete jsou uzavřené.

---

## M3 — 3D svět: základ

Cíl: místo plochých kulis stojí hrdina v 3D krajině s 3D objekty. Ještě ne „krásné“, ale prostorově správné.

- [ ] Návrh 3D architektury (`docs/RENDER_3D.md`): měřítko (1 dlaždice = ? m), výška oka, LOD/instancing, rozpočet výkonu
- [ ] 3D terén: výšková mapa odvozená z typu terénu a objektů (hory/kopce → reliéf, voda → hladina níž), plynulé přechody mezi terény
- [ ] Voda jako samostatný povrch (odraz, vlnky), řeky a cesty jako zahloubené/vydlážděné pásy v terénu
- [ ] Pipeline modelů: formát glTF/GLB, katalog „typ/podtyp objektu → model + měřítko + natočení“, lazy načítání
- [ ] Rozmístění modelu podle masky obsazení dlaždic (víc dlaždic = větší model / skupina modelů)
- [ ] Záloha: objekt bez modelu → billboard ze spritu (LOD) nebo neutrální placeholder
- [ ] První sada modelů pro nejčastější objekty dle statistiky z M1: stromy, hory/skály, zdroje, doly, města, hrdina na koni, příšery (obecná postava)
- [ ] `docs/ASSETS.md`: zdroj, autor a licence každého modelu/textury

**Hotovo, když:** na referenční mapě má 3D model aspoň 70 % objektů v dohledu (dle statistiky četnosti),
terén má reliéf a vodu, výkon je ≥ 30 FPS na běžném notebooku a export 4096 px funguje.

---

## M4 — Realistický vzhled

Cíl: pohled působí jako fotografie / moderní hra, ne jako schéma.

- [ ] PBR materiály terénu (tráva, písek, sníh, bažina, láva, podzemí…) s detailními texturami a blendingem
- [ ] Osvětlení: slunce + obloha (fyzikální model atmosféry), stíny (cascaded shadow maps), ambient occlusion
- [ ] Vegetace: rozptýlená tráva, keře a kameny na volných dlaždicích (instancing), varianty stromů
- [ ] Atmosféra a dálka: vzdušná perspektiva, mlha, horizont za okrajem mapy (moře / hory / mlha)
- [ ] Podzemí: jeskynní strop, světla z lávy a pochodní
- [ ] Barvy hráčů na vlajkách měst a dolů, animace (vlajky, voda, mlýny) — export bere statický snímek
- [ ] Post-processing: tone mapping, bloom, případně hloubka ostrosti pro export
- [ ] Rozšířit katalog modelů na ≥ 95 % výskytů objektů v Complete mapách
- [ ] Nastavení kvality (nízká/střední/vysoká) a vysoká kvalita pro export (8192 px)

**Hotovo, když:** na 3 referenčních pohledech (tráva, sníh/poušť, podzemí) neruší žádný 2D placeholder ani
artefakt, export 8192 px vypadá realisticky a interaktivní pohled drží ≥ 30 FPS na střední kvalitě.

---

## M5 — UX a export

- [ ] Zapamatovat složku hry (File System Access API + IndexedDB), fallback pro prohlížeče bez API
- [ ] XMP metadata GPano v PNG (Facebook, Google Photos poznají 360°)
- [ ] Volba stanoviště i mimo hrdinu (klik na minimapu), města jako stanoviště, nastavení denní doby
- [ ] Dotyk / gyroskop na mobilu, celá obrazovka
- [ ] Chybové hlášky pro nepodporované soubory (HotA, poškozený save, chybějící LOD)
- [ ] README s návodem pro uživatele (kde v Complete najít LOD a savy)

**Hotovo, když:** nový uživatel podle README zobrazí svůj save na Netlify verzi do 2 minut, při dalším
otevření nemusí znovu vybírat složku hry a export se na Facebooku/Google Photos zobrazí jako 360° fotka.

---

## M6 — HotA

- [ ] Parser `.h3m` verze 0x20 (rozšířená hlavička, nové objekty a terény)
- [ ] Průzkum HotA savů — odlišnosti od Complete, zapsat do `SAVEGAME_FORMAT.md`
- [ ] 3D modely a materiály pro nové HotA terény a objekty

**Hotovo, když:** reálná HotA mapa a HotA save splní kritéria M1, M2 a M4.

---

## M7 — Heroes of Might and Magic II

- [ ] Ověřit, že model `World` a katalog 3D modelů jsou herně nezávislé
- [ ] Čtení `.AGG` archivů a ICN spritů (reference / záloha)
- [ ] Parser map `.MP2` (podle fheroes2), průzkum savů `.SAV`
- [ ] Mapování objektů HoMM2 na 3D katalog + nové modely

**Hotovo, když:** mapa i save z HoMM2 splní kritéria M1, M2 a M4 a UI rozpozná hru automaticky.

---

## Otevřené otázky

- Zdroj 3D modelů: CC0 knihovny (Poly Haven, Quaternius, Kenney), vlastní modelování (Blender),
  nebo AI generování modelů? Nejspíš kombinace — rozhodnout v rámci M3 podle kvality a licencí.
- Velikost modelů vs. Netlify limity (free tier 100 GB přenosu/měsíc): komprese Draco/meshopt + KTX2 textury.
- Výkon realistického renderu na mobilu — případně jen nízká kvalita nebo jen předpočítaný export.
- Má zůstat přepínač „klasický 2D vzhled“ (billboardy ze spritů)? Je skoro zadarmo, protože ho už máme.
