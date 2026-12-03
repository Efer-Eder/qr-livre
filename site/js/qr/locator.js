// Acha um QR code numa imagem (foto, print ou quadro da câmera) e lê.
// Etapas: tons de cinza, binarização, padrões de localização 1:1:3:1:1,
// alinhamento (perspectiva) e amostragem da grade.
import { decodeMatrix } from './decoder.js';

function toGray({ data, width, height }) {
  const g = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    const a = data[j + 3] / 255;
    // Pixel transparente conta como branco.
    const lum = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
    g[i] = Math.round(lum * a + 255 * (1 - a));
  }
  return g;
}

function otsu(gray) {
  const hist = new Array(256).fill(0);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function binarizeGlobal(gray) {
  const t = otsu(gray);
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] <= t ? 1 : 0;
  return out;
}

// Limiar local pela média de uma janela (imagem integral), bom para sombra e luz irregular.
function binarizeLocal(gray, width, height) {
  const W = width + 1;
  const integral = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(Math.min(width, height) / 16));
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      const s = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0];
      out[y * width + x] = gray[y * width + x] * area < s * 0.9 ? 1 : 0;
    }
  }
  return out;
}

function ratioOk(c) {
  const total = c[0] + c[1] + c[2] + c[3] + c[4];
  if (total < 7) return false;
  const m = total / 7;
  const tol = m * 0.7;
  return (
    Math.abs(m - c[0]) < tol &&
    Math.abs(m - c[1]) < tol &&
    Math.abs(3 * m - c[2]) < 3 * tol &&
    Math.abs(m - c[3]) < tol &&
    Math.abs(m - c[4]) < tol
  );
}

// Conta as cinco faixas ao longo de uma direção, a partir do centro.
function crossCheck(bin, width, height, cx, cy, dx, dy, maxCount) {
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : bin[y * width + x]);
  const c = [0, 0, 0, 0, 0];
  let x = cx;
  let y = cy;
  while (at(x, y) === 1) {
    c[2]++;
    x -= dx;
    y -= dy;
  }
  if (at(x, y) === -1) return null;
  while (at(x, y) === 0 && c[1] <= maxCount) {
    c[1]++;
    x -= dx;
    y -= dy;
  }
  if (at(x, y) === -1 || c[1] > maxCount) return null;
  while (at(x, y) === 1 && c[0] <= maxCount) {
    c[0]++;
    x -= dx;
    y -= dy;
  }
  if (c[0] > maxCount) return null;
  x = cx + dx;
  y = cy + dy;
  while (at(x, y) === 1) {
    c[2]++;
    x += dx;
    y += dy;
  }
  if (at(x, y) === -1) return null;
  const endStart = [x, y];
  while (at(x, y) === 0 && c[3] <= maxCount) {
    c[3]++;
    x += dx;
    y += dy;
  }
  if (at(x, y) === -1 || c[3] > maxCount) return null;
  while (at(x, y) === 1 && c[4] <= maxCount) {
    c[4]++;
    x += dx;
    y += dy;
  }
  if (c[4] > maxCount || !ratioOk(c)) return null;
  // Centro da faixa do meio ao longo da direção.
  const back = c[2] / 2;
  return { center: [endStart[0] - dx * back, endStart[1] - dy * back], total: c.reduce((a, b) => a + b, 0) };
}

function findFinders(bin, width, height) {
  const found = [];
  const step = Math.max(1, Math.floor(height / 400));
  for (let y = 0; y < height; y += step) {
    const c = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x <= width; x++) {
      const v = x < width ? bin[y * width + x] : 0;
      if (v === 1) {
        if (state % 2 === 1) state++;
        c[state]++;
      } else if (state % 2 === 0) {
        if (state === 4) {
          if (ratioOk(c)) {
            const total = c.reduce((a, b) => a + b, 0);
            const cx = Math.round(x - c[4] - c[3] - c[2] / 2);
            const vert = crossCheck(bin, width, height, cx, y, 0, 1, total);
            if (vert) {
              const cy = Math.round(vert.center[1]);
              const hor = crossCheck(bin, width, height, cx, cy, 1, 0, total);
              if (hor) {
                const size = (hor.total + vert.total) / 2;
                add(found, hor.center[0], cy, size / 7);
              }
            }
          }
          c[0] = c[2];
          c[1] = c[3];
          c[2] = c[4];
          c[3] = 1;
          c[4] = 0;
          state = 3;
        } else {
          state++;
          c[state]++;
        }
      } else {
        c[state]++;
      }
    }
  }
  return found;
}

function add(list, x, y, module) {
  for (const f of list) {
    if (Math.hypot(f.x - x, f.y - y) < f.module * 3 && Math.abs(f.module - module) < f.module) {
      const n = f.count + 1;
      f.x = (f.x * f.count + x) / n;
      f.y = (f.y * f.count + y) / n;
      f.module = (f.module * f.count + module) / n;
      f.count = n;
      return;
    }
  }
  list.push({ x, y, module, count: 1 });
}

function* triples(finders) {
  const list = finders.slice().sort((a, b) => b.count - a.count).slice(0, 12);
  const options = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      for (let k = j + 1; k < list.length; k++) {
        const t = [list[i], list[j], list[k]];
        const mods = t.map((f) => f.module);
        const spread = (Math.max(...mods) - Math.min(...mods)) / Math.max(...mods);
        if (spread > 0.5) continue;
        const d = [
          [Math.hypot(t[1].x - t[2].x, t[1].y - t[2].y), 0],
          [Math.hypot(t[0].x - t[2].x, t[0].y - t[2].y), 1],
          [Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y), 2],
        ].sort((a, b) => b[0] - a[0]);
        const [hyp, a, b] = d;
        const legs = Math.abs(a[0] - b[0]) / Math.max(a[0], b[0]);
        const pyth = Math.abs(hyp[0] - Math.hypot(a[0], b[0])) / hyp[0];
        if (legs > 0.35 || pyth > 0.2) continue;
        const corner = t[hyp[1]];
        const others = t.filter((_, idx) => idx !== hyp[1]);
        options.push({ score: legs + pyth + spread, corner, others });
      }
    }
  }
  options.sort((a, b) => a.score - b.score);
  for (const o of options.slice(0, 6)) yield o;
}

