// Leitor de QR code a partir da matriz de módulos (já amostrada).
import { decodeBlock } from './rs.js';
import {
  ECC_LEVELS,
  MASKS,
  blockLayout,
  dataPositions,
  formatBits,
  functionPatterns,
  readFormatCopies,
  versionOfSize,
} from './spec.js';

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

const FORMAT_TABLE = [];
for (const ecc of ECC_LEVELS) for (let mask = 0; mask < 8; mask++) FORMAT_TABLE.push({ ecc, mask, bits: formatBits(ecc, mask) });

function popcount(x) {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

function bestFormat(modules) {
  let best = null;
  let bestDist = 99;
  for (const copy of readFormatCopies(modules)) {
    for (const f of FORMAT_TABLE) {
      const d = popcount(copy ^ f.bits);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
  }
  return bestDist <= 3 ? best : null;
}

function countBits(mode, version) {
  const i = version <= 9 ? 0 : version <= 26 ? 1 : 2;
  return { 1: [10, 12, 14], 2: [9, 11, 13], 4: [8, 16, 16], 8: [8, 10, 12] }[mode][i];
}

/**
 * @param {boolean[][]} modules matriz quadrada, true = escuro
 * @returns {{ text: string, version: number, ecc: string, mask: number, errors: number, capacity: number, blocks: number } | null}
 */
export function decodeMatrix(modules) {
  const size = modules.length;
  const version = versionOfSize(size);
  if (!version) return null;
  const fmt = bestFormat(modules);
  if (!fmt) return null;
  const { isFunction } = functionPatterns(version);

  const layout = blockLayout(version, fmt.ecc);
  const maskFn = MASKS[fmt.mask];
  const bits = [];
  for (const [x, y] of dataPositions(isFunction)) bits.push(modules[y][x] !== maskFn(x, y) ? 1 : 0);
  const codewords = new Uint8Array(layout.totalCodewords);
  for (let i = 0; i < layout.totalCodewords * 8; i++) codewords[i >>> 3] |= bits[i] << (7 - (i & 7));

  // Desfaz a intercalação.
  const blocks = layout.dataLens.map((len) => ({ len, bytes: [] }));
  const maxLen = Math.max(...layout.dataLens);
  let k = 0;
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.len) b.bytes.push(codewords[k++]);
  for (let i = 0; i < layout.eccLen; i++) for (const b of blocks) b.bytes.push(codewords[k++]);

  const data = [];
  let errors = 0;
  let worst = 0;
  for (const b of blocks) {
    const r = decodeBlock(b.bytes, layout.eccLen);
    if (!r) return null;
    errors += r.errors;
    worst = Math.max(worst, r.errors);
    data.push(...r.data);
  }

  const text = parseData(data, version);
  if (text == null) return null;
  return {
    text,
    version,
    ecc: fmt.ecc,
    mask: fmt.mask,
    errors,
    worstBlockErrors: worst,
    perBlockCapacity: Math.floor(layout.eccLen / 2),
    blocks: blocks.length,
  };
}

function parseData(data, version) {
  let pos = 0;
  const total = data.length * 8;
  const read = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (pos >= total) throw new Error('fim');
      v = (v << 1) | ((data[pos >>> 3] >>> (7 - (pos & 7))) & 1);
      pos++;
    }
    return v;
  };
  const bytes = [];
  let text = '';
  const flush = () => {
    if (bytes.length) {
      text += new TextDecoder('utf-8', { fatal: false }).decode(Uint8Array.from(bytes));
      bytes.length = 0;
    }
  };
  try {
    while (total - pos >= 4) {
      const mode = read(4);
      if (mode === 0) break;
      if (mode === 7) {
        // ECI: lemos e seguimos tratando os bytes como UTF-8.
        const first = read(8);
        if ((first & 0x80) !== 0) read((first & 0x40) === 0 ? 8 : 16);
        continue;
      }
      if (mode === 1) {
        flush();
        let n = read(countBits(1, version));
        while (n >= 3) {
          text += String(read(10)).padStart(3, '0');
          n -= 3;
        }
        if (n === 2) text += String(read(7)).padStart(2, '0');
        else if (n === 1) text += String(read(4));
      } else if (mode === 2) {
        flush();
        let n = read(countBits(2, version));
        while (n >= 2) {
          const v = read(11);
          text += ALNUM[Math.floor(v / 45)] + ALNUM[v % 45];
          n -= 2;
        }
        if (n === 1) text += ALNUM[read(6)];
      } else if (mode === 4) {
        const n = read(countBits(4, version));
        for (let i = 0; i < n; i++) bytes.push(read(8));
      } else {
        return null; // Kanji e modos estruturados ficam de fora
      }
    }
  } catch {
    return null;
  }
  flush();
  return text;
}
