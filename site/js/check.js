// Conferência de leitura: desenha o QR com o estilo escolhido e tenta ler
// de dois jeitos. (1) Amostragem nos centros dos módulos + Reed-Solomon,
// para medir a folga da correção de erros. (2) O leitor completo, que acha
// o QR na imagem sozinho, como faria a câmera de um celular.
import { decodeMatrix } from './qr/decoder.js';
import { readImage } from './qr/locator.js';
import { svgToCanvas } from './files.js';
import { M } from './render.js';

function otsuValues(values) {
  const hist = new Array(256).fill(0);
  for (const v of values) hist[v]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = values.length - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * @param {ReturnType<import('./render.js').renderSvg>} r
 * @param {string} expected texto que deveria sair
 */
export async function verify(r, expected) {
  const pxPerModule = 6;
  const scale = pxPerModule / M;
  const width = Math.round(r.width * scale);
  // Fundo transparente é conferido sobre branco (como na maioria das impressões).
  const canvas = await svgToCanvas(r.svg, r.width, r.height, width, '#ffffff');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const n = r.qr.modules;
  const lum = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const cx = (r.qr.x + (x + 0.5) * M) * scale;
      const cy = (r.qr.y + (y + 0.5) * M) * scale;
      let acc = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ix = Math.round(cx + dx * 0.8 - 0.5);
          const iy = Math.round(cy + dy * 0.8 - 0.5);
          const i = (iy * img.width + ix) * 4;
          acc += 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
          cnt++;
        }
      }
      lum.push(Math.round(acc / cnt));
    }
  }
  const t = otsuValues(lum);
  const grid = [];
  for (let y = 0; y < n; y++) grid.push(lum.slice(y * n, y * n + n).map((v) => v <= t));
  let sampled = decodeMatrix(grid);
  let inverted = false;
  if (!sampled) {
    sampled = decodeMatrix(grid.map((row) => row.map((v) => !v)));
    inverted = !!sampled;
  }

  const sampledOk = !!sampled && sampled.text === expected;
  let margin = 0;
  if (sampledOk) margin = sampled.perBlockCapacity ? 1 - sampled.worstBlockErrors / sampled.perBlockCapacity : 0;

  // Leitura "de verdade": o leitor completo, numa imagem menor.
  let full = null;
  try {
    const small = await svgToCanvas(r.svg, r.width, r.height, Math.min(720, Math.max(320, n * 5 + 80)), '#ffffff');
    const sctx = small.getContext('2d', { willReadFrequently: true });
    full = readImage(sctx.getImageData(0, 0, small.width, small.height));
  } catch {
    full = null;
  }
  const fullOk = !!full && full.text === expected;

  return {
    ok: sampledOk || fullOk,
    sampledOk,
    fullOk,
    inverted: inverted || !!full?.inverted,
    margin,
    errors: sampled?.errors ?? null,
    worstBlockErrors: sampled?.worstBlockErrors ?? null,
    perBlockCapacity: sampled?.perBlockCapacity ?? null,
  };
}
