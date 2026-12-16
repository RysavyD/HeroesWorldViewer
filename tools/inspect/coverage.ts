/**
 * `npm run inspect -- coverage` (T28): how many upright objects have a real 3D model (not a placeholder).
 * The M3 goal is ≥ 70 % of objects in view (ROADMAP). Flat objects (lakes…) are painted into the terrain and
 * hidden ones are not shown, so both stay out of the percentage. Pure function, tested in tests/placement.test.ts.
 */
import { isFlatClass, isHiddenClass, objectClass } from '../../src/model/h3objects.ts';
import type { World } from '../../src/model/world.ts';
import { catalogEntry, isAvailable } from '../../src/render/models/catalog.ts';

export interface CoverageRow {
  cls: number;
  name: string;
  generator: string;
  count: number;
  covered: boolean;
}

export interface Coverage {
  maps: number;
  /** Upright objects (the denominator). */
  objects: number;
  covered: number;
  percent: number;
  flat: number;
  /** By class, most frequent first. */
  rows: CoverageRow[];
}

export function collectCoverage(worlds: World[], near?: { x: number; y: number; z: number; r: number }): Coverage {
  const rows = new Map<number, CoverageRow>();
  let objects = 0;
  let covered = 0;
  let flat = 0;
  for (const w of worlds) {
    for (const o of w.objects) {
      const cls = o.template.objClass;
      if (isHiddenClass(cls)) continue;
      if (near && (o.z !== near.z || Math.max(Math.abs(o.x - near.x), Math.abs(o.y - near.y)) > near.r)) continue;
      if (isFlatClass(cls)) {
        flat++;
        continue;
      }
      const generator = catalogEntry(cls).generator;
      const ok = isAvailable(generator);
      let row = rows.get(cls);
      if (!row) rows.set(cls, (row = { cls, name: objectClass(cls).name, generator, count: 0, covered: ok }));
      row.count++;
      objects++;
      if (ok) covered++;
    }
  }
  return {
    maps: worlds.length,
    objects,
    covered,
    percent: objects ? (100 * covered) / objects : 0,
    flat,
    rows: [...rows.values()].sort((a, b) => b.count - a.count || a.cls - b.cls),
  };
}

export function formatCoverage(c: Coverage, top = 25): string[] {
  const lines = [
    `Map: ${c.maps}, objektů ve 3D: ${c.objects} (+ ${c.flat} plochých v terénu), s modelem: ${c.covered} = ${c.percent.toFixed(1)} %`,
    '',
    'Nejčastější třídy bez modelu (generátor podle katalogu):',
  ];
  let cum = c.covered;
  for (const r of c.rows.filter((x) => !x.covered).slice(0, top)) {
    cum += r.count;
    const pct = (100 * r.count) / Math.max(1, c.objects);
    lines.push(
      `${String(r.count).padStart(7)}  ${pct.toFixed(1).padStart(5)} %  → ${((100 * cum) / Math.max(1, c.objects)).toFixed(1).padStart(5)} %  ${r.generator.padEnd(20)} ${r.name} (${r.cls})`,
    );
  }
  return lines;
}
