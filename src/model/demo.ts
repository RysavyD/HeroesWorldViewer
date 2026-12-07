import type { MapObject, ObjectTemplate, Tile, World } from './world.ts';

/** Small generated world so the viewer can be tried (and tested) without any game files. */
export function demoWorld(): World {
  const size = 48;
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);

  const tiles: Tile[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const lake = Math.hypot(x - 34, y - 14) < 6;
      const sand = !lake && Math.hypot(x - 34, y - 14) < 7.2;
      const dirt = Math.sin(x * 0.3) + Math.cos(y * 0.25) > 1.3;
      const snow = y > 38 && x > 30;
      tiles.push({
        terrain: lake ? 8 : sand ? 1 : snow ? 3 : dirt ? 0 : 2,
        terrainFrame: Math.floor(rnd() * 20),
        river: !lake && Math.abs(x - (10 + Math.sin(y * 0.4) * 3)) < 0.8 ? 1 : 0,
        riverFrame: 0,
        road: y === 24 && x > 5 && x < 40 ? 1 : 0,
        roadFrame: 0,
        mirror: 0,
      });
    }
  }

  const tpl = (defName: string, objClass: number, w: number, h: number): ObjectTemplate => {
    const passable = new Uint8Array(6).fill(0xff);
    const visitable = new Uint8Array(6);
    for (let row = 6 - h; row < 6; row++) for (let col = 8 - w; col < 8; col++) passable[row] &= ~(1 << (7 - col));
    return { defName, passable, visitable, objClass, objSubclass: 0, printPriority: 0 };
  };
  const tree = tpl('AVLtree1.def', 155, 2, 2);
  const pine = tpl('AVLpnTr0.def', 155, 3, 3);
  const mountain = tpl('AVLmtgr1.def', 134, 5, 3);
  const town = tpl('AVCcasx0.def', 98, 5, 4);
  const mine = tpl('AVMgoldm.def', 53, 3, 2);
  const windmill = tpl('AVXwindm.def', 112, 4, 3);

  const objects: MapObject[] = [];
  const free = (x: number, y: number) => {
    const t = tiles[y * size + x];
    return t && t.terrain !== 8 && !t.river && !t.road && Math.hypot(x - 24, y - 24) > 2.5;
  };
  for (let i = 0; i < 160; i++) {
    const x = 2 + Math.floor(rnd() * (size - 3));
    const y = 2 + Math.floor(rnd() * (size - 3));
    if (!free(x, y)) continue;
    const t = tiles[y * size + x].terrain === 3 ? pine : rnd() < 0.15 ? pine : tree;
    objects.push({ x, y, z: 0, template: t });
  }
  for (const [x, y] of [[8, 6], [44, 30], [20, 44], [42, 6]]) objects.push({ x, y, z: 0, template: mountain });
  objects.push({ x: 30, y: 23, z: 0, template: town });
  objects.push({ x: 18, y: 30, z: 0, template: mine });
  objects.push({ x: 27, y: 18, z: 0, template: windmill });

  return {
    source: 'demo',
    name: 'Demo svět',
    size,
    levels: 1,
    tiles: [tiles],
    objects,
    heroes: [
      { name: 'Demo hrdina', x: 24, y: 24, z: 0, owner: 0 },
      { name: 'Soupeř', x: 28, y: 26, z: 0, owner: 1 },
    ],
    notes: ['Demo svět — vygenerovaný, bez herních souborů.'],
  };
}
