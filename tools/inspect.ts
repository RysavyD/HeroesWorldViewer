/**
 * CLI for researching real savegames / maps (they never go into git):
 *
 *   npm run inspect -- local/saves/MyGame.GM1
 *   npm run inspect -- local/saves/MyGame.GM1 --dump local/MyGame.bin   (write decompressed bytes)
 *   npm run inspect -- local/saves/MyGame.GM1 --find "Orrin"            (offsets of a string)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { maybeGunzip } from '../src/formats/decompress.ts';
import { loadWorldFile } from '../src/formats/loader.ts';
import { looksLikeSave, parseH3Save } from '../src/formats/h3save.ts';

const [file, ...rest] = process.argv.slice(2);
if (!file) {
  console.error('usage: npm run inspect -- <file> [--dump out.bin] [--find text]');
  process.exit(1);
}
const raw = new Uint8Array(readFileSync(file));
const { data, warning } = await maybeGunzip(raw);
console.log(`${file}: ${raw.length} B, decompressed ${data.length} B${warning ? ` (${warning})` : ''}`);
console.log('first 64 bytes:', Buffer.from(data.subarray(0, 64)).toString('hex').replace(/(..)/g, '$1 '));

const dumpIdx = rest.indexOf('--dump');
if (dumpIdx >= 0) {
  writeFileSync(rest[dumpIdx + 1], data);
  console.log(`dumped to ${rest[dumpIdx + 1]}`);
}

const findIdx = rest.indexOf('--find');
if (findIdx >= 0) {
  const needle = Buffer.from(rest[findIdx + 1], 'latin1');
  const buf = Buffer.from(data);
  let i = buf.indexOf(needle);
  while (i >= 0) {
    console.log(`  "${rest[findIdx + 1]}" at 0x${i.toString(16)} (${i})`);
    i = buf.indexOf(needle, i + 1);
  }
}

if (looksLikeSave(data)) {
  const { world, scan } = parseH3Save(data);
  console.log({ ...scan, heroes: undefined });
  for (const n of world.notes) console.log(' -', n);
  for (const h of world.heroes) {
    const army = h.army?.map((a) => `${a.count}×#${a.creature}`).join(' ') ?? '';
    console.log(`   hero ${h.name.padEnd(13)} owner=${h.owner} pos=${h.x},${h.y},${h.z} class=${h.heroClass ?? '?'} army: ${army}`);
  }
} else {
  const world = await loadWorldFile(file, raw);
  console.log(`${world.source}: "${world.name}" ${world.size}x${world.size}x${world.levels}, objects ${world.objects.length}, heroes ${world.heroes.length}`);
  for (const n of world.notes) console.log(' -', n);
  for (const h of world.heroes) console.log(`   hero ${h.name.padEnd(13)} owner=${h.owner} pos=${h.x},${h.y},${h.z}`);
}
