// Vite plugin: po buildu vypíše velikost úvodního JS každé stránky a líně načítaných chunků (gzip) a varuje,
// když překročí rozpočet (T43). `HWV_BUDGET_STRICT=1` z varování udělá chybu buildu.
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { checkBudget, DEFAULT_LIMITS, formatBudget, type BudgetLimits, type ChunkInfo } from './budget.ts';

export function budgetPlugin(limits: BudgetLimits = DEFAULT_LIMITS): Plugin {
  return {
    name: 'hwv-budget',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks: ChunkInfo[] = [];
      for (const out of Object.values(bundle)) {
        if (out.type !== 'chunk') continue;
        chunks.push({
          fileName: out.fileName,
          name: out.name,
          isEntry: out.isEntry,
          imports: out.imports,
          dynamicImports: out.dynamicImports,
          gzip: gzipSync(out.code, { level: 9 }).length,
        });
      }
      const report = checkBudget(chunks, limits);
      const text = formatBudget(report, limits);
      if (report.ok) {
        console.log(`\n${text}\n`);
        return;
      }
      if (process.env.HWV_BUDGET_STRICT) this.error(`Překročený rozpočet JS\n${text}`);
      this.warn(`Překročený rozpočet JS\n${text}`);
    },
  };
}
