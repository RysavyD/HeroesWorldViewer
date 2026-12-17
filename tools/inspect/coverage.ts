/**
 * `npm run inspect -- coverage` (T28): how many upright objects have a real 3D model (not a placeholder).
 * The M3 goal is ≥ 70 % of objects in view (ROADMAP). Flat objects (lakes…) are painted into the terrain and
 * hidden ones are not shown, so both stay out of the percentage. Pure function, tested in tests/placement.test.ts.
 */
import { isFlatClass, isHiddenClass, objectClass } from '../../src/model/h3objects.ts';
import type { World } from '../../src/model/world.ts';
import { describeObject } from '../../src/model/h3objects.ts';
import { catalogEntry, hasSubclassRules, isAvailable } from '../../src/render/models/catalog.ts';

export interface CoverageRow {
  cls: number;
  /** Set when the class has rules per subtype (HotA containers, T81): one row per subtype. */
  sub?: number;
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
  const rows = new Map<string, CoverageRow>();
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
      const sub = hasSubclassRules(cls) ? o.template.objSubclass : undefined;
      const generator = catalogEntry(cls, o.template.objSubclass).generator;
      const ok = isAvailable(generator);
      const key = sub === undefined ? String(cls) : `${cls}:${sub}`;
      let row = rows.get(key);
      const name = sub === undefined ? objectClass(cls).name : describeObject(cls, sub);
      if (!row) rows.set(key, (row = { cls, sub, name, generator, count: 0, covered: ok }));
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
    rows: [...rows.values()].sort((a, b) => b.count - a.count || a.cls - b.cls || (a.sub ?? 0) - (b.sub ?? 0)),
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
      `${String(r.count).padStart(7)}  ${pct.toFixed(1).padStart(5)} %  → ${((100 * cum) / Math.max(1, c.objects)).toFixed(1).padStart(5)} %  ${r.generator.padEnd(20)} ${r.name} (${r.sub === undefined ? r.cls : `${r.cls}/${r.sub}`})`,
    );
  }
  return lines;
}
