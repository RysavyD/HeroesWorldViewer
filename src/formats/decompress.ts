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

/** Returns data gunzipped if it carries a gzip header, otherwise unchanged. */
export async function maybeGunzip(data: Uint8Array): Promise<DecompressResult> {
  return isGzip(data) ? decompress(data, 'gzip') : { data };
}
