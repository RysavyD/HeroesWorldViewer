---
name: navazat
description: Začátek session na Heroes World Viewer — stáhne poslední verzi z GitHubu (git pull), podle potřeby npm ci, přečte docs/PROGRESS.md a nové commity a shrne, kde se skončilo a co dělat dál na tomto PC. Použij na začátku práce nebo když uživatel řekne „stáhni poslední verzi“, „navaž“, „kde jsme skončili“, „co je nového“.
---

# Navázání na práci z druhého PC

Projekt se střídá mezi dvěma PC a dvěma účty Claude Code; jediná synchronizace je git.
Cíl: dostat lokální `main` na poslední verzi a říct uživateli (česky), co se mezitím změnilo a co je další krok.

## 1. Kontrola pracovní kopie

```bash
git status --porcelain
git branch --show-current
```

- Necommitnuté změny → **nestahuj**, ukaž je uživateli a zeptej se (commit / stash / zahodit).
- Jiná větev než `main` → řekni to a zeptej se, jestli přepnout na `main`.

## 2. Stažení

```bash
OLD=$(git rev-parse HEAD)
git fetch --prune
git pull --ff-only
NEW=$(git rev-parse HEAD)
```

- `--ff-only` selže → lokální commity, které nejsou na GitHubu. Nic nepřepisuj, ukaž
  `git log --oneline origin/main..main` a zeptej se (rebase / push / nechat).
- `OLD == NEW` → nic nového; přesto pokračuj krokem 4 (shrnutí stavu).

## 3. Závislosti

```bash
git diff --name-only $OLD $NEW -- package.json package-lock.json
```

Pokud se změnily, nebo chybí `node_modules/` → `npm ci`.

## 4. Co je nového

```bash
git log --oneline --no-merges $OLD..$NEW
git diff --stat $OLD $NEW
```

Pak přečti **celý `docs/PROGRESS.md`** (sekce Hotovo, Další kroky, Předání mezi počítači).
Když se v diffu změnily `docs/ROADMAP.md`, `docs/M*_TASKS.md`, `docs/SAVEGAME_FORMAT.md`
nebo `docs/H3M_NOTES.md`, přečti i jejich změny (`git diff $OLD $NEW -- docs/`).

Vzdálené větve `origin/claude/*` jsou většinou už squash-mergnuté PR — tělo squash commitu v `main`
obsahuje názvy commitů větve. Zmiň jen větve, jejichž poslední commit v `main` **není** — to může být
rozdělaná práce (`gh` na PC nemusí být, proto čistě přes git):

```bash
for b in $(git branch -r --list 'origin/claude/*'); do
  s=$(git log -1 --format=%s "$b")
  git log --format=%B origin/main | grep -qF "$s" || echo "$b: $s"
done
```

## 5. Které PC to je

Dvě nezávislé věci — referenční data a herní grafika (kopie `local/reference/` může být i na PC bez hry):

- `local/reference/` s `*.h3m` / `*.gm?` → jdou tasky nad skutečnými mapami a savy.
- `H3sprite.lod` nalezen (`local/`, nebo instalace: `find /c -maxdepth 6 -iname h3sprite.lod`, Steam / GOG
  ve `Program Files (x86)`) → jdou i tasky nad grafikou (T5 check, T6, T11). Cestu k `Data` zapiš do PROGRESS.
- Nic z toho → jen tasky 🧪 (syntetická data). Řekni uživateli, co na tomto PC jde a co ne.

## 6. Shrnutí pro uživatele (česky, stručně)

1. Kolik commitů přibylo a hlavní změny (1 řádek na PR/téma).
2. Aktuální milník a stav podle PROGRESS.md.
3. Doporučený další krok **pro toto PC** (první vhodný bod z „Pořadí pro příští session“),
   případně 2–3 alternativy.
4. Upozornění: rozdělané větve, otevřené otázky, potřeba `npm ci`, chybějící referenční data.

Nic dalšího sám nezačínej — počkej, co uživatel vybere.

## Na konci session (připomenutí)

Aktualizuj `docs/PROGRESS.md` (hotovo / další kroky / otevřené otázky), `npm test` + `npm run build`,
malý popisný commit a push (viz CLAUDE.md).
