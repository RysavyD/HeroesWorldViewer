import { describe, expect, it } from 'vitest';
import { interiorFromTown, randomTownFaction } from '../src/model/interior.ts';
import { FACTION_BUILDINGS, fullBuildings } from '../src/model/townbuildings.ts';
import { RING, SLOTS, facingCentre, polar, slotOf, wallSpec } from '../src/render/interior/layout.ts';
import { ENVIRONS } from '../src/render/interior/environ.ts';

describe('interior layout (T110)', () => {
  it('has a slot for every slot key of every faction (except the walls)', () => {
    for (const f of FACTION_BUILDINGS) for (const b of f.buildings) if (b.slot !== 'walls') expect(slotOf(b.slot), `${f.name} ${b.name}`).toBeDefined();
  });

  it('slots do not overlap and keep the gate free', () => {
    for (let i = 0; i < SLOTS.length; i++) {
      const a = SLOTS[i];
      const pa = polar(a.angle, a.dist);
      expect(Math.abs(((a.angle + 360) % 360) - 180)).toBeGreaterThan(20); // the gate at 180°
      for (let j = i + 1; j < SLOTS.length; j++) {
        const b = SLOTS[j];
        // special 4 / shipyard / ship share the place (no faction has both)
        const shared = ['special4', 'shipyard', 'ship'];
        if (shared.includes(a.key) && shared.includes(b.key)) continue;
        const pb = polar(b.angle, b.dist);
        const gap = Math.hypot(pa.x - pb.x, pa.z - pb.z);
        expect(gap, `${a.key} × ${b.key}`).toBeGreaterThan((Math.max(a.w, a.d) + Math.max(b.w, b.d)) / 2 - 0.5);
      }
      expect(a.dist + a.d / 2).toBeLessThan(RING.walls - 1);
    }
  });

  it('no faction has both a special 4 and a shipyard', () => {
    for (const f of FACTION_BUILDINGS) expect(f.shipyard && f.buildings.some((b) => b.slot === 'special4'), f.name).toBe(false);
  });

  it('faces the centre', () => {
    for (const angle of [0, 90, -45, 180]) {
      const p = polar(angle, 10);
      // local +Z after the rotation points back to the centre
      const r = facingCentre(angle);
      const fx = Math.sin(r), fz = Math.cos(r);
      expect(fx * -p.x + fz * -p.z).toBeCloseTo(10, 5);
    }
  });

  it('walls grow with the fortification', () => {
    const h = [0, 1, 2, 3].map((f) => wallSpec(f).height);
    expect(h).toEqual([...h].sort((a, b) => a - b));
    expect(wallSpec(3).towers.length).toBeGreaterThan(wallSpec(2).towers.length);
    for (const a of wallSpec(3).towers) expect(Math.abs(a - 180)).toBeGreaterThan(wallSpec(3).gateHalfAngle);
  });

  it('has surroundings for all 12 factions', () => {
    expect(ENVIRONS).toHaveLength(12);
  });
});

describe('interior spec (T110)', () => {
  it('takes the town of a save or map, normalized', () => {
    const spec = interiorFromTown({ faction: 1, fort: 1, capitol: false, mageGuild: 1, buildings: [0, 5, 7, 10, 23, 30, 39] }, { x: 8, y: 68, z: 0 }, 0);
    expect(spec).toMatchObject({ faction: 1, owner: 0, buildings: [0, 5, 7, 10, 30, 32, 39] });
  });
  it('gives a random town a stable faction and falls back to the compact info', () => {
    const f = randomTownFaction(3, 4, 0);
    expect(f).toBe(randomTownFaction(3, 4, 0));
    expect(f).toBeLessThan(9);
    const spec = interiorFromTown({ fort: 2, capitol: true, mageGuild: 2 }, { x: 3, y: 4, z: 0 });
    expect(spec.faction).toBe(f);
    expect(spec.buildings).toEqual(expect.arrayContaining([0, 1, 7, 8, 10, 11, 12, 13]));
  });
  it('full town keeps every building', () => {
    expect(interiorFromTown({ faction: 1, fort: 3, capitol: true, mageGuild: 5, buildings: fullBuildings(1) }, { x: 0, y: 0, z: 0 }).buildings).toEqual(fullBuildings(1));
  });
});

