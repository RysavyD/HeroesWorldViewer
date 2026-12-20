import { describe, expect, it } from 'vitest';
import { blockMasks, Terrain, type MapObject, type World } from '../src/model/world.ts';
import {
  CROP_MARGIN, decodeSnapshot, encodeSnapshot, fromBase64Url, parseSnapshotBytes, snapshotBytes, snapshotFromHash, SnapshotError, toBase64Url,
  type SnapshotCamera,
} from '../src/model/snapshot.ts';
import { buildMp2, goldenWorld, grassWorld } from './builders.ts';
import { loadWorldFile } from '../src/formats/loader.ts';

/** Deterministic pseudo-random world: varied terrain, rivers, roads, trees, mountains, a town, mines and heroes. */
function busyWorld(size = 72): World {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const tpl = (objClass: number, objSubclass: number, w: number, h: number, defName = 'x.def', visit?: { dx: number; dy: number }) => ({
    defName, ...blockMasks(w, h, visit), objClass, objSubclass, printPriority: 0,
  });
  const templates = [tpl(155, 0, 2, 2), tpl(134, 0, 3, 2), tpl(53, 2, 3, 2, 'x.def', { dx: -1, dy: 0 }), tpl(126, 0, 3, 2, 'AVLFLK01.def'), tpl(54, 17, 1, 1)];
  const objects: MapObject[] = [];
  for (let i = 0; i < 900; i++) {
    const t = templates[Math.floor(rnd() * templates.length)];
    objects.push({ x: Math.floor(rnd() * size), y: Math.floor(rnd() * size), z: 0, template: t, ...(t.objClass === 53 ? { owner: Math.floor(rnd() * 8) } : {}) });
  }
  objects.push({ x: 40, y: 30, z: 0, template: tpl(98, 1, 5, 3, 'AVCramp0.def', { dx: -2, dy: 0 }), owner: 2, town: { faction: 1, fort: 2, capitol: true, mageGuild: 3 } });
  const w = grassWorld(size, objects);
  w.name = 'Zkušební mapa — Žluťoučký kůň';
  w.tiles[0].forEach((t, i) => {
    t.terrain = Math.floor(((i % size) / size) * 4 + Math.floor(i / size / 18)) % 9;
    if (i % 17 === 0) t.river = 1 + (i % 4);
    if (i % 23 === 0) t.road = 1 + (i % 3);
  });
  w.heroes.push({ name: 'Ivor', x: 36, y: 31, z: 0, owner: 0, heroClass: 4, heroType: 37 }, { name: 'Far', x: 2, y: 2, z: 0, owner: 1 });
  return w;
}

const cam = (over: Partial<SnapshotCamera> = {}): SnapshotCamera => ({ x: 36, y: 31, z: 0, yaw: 104.3, pitch: -12, eyeHeight: 1.1, radius: 24, fov: 75, ...over });

