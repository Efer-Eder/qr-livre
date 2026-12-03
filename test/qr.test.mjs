import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../site/js/qr/encoder.js';
import { decodeMatrix } from '../site/js/qr/decoder.js';
import { decodeBlock, encodeBlock } from '../site/js/qr/rs.js';
import { ECC_LEVELS, blockLayout, formatBits, versionBits } from '../site/js/qr/spec.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

test('bits de formato e versão batem com os valores conhecidos da norma', () => {
  // Valores publicados na tabela de formato (nível M, máscara 0) e versão 7.
  assert.equal(formatBits('M', 0), 0b101010000010010);
  assert.equal(formatBits('L', 0), 0b111011111000100);
  assert.equal(versionBits(7), 0x07c94);
});

test('capacidade de dados das versões de referência', () => {
  assert.equal(blockLayout(1, 'L').dataCodewords, 19);
  assert.equal(blockLayout(1, 'H').dataCodewords, 9);
  assert.equal(blockLayout(10, 'M').dataCodewords, 216);
  assert.equal(blockLayout(40, 'L').dataCodewords, 2956);
  assert.equal(blockLayout(40, 'H').dataCodewords, 1276);
});

test('Reed-Solomon corrige até metade dos bytes de correção', () => {
  const r = rng(7);
  for (let trial = 0; trial < 300; trial++) {
    const n = 5 + Math.floor(r() * 40);
    const nsym = 2 * (1 + Math.floor(r() * 14));
    const data = Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
    const block = [...data, ...encodeBlock(data, nsym)];
    const errs = Math.floor(r() * (nsym / 2 + 1));
    const used = new Set();
    while (used.size < errs) used.add(Math.floor(r() * block.length));
    for (const p of used) block[p] ^= 1 + Math.floor(r() * 255);
    const out = decodeBlock(block, nsym);
    assert.ok(out, `falhou com ${errs} erros em ${nsym} símbolos`);
    assert.deepEqual([...out.data], [...data]);
    assert.equal(out.errors, errs);
  }
});

test('ida e volta: codifica e lê de novo, em todos os níveis e modos', () => {
  const samples = [
    '0',
    '0123456789012345',
    'HTTPS://EFER.ONLINE/',
    'https://efer.online/projeto/qr-livre/',
    'Olá, ação, coração, pão de queijo e café',
    'Emoji também: \u{1F680}\u{1F1E7}\u{1F1F7}',
    'x'.repeat(500),
    'A1'.repeat(900),
  ];
  for (const ecc of ECC_LEVELS) {
    for (const s of samples) {
      let qr;
      try {
        qr = encode(s, { ecc });
      } catch (e) {
        assert.equal(e.code, 'TOO_LONG');
        continue;
      }
      const out = decodeMatrix(qr.modules);
      assert.ok(out, `não leu ${ecc} v${qr.version}`);
      assert.equal(out.text, s);
      assert.equal(out.ecc, ecc);
    }
  }
});

test('todas as 40 versões e 8 máscaras decodificam', () => {
  for (let v = 1; v <= 40; v++) {
    const ecc = ECC_LEVELS[v % 4];
    const cap = blockLayout(v, ecc).dataCodewords;
    const text = 'q'.repeat(Math.max(1, cap - 4));
    const qr = encode(text, { ecc, minVersion: v, mask: v % 8 });
    assert.equal(qr.version, v);
    const out = decodeMatrix(qr.modules);
    assert.ok(out, `versão ${v}`);
    assert.equal(out.text, text);
    assert.equal(out.mask, v % 8);
  }
});

test('lê mesmo com módulos apagados no centro (área do logo)', () => {
  const qr = encode('https://efer.online/projeto/qr-livre/?origem=teste', { ecc: 'H' });
  const m = qr.modules.map((row) => row.slice());
  const c = Math.floor(qr.size / 2);
  const r = Math.floor(qr.size * 0.12);
  for (let y = c - r; y <= c + r; y++) for (let x = c - r; x <= c + r; x++) m[y][x] = false;
  const out = decodeMatrix(m);
  assert.ok(out);
  assert.ok(out.errors > 0);
  assert.equal(out.text, 'https://efer.online/projeto/qr-livre/?origem=teste');
});

test('conteúdo grande demais vira erro claro', () => {
  assert.throws(() => encode('z'.repeat(3000), { ecc: 'H' }), (e) => e.code === 'TOO_LONG');
});
