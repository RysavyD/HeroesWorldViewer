/**
 * HotA maps (format 0x20, T79/T80): every revision-dependent branch of `h3m.ts` over a synthetic map from
 * `buildHotaMap`, the skip over event scripts and the end-of-data check. Layout: docs/H3M_NOTES.md „HotA rev. 10“.
 */
import { describe, expect, it } from 'vitest';
import { MAX_HOTA_REVISION, parseH3mDetailed } from '../src/formats/h3m.ts';
import { OBJ } from '../src/model/h3objects.ts';
import { Terrain } from '../src/model/world.ts';
import {
  buildHotaMap,
  hotaBankBody,
  hotaContentBody,
  hotaEventBody,
  hotaHeroBody,
  hotaMonsterBody,
  hotaPandoraBody,
  hotaQuestGuardBody,
  hotaRewardBlockBody,
  hotaSeerHutBody,
  hotaTownBody,
  type BinWriter,
} from './builders.ts';

const T = (def: string, cls: number, sub = 0) => ({ def, cls, sub });
const TEMPLATES = [
  T('town.def', OBJ.TOWN, 9), // 0 Cove
  T('hero.def', OBJ.HERO),
  T('monster.def', OBJ.MONSTER, 160),
  T('event.def', OBJ.EVENT),
  T('pandora.def', OBJ.PANDORAS_BOX),
  T('seer.def', OBJ.SEER_HUT),
  T('guard.def', OBJ.QUEST_GUARD),
  T('qgate.def', OBJ.BORDER_GATE, 1000),
  T('grave.def', OBJ.BORDER_GATE, 1001),
  T('bank.def', OBJ.CREATURE_BANK, 21),
  T('chest.def', OBJ.TREASURE_CHEST),
  T('wagon.def', OBJ.WAGON),
  T('avtglam.def', OBJ.HOTA_OBJECT_1, 0), // ancient lamp: reward block
  T('AVAcratw.def', OBJ.HOTA_OBJECT_1, 2), // jetsam: content
  T('AVSwacad.def', OBJ.HOTA_OBJECT_2, 0), // seafaring academy
  T('avxwobs.def', OBJ.HOTA_OBJECT_2, 1), // no body
  T('AVMtrap0.def', OBJ.HOTA_OBJECT_3, 12), // trapper lodge (9+)
  T('avwtplce.def', OBJ.HOTA_OBJECT_3, 3), // no body
  T('market.def', OBJ.BLACK_MARKET),
  T('amine.def', OBJ.MINE, 7),
  T('battle.def', OBJ.GRAIL, 1000),
  T('art.def', OBJ.ARTIFACT, 7),
  T('scroll.def', OBJ.SPELL_SCROLL),
  T('holder.def', OBJ.HERO_PLACEHOLDER),
  T('mine.def', OBJ.MINE, 0),
];

type Body = (w: BinWriter, rev: number) => void;
const message: Body = (w) => w.u8(1).str('Hlídáno').u8(0).zeros(4);
const OBJECTS: { template: number; body?: Body }[] = [
  { template: 0, body: hotaTownBody(2, [0, 1, 3, 4, 11, 12]) },
  { template: 1, body: hotaHeroBody('Corkes', 1, 156) },
  { template: 2, body: hotaMonsterBody(12) },
  { template: 3, body: hotaEventBody() },
  { template: 4, body: hotaPandoraBody() },
  { template: 5, body: hotaSeerHutBody() },
  { template: 6, body: hotaQuestGuardBody() },
  { template: 7, body: hotaQuestGuardBody() },
  { template: 8, body: hotaRewardBlockBody() },
  { template: 9, body: hotaBankBody() },
  { template: 10, body: hotaContentBody() },
  { template: 11, body: hotaRewardBlockBody() },
  { template: 12, body: hotaRewardBlockBody() },
  { template: 13, body: hotaContentBody() },
  { template: 14, body: hotaContentBody() },
  { template: 15 },
  { template: 16, body: (w, rev) => (rev >= 9 ? w.u32(0).u32(500).u32(10).u32(160) : undefined) },
  { template: 17 },
  { template: 18, body: (w, rev) => (rev >= 5 ? w.zeros(7 * 4) : undefined) },
  { template: 19, body: (w, rev) => w.u32(0x7f).bytes(rev >= 5 ? new Array(13).fill(0) : []) },
  { template: 20 },
  { template: 21, body: (w, rev) => (message(w, rev), rev >= 5 ? w.u32(0).u8(0) : undefined) },
  { template: 22, body: (w, rev) => (message(w, rev), w.u32(15)) },
  {
    template: 23,
    body: (w, rev) => {
      w.u8(3).u8(0xff).u8(2); // owner, random hero, power rank
      if (rev >= 5) w.u8(1).zeros(7 * 8).u32(1).u16(7).u16(0xffff);
    },
  },
  { template: 24, body: (w) => w.u32(4) }, // mine owned by blue
];

