/**
 * Photo Sphere metadata (XMP GPano) in the exported 360° image (T71), so Facebook, Google Photos and other viewers
 * show it as a panorama. PNG gets an `iTXt` chunk `XML:com.adobe.xmp` before the first `IDAT`, JPEG an APP1 segment
 * with the XMP namespace after SOI / APP0. No DOM, tested in Node.
 */

export interface PanoInfo {
  width: number;
  height: number;
  /** Compass heading of the image centre in degrees (0 = north). */
  heading: number;
}

/** XMP packet with the GPano properties of a full (uncropped) equirectangular panorama. */
export function gpanoXmp({ width, height, heading }: PanoInfo): string {
  const h = (((heading % 360) + 360) % 360).toFixed(1);
  return (
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>' +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:GPano="http://ns.google.com/photos/1.0/panorama/"' +
    ' GPano:ProjectionType="equirectangular" GPano:UsePanoramaViewer="True"' +
    ` GPano:FullPanoWidthPixels="${width}" GPano:FullPanoHeightPixels="${height}"` +
    ` GPano:CroppedAreaImageWidthPixels="${width}" GPano:CroppedAreaImageHeightPixels="${height}"` +
    ' GPano:CroppedAreaLeftPixels="0" GPano:CroppedAreaTopPixels="0"' +
    ` GPano:PoseHeadingDegrees="${h}" GPano:InitialViewHeadingDegrees="${h}"` +
    ' GPano:InitialViewPitchDegrees="0" GPano:InitialHorizontalFOVDegrees="75"' +
    ' GPano:StitchingSoftware="Heroes World Viewer"/>' +
    '</rdf:RDF></x:xmpmeta><?xpacket end="r"?>'
  );
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ascii = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** One PNG chunk: length, type, data, CRC over type + data. */
export function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(ascii(type), 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Chunks of a PNG file (type and data), for tests and checks. */
export function pngChunks(png: Uint8Array): { type: string; data: Uint8Array; crcOk: boolean }[] {
  if (!PNG_SIG.every((b, i) => png[i] === b)) throw new Error('Není to PNG');
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out = [];
  for (let o = 8; o + 12 <= png.length; ) {
    const len = dv.getUint32(o);
    const type = String.fromCharCode(...png.subarray(o + 4, o + 8));
    const data = png.subarray(o + 8, o + 8 + len);
    const crcOk = crc32(png.subarray(o + 4, o + 8 + len)) === dv.getUint32(o + 8 + len);
    out.push({ type, data, crcOk });
    o += 12 + len;
  }
  return out;
}

/** PNG with an XMP `iTXt` chunk inserted before the first `IDAT`. */
export function pngWithXmp(png: Uint8Array, xmp: string): Uint8Array {
  const chunks = pngChunks(png);
  const text = new TextEncoder().encode(xmp);
  // keyword \0, compression flag 0, method 0, language tag "" \0, translated keyword "" \0, UTF-8 text
  const itxt = pngChunk('iTXt', concat(ascii('XML:com.adobe.xmp'), Uint8Array.of(0, 0, 0, 0, 0), text));
  let o = 8;
  for (const c of chunks) {
    if (c.type === 'IDAT') break;
    o += 12 + c.data.length;
  }
  return concat(png.subarray(0, o), itxt, png.subarray(o));
}

const XMP_NS = 'http://ns.adobe.com/xap/1.0/\0';

/** JPEG with an XMP APP1 segment after SOI (and after APP0 JFIF, when present). */
export function jpegWithXmp(jpeg: Uint8Array, xmp: string): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('Není to JPEG');
  const payload = concat(ascii(XMP_NS), new TextEncoder().encode(xmp));
  if (payload.length + 2 > 0xffff) throw new Error('XMP je pro JPEG příliš dlouhé');
  const seg = new Uint8Array(4 + payload.length);
  seg.set([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]);
  seg.set(payload, 4);
  let o = 2;
  if (jpeg[2] === 0xff && jpeg[3] === 0xe0) o = 4 + ((jpeg[4] << 8) | jpeg[5]);
  return concat(jpeg.subarray(0, o), seg, jpeg.subarray(o));
}

/** Text of the XMP APP1 segment of a JPEG, or undefined. */
export function jpegXmp(jpeg: Uint8Array): string | undefined {
  for (let o = 2; o + 4 < jpeg.length && jpeg[o] === 0xff; ) {
    const marker = jpeg[o + 1];
    const len = (jpeg[o + 2] << 8) | jpeg[o + 3];
    if (marker === 0xda) break; // start of scan
    const body = jpeg.subarray(o + 4, o + 2 + len);
    if (marker === 0xe1 && new TextDecoder().decode(body.subarray(0, XMP_NS.length)) === XMP_NS) {
      return new TextDecoder().decode(body.subarray(XMP_NS.length));
    }
    o += 2 + len;
  }
  return undefined;
}

/** Image bytes with GPano metadata (PNG or JPEG, by signature). */
export function withPanoMetadata(image: Uint8Array, info: PanoInfo): Uint8Array {
  const xmp = gpanoXmp(info);
  return image[0] === 0x89 ? pngWithXmp(image, xmp) : jpegWithXmp(image, xmp);
}
