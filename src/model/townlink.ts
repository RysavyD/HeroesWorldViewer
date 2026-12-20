/**
 * Shared link of a town interior `#t1=…` (M8, T113). The map snapshot `#v1=` is frozen, the interior needs no map:
 * faction, buildings, owner and camera fit into 17 bytes → base64url, ≈ 23 characters (deflate would make it longer).
 * Layout in docs/SNAPSHOT_FORMAT.md, "Interiér města (t1)". No DOM.
 */
import { INTERIOR_FACTIONS, type InteriorSpec } from './interior.ts';
import { SnapshotError, fromBase64Url, toBase64Url } from './snapshot.ts';
import { bitsFromBuildings, buildingsFromBits, normalizeBuildings } from './townbuildings.ts';

export const TOWNLINK_VERSION = 1;
const SIZE = 17;

export interface TownLinkCamera {
  yaw: number;
  pitch: number;
  fov: number;
  /** Time of day 0–1, undefined = the default afternoon. */
  time?: number;
}

export interface TownLink {
  spec: InteriorSpec;
  camera: TownLinkCamera;
}

export function encodeTownLink(spec: InteriorSpec, cam: TownLinkCamera): string {
  const b = new Uint8Array(SIZE);
  const v = new DataView(b.buffer);
  b[0] = TOWNLINK_VERSION;
  b[1] = 0; // flags: game HoMM3 (HoMM2 interiors in M9)
  b[2] = spec.faction;
  b[3] = spec.owner ?? 255;
  v.setBigUint64(4, bitsFromBuildings(spec.buildings), true);
  v.setUint16(12, Math.round((((cam.yaw % 360) + 360) % 360) * 100) % 36000, true);
  b[14] = Math.max(0, Math.min(255, Math.round(cam.pitch) + 128));
  b[15] = Math.max(1, Math.min(255, Math.round(cam.fov)));
  b[16] = cam.time === undefined ? 255 : Math.max(0, Math.min(250, Math.round(cam.time * 250)));
  return toBase64Url(b);
}

export function decodeTownLink(text: string): TownLink {
  const b = fromBase64Url(text);
  if (b.length < SIZE) throw new SnapshotError('corrupt', 'Odkaz na město je zkrácený nebo poškozený.');
  if (b[0] !== TOWNLINK_VERSION) throw new SnapshotError('version', `Odkaz na město je z novější verze aplikace (formát t${b[0]}).`);
  const v = new DataView(b.buffer, b.byteOffset);
  const faction = b[2];
  if (faction >= INTERIOR_FACTIONS) throw new SnapshotError('corrupt', 'Odkaz na město má neznámou frakci.');
  const buildings = normalizeBuildings(faction, buildingsFromBits(v.getBigUint64(4, true)));
  return {
    spec: { faction, buildings, ...(b[3] !== 255 ? { owner: b[3] } : {}) },
    camera: { yaw: v.getUint16(12, true) / 100, pitch: b[14] - 128, fov: b[15], ...(b[16] !== 255 ? { time: b[16] / 250 } : {}) },
  };
}

/** `#t1=…` of a URL hash → the text, or undefined for other hashes. */
export function townLinkFromHash(hash: string): { version: number; text: string } | undefined {
  const m = /^#?t(\d+)=(.*)$/.exec(hash);
  return m ? { version: +m[1], text: m[2] } : undefined;
}
