/**
 * Decompression helpers built on the platform DecompressionStream (browser + Node >= 18).
 *
 * Heroes III files are often slightly broken at the end (bad CRC, trailing garbage, several gzip
 * members). We therefore keep whatever was decoded before an error instead of failing outright.
 */

export type CompressionFormat = 'gzip' | 'deflate' | 'deflate-raw';

export interface DecompressResult {
  data: Uint8Array;
  /** Set when the stream ended with an error but some data was recovered. */
  warning?: string;
}

export async function decompress(input: Uint8Array, format: CompressionFormat): Promise<DecompressResult> {
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  // Do not await: the write promise rejects together with the reader on corrupt data.
  writer.write(input as Uint8Array<ArrayBuffer>).catch(() => undefined);
  writer.close().catch(() => undefined);

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let warning: string | undefined;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } catch (err) {
    if (total === 0) throw err;
    warning = `Decompression ended with error after ${total} bytes: ${(err as Error).message}`;
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return { data: out, warning };
}

export function isGzip(data: Uint8Array): boolean {
  return data.length > 2 && data[0] === 0x1f && data[1] === 0x8b;
}

/** Offset of the deflate stream inside a gzip member (after the header and its optional fields, RFC 1952). */
export function gzipBodyOffset(data: Uint8Array): number | undefined {
  if (!isGzip(data) || data.length < 18 || data[2] !== 8) return undefined;
  const flags = data[3];
  let o = 10;
  if (flags & 4) o += 2 + (data[o] | (data[o + 1] << 8)); // FEXTRA
  if (flags & 8) while (o < data.length && data[o++] !== 0); // FNAME
  if (flags & 16) while (o < data.length && data[o++] !== 0); // FCOMMENT
  if (flags & 2) o += 2; // FHCRC
  return o < data.length ? o : undefined;
}

/**
 * Returns data gunzipped if it carries a gzip header, otherwise unchanged. When the gzip check fails
 * (HotA saves `h1a`–`h5` have a wrong CRC; Chrome then delivers only the first 128 kB), the deflate
 * stream is decoded again as raw deflate without the trailer, which has no checksum.
 */
export async function maybeGunzip(data: Uint8Array): Promise<DecompressResult> {
  if (!isGzip(data)) return { data };
  const gz = await decompress(data, 'gzip');
  if (!gz.warning) return gz;
  const body = gzipBodyOffset(data);
  if (body === undefined) return gz;
  try {
    const raw = await decompress(data.subarray(body, data.length - 8), 'deflate-raw');
    if (raw.data.length > gz.data.length) {
      return { data: raw.data, warning: raw.warning ?? 'Gzip: chybný kontrolní součet, data rozbalena bez kontroly.' };
    }
  } catch {
    // keep the gzip result
  }
  return gz;
}
