/**
 * QR codes for campus drives (SCR-V08, Q-078): a small encoder with no dependency — byte mode (UTF-8), error
 * correction level M (about 15 % of the code can be damaged or covered), versions 1–9 (up to 180 bytes; a drive link
 * is under 70). The mask is chosen by the standard's penalty rules (ISO/IEC 18004 §7.8.3). The structure follows
 * Project Nayuki's reference "QR Code generator" (MIT licence).
 *
 * `encodeQr(text)` returns the modules row by row (`true` = dark), without the quiet zone; `qrPath(matrix)` draws the
 * dark modules as one SVG path for `react-native-svg` and the web download.
 */

/** Error-correction codewords per block and the number of blocks, level M, versions 1–9. */
const ECC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22] as const;
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5] as const;
export const QR_MAX_VERSION = 9;
/** Level M in the format information (L 01, M 00, Q 11, H 10). */
const FORMAT_LEVEL_M = 0;

export type QrMatrix = boolean[][];

/** Data + error-correction modules of a version, after the function patterns. */
function rawModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

const at = <T>(list: readonly T[], index: number): T => list[index] as T;

function dataCodewords(version: number): number {
  return Math.floor(rawModules(version) / 8) - at(ECC_PER_BLOCK, version - 1) * at(BLOCKS, version - 1);
}

/** The most bytes `encodeQr` can hold at a version (byte mode, 4-bit mode + 8-bit count). */
export function qrCapacity(version: number): number {
  return Math.floor((dataCodewords(version) * 8 - 12) / 8);
}

// ── Reed–Solomon over GF(256), polynomial x^8 + x^4 + x^3 + x^2 + 1 ──

function multiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function divisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = multiply(at(result, j), root);
      if (j + 1 < degree) result[j] = at(result, j) ^ at(result, j + 1);
    }
    root = multiply(root, 0x02);
  }
  return result;
}

function remainder(data: readonly number[], by: readonly number[]): number[] {
  const result = by.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ (result.shift() ?? 0);
    result.push(0);
    by.forEach((coefficient, i) => {
      result[i] = at(result, i) ^ multiply(coefficient, factor);
    });
  }
  return result;
}

/** Splits the data into blocks, adds each block's error correction and interleaves them (§7.6). */
function withErrorCorrection(data: readonly number[], version: number): number[] {
  const blocks = at(BLOCKS, version - 1);
  const eccLength = at(ECC_PER_BLOCK, version - 1);
  const raw = Math.floor(rawModules(version) / 8);
  const shortBlocks = blocks - (raw % blocks);
  const shortLength = Math.floor(raw / blocks);
  const by = divisor(eccLength);
  const all: number[][] = [];
  for (let i = 0, k = 0; i < blocks; i++) {
    const block = data.slice(k, k + shortLength - eccLength + (i < shortBlocks ? 0 : 1));
    k += block.length;
    const ecc = remainder(block, by);
    if (i < shortBlocks) block.push(0);
    all.push([...block, ...ecc]);
  }
  const result: number[] = [];
  for (let i = 0; i < shortLength + 1; i++) {
    all.forEach((block, j) => {
      if (i !== shortLength - eccLength || j >= shortBlocks) result.push(at(block, i));
    });
  }
  return result;
}

/** Mode, count, bytes, terminator and padding, as codewords (§7.4). */
function dataBits(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, 8);
  bytes.forEach((byte) => put(byte, 8));
  const capacity = dataCodewords(version) * 8;
  put(0, Math.min(4, capacity - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) put(pad, 8);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8)
    codewords.push(bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
  return codewords;
}

class Grid {
  readonly size: number;
  readonly dark: boolean[][];
  readonly fixed: boolean[][];

  constructor(readonly version: number) {
    this.size = version * 4 + 17;
    this.dark = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.fixed = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
  }

  set(x: number, y: number, dark: boolean): void {
    at(this.dark, y)[x] = dark;
    at(this.fixed, y)[x] = true;
  }

  isDark(x: number, y: number): boolean {
    return at(at(this.dark, y), x);
  }

  isFixed(x: number, y: number): boolean {
    return at(at(this.fixed, y), x);
  }

