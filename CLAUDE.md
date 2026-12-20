# CLAUDE.md — Heroes World Viewer

Webová aplikace, která načte savegame (nebo mapu) z Heroes of Might and Magic III (později II)
a zobrazí **360° pohled z první osoby z místa vybraného hrdiny**. Kamera se nehýbe, jen rotuje.
Výstup: interaktivní pohled v prohlížeči + export equirectangular PNG (2:1).

## Práce ze dvou počítačů / dvou účtů

Na projektu se pracuje střídavě ze **dvou PC a dvou účtů Claude Code**; jediná synchronizace je git/GitHub.
Paměť Claude Code (`~/.claude/...`) se mezi počítači **nesynchronizuje** — vše důležité patří do repa.

- **Na začátku session:** `git pull` a `npm ci` (když se změnil `package-lock.json`). Přečti `docs/PROGRESS.md`.
  Celé to dělá skill `/navazat` (`.claude/skills/navazat/SKILL.md`).
- **Na konci session:** aktualizuj `docs/PROGRESS.md` (co je hotové, co dál, otevřené otázky), commit + push.
- Rozhodnutí, zjištění o formátech souborů a TODO zapisuj do `docs/`, ne do lokální paměti.
- Commity malé a popisné; před pushem `npm test` a `npm run build` musí projít.
- Konce řádků: LF (vynuceno `.gitattributes`), odsazení 2 mezery.
- Lokální věci každého PC (cesty ke hře, savy) patří do `local/` (ignorováno gitem) nebo `.env.local`.

## Autorská práva — nikdy necommitovat

Herní soubory (`*.lod`, `*.def`, `*.pcx`, `*.snd`), savegamy (`*.GM?`, `*.CGM`) ani mapy (`*.h3m`)
**nepatří do gitu** (`.gitignore` je blokuje). Aplikace grafiku čte z instalace uživatele za běhu.
Testy používají jen syntetická data generovaná v `tests/builders.ts`.

## Příkazy

```
npm run dev        # vývojový server http://localhost:5173
npm test           # vitest (testy v tests/)
npm run build      # typecheck + produkční build
npm run inspect -- local/save.GM1 [--dump out.bin] [--find Orrin]   # průzkum skutečného savu/mapy
npm run inspect -- local/maps --strict [--json local/out/x.json]     # dávka: OK/FAIL/SKIP, exit 1 při FAIL
npm run inspect -- objects|templates|tiles <mapa>                    # --class N, --near x,y,z,r, --level, --layer
npm run inspect -- stats local/maps [--md docs/OBJECT_STATS.md]      # četnost objektů
npm run inspect -- coverage local/maps [--near x,y,z,r]             # kolik objektů má 3D model (cíl M3 ≥ 70 %)
npm run inspect -- snapshot local/maps [--at x,y,z] [--radius 24] [--hota]  # velikost sdíleného odkazu #v1= (T72)
npm run lod -- list|def|check <H3sprite.lod> …                     # LOD: výpis, DEF → PNG (--png dir), kontrola všech DEF
```

## Struktura

- `src/formats/` — čtení binárních formátů (bez závislosti na DOM, testovatelné v Node)
  - `binreader.ts` little-endian čtečka, řetězce Windows-1250
  - `decompress.ts` gzip/zlib přes `DecompressionStream`, toleruje poškozený konec
  - `lod.ts` LOD archivy, `def.ts` DEF sprity → RGBA
  - `h3m.ts` mapy RoE/AB/SoD a HotA do revize 10 (příznak `h(n)`, T79), podle VCMI `CMapLoaderH3M`
  - `h3save.ts` **heuristické** čtení savů SoD i HotA (`HERO_LAYOUTS`, viz `docs/SAVEGAME_FORMAT.md`)
  - `loader.ts` detekce typu souboru, spojení savu s původní mapou; `errors.ts` typované chyby načtení s českou radou (T75)
  - `mp2.ts` mapy HoMM2 `.mp2`/`.mx2` (T93, `docs/H2_NOTES.md`): terén, města, doly, hrdinové; ostatní objekty T94
  - `fh2save.ts` savy fheroes2 (T98, `docs/FH2SAVE_FORMAT.md`): terén a hrdinové, objekty z mapy `.mp2`
  - `h2save.ts` savy původní HoMM2 `.GM1`/`.GX1` z DOSBoxu (T106, `docs/H2SAVE_FORMAT.md`): terén, hrdinové, vlastníci měst
  - `xmp.ts` metadata 360° fotky (XMP GPano) v PNG i JPEG (T71)
- `src/model/world.ts` — herně nezávislý model (`World`, `Tile`, `MapObject`, `Hero`); `demo.ts` demo svět
- `src/model/viewpoint.ts` — stanoviště (hrdina / město / vlastní), průchodnost, krok po gridu (T67, T68);
  `snapshot.ts` sdílený odkaz `#v1=` (výřez + souhrn úrovně + kamera, viz `docs/SNAPSHOT_FORMAT.md`, formát zmrazený)
