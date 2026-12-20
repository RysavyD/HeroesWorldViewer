/**
 * Approval status of generators, read from the table in docs/ASSETS.md (a human approves in the gallery
 * and writes the result there; the gallery only displays it). Pure, testable in Node.
 */

export type ApprovalStatus = 'wip' | 'review' | 'approved' | 'rejected' | 'unknown';

export interface GeneratorStatus {
  status: ApprovalStatus;
  /** The raw "Stav" cell, e.g. "✅ 2026-12-20". */
  label: string;
  note: string;
}

const SYMBOLS: [string, ApprovalStatus][] = [
  ['✅', 'approved'],
  ['👀', 'review'],
  ['❌', 'rejected'],
  ['⬜', 'wip'],
];

/** Rows of the "## Generátory" table: first cell `` `id` ``, columns Generátor | Kategorie | Třídy | Soubor | Stav | Poznámka. */
export function parseAssetStatus(markdown: string): Map<string, GeneratorStatus> {
  const out = new Map<string, GeneratorStatus>();
  let inSection = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^##\s/.test(line)) inSection = /^##\s+(Generátory|Interiéry)/.test(line);
    if (!inSection || !line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const id = /^`([^`]+)`$/.exec(cells[0] ?? '')?.[1];
    if (!id || cells.length < 5) continue;
    const label = cells[4];
    const status = SYMBOLS.find(([s]) => label.includes(s))?.[1] ?? 'unknown';
    out.set(id, { status, label, note: cells[5] ?? '' });
  }
  return out;
}
