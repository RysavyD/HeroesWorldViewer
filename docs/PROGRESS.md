# Stav projektu

Aktualizuj na konci každé session (na kterémkoli počítači) a pushni.

## Hotovo

- 2026-12-07 — Kostra aplikace (Vite + TypeScript + Three.js), testy (vitest, syntetická data).
  - Čtení LOD archivů a DEF spritů (formáty 0–3, stíny).
  - Parser `.h3m` map RoE/AB/SoD (terén, šablony, objekty, hrdinové).
  - Heuristické čtení savegamu (hlavička, dlaždice, pole hrdinů) — **neověřeno na skutečném savu**.
  - Spojení savu s původní mapou (objekty z mapy, terén a hrdinové ze savu).
  - 360° pohled: zem jako canvas textura (terén, řeky, cesty, ploché objekty), objekty jako billboardy,
    obloha, mlha, rozhlížení myší a šipkami, zoom kolečkem, kompas.
  - Export equirectangular PNG (2048–8192 px), střed = aktuální směr pohledu.
  - Demo svět se zástupnou grafikou (funguje bez herních souborů).

- 2026-12-14 — Referenční data na PC s hrou (HD Edition ze Steamu) v `local/reference/`: mapa
  „Zakopaný poklad“ (`Buried Treasure.h3m`), `save-1.gm1`, `screen-1.png`. Savy HD Edition jsou
  v `Dokumenty\Ubisoft\Heroes of Might & Magic III - HD Edition\pref\games\`.
  Na savu ověřena hlavička a pole hrdinů (pozice, vlastník, třída, armáda, jméno) — viz `SAVEGAME_FORMAT.md`.
  `h3save.ts` podle toho přepsaný: ze savu se načtou hrdinové na mapě včetně třídy a armády,
  terén a objekty zatím z původní mapy. 360° pohled na reálné mapě je zatím nepoužitelný
  (obří zástupné objekty) — nejspíš chyba masek šablon, řeší T4.
- 2026-12-14 — **T4 hotovo:** chyba v pořadí bitů masek šablon potvrzena na reálné mapě a opravena
  (`templateTiles()`, opravený builder i demo, testy). 360° pohled u Ivora už dává smysl: cesta,
  stromy a budovy na správných místech. Zjištění v `H3M_NOTES.md`, ROADMAP doplněna o referenční data.
  Další: T2 (stromy třídy 135 se kreslí jako hory), T3, T10.

## Další kroky

Úplný plán po milnících: [ROADMAP.md](ROADMAP.md). Aktuálně: **M1 — skutečná data z Complete edice + nasazení na Netlify**.
Rozhodnuto 2026-12-14: primárně Complete edice, nasazení na Netlify, cílová grafika plné realistické 3D.

2026-12-14 — M1 rozpadnuto na tasky T1–T13: **[M1_TASKS.md](M1_TASKS.md)** (pořadí, závislosti, kritéria).
Hned paralelně: T1 Netlify, T2 katalog tříd objektů, T3 `inspect` v2, T4 masky šablon.

1. Otestovat se skutečnými soubory: `H3sprite.lod` + `.h3m` mapa (ověřit DEF dekodér, kotvy objektů, cesty/řeky).
2. Průzkum skutečného `.GM1` savu podle `docs/SAVEGAME_FORMAT.md` a úprava `h3save.ts`.
3. Animace vlajek / barvy hráčů na objektech (paleta indexy hráčských barev).
4. Pamatovat si vybranou složku hry (File System Access API + IndexedDB).
5. XMP metadata v PNG (GPano), aby export poznaly 360° prohlížeče (Facebook, Google Photos).
6. HotA mapy (`.h3m` verze 0x20), později HoMM2 (`.MP2`, `.SAV`).

## Známá omezení

- Billboardy jsou svislé ploché sprity z pohledu shora → budovy působí jako kulisy.
- Objekty sebrané během hry se zobrazují, dokud neumíme číst seznam objektů ze savu.