/** Highlands and wasteland stripes on the surface, subterranean below. */
const tile = (x: number, _y: number, z: number) => [z ? Terrain.Subterranean : x < 3 ? 10 : x < 6 ? 11 : Terrain.Grass, 0, 0, 0, 0, 0, 0];

function hotaMap(revision: number, extra: Partial<Parameters<typeof buildHotaMap>[0]> = {}) {
  return buildHotaMap({
    revision,
    size: 36,
    levels: 2,
    tile,
    templates: TEMPLATES,
    objects: OBJECTS.map((o, i) => ({ x: 2 + (i % 30), y: 4 + Math.floor(i / 30) * 3, z: 0, ...o })),
    ...extra,
  });
}

describe('HotA maps (T80)', () => {
  it.each([0, 1, 2, 3, 5, 6, 7, 8, 9, 10])('reads every object of revision %i up to the end of the data', (rev) => {
    const data = hotaMap(rev, rev >= 9 ? {} : { surviveDays: 90 });
    const res = parseH3mDetailed(data, { strict: true });
    expect(res.hotaRevision).toBe(rev);
    expect(res.world.objects).toHaveLength(OBJECTS.length);
    expect(res.length - res.endOffset).toBe(8); // only the builder's padding after the global event
    expect(res.world.notes).toEqual([]);
  });

  it('keeps the world data: terrains 10/11, Cove town, hero, owners', () => {
    const { world, header } = parseH3mDetailed(hotaMap(MAX_HOTA_REVISION), { strict: true });
    expect(header).toMatchObject({ version: 0x20, size: 36, levels: 2, name: 'HotA test' });
    expect(world.tiles[0][0].terrain).toBe(10);
    expect(world.tiles[0][4].terrain).toBe(11);
    expect(world.tiles[1][0].terrain).toBe(Terrain.Subterranean);
    const town = world.objects[0];
    expect(town.owner).toBe(2);
    expect(town.town).toMatchObject({ faction: 9, fort: 2, capitol: false, mageGuild: 2 });
    expect(world.heroes).toEqual([{ name: 'Corkes', x: 2, y: 4, z: 0, owner: 1, heroType: 156 }]);
    expect(world.objects.at(-1)?.owner).toBe(4);
  });

  it('skips the event scripts (rev. 9+) to the tiles and reads the rest normally', () => {
    // scripts are not decoded: junk, including a string that is almost a template signature
    const junk = new Uint8Array(300).map((_, i) => (i * 37 + 11) & 0xff);
    junk.set([1, 0, 0, 0, 7, 0, 0, 0, ...[...'abc.def'].map((c) => c.charCodeAt(0))], 100);
    const res = parseH3mDetailed(hotaMap(10, { scripts: junk }), { strict: true });
    expect(res.world.notes).toEqual(['Mapa používá skripty událostí HotA; přeskočeno až k dlaždicím.']);
    expect(res.world.objects).toHaveLength(OBJECTS.length);
    expect(res.world.tiles[0][0].terrain).toBe(10);
    expect(res.length - res.endOffset).toBe(8);
  });

  it('refuses a newer revision with a clear error', () => {
    const data = hotaMap(10);
    data[4] = MAX_HOTA_REVISION + 1;
    expect(() => parseH3mDetailed(data)).toThrow(`revision ${MAX_HOTA_REVISION + 1} is newer than supported`);
  });

  it('strict mode names the object whose HotA body is wrong', () => {
    const objects = OBJECTS.map((o, i) => ({ x: 2 + i, y: 4, z: 0, ...o }));
    objects[6] = { ...objects[6], body: (w) => w.u8(11) }; // quest guard with an unknown quest type
    const data = buildHotaMap({ revision: 10, size: 36, levels: 1, templates: TEMPLATES, objects });
    expect(() => parseH3mDetailed(data, { strict: true })).toThrow('Object #6/25 (guard.def, class 215)');
    const lenient = parseH3mDetailed(data);
    expect(lenient.world.objects).toHaveLength(7);
    expect(lenient.world.notes.join(' ')).toMatch(/přerušeno u #6\/25/);
  });

  it('a damaged end after the objects keeps the map (lenient) and fails strict', () => {
    const data = hotaMap(10);
    const cut = data.subarray(0, data.length - 8 - 20); // cut into the global event
    const lenient = parseH3mDetailed(cut);
    expect(lenient.world.objects).toHaveLength(OBJECTS.length);
    expect(lenient.world.notes.join(' ')).toMatch(/Globální události/);
    expect(lenient.endOffset).toBe(lenient.objectsEnd);
    expect(() => parseH3mDetailed(cut, { strict: true })).toThrow(/Global events/);
  });
});
