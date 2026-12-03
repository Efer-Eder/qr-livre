// Codificador de QR code escrito do zero para o QR Livre.
import { encodeBlock } from './rs.js';
import {
  ECC_LEVELS,
  MASKS,
  blockLayout,
  dataPositions,
  drawFormat,
  formatBits,
  functionPatterns,
  sizeOf,
} from './spec.js';

const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export function utf8(str) {
  return new TextEncoder().encode(str);
}

function pickMode(text) {
  if (text.length > 0 && /^[0-9]+$/.test(text)) return 'numeric';
  if (text.length > 0 && [...text].every((ch) => ALNUM.includes(ch))) return 'alnum';
  return 'byte';
}

function countBits(mode, version) {
  const i = version <= 9 ? 0 : version <= 26 ? 1 : 2;
  return { numeric: [10, 12, 14], alnum: [9, 11, 13], byte: [8, 16, 16] }[mode][i];
}

class BitBuffer {
  constructor() {
    this.bits = [];
  }
  put(value, len) {
    for (let i = len - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  }
}

function segmentBits(text, mode) {
  const bb = new BitBuffer();
  if (mode === 'numeric') {
    for (let i = 0; i < text.length; i += 3) {
      const chunk = text.slice(i, i + 3);
      bb.put(parseInt(chunk, 10), chunk.length * 3 + 1);
    }
    return { bits: bb.bits, count: text.length, indicator: 0b0001 };
  }
  if (mode === 'alnum') {
    for (let i = 0; i < text.length; i += 2) {
      if (i + 1 < text.length) bb.put(ALNUM.indexOf(text[i]) * 45 + ALNUM.indexOf(text[i + 1]), 11);
      else bb.put(ALNUM.indexOf(text[i]), 6);
    }
    return { bits: bb.bits, count: text.length, indicator: 0b0010 };
  }
  const bytes = utf8(text);
  for (const b of bytes) bb.put(b, 8);
  return { bits: bb.bits, count: bytes.length, indicator: 0b0100 };
}

function penalty(m) {
  const size = m.length;
  let score = 0;

  const lineScore = (get) => {
    let s = 0;
    for (let a = 0; a < size; a++) {
      // Regra 1: sequências de 5 ou mais módulos iguais.
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(a, b) === get(a, b - 1)) run++;
        else {
          if (run >= 5) s += 3 + (run - 5);
          run = 1;
        }
      }
      // Regra 3: padrão 1:1:3:1:1 com 4 claros de um dos lados.
      for (let b = 0; b + 7 <= size; b++) {
        if (
          get(a, b) && !get(a, b + 1) && get(a, b + 2) && get(a, b + 3) &&
          get(a, b + 4) && !get(a, b + 5) && get(a, b + 6)
        ) {
          const lightBefore = [1, 2, 3, 4].every((k) => b - k < 0 || !get(a, b - k));
          const lightAfter = [7, 8, 9, 10].every((k) => b + k >= size || !get(a, b + k));
          if (lightBefore || lightAfter) s += 40;
        }
      }
    }
    return s;
  };
  score += lineScore((a, b) => m[a][b]);
  score += lineScore((a, b) => m[b][a]);

  // Regra 2: blocos 2x2 da mesma cor.
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
  }

  // Regra 4: proporção de escuros longe de 50%.
  let dark = 0;
  for (const row of m) for (const v of row) if (v) dark++;
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  score += Math.max(0, k) * 10;
  return score;
}

/**
 * @param {string} text conteúdo (vai em UTF-8 quando precisa)
 * @param {object} [opts]
 * @param {'L'|'M'|'Q'|'H'} [opts.ecc] nível de correção
 * @param {number} [opts.minVersion]
 * @param {number} [opts.mask] força uma máscara (0 a 7)
 * @param {boolean} [opts.boostEcc] sobe o nível de correção quando não muda a versão
 */
export function encode(text, opts = {}) {
  let ecc = opts.ecc || 'M';
  if (!ECC_LEVELS.includes(ecc)) throw new Error('Nível de correção inválido: ' + ecc);
  const mode = pickMode(text);
  const seg = segmentBits(text, mode);

  let version = 0;
  let capacityBits = 0;
  for (let v = Math.max(1, opts.minVersion || 1); v <= 40; v++) {
    capacityBits = blockLayout(v, ecc).dataCodewords * 8;
    const needed = 4 + countBits(mode, v) + seg.bits.length;
    if (seg.count < 2 ** countBits(mode, v) && needed <= capacityBits) {
      version = v;
      break;
    }
  }
  if (!version) {
    const err = new Error('Conteúdo grande demais para um QR code com esse nível de correção.');
    err.code = 'TOO_LONG';
    throw err;
  }
  if (opts.boostEcc) {
    for (const higher of ECC_LEVELS.slice(ECC_LEVELS.indexOf(ecc) + 1)) {
      const cap = blockLayout(version, higher).dataCodewords * 8;
      if (4 + countBits(mode, version) + seg.bits.length <= cap) ecc = higher;
    }
  }

  const layout = blockLayout(version, ecc);
  const bb = new BitBuffer();
  bb.put(seg.indicator, 4);
  bb.put(seg.count, countBits(mode, version));
  bb.bits.push(...seg.bits);
  const cap = layout.dataCodewords * 8;
  bb.put(0, Math.min(4, cap - bb.bits.length));
  bb.put(0, (8 - (bb.bits.length % 8)) % 8);
  for (let pad = 0xec; bb.bits.length < cap; pad ^= 0xec ^ 0x11) bb.put(pad, 8);

  const data = new Uint8Array(layout.dataCodewords);
  for (let i = 0; i < bb.bits.length; i++) data[i >>> 3] |= bb.bits[i] << (7 - (i & 7));

  // Divide em blocos, calcula a correção e intercala.
  const blocks = [];
  let k = 0;
  for (const len of layout.dataLens) {
    const d = data.subarray(k, k + len);
    k += len;
    blocks.push({ d, e: encodeBlock(d, layout.eccLen) });
  }
  const codewords = [];
  const maxLen = Math.max(...layout.dataLens);
  for (let i = 0; i < maxLen; i++) for (const b of blocks) if (i < b.d.length) codewords.push(b.d[i]);
  for (let i = 0; i < layout.eccLen; i++) for (const b of blocks) codewords.push(b.e[i]);

  const { modules, isFunction } = functionPatterns(version);
  let i = 0;
  for (const [x, y] of dataPositions(isFunction)) {
    if (i < codewords.length * 8) modules[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
    i++;
  }

  const apply = (m, mask) => {
    const out = m.map((row) => row.slice());
    const fn = MASKS[mask];
    for (let y = 0; y < out.length; y++) {
      for (let x = 0; x < out.length; x++) if (!isFunction[y][x] && fn(x, y)) out[y][x] = !out[y][x];
    }
    drawFormat(out, isFunction.map((r) => r.slice()), formatBits(ecc, mask));
    return out;
  };

  let best = null;
  let bestMask = 0;
  const candidates = Number.isInteger(opts.mask) ? [opts.mask] : [0, 1, 2, 3, 4, 5, 6, 7];
  let bestScore = Infinity;
  for (const mask of candidates) {
    const m = apply(modules, mask);
    const s = candidates.length === 1 ? 0 : penalty(m);
    if (s < bestScore) {
      bestScore = s;
      best = m;
      bestMask = mask;
    }
  }

  return { size: sizeOf(version), version, ecc, mask: bestMask, mode, modules: best, isFunction };
}