describe('snapshot v1 (T72)', () => {
  it('round trip: the crop is exact — tiles, objects (absolute coordinates), towns, heroes, camera', async () => {
    const w = busyWorld();
    const c = cam();
    const enc = await encodeSnapshot(w, c);
    expect(enc.radius).toBe(24);
    const { world, camera } = await decodeSnapshot(enc.text);
    expect(camera).toEqual({ ...c, yaw: 104.3 });
    expect(world.name).toBe(w.name);
    expect(world.size).toBe(72);
    const R = c.radius + CROP_MARGIN;
    for (let y = c.y - R; y <= c.y + R; y++) {
      for (let x = c.x - R; x <= c.x + R; x++) {
        if (x < 0 || y < 0 || x >= 72 || y >= 72) continue;
        const a = w.tiles[0][y * 72 + x], b = world.tiles[0][y * 72 + x];
        expect([b.terrain, b.river, b.road], `${x},${y}`).toEqual([a.terrain, a.river, a.road]);
      }
    }
    const key = (o: MapObject) => `${o.x},${o.y},${o.template.objClass},${o.template.objSubclass},${[...o.template.passable]},${[...o.template.visitable]},${o.owner},${JSON.stringify(o.town)},${/^avlflk/i.test(o.template.defName)}`;
    const near = (o: MapObject) => Math.abs(o.x - c.x) <= R && Math.abs(o.y - c.y) <= R;
    expect(world.objects.filter(near).map(key).sort()).toEqual(w.objects.filter(near).map(key).sort());
    expect(world.heroes).toEqual([{ name: '', x: 36, y: 31, z: 0, owner: 0, heroClass: 4, heroType: 37 }]);
  });

  it('HoMM2 world (T102): game flag, HoMM2-only classes 300–308 and hero races survive a link', async () => {
    const map = await loadWorldFile('x.mp2', buildMp2({
      size: 36,
      kingdoms: [0],
      heroes: [{ x: 20, y: 20, color: 0, race: 2 }],
      objects: [{ x: 22, y: 20, type: 207, icn: 61, frame: 0 }, { x: 24, y: 20, type: 155, icn: 46, frame: 13 }],
    }));
    const { world } = await decodeSnapshot((await encodeSnapshot(map, cam({ x: 20, y: 20, radius: 12 }))).text);
    expect(world.game).toBe('h2');
    expect(world.objects.map((o) => o.template.objClass).sort((a, b) => a - b)).toEqual([79, 300]);
    expect(world.heroes).toMatchObject([{ x: 20, y: 20, heroClass: 3, h2Race: 2 }]);
    // a HoMM3 world keeps flags 0 (the golden link test checks the bytes)
    expect(snapshotBytes(busyWorld(), cam())[3]).toBe(0);
  });

  it('HotA data (T89): highlands and wasteland, classes 139–146, cove town, HotA hero — the v1 format takes them as is', async () => {
    const w = busyWorld();
    w.tiles[0].forEach((t, i) => (t.terrain = i % 3 === 0 ? Terrain.Highlands : i % 3 === 1 ? Terrain.Wasteland : t.terrain));
    const tpl = (objClass: number, objSubclass: number) => ({ defName: 'h.def', ...blockMasks(1, 1), objClass, objSubclass, printPriority: 0 });
    w.objects = w.objects.filter((o) => Math.abs(o.x - 36) > 3 || Math.abs(o.y - 31) > 3);
    w.objects.push(
      { x: 33, y: 29, z: 0, template: tpl(139, 29) }, { x: 34, y: 29, z: 0, template: tpl(140, 14) }, { x: 35, y: 29, z: 0, template: tpl(144, 11) },
      { x: 36, y: 29, z: 0, template: tpl(145, 2) }, { x: 37, y: 29, z: 0, template: tpl(146, 5) },
      { x: 39, y: 34, z: 0, template: { ...tpl(98, 9), ...blockMasks(5, 3, { dx: -2, dy: 0 }) }, owner: 1, town: { faction: 9, fort: 3, capitol: true, mageGuild: 2 } },
    );
    w.heroes = [{ name: 'Corkes', x: 36, y: 31, z: 0, owner: 0, heroClass: 18, heroType: 156 }];
    const { world } = await decodeSnapshot((await encodeSnapshot(w, cam())).text);
    expect(world.tiles[0][31 * 72 + 36].terrain).toBe(w.tiles[0][31 * 72 + 36].terrain);
    expect(world.tiles[0].some((t) => t.terrain === Terrain.Highlands) && world.tiles[0].some((t) => t.terrain === Terrain.Wasteland)).toBe(true);
    const got = world.objects.filter((o) => o.template.objClass >= 139 && o.template.objClass <= 146).map((o) => `${o.template.objClass}:${o.template.objSubclass}`);
    expect(got.sort()).toEqual(['139:29', '140:14', '144:11', '145:2', '146:5']);
    expect(world.objects.find((o) => o.template.objClass === 98 && o.x === 39)?.town).toEqual({ faction: 9, fort: 3, capitol: true, mageGuild: 2 });
    expect(world.heroes).toEqual([{ name: '', x: 36, y: 31, z: 0, owner: 0, heroClass: 18, heroType: 156 }]);
  });

  it('the rest of the level is the coarse summary; its mountains stay outside the crop', async () => {
    const w = busyWorld();
    const { world } = await decodeSnapshot((await encodeSnapshot(w, cam({ radius: 10 }))).text);
    expect(world.tiles[0][0].terrain).toBe(w.tiles[0][0].terrain); // block 0,0 is uniform in busyWorld's rows
    const horizon = world.objects.filter((o) => o.template.defName === 'snapshot_horizon.def');
    expect(horizon.length).toBeGreaterThan(0);
    for (const o of horizon) expect(Math.max(Math.abs(o.x - 36), Math.abs(o.y - 31))).toBeGreaterThan(10 + CROP_MARGIN);
  });

  it('deterministic, and within 8 kB for radius 24 on a busy 144 map', async () => {
    const w = busyWorld(144);
    const a = await encodeSnapshot(w, cam({ x: 70, y: 70 }));
    const b = await encodeSnapshot(w, cam({ x: 70, y: 70 }));
    expect(a.text).toBe(b.text);
    expect(a.text.length).toBeLessThanOrEqual(8192);
  });

  it('over the limit the radius shrinks by 2; below radius 8 it is an error', async () => {
    const w = busyWorld(144);
    const full = await encodeSnapshot(w, cam({ x: 70, y: 70, radius: 30 }));
    const small = await encodeSnapshot(w, cam({ x: 70, y: 70, radius: 30 }), full.text.length - 1);
    expect(small.radius).toBe(28);
    await expect(encodeSnapshot(w, cam({ radius: 8 }), 10)).rejects.toMatchObject({ reason: 'too-big' });
  });

  it('underground camera, map edge crop, empty world', async () => {
    const w = grassWorld(36);
    w.levels = 2;
    w.tiles.push(w.tiles[0].map((t) => ({ ...t, terrain: Terrain.Subterranean })));
    const { world, camera } = await decodeSnapshot((await encodeSnapshot(w, cam({ x: 0, y: 35, z: 1, radius: 12 }))).text);
    expect(camera).toMatchObject({ x: 0, y: 35, z: 1 });
    expect(world.levels).toBe(2);
    expect(world.tiles[1][35 * 36].terrain).toBe(Terrain.Subterranean);
  });

  it('bad input: wrong characters, truncated, not a snapshot, newer version, trailing bytes', async () => {
    await expect(decodeSnapshot('abc$')).rejects.toBeInstanceOf(SnapshotError);
    const good = (await encodeSnapshot(grassWorld(36), cam({ x: 10, y: 10, radius: 8 }))).text;
    await expect(decodeSnapshot(good.slice(0, good.length / 2))).rejects.toMatchObject({ reason: 'corrupt' });
    await expect(decodeSnapshot('')).rejects.toMatchObject({ reason: 'corrupt' });
    const raw = snapshotBytes(grassWorld(36), cam({ x: 10, y: 10, radius: 8 }));
    expect(() => parseSnapshotBytes(Uint8Array.of(1, 2, 3))).toThrow(SnapshotError);
    const v2 = raw.slice();
    v2[2] = 2;
    expect(() => parseSnapshotBytes(v2)).toThrow(expect.objectContaining({ reason: 'version' }));
    expect(() => parseSnapshotBytes(Uint8Array.from([...raw, 0]))).toThrow(expect.objectContaining({ reason: 'corrupt' }));
  });

  it('hash and base64url helpers', () => {
    expect(snapshotFromHash('#v1=abc')).toEqual({ version: 1, text: 'abc' });
    expect(snapshotFromHash('#v7=x')).toEqual({ version: 7, text: 'x' });
    expect(snapshotFromHash('#foo')).toBeUndefined();
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect([...fromBase64Url(toBase64Url(bytes))]).toEqual([...bytes]);
    expect(toBase64Url(bytes)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  /**
   * Golden string: a v1 link made on 2026-12-17 must keep decoding to the same world. If this fails, the format
   * changed — make `v2` and keep the `v1` decoder instead.
   */
  it('golden v1 link still decodes', async () => {
    const { world, camera } = await decodeSnapshot(GOLDEN);
    expect(camera).toEqual({ x: 5, y: 6, z: 0, yaw: 90, pitch: -5, eyeHeight: 1.1, radius: 8, fov: 75 });
    expect(world.name).toBe('Zlatý odkaz');
    expect(world.size).toBe(36);
    expect(world.tiles[0][6 * 36 + 7].terrain).toBe(Terrain.Water);
    expect(world.objects.map((o) => [o.x, o.y, o.template.objClass, o.owner, o.town?.faction])).toEqual([
      [9, 6, 134, undefined, undefined],
      [12, 9, 98, 3, 2],
    ]);
    expect(world.heroes).toEqual([{ name: '', x: 5, y: 6, z: 0, owner: 0, heroClass: 1 }]);
    // the encoder still writes the same v1 bytes (compression may differ between zlib builds, the raw bytes may not)
    const g = goldenWorld();
    const inflated = new Uint8Array(await new Response(new Blob([fromBase64Url(GOLDEN) as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    expect([...snapshotBytes(g.world, g.camera)]).toEqual([...inflated]);
  });
});

/** Made by `goldenWorld()` below with the encoder of 2026-12-17 (see the test above). */
const GOLDEN = '8whnZFBhZGBla2GuFuPw_s8TlZNYcnivQn5KdmIVA4OQMBP9AccA2ElnwDAKRsEQAUwMbQwM_0HAHiqSxATis7Ozg3kKQBVsnAwM_5l5GBmYmSYysrIxMP5HSuxCVMkyAA';
