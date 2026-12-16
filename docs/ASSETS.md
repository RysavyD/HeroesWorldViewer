# 3D assety — generátory a licence

Všechny 3D modely jsou **parametrické generátory v TypeScriptu** (`src/render/models/`), textury procedurální
(ROADMAP, rozhodnutí 2026-12-14). Žádná herní grafika, žádné binární soubory v gitu. Rozhraní a pravidla:
[RENDER_3D.md](RENDER_3D.md), tasky [M3_TASKS.md](M3_TASKS.md).

Stav schválení: ⬜ rozpracováno · 👀 čeká na kontrolu v galerii · ✅ schváleno člověkem (datum) · ❌ vrátit.

## Generátory

| Generátor | Kategorie | Třídy objektů | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `rock.boulder` | rock | 147, 136, 210 (T28) | `rocks.ts` | ⬜ | balvan z deformovaného ikosaedru, `high` 320 / `low` 80 trojúhelníků |

## Materiály

Klíč `MaterialKey` → sdílený `MeshStandardMaterial` s procedurální tileable texturou (`textures.ts`, 256 px, generuje se líně)
a triplanárním mapováním v lokálním prostoru modelu (`materials.ts`, T34) — generátory nepotřebují UV. Všechny materiály jsou
vidět v galerii (`/gallery`, režim Materiály).

| Klíč | Textura | Poznámka |
|---|---|---|
| `stone`, `stone-dark`, `sand-stone` | kámen, tmavý kámen, pískovec s vrstvami | flat shading |
| `lava-rock` | tmavá skála se žhavými body | lehce emisivní |
| `bark`, `wood` | kůra s rýhami, prkna s letokruhy | |
| `leaves`, `needles`, `leaves-dead` | listí v chomáčích, jehličí, suché listí | |
| `plaster`, `roof-tiles` | omítka s prasklinami, řady tašek | |
| `metal`, `gold`, `crystal` | broušený kov, zlato, fazetky | metalness ~0,5 do M4 (bez env mapy) |
| `placeholder` | — | jen barva, tónovaná podle kategorie |

## Externí assety

Žádné. Pokud by se v T41 rozhodlo pro GLB z externího AI nástroje, sem patří: soubor, zdroj/nástroj, licence,
kdo ho vytvořil, datum.
