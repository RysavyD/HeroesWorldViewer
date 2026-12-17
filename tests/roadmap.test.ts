import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildRoadmap, milestoneProgress, overallProgress, parseRoadmap, parseTaskTable } from '../src/roadmap/parse.ts';

const ROADMAP = `# Roadmapa

## Rozhodnutí

- [ ] tohle není milník

## M0 — Kostra ✅ (2026-12-07)

Popis kostry.

---

## M1 — Data a \`nasazení\`

Cíl: načíst skutečná data.

- [x] hotová položka
- [ ] víceřádková položka
      s pokračováním
- [ ] **Nová věc** (přidáno 2026-12-15) — popis

**Hotovo, když:** vše funguje
a projde build.

## M2 — Hrad (přidáno 2026-12-15)

- [ ] věž

## Otevřené otázky

- [ ] ani tohle
`;

const TASKS = `| # | Task | Data | Závisí na | Velikost |
|---|---|---|---|---|
| T1 | Netlify | — | — | S |
| T2 ✅ | Katalog \`tříd\` | 🧪 | T1 | M |
| ✅ T3 | Výkon | 🧪 | T2 | S |
`;

describe('roadmap parser', () => {
  it('čte milníky, položky, cíle a nové úkoly', () => {
    const { milestones } = parseRoadmap(ROADMAP);
    expect(milestones.map((m) => m.id)).toEqual(['M0', 'M1', 'M2']);
    expect(milestones[2]).toMatchObject({ title: 'Hrad', added: '2026-12-15' });
    const [m0, m1] = milestones;
    expect(m0).toMatchObject({ title: 'Kostra', done: true, doneDate: '2026-12-07', goal: 'Popis kostry.' });
    expect(m1.title).toBe('Data a `nasazení`');
    expect(m1.goal).toBe('načíst skutečná data.');
    expect(m1.doneWhen).toBe('vše funguje a projde build.');
    expect(m1.items).toEqual([
      { text: 'hotová položka', done: true },
      { text: 'víceřádková položka s pokračováním', done: false },
      { text: '**Nová věc** (přidáno 2026-12-15) — popis', done: false, added: '2026-12-15' },
    ]);
  });

  it('čte tabulku tasků a počítá postup', () => {
    const tasks = parseTaskTable(TASKS);
    expect(tasks).toEqual([
      { id: 'T1', title: 'Netlify', done: false, data: '—', dependsOn: '—', size: 'S' },
      { id: 'T2', title: 'Katalog `tříd`', done: true, data: '🧪', dependsOn: 'T1', size: 'M' },
      { id: 'T3', title: 'Výkon', done: true, data: '🧪', dependsOn: 'T2', size: 'S' },
    ]);
    const r = buildRoadmap(ROADMAP, { M1: TASKS });
    expect(milestoneProgress(r.milestones[0]).percent).toBe(100);
    expect(milestoneProgress(r.milestones[1])).toEqual({ done: 2, total: 3, percent: 67 });
    expect(overallProgress(r)).toEqual({ done: 3, total: 5, percent: 60 });
  });

  it('zpracuje skutečné docs/ROADMAP.md a M*_TASKS.md', () => {
    const docs = resolve(import.meta.dirname, '../docs');
    const taskFiles: Record<string, string> = {};
    for (const id of ['M1', 'M2', 'M3', 'M4']) taskFiles[id] = readFileSync(resolve(docs, `${id}_TASKS.md`), 'utf8');
    const r = buildRoadmap(readFileSync(resolve(docs, 'ROADMAP.md'), 'utf8'), taskFiles);
    const ids = r.milestones.map((m) => m.id);
    expect(ids[0]).toBe('M0');
    expect(ids.length).toBeGreaterThanOrEqual(9);
    const m1 = r.milestones.find((m) => m.id === 'M1')!;
    expect(m1.tasks.length).toBeGreaterThanOrEqual(13);
    for (const m of r.milestones.slice(1)) expect(m.items.length, m.id).toBeGreaterThan(0);
    // čísla tasků navazují bez mezer a nic se neztratí (např. „✅ T43“)
    const all = ['M1', 'M2', 'M3', 'M4'].flatMap((id) => r.milestones.find((m) => m.id === id)!.tasks.map((t) => Number(t.id.slice(1))));
    expect(all).toEqual(all.map((_, i) => i + 1));
    const m4 = r.milestones.find((m) => m.id === 'M4')!;
    expect(m4.tasks[0].id).toBe('T46');
  });
});