- `src/render/assets.ts` — sprity z LOD nebo procedurální zástupná grafika
- `src/render/scene/` — Three.js scéna: `view.ts` (`PanoramaView`: kamera, ovládání, obloha, export PNG, `?stats`, měření `bench.ts`),
  `look.ts` (vzhled M4: tone mapping, expozice, slunce, světla a barvy oblohy; `?tone=`, `?exposure=`, `?sun=az,el`, `?clouds=`, denní doba `?time=0–1` T77),
  `orientation.ts` (gyroskop → směr kamery, T74),
  `sky.ts` (obloha se sluncem a mraky, zdroj environment mapy),
  `batching.ts` (dávky instancí → `BatchedMesh` po materiálech), `scatter3d.ts` (tráva a kamínky, T53),
  vrstvy `layers2d.ts` (klasický 2D vzhled: zem jako canvas textura, billboardy) a `layers3d.ts` (3D vzhled, výchozí od T45; 2D `?look=2d`)
- `src/render/terrain/` — 3D terén: `heightmap.ts` (výšky, `heightAt`, koryta řek; bez DOM), `network.ts` (průběh cest a řek),
  `material.ts` (procedurální shader terénu s přechody), `water.ts` (vodní hladina)
- `src/render/models/` — 3D generátory modelů (`types.ts` rozhraní, `rng.ts`, `cache.ts`, `textures.ts` + `materials.ts` procedurální
  materiály s triplanárním mapováním a mikroreliéfem, `shading.ts` bump a translucence listí, `geom.ts` pomocníci), generátory `rocks.ts`, `trees.ts`, `vegetation.ts`, `resources.ts`, `buildings.ts` (doly, obydlí, město; průchod `gate`), `creatures.ts` (hrdina na koni, příšery podle id bytosti), `glb.ts` (bytosti z GLB podle manifestu, `?models=/local/models/`), `features.ts` (kráter, láva, sopka, útes, řasy, kaktus, duna), `visitables.ts` (artefakty a drobné navštěvovatelné, T60), `landmarks.ts` (navštěvovatelné budovy, otáčivé lopatky a kola, T61), `towns.ts` (města podle frakce a opevnění, T63), katalog třída → generátor
  (`catalog.ts`), rozmístění podle masky (`placement.ts`), lazy chunky (`registry.ts`); viz `docs/RENDER_3D.md`, `docs/ASSETS.md`
- `src/render/minimap.ts` — minimapa (pixely 1 px / dlaždice, převod souřadnic, T69)
- `src/ui/lodstore.ts` — zapamatované herní soubory (handle složky nebo kopie LOD v IndexedDB, T70)
- `src/render/ground.ts` — malování země (terén, řeky, cesty, ploché objekty), sdílené s `topview.ts` (ladicí pohled shora, `?view=top`)
- `src/model/h3objects.ts` — katalog tříd objektů; `src/model/tileinfo.ts` — co je na dlaždici; `src/model/townview.ts` — natočení na bránu města (T64)
- `src/main.ts`, `index.html`, `src/ui/style.css` — UI (česky)
- `gallery.html`, `src/gallery/` — galerie 3D modelů (`/gallery`, T35): varianty, seed, materiály, srovnání se spritem, stav z `ASSETS.md`

## Konvence souřadnic

1 dlaždice = 1 jednotka; +X = východ (x na mapě), +Z = jih (y na mapě), +Y nahoru.
Pozice objektu v h3m = pravá dolní dlaždice spritu. Hrdina v h3m stojí na `x-1`.
Yaw 0 = pohled na sever (−Z).

## Ověřování

UI ověřuj v prohlížeči (`.claude/launch.json` → konfigurace `dev`) tlačítkem „Načíst demo svět“.
Export lze otestovat z konzole: `await hwv.view.exportEquirect(2048)`.
Stanoviště odkazem: `?open=/local/…&at=x,y,z&yaw=°` (`&lod=/local/gogdata/H3SPRITE_HD.LOD`); referenční pohledy M4 v `docs/RENDER_3D.md`.
Sdílený odkaz z konzole: `(await hwv.shareLink()).url`; otevře režim prohlížeče (`body.viewer`, jen 3D). Mobil: `resize_window` mobile.
Druhý dev server vedle jiné session: konfigurace `dev-5174` v `.claude/launch.json`.
Snímek do `local/out/` z konzole dev serveru: `await hwv.snapshot('m4/x.png', 4096)` (bez šířky = živý pohled).
Výkon: `?look=3d&bench&open=/local/reference/save-2.GM1` (dev server) nebo `await hwv.view.benchmark(10)` — viz `docs/RENDER_3D.md`, „Měření (T43)“.
`npm run build` vypíše rozpočet JS (gzip) a varuje při překročení.
