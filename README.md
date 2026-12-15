# Heroes World Viewer

Zobrazí okolí hrdiny z Heroes of Might and Magic III jako **360° panorama z pohledu první osoby**,
přímo z uloženého savu nebo mapy. Běží v prohlížeči, soubory se nikam neodesílají.

**Online:** https://heroesworldviewer.netlify.app (deploy z `main`, roadmapa na `/roadmap`)

## Spuštění

Potřebuješ Node.js 24 (stejně jako build na Netlify).

```
npm ci
npm run dev
```

Otevři http://localhost:5173 a:

1. (volitelně) vyber `H3sprite.lod` ze složky `Data` instalace HoMM3 — jinak se použije zástupná grafika,
2. načti savegame (`.GM1`…) nebo mapu (`.h3m`); k savu můžeš přidat původní mapu kvůli objektům,
3. vyber hrdinu, rozhlížej se myší a ulož 360° PNG.

Bez souborů lze vyzkoušet tlačítkem **Načíst demo svět**.

## Stav

Mapy `.h3m` (RoE/AB/SoD) se čtou plně. Čtení savegamů je zatím **experimentální** (heuristika),
viz [docs/SAVEGAME_FORMAT.md](docs/SAVEGAME_FORMAT.md) a [docs/PROGRESS.md](docs/PROGRESS.md).

Herní grafika je majetkem jejích vlastníků a v repozitáři není; aplikace ji čte z tvé vlastní instalace.