  drawFunctionPatterns(): void {
    for (let i = 0; i < this.size; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    this.finder(3, 3);
    this.finder(this.size - 4, 3);
    this.finder(3, this.size - 4);
    const positions = this.alignmentPositions();
    const last = positions.length - 1;
    positions.forEach((y, i) =>
      positions.forEach((x, j) => {
        if (!((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))) this.alignment(x, y);
      }),
    );
    this.drawFormat(0); // reserved now, written for real once the mask is chosen
    this.drawVersion();
  }

  private finder(cx: number, cy: number): void {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < this.size && y >= 0 && y < this.size) this.set(x, y, distance !== 2 && distance !== 4);
      }
    }
  }

  private alignment(cx: number, cy: number): void {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) this.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  private alignmentPositions(): number[] {
    if (this.version === 1) return [];
    const count = Math.floor(this.version / 7) + 2;
    const step = Math.floor((this.version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
    const result = [6];
    for (let position = this.size - 7; result.length < count; position -= step) result.splice(1, 0, position);
    return result;
  }

  drawFormat(mask: number): void {
    const data = (FORMAT_LEVEL_M << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) this.set(8, i, bit(i));
    this.set(8, 7, bit(6));
    this.set(8, 8, bit(7));
    this.set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.set(this.size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.set(8, this.size - 15 + i, bit(i));
    this.set(8, this.size - 8, true); // the dark module
  }

  private drawVersion(): void {
    if (this.version < 7) return;
    let rem = this.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (this.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) !== 0;
      const a = this.size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      this.set(a, b, dark);
      this.set(b, a, dark);
    }
  }

  /** The zigzag placement (§7.7.3), two columns at a time from the bottom right. */
  drawCodewords(codewords: readonly number[]): void {
    let i = 0;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < this.size; step++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? this.size - 1 - step : step;
          if (!this.isFixed(x, y) && i < codewords.length * 8) {
            at(this.dark, y)[x] = ((at(codewords, i >>> 3) >>> (7 - (i & 7))) & 1) !== 0;
            i++;
          }
        }
      }
    }
  }

  /** XORs a mask over the data modules; applying it twice undoes it. */
  applyMask(mask: number): void {
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (!this.isFixed(x, y) && maskHit(mask, x, y)) at(this.dark, y)[x] = !this.isDark(x, y);
      }
    }
  }

  penalty(): number {
    let result = 0;
    for (let line = 0; line < 2; line++) {
      for (let a = 0; a < this.size; a++) {
        let runColor = false;
        let run = 0;
        const history = [0, 0, 0, 0, 0, 0, 0];
        for (let b = 0; b < this.size; b++) {
          const dark = line === 0 ? this.isDark(b, a) : this.isDark(a, b);
          if (dark === runColor) {
            run++;
            if (run === 5) result += PENALTY_N1;
            else if (run > 5) result++;
          } else {
            this.addHistory(run, history);
            if (!runColor) result += countFinderLike(history) * PENALTY_N3;
            runColor = dark;
            run = 1;
          }
        }
        if (runColor) {
          this.addHistory(run, history);
          run = 0;
        }
        this.addHistory(run + this.size, history);
        result += countFinderLike(history) * PENALTY_N3;
      }
    }
    for (let y = 0; y < this.size - 1; y++) {
      for (let x = 0; x < this.size - 1; x++) {
        const dark = this.isDark(x, y);
        if (dark === this.isDark(x + 1, y) && dark === this.isDark(x, y + 1) && dark === this.isDark(x + 1, y + 1)) {
          result += PENALTY_N2;
        }
      }
    }
    const darkCount = this.dark.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
    const total = this.size * this.size;
    const k = Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1;
    return result + k * PENALTY_N4;
  }

  private addHistory(run: number, history: number[]): void {
    history.pop();
    history.unshift(history[0] === 0 ? run + this.size : run); // a light border before the first run
  }
}

const PENALTY_N1 = 3;
const PENALTY_N2 = 3;
const PENALTY_N3 = 40;
const PENALTY_N4 = 10;

function countFinderLike(history: readonly number[]): number {
  const [before = 0, n = 0, b = 0, c = 0, d = 0, e = 0, after = 0] = history;
  const core = n > 0 && b === n && c === n * 3 && d === n && e === n;
  return (core && before >= n * 4 && after >= n ? 1 : 0) + (core && after >= n * 4 && before >= n ? 1 : 0);
}

function maskHit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

/**
 * The QR code for `text` (UTF-8), level M, the smallest version that holds it. `mask` (0–7) is for tests only; by
 * default the mask with the lowest penalty is used. Throws a RangeError past version 9 (180 bytes).
 */
export function encodeQr(text: string, options: { mask?: number } = {}): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (bytes.length > qrCapacity(version)) {
    version++;
    if (version > QR_MAX_VERSION) throw new RangeError('Text too long for a QR code here');
  }
  const grid = new Grid(version);
  grid.drawFunctionPatterns();
  grid.drawCodewords(withErrorCorrection(dataBits(bytes, version), version));

  let mask = options.mask ?? -1;
  if (mask < 0) {
    let lowest = Infinity;
    for (let candidate = 0; candidate < 8; candidate++) {
      grid.applyMask(candidate);
      grid.drawFormat(candidate);
      const penalty = grid.penalty();
      if (penalty < lowest) {
        lowest = penalty;
        mask = candidate;
      }
      grid.applyMask(candidate);
    }
  }
  grid.applyMask(mask);
  grid.drawFormat(mask);
  return grid.dark.map((row) => [...row]);
}

/**
 * The dark modules as one SVG path in module units (`M x y h1 v1 h-1 z` per run), with a `quiet` margin of light
 * modules on every side (the standard asks for 4). Use a viewBox of `0 0 size+2*quiet size+2*quiet`.
 */
export function qrPath(matrix: QrMatrix, quiet = 4): string {
  const parts: string[] = [];
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < row.length && row[x]) x++;
      parts.push(`M${start + quiet} ${y + quiet}h${x - start}v1h${start - x}z`);
    }
  });
  return parts.join('');
}

/**
 * A printable SVG file of the code (SCR-V08 "Download QR code"): black on white with the quiet zone, `scale` pixels
 * per module, so it prints sharp on a poster at any size.
 */
export function qrSvg(matrix: QrMatrix, quiet = 4, scale = 10): string {
  const size = matrix.length + 2 * quiet;
  const pixels = size * scale;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${pixels}" height="${pixels}" ` +
    `shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#FFFFFF"/>` +
    `<path d="${qrPath(matrix, quiet)}" fill="#000000"/></svg>`
  );
}
