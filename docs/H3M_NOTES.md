# Poznámky k formátu `.h3m` a DEF/LOD — ověřeno na skutečných datech

Zdroj pravdy pro M1. Jen fakta a odvozená čísla, nikdy herní grafika ani bajty map.

## Masky šablon — ověřeno (2026-12-14)

Mapa „Zakopaný poklad“ (`Buried Treasure.h3m` z HD Edition, RoE, 72×72×2, 1930 objektů).

Šablona má dvě masky po 6 bajtech (`passable`, `visitable`), 6 řádků × 8 sloupců:

- **bajt 5 = řádek kotvy** (spodní), bajt `5 + dy` je `dy` řádků nad ní,
- **bit 0x80 = sloupec kotvy** (pravý), bit `0x80 >> n` je `n` dlaždic vlevo od kotvy,
- `passable`: **bit 0 = blokováno**, `visitable`: bit 1 = vstup.

Shodné s VCMI (`ObjectTemplate::readMap`). Kód čte masky jen přes `templateTiles()` v `src/model/world.ts`.

| Objekt | `passable` (řádky 0–5) | `visitable` | Výsledek |
|---|---|---|---|
| Zdroj (`AVTwood0`, třída 79) | `FF FF FF FF FF 7F` | `… 00 80` | 1×1, vstup = kotva |
| Důl (`AVMore0`, třída 53) | `FF FF FF FF 1F 1F` | `… 00 40` | 3×2, vstup dole uprostřed (dx −1) |
| Náhodné město (`AVCrand0`, třída 77) | `FF FF FF 8F 07 07` | `… 00 20` | 5×3, vstup dole dx −2, horní řada jen dx −3…−1 |

Statistika rozměrů na celé mapě po opravě: zdroje 31× 1×1, města 10× 5×3, doly 3×2 / 3×1 / 4×2,
žádný objekt široký 8 dlaždic.

**Původní chyba:** `templateFootprint()` bral jako sloupec kotvy bit 0x01, takže každý 1×1 objekt
vycházel 8 dlaždic široký a v 360° pohledu zakrýval výhled. Builder v `tests/builders.ts` chybu zrcadlil
(`FC FC` místo `3F 3F`), proto testy procházely.

## Pozice hrdiny

V `.h3m` je u hrdiny uložené `x + 1` (parser odečítá 1). V savu je `x` přímo dlaždice, na které hrdina
stojí (viz `SAVEGAME_FORMAT.md`). Ivor v referenčním savu: [2, 67, 0], stojí na cestě vlevo od města,
jehož kotva je [8, 68].

## Otevřené otázky

- Třída 135 jsou na této mapě stromy (`AVLAUTR*`, `AVLSPTR*`), renderer je kreslí jako hory → T2.
- Ověřit směr pohledu a kompas proti hře (T12).