// Homografia que leva 4 pontos (coordenadas de módulo) a 4 pontos da imagem.
// Resolve o sistema linear 8x8 por eliminação de Gauss.
function quadMapper(src, dst) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const u = src[2 * i];
    const v = src[2 * i + 1];
    const x = dst[2 * i];
    const y = dst[2 * i + 1];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    const p = A[col][col];
    if (Math.abs(p) < 1e-12) return null;
    for (let c = col; c < 9; c++) A[col][c] /= p;
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col];
      if (f) for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c];
    }
  }
  const h = A.map((row) => row[8]);
  return (u, v) => {
    const w = h[6] * u + h[7] * v + 1;
    return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w];
  };
}

function sampleGrid(bin, width, height, dim, map) {
  const m = [];
  for (let y = 0; y < dim; y++) {
    const row = new Array(dim);
    for (let x = 0; x < dim; x++) {
      const [px, py] = map(x + 0.5, y + 0.5);
      const ix = Math.round(px - 0.5);
      const iy = Math.round(py - 0.5);
      row[x] = ix >= 0 && iy >= 0 && ix < width && iy < height ? bin[iy * width + ix] === 1 : false;
    }
    m.push(row);
  }
  return m;
}

function findAlignment(bin, width, height, ex, ey, module) {
  const at = (x, y) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    return ix >= 0 && iy >= 0 && ix < width && iy < height ? bin[iy * width + ix] : 0;
  };
  const radius = Math.ceil(module * 4);
  let best = null;
  let bestScore = 0;
  const step = Math.max(1, Math.floor(module / 3));
  for (let y = ey - radius; y <= ey + radius; y += step) {
    for (let x = ex - radius; x <= ex + radius; x += step) {
      if (!at(x, y)) continue;
      let s = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          const want = ring === 1 ? 0 : 1;
          if (at(x + dx * module, y + dy * module) === want) s++;
        }
      }
      const dist = Math.hypot(x - ex, y - ey) / module;
      const score = s - dist * 0.2;
      if (s >= 22 && score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
  }
  return best;
}

function tryDecode(bin, width, height) {
  const finders = findFinders(bin, width, height);
  if (finders.length < 3) return null;
  for (const { corner, others } of triples(finders)) {
    let [b, c] = others;
    const cross = (b.x - corner.x) * (c.y - corner.y) - (b.y - corner.y) * (c.x - corner.x);
    if (cross < 0) [b, c] = [c, b];
    const tr = b;
    const bl = c;
    const module = (corner.module + tr.module + bl.module) / 3;
    const est = (Math.hypot(tr.x - corner.x, tr.y - corner.y) + Math.hypot(bl.x - corner.x, bl.y - corner.y)) / 2 / module + 7;
    let dim = Math.round(est);
    switch (dim & 3) {
      case 0: dim++; break;
      case 2: dim--; break;
      case 3: dim -= 2; break;
    }
    for (const d of [dim, dim + 4, dim - 4]) {
      if (d < 21 || d > 177) continue;
      // Quarto canto previsto pelo paralelogramo.
      const brx = tr.x + bl.x - corner.x;
      const bry = tr.y + bl.y - corner.y;
      const src = [3.5, 3.5, d - 3.5, 3.5, d - 3.5, d - 3.5, 3.5, d - 3.5];
      const dst = [corner.x, corner.y, tr.x, tr.y, brx, bry, bl.x, bl.y];
      const candidates = [];
      if (d > 21) {
        // Ajusta a perspectiva pelo padrão de alinhamento de baixo à direita.
        const k = (d - 10) / (d - 7);
        const ex = corner.x + (tr.x - corner.x) * k + (bl.x - corner.x) * k;
        const ey = corner.y + (tr.y - corner.y) * k + (bl.y - corner.y) * k;
        const ap = findAlignment(bin, width, height, ex, ey, module);
        if (ap) {
          candidates.push(quadMapper([3.5, 3.5, d - 3.5, 3.5, d - 6.5, d - 6.5, 3.5, d - 3.5], [corner.x, corner.y, tr.x, tr.y, ap[0], ap[1], bl.x, bl.y]));
        }
      }
      candidates.push(quadMapper(src, dst));
      for (const map of candidates.filter(Boolean)) {
        const grid = sampleGrid(bin, width, height, d, map);
        const out = decodeMatrix(grid);
        if (out) return out;
        // Imagem espelhada (algumas câmeras frontais).
        const mirrored = grid.map((row, y) => row.map((_, x) => grid[x][y]));
        const out2 = decodeMatrix(mirrored);
        if (out2) return { ...out2, mirrored: true };
      }
    }
  }
  return null;
}

/**
 * @param {{ data: Uint8ClampedArray, width: number, height: number }} image RGBA
 */
export function readImage(image) {
  const { width, height } = image;
  const gray = toGray(image);
  for (const bin of [binarizeGlobal(gray), binarizeLocal(gray, width, height)]) {
    let out = tryDecode(bin, width, height);
    if (out) return out;
    const inv = bin.map((v) => 1 - v);
    out = tryDecode(inv, width, height);
    if (out) return { ...out, inverted: true };
  }
  return null;
}
