// Rozpočet velikosti JS (T43, docs/RENDER_3D.md): úvodní JS hlavní stránky ≤ 1 MB gzip, chunk kategorie
// generátorů ≤ 200 kB gzip. Čistá funkce nad seznamem chunků — testuje se v Node, plugin je ve `vite-budget.ts`.

export interface ChunkInfo {
  fileName: string;
  /** Name of the source (entry name, or module name for split chunks). */
  name: string;
  isEntry: boolean;
  /** Statically imported chunks (load together with this one). */
  imports: string[];
  /** Chunks loaded later by `import()`. */
  dynamicImports: string[];
  /** Gzip size in bytes. */
  gzip: number;
}

export interface BudgetLimits {
  /** Initial JS of each entry (entry + static imports), gzip bytes. */
  initial: number;
  /** Any lazily loaded chunk, gzip bytes. */
  lazy: number;
}

export const DEFAULT_LIMITS: BudgetLimits = { initial: 1_000_000, lazy: 200_000 };

export interface EntryReport {
  name: string;
  /** Files loaded before the page runs. */
  files: string[];
  gzip: number;
  over: boolean;
}

export interface BudgetReport {
  entries: EntryReport[];
  /** Chunks only reachable through `import()` (generator categories, GLTF loader…). */
  lazy: { fileName: string; name: string; gzip: number; over: boolean }[];
  ok: boolean;
}

/** Initial (static) closure of every entry and the lazily loaded rest, checked against `limits`. */
export function checkBudget(chunks: ChunkInfo[], limits: BudgetLimits = DEFAULT_LIMITS): BudgetReport {
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));
  const initial = new Set<string>();
  const entries: EntryReport[] = [];
  for (const entry of chunks.filter((c) => c.isEntry)) {
    const files = new Set<string>();
    const visit = (f: string) => {
      if (files.has(f)) return;
      files.add(f);
      for (const i of byFile.get(f)?.imports ?? []) visit(i);
    };
    visit(entry.fileName);
    const gzip = [...files].reduce((s, f) => s + (byFile.get(f)?.gzip ?? 0), 0);
    for (const f of files) initial.add(f);
    entries.push({ name: entry.name, files: [...files], gzip, over: gzip > limits.initial });
  }
  const lazy = chunks
    .filter((c) => !initial.has(c.fileName))
    .map((c) => ({ fileName: c.fileName, name: c.name, gzip: c.gzip, over: c.gzip > limits.lazy }))
    .sort((a, b) => b.gzip - a.gzip);
  return { entries, lazy, ok: entries.every((e) => !e.over) && lazy.every((l) => !l.over) };
}

const kB = (b: number) => `${(b / 1000).toFixed(1)} kB`;

/** Human-readable report (Czech, like the rest of the tooling). */
export function formatBudget(r: BudgetReport, limits: BudgetLimits = DEFAULT_LIMITS): string {
  const lines = [`Rozpočet JS (gzip): úvodní ≤ ${kB(limits.initial)}, líně načítaný chunk ≤ ${kB(limits.lazy)}`];
  for (const e of r.entries) lines.push(`  ${e.over ? '✗' : '✓'} ${e.name}: úvodní ${kB(e.gzip)} (${e.files.length} souborů)`);
  for (const l of r.lazy) lines.push(`  ${l.over ? '✗' : '·'} líně ${l.name}: ${kB(l.gzip)}`);
  return lines.join('\n');
}