describe('shared town link #t1= (T113)', async () => {
  const { decodeTownLink, encodeTownLink, townLinkFromHash } = await import('../src/model/townlink.ts');
  it('round-trips faction, buildings, owner and camera', () => {
    const spec = { faction: 1, buildings: fullBuildings(1), owner: 3 };
    const text = encodeTownLink(spec, { yaw: 123.45, pitch: -12, fov: 70, time: 0.6 });
    expect(text.length).toBeLessThanOrEqual(24);
    const d = decodeTownLink(text);
    expect(d.spec).toEqual(spec);
    expect(d.camera).toEqual({ yaw: 123.45, pitch: -12, fov: 70, time: 0.6 });
  });
  it('golden string stays stable', () => {
    const text = encodeTownLink({ faction: 1, buildings: [0, 5, 7, 10, 30] }, { yaw: 0, pitch: 0, fov: 75 });
    expect(text).toBe('AQAB_6EEAEAAAAAAAACAS_8');
    expect(decodeTownLink(text).camera.time).toBeUndefined();
  });
  it('rejects broken links', () => {
    expect(() => decodeTownLink('AQAB')).toThrow(/zkrácený/);
    expect(() => decodeTownLink('AgAB_6EEAEAAAAAAAACAS_8')).toThrow(/novější/);
    expect(() => decodeTownLink('a+b')).toThrow();
    expect(townLinkFromHash('#t1=abc')).toEqual({ version: 1, text: 'abc' });
    expect(townLinkFromHash('#v1=abc')).toBeUndefined();
  });
});

describe('faction building models (T114+)', async () => {
  const { FACTIONS_WITH_MODELS, loadFactionModels } = await import('../src/render/interior/models.ts');
  const { factionBuildings } = await import('../src/model/townbuildings.ts');
  const { environOf } = await import('../src/render/interior/environ.ts');
  const { slotOf } = await import('../src/render/interior/layout.ts');
  const { createRng } = await import('../src/render/models/rng.ts');

  it('every building of a finished faction has a model that builds finite geometry', async () => {
    expect(FACTIONS_WITH_MODELS).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const f of FACTIONS_WITH_MODELS) {
      const models = await loadFactionModels(f);
      const built = new Set(factionBuildings(f).buildings.map((b) => b.id));
      for (const def of factionBuildings(f).buildings) {
        if (def.slot === 'walls') continue; // walls are drawn by the scene
        const model = models[def.id];
        expect(model, `faction ${f} building ${def.id}`).toBeDefined();
        const out = model!(createRng(f * 100 + def.id), { def, slot: slotOf(def.slot)!, env: environOf(f), detail: 'low', built });
        expect(out.parts.length).toBeGreaterThan(0);
        for (const p of out.parts) {
          const pos = p.geometry.getAttribute('position');
          expect((pos.array as Float32Array).every(Number.isFinite), `faction ${f} building ${def.id}`).toBe(true);
        }
      }
    }
  }, 60_000);
});

describe('interior GLB keys (M8)', () => {
  it('tries the exact building, then the family one level lower', async () => {
    const { interiorGlbCandidates } = await import('../src/render/models/glb.ts');
    expect(interiorGlbCandidates(1, 30)).toEqual(['interior.1.30']);
    expect(interiorGlbCandidates(1, 37)).toEqual(['interior.1.37', 'interior.1.30']);
    expect(interiorGlbCandidates(3, 19)).toEqual(['interior.3.19', 'interior.3.18']);
    expect(interiorGlbCandidates(0, 13)).toEqual(['interior.0.13', 'interior.0.12', 'interior.0.11', 'interior.0.10']);
    expect(interiorGlbCandidates(2, 4)).toEqual(['interior.2.4', 'interior.2.3', 'interior.2.2', 'interior.2.1', 'interior.2.0']);
  });
});
