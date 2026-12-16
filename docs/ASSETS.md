# 3D assety — generátory a licence

Všechny 3D modely jsou **parametrické generátory v TypeScriptu** (`src/render/models/`), textury procedurální
(ROADMAP, rozhodnutí 2026-12-14). Žádná herní grafika, žádné binární soubory v gitu. Rozhraní a pravidla:
[RENDER_3D.md](RENDER_3D.md), tasky [M3_TASKS.md](M3_TASKS.md).

Stav schválení: ⬜ rozpracováno · 👀 čeká na kontrolu v galerii · ✅ schváleno člověkem (datum) · ❌ vrátit.

## Generátory

| Generátor | Kategorie | Třídy objektů | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `rock.boulder` | rock | kameny na kopcích 206–209, 123 | `rocks.ts` | ✅ 2026-12-16 | balvan z deformovaného ikosaedru, `high` 320 / `low` 80 trojúhelníků; sníh na sněhu |
| `rock.outcrop` | rock | 147, 136, 210 | `rocks.ts` | ✅ 2026-12-16 | shluk 2–5 balvanů přes stopu, největší nejvyšší; mech/sníh na plochých stěnách |
| `rock.mountain` | rock | 134 | `rocks.ts` | ✅ 2026-12-16 | štít jako výšková mapa (1–2 vrcholy, hřebeny), kusy 1,7 dlaždice se překrývají do hřebene podle masky; rezavá skála + mech, sníh, pískovec, láva |
| `tree.broadleaf` | tree | 135, 155, 199 | `trees.ts` | ✅ 2026-12-16 | kmen + 3–6 hrudovitých chomáčů koruny, 40 % podzimních; na sněhu zasněžená koruna |
| `tree.conifer` | tree | 137 | `trees.ts` | ✅ 2026-12-16 | 3–5 pater kuželů s nepravidelným okrajem; na sněhu jehličí se sněhem |
| `tree.swamp` | tree | 211 | `trees.ts` | ✅ 2026-12-16 | nízký strom se širokou plochou korunou |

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
| `leaves-autumn`, `needles-snow` | podzimní listí (oranžová, žlutá, zelená), jehličí se sněhem | T37 |
| `snow`, `moss` | sníh, mech s kamením | plochější stěny skal (T36) |
| `plaster`, `roof-tiles` | omítka s prasklinami, řady tašek | |
| `metal`, `gold`, `crystal` | broušený kov, zlato, fazetky | metalness ~0,5 do M4 (bez env mapy) |
| `placeholder` | — | jen barva, tónovaná podle kategorie |

## Externí assety

Žádné. Pokud by se v T41 rozhodlo pro GLB z externího AI nástroje, sem patří: soubor, zdroj/nástroj, licence,
kdo ho vytvořil, datum.
