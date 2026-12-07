/** Little-endian binary reader over a Uint8Array (all Heroes III formats are little-endian). */
export class BinReader {
  readonly data: Uint8Array;
  private readonly view: DataView;
  pos: number;

  constructor(data: Uint8Array, pos = 0) {
    this.data = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    this.pos = pos;
  }

  get length(): number {
    return this.data.length;
  }

  get remaining(): number {
    return this.data.length - this.pos;
  }

  private need(n: number): void {
    if (this.pos + n > this.data.length) {
      throw new RangeError(`Unexpected end of data: need ${n} bytes at offset ${this.pos}, length ${this.data.length}`);
    }
  }

  u8(): number {
    this.need(1);
    return this.data[this.pos++];
  }

  i8(): number {
    this.need(1);
    return this.view.getInt8(this.pos++);
  }

  bool(): boolean {
    return this.u8() !== 0;
  }

  u16(): number {
    this.need(2);
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  i16(): number {
    this.need(2);
    const v = this.view.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  }

  u32(): number {
    this.need(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  i32(): number {
    this.need(4);
    const v = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }

  bytes(n: number): Uint8Array {
    this.need(n);
    const out = this.data.subarray(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }

  skip(n: number): void {
    this.need(n);
    this.pos += n;
  }

  /** Heroes III string: u32 length followed by bytes (Windows-1250/1252, we decode as latin1-ish). */
  str(maxLen = 1 << 20): string {
    const len = this.u32();
    if (len > maxLen) throw new RangeError(`String length ${len} too large at offset ${this.pos - 4}`);
    return decodeText(this.bytes(len));
  }

  /** Fixed-size zero-terminated string (e.g. 13-byte names in DEF/LOD). */
  fixedStr(n: number): string {
    const b = this.bytes(n);
    const end = b.indexOf(0);
    return decodeText(end >= 0 ? b.subarray(0, end) : b);
  }
}

const decoder = new TextDecoder('windows-1250');

export function decodeText(b: Uint8Array): string {
  return decoder.decode(b);
}
