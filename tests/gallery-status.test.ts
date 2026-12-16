import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAssetStatus } from '../src/gallery/status.ts';
import { AVAILABLE_GENERATORS } from '../src/render/models/catalog.ts';

describe('stav schválení z ASSETS.md (T35)', () => {
  it('čte jen tabulku Generátory a rozezná symboly', () => {
    const md = [
      '## Generátory',
      '| Generátor | Kategorie | Třídy | Soubor | Stav | Poznámka |',
      '|---|---|---|---|---|---|',
      '| `rock.boulder` | rock | 147 | `rocks.ts` | ✅ 2026-12-20 | balvan |',
      '| `tree.oak` | tree | 135 | `trees.ts` | 👀 | |',
      '| `x.y` | tree | 1 | `a.ts` | ❌ | špatně |',
      '## Materiály',
      '| `stone` | a | b | c | ✅ | d |',
    ].join('\n');
    const s = parseAssetStatus(md);
    expect(s.get('rock.boulder')).toEqual({ status: 'approved', label: '✅ 2026-12-20', note: 'balvan' });
    expect(s.get('tree.oak')?.status).toBe('review');
    expect(s.get('x.y')?.status).toBe('rejected');
    expect(s.has('stone')).toBe(false);
  });

  it('každý dostupný generátor je zapsaný v docs/ASSETS.md', () => {
    const s = parseAssetStatus(readFileSync('docs/ASSETS.md', 'utf8'));
    for (const id of Object.keys(AVAILABLE_GENERATORS)) expect(s.has(id), id).toBe(true);
  });
});
