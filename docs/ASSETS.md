# 3D assety — generátory a licence

Všechny 3D modely jsou **parametrické generátory v TypeScriptu** (`src/render/models/`), textury procedurální
(ROADMAP, rozhodnutí 2026-12-14). Žádná herní grafika, žádné binární soubory v gitu. Rozhraní a pravidla:
[RENDER_3D.md](RENDER_3D.md), tasky [M3_TASKS.md](M3_TASKS.md).

Stav schválení: ⬜ rozpracováno · 👀 čeká na kontrolu v galerii · ✅ schváleno člověkem (datum) · ❌ vrátit.

## Generátory

| Generátor | Kategorie | Třídy objektů | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `rock.boulder` | rock | (ukázka T27; mapování tříd v T28/T36) | `rocks.ts` | ⬜ | balvan z deformovaného ikosaedru, `high` 320 / `low` 80 trojúhelníků |

## Materiály

Do T34 jen barevné `MeshStandardMaterial` podle klíče (`materials.ts`). Procedurální textury doplní T34.

## Externí assety

Žádné. Pokud by se v T41 rozhodlo pro GLB z externího AI nástroje, sem patří: soubor, zdroj/nástroj, licence,
kdo ho vytvořil, datum.
