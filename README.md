# Heroes World Viewer

Postav se na místo svého hrdiny z **Heroes of Might and Magic III** (nebo **II**) a rozhlédni se kolem: aplikace z uloženého savu
nebo mapy postaví **360° 3D pohled z první osoby**. Pohled jde uložit jako 360° fotku (Facebook, Google Photos)
nebo poslat odkazem, který se otevře i na mobilu, kde se rozhlížíš natáčením telefonu.

**Otevřít:** https://heroesworldviewer.netlify.app

Všechno běží v prohlížeči — save, mapa ani herní soubory se nikam neodesílají.

## Jak na to (2 minuty)

1. Otevři https://heroesworldviewer.netlify.app na počítači.
2. **Save nebo mapa** (krok 2 v panelu): vyber svůj save (`.GM1` … `.GM8`, kampaň `.CGM`) nebo mapu (`.h3m`).
   Pokud po načtení savu chybí stromy a budovy, přidej pod ním i původní mapu, na které hra začala.
3. **Hrdina** (krok 3): vyber hrdinu nebo město — pohled se postaví na jeho místo. U města se kamera natočí na bránu.
4. **Rozhlížej se**: táhni myší (prstem), kolečkem (dvěma prsty) přibliž. Šipkami nebo tlačítky vpravo dole jdeš
   po mapě o políčko, kliknutím do minimapy vlevo nahoře se přeneseš jinam. Shift + šipky otáčí pohledem.
5. **Ulož nebo pošli**: „Fotka 360°“ stáhne panoramatickou fotku, „Sdílet“ zkopíruje odkaz (na mobilu otevře sdílení).

Bez vlastních souborů to jde vyzkoušet tlačítkem **Načíst demo svět**.

### Kde najdu soubory

| Co | Kde (typická instalace ve Windows) |
|---|---|
| Savy | Complete / HotA: složka `Games` v instalaci hry (např. `C:\GOG Games\HoMM 3 Complete\Games\`); HD Edition: `Dokumenty\Ubisoft\Heroes of Might & Magic III - HD Edition\pref\games\`. Když je nenajdeš, vyhledej ve Windows `*.GM1` |
| Mapy | složka `Maps` v instalaci hry (`*.h3m`) |
| Herní grafika (volitelná) | složka `Data` v instalaci: Complete z GOG `…\HoMM 3 Complete\Data`, HD Edition ze Steamu `…\steamapps\common\Heroes of Might & Magic III - HD Edition\data`, HotA `…\Heroes of Might and Magic III - Horn of the Abyss\Data` |

**Herní grafika** (krok 1) je jen doplněk: 3D pohled ji nepotřebuje. Hodí se pro texturu terénu ze hry, pro klasický
2D vzhled a pro objekty, které ještě nemají 3D model. Stačí vybrat celou složku `Data` (nebo jen `H3sprite.lod`);
prohlížeč si ji zapamatuje, takže příště ji nevybíráš znovu (v Chrome / Edge jen potvrdíš povolení). Tlačítko
„Zapomenout herní soubory“ ji z prohlížeče smaže.

### Heroes of Might and Magic II

Stejně se otevře i druhý díl: mapy `.mp2` / `.mx2` (Succession Wars i Price of Loyalty), savy původní hry `.GM1` / `.GX1`
(složka `GAMES` v instalaci) a savy **fheroes2** `.sav` (fheroes2 1.1.14; Windows: `%APPDATA%\fheroes2\files\save`).
Save HoMM2 nese jen terén, hrdiny a vlastníky — objekty doplní původní mapa ze složky `MAPS`, přidaná pod savem;
sebrané suroviny a poražené příšery pak zmizí. Objekty HoMM2 mají zatím 3D modely z HoMM3 s nejbližším vzhledem.

### Sdílení a mobil

- **Odkaz** obsahuje jen výřez mapy kolem stanoviště (do dohledu) a směr pohledu — bez herních souborů a jmen hrdinů.
  Data jsou za `#` v adrese, takže je prohlížeč neposílá ani na náš server.
- Na telefonu se odkaz otevře rovnou jako 3D pohled. **Gyroskop** zapne tlačítko „Gyroskop“ (iPhone se zeptá na povolení
  pohybu a orientace), **⛶** přepne na celou obrazovku. Na iPhonu je celá obrazovka jen po „Sdílet → Přidat na plochu“.
- **360° fotka** (JPEG nebo PNG) nese metadata panoramatu, Facebook i Google Photos ji zobrazí jako 360°.

### Omezení

- Mapy **Horn of the Abyss** jdou do verze 1.8 (revize formátu ≤ 10), včetně terénů vysočina a pustina, frakcí Přístav, Továrna a Bulwark; skripty událostí map se nečtou. Kampaně `.h3c` zatím ne
  (savy z kampaně `.CGM` ano).
- Čtení savů je heuristické; kdyby se save nenačetl dobře, přidej k němu původní mapu, nebo dej vědět.
- Herní grafika je majetkem jejích vlastníků a v repozitáři ani v aplikaci není; čte se jen z tvé instalace.

## Pro vývojáře

Potřebuješ Node.js 24 (stejně jako build na Netlify).

```
npm ci
npm run dev        # http://localhost:5173
npm test
npm run build
```

Stav projektu a plán: [docs/PROGRESS.md](docs/PROGRESS.md), [docs/ROADMAP.md](docs/ROADMAP.md) (i na `/roadmap`), pravidla
pro práci v repu v [CLAUDE.md](CLAUDE.md). Formáty: [docs/SAVEGAME_FORMAT.md](docs/SAVEGAME_FORMAT.md),
[docs/H3M_NOTES.md](docs/H3M_NOTES.md), HoMM2 [docs/H2_NOTES.md](docs/H2_NOTES.md), [docs/SNAPSHOT_FORMAT.md](docs/SNAPSHOT_FORMAT.md) (sdílený odkaz); 3D vzhled
[docs/RENDER_3D.md](docs/RENDER_3D.md). Deploy na Netlify z `main`.
