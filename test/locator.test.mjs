import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../site/js/qr/encoder.js';
import { readImage } from '../site/js/qr/locator.js';

// Desenha a matriz numa imagem RGBA, com rotação, perspectiva leve,
// ruído e cores opcionais. Cada pixel é mapeado de volta para o módulo.
function raster(qr, { size = 420, angle = 0, persp = 0, noise = 0, dot = 1, fg = [0, 0, 0], bg = [255, 255, 255], seed = 1 } = {}) {
  const n = qr.size;
  const quiet = 4;
  const total = n + 2 * quiet;
  const data = new Uint8ClampedArray(size * size * 4);
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      // Coordenadas centradas e normalizadas em [-0.5, 0.5].
      let x = px / size - 0.5;
      let y = py / size - 0.5;
      const w = 1 + persp * y;
      x /= w;
      y /= w;
      const u = (cos * x + sin * y) * 1.15 + 0.5;
      const v = (-sin * x + cos * y) * 1.15 + 0.5;
      const mx = u * total - quiet;
      const my = v * total - quiet;
      let dark = false;
      const cx = Math.floor(mx);
      const cy = Math.floor(my);
      if (cx >= 0 && cy >= 0 && cx < n && cy < n && qr.modules[cy][cx]) {
        // Os olhos (padrões de localização) ficam sólidos, como no renderizador.
        const eye = (cx < 7 && cy < 7) || (cx >= n - 7 && cy < 7) || (cx < 7 && cy >= n - 7);
        dark = eye || dot >= 1 || Math.hypot(mx - cx - 0.5, my - cy - 0.5) <= dot / 2;
      }
      const c = dark ? fg : bg;
      const i = (py * size + px) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = c[k] + (noise ? (rand() - 0.5) * noise : 0);
      data[i + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}

const TEXT = 'https://efer.online/projeto/qr-livre/?teste=leitor';

test('lê imagem reta', () => {
  const qr = encode(TEXT, { ecc: 'M' });
  assert.equal(readImage(raster(qr))?.text, TEXT);
});

test('lê imagem girada e com ruído', () => {
  const qr = encode(TEXT, { ecc: 'Q' });
  for (const angle of [0.2, -0.45, 1.2, 3.0]) {
    const out = readImage(raster(qr, { angle, noise: 60, size: 520 }));
    assert.equal(out?.text, TEXT, `ângulo ${angle}`);
  }
});

test('lê com perspectiva leve', () => {
  const qr = encode(TEXT, { ecc: 'M' });
  const out = readImage(raster(qr, { persp: 0.25, angle: 0.1, size: 560 }));
  assert.equal(out?.text, TEXT);
});

test('lê cores invertidas e módulos redondos', () => {
  const qr = encode('Olá, QR Livre', { ecc: 'H' });
  assert.equal(readImage(raster(qr, { fg: [255, 255, 255], bg: [20, 20, 40] }))?.text, 'Olá, QR Livre');
  assert.equal(readImage(raster(qr, { dot: 0.85, fg: [40, 40, 160] }))?.text, 'Olá, QR Livre');
});

test('imagem sem QR devolve null', () => {
  const size = 200;
  const data = new Uint8ClampedArray(size * size * 4).fill(230);
  assert.equal(readImage({ data, width: size, height: size }), null);
});
