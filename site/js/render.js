// Transforma a matriz do QR num SVG com estilo: formato dos pontos, olhos,
// cores e gradiente, logo no centro e moldura com chamada.

export const M = 10; // unidades SVG por módulo

export const DOT_STYLES = [
  ['square', 'Quadrado'],
  ['rounded', 'Arredondado'],
  ['extra', 'Bem redondo'],
  ['dots', 'Bolinhas'],
  ['classy', 'Elegante'],
  ['diamond', 'Losango'],
  ['small', 'Quadradinhos'],
  ['vbars', 'Barras verticais'],
  ['hbars', 'Barras horizontais'],
  ['heart', 'Corações'],
];

export const EYE_FRAME_STYLES = [
  ['square', 'Quadrado'],
  ['rounded', 'Arredondado'],
  ['extra', 'Bem redondo'],
  ['circle', 'Círculo'],
  ['leaf', 'Folha'],
  ['drop', 'Gota'],
  ['dots', 'Pontilhado'],
];

export const EYE_BALL_STYLES = [
  ['square', 'Quadrado'],
  ['rounded', 'Arredondado'],
  ['circle', 'Círculo'],
  ['leaf', 'Folha'],
  ['drop', 'Gota'],
  ['diamond', 'Losango'],
  ['dots', 'Nove pontos'],
];

export const FRAME_STYLES = [
  ['none', 'Sem moldura'],
  ['label', 'Faixa embaixo'],
  ['top', 'Faixa em cima'],
  ['pill', 'Etiqueta'],
  ['bubble', 'Balão'],
  ['corners', 'Cantos'],
];

export const DEFAULT_STYLE = {
  dots: 'square',
  eyeFrame: 'square',
  eyeBall: 'square',
  fg: '#111215',
  fg2: '#7377f0',
  gradient: 'none',
  angle: 45,
  eyeFrameColor: '',
  eyeBallColor: '',
  bg: '#ffffff',
  transparent: false,
  margin: 4,
  logo: { src: '', size: 0.22, padding: 1, shape: 'rounded', bg: '#ffffff', excavate: true },
  frame: { style: 'none', text: 'ESCANEIE AQUI', color: '#111215', textColor: '#ffffff' },
};

const n2 = (v) => Math.round(v * 100) / 100;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Retângulo com raio individual por canto: [sup.esq, sup.dir, inf.dir, inf.esq].
function rrect(x, y, w, h, r) {
  const [a, b, c, d] = r.map((v) => Math.min(v, w / 2, h / 2));
  let p = `M${n2(x + a)} ${n2(y)}H${n2(x + w - b)}`;
  if (b) p += `A${n2(b)} ${n2(b)} 0 0 1 ${n2(x + w)} ${n2(y + b)}`;
  p += `V${n2(y + h - c)}`;
  if (c) p += `A${n2(c)} ${n2(c)} 0 0 1 ${n2(x + w - c)} ${n2(y + h)}`;
  p += `H${n2(x + d)}`;
  if (d) p += `A${n2(d)} ${n2(d)} 0 0 1 ${n2(x)} ${n2(y + h - d)}`;
  p += `V${n2(y + a)}`;
  if (a) p += `A${n2(a)} ${n2(a)} 0 0 1 ${n2(x + a)} ${n2(y)}`;
  return p + 'Z';
}

function circle(cx, cy, r) {
  return `M${n2(cx - r)} ${n2(cy)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0Z`;
}

function diamond(cx, cy, r) {
  return `M${n2(cx)} ${n2(cy - r)}L${n2(cx + r)} ${n2(cy)}L${n2(cx)} ${n2(cy + r)}L${n2(cx - r)} ${n2(cy)}Z`;
}

function heart(cx, cy, s) {
  const k = s / 10;
  const p = (x, y) => `${n2(cx + x * k)} ${n2(cy + y * k)}`;
  return `M${p(0, 4)}C${p(-6, 0)} ${p(-5, -5.5)} ${p(0, -2.5)}C${p(5, -5.5)} ${p(6, 0)} ${p(0, 4)}Z`;
}

function isEye(x, y, n) {
  return (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
}

// Raios por canto conforme a orientação do olho (o canto voltado ao centro fica reto).
function eyeCorners(style, R, which) {
  if (style === 'leaf') return which === 'tl' ? [R, 0, R, 0] : which === 'tr' ? [0, R, 0, R] : [0, R, 0, R];
  if (style === 'drop') return which === 'tl' ? [R, R, 0, R] : which === 'tr' ? [R, R, R, 0] : [R, 0, R, R];
  return [R, R, R, R];
}

function eyeFramePath(style, x, y, which) {
  const s = 7 * M;
  if (style === 'circle') return circle(x + s / 2, y + s / 2, s / 2) + circle(x + s / 2, y + s / 2, s / 2 - M);
  if (style === 'dots') {
    let p = '';
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 7; j++) {
        if (i === 0 || j === 0 || i === 6 || j === 6) p += circle(x + (i + 0.5) * M, y + (j + 0.5) * M, M * 0.46);
      }
    }
    return p;
  }
  const R = { square: 0, rounded: 2 * M, extra: 3 * M, leaf: 3 * M, drop: 3 * M }[style] ?? 0;
  const outer = eyeCorners(style, R, which);
  const inner = outer.map((r) => Math.max(0, r - M));
  return rrect(x, y, s, s, outer) + rrect(x + M, y + M, s - 2 * M, s - 2 * M, inner);
}

function eyeBallPath(style, x, y, which) {
  const s = 3 * M;
  const cx = x + s / 2;
  const cy = y + s / 2;
  switch (style) {
    case 'circle':
      return circle(cx, cy, s / 2);
    case 'diamond':
      return diamond(cx, cy, s * 0.62);
    case 'dots': {
      let p = '';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) p += circle(x + (i + 0.5) * M, y + (j + 0.5) * M, M * 0.46);
      return p;
    }
    case 'rounded':
      return rrect(x, y, s, s, [M, M, M, M]);
    case 'leaf':
    case 'drop':
      return rrect(x, y, s, s, eyeCorners(style, s / 2, which));
    default:
      return rrect(x, y, s, s, [0, 0, 0, 0]);
  }
}

function dotsPath(style, dark, n, ox, oy) {
  const on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && dark[y][x];
  let p = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!dark[y][x]) continue;
      const px = ox + x * M;
      const py = oy + y * M;
      const cx = px + M / 2;
      const cy = py + M / 2;
      const t = on(x, y - 1);
      const r = on(x + 1, y);
      const b = on(x, y + 1);
      const l = on(x - 1, y);
      switch (style) {
        case 'dots':
          p += circle(cx, cy, M * 0.45);
          break;
        case 'diamond':
          p += diamond(cx, cy, M * 0.6);
          break;
        case 'small':
          p += rrect(px + M * 0.15, py + M * 0.15, M * 0.7, M * 0.7, [0, 0, 0, 0]);
          break;
        case 'heart':
          p += heart(cx, cy + M * 0.05, M * 1.05);
          break;
        case 'rounded':
        case 'extra': {
          const R = style === 'extra' ? M / 2 : M * 0.32;
          p += rrect(px, py, M, M, [!t && !l ? R : 0, !t && !r ? R : 0, !b && !r ? R : 0, !b && !l ? R : 0]);
          break;
        }
        case 'classy': {
          const R = M / 2;
          p += rrect(px, py, M, M, [!t && !l ? R : 0, 0, !b && !r ? R : 0, 0]);
          break;
        }
        case 'vbars': {
          const w = M * 0.8;
          const R = w / 2;
          p += rrect(px + (M - w) / 2, py, w, M, [t ? 0 : R, t ? 0 : R, b ? 0 : R, b ? 0 : R]);
          break;
        }
        case 'hbars': {
          const h = M * 0.8;
          const R = h / 2;
          p += rrect(px, py + (M - h) / 2, M, h, [l ? 0 : R, r ? 0 : R, r ? 0 : R, l ? 0 : R]);
          break;
        }
        default: {
          // Quadrado: junta módulos vizinhos da mesma linha num retângulo só.
          let run = 1;
          while (on(x + run, y)) run++;
          p += `M${n2(px)} ${n2(py)}h${run * M}v${M}h${-run * M}Z`;
          x += run - 1;
        }
      }
    }
  }
  return p;
}

function textWidthEstimate(text, size) {
  let w = 0;
  for (const ch of text) w += /[MW@#%&]/.test(ch) ? 0.9 : /[A-Z0-9]/.test(ch) ? 0.68 : /[il.,:;!|' ]/.test(ch) ? 0.3 : 0.56;
  return w * size;
}

function fitText(text, maxW, base) {
  const w = textWidthEstimate(text, base);
  return w <= maxW ? base : Math.max(base * 0.45, (base * maxW) / w);
}

/**
 * @param {{ size: number, modules: boolean[][] }} qr
 * @param {object} style ver DEFAULT_STYLE
 * @param {{ idPrefix?: string }} [opt]
 */
export function renderSvg(qr, style = DEFAULT_STYLE, opt = {}) {
  const s = { ...DEFAULT_STYLE, ...style, logo: { ...DEFAULT_STYLE.logo, ...style.logo }, frame: { ...DEFAULT_STYLE.frame, ...style.frame } };
  const id = opt.idPrefix || 'q';
  const n = qr.size;
  const margin = Math.max(0, Math.min(10, Number(s.margin) || 0));
  const block = (n + 2 * margin) * M;
  const fr = s.frame;
  const frameText = String(fr.text || '').trim();
  const frameStyle = fr.style || 'none';

  // Geometria do quadro inteiro (QR + moldura).
  let W = block;
  let H = block;
  let bx = 0;
  let by = 0;
  const t = M * 1.2;
  const bar = M * 5.4;
  const parts = [];
  const defs = [];

  if (frameStyle === 'label' || frameStyle === 'top') {
    W = block + 2 * t;
    H = block + 2 * t + bar;
    bx = t;
    by = frameStyle === 'top' ? t + bar : t;
  } else if (frameStyle === 'pill') {
    H = block + (frameText ? M * 6.6 : 0);
  } else if (frameStyle === 'bubble') {
    W = block + 2 * t;
    H = block + 2 * t + M * 7.2;
    bx = t;
    by = t;
  } else if (frameStyle === 'corners') {
    W = block + 4 * M;
    H = block + 4 * M + (frameText ? M * 5 : 0);
    bx = 2 * M;
    by = 2 * M;
  }

  const qx = bx + margin * M;
  const qy = by + margin * M;
  const qsize = n * M;

  // Fundo.
  const bgFill = s.transparent ? 'none' : s.bg;
  if (frameStyle === 'label' || frameStyle === 'top') {
    parts.push(`<rect width="${W}" height="${H}" rx="${2 * M}" fill="${esc(fr.color)}"/>`);
    if (!s.transparent) parts.push(`<rect x="${bx}" y="${by}" width="${block}" height="${block}" rx="${M}" fill="${esc(s.bg)}"/>`);
  } else if (frameStyle === 'bubble') {
    parts.push(`<rect width="${W}" height="${block + 2 * t}" rx="${2 * M}" fill="${esc(fr.color)}"/>`);
    if (!s.transparent) parts.push(`<rect x="${bx}" y="${by}" width="${block}" height="${block}" rx="${M}" fill="${esc(s.bg)}"/>`);
  } else if (!s.transparent) {
    parts.push(`<rect width="${W}" height="${H}" fill="${esc(s.bg)}"/>`);
  }

  // Cores e gradiente dos pontos.
  let fill = esc(s.fg);
  if (s.gradient === 'linear' || s.gradient === 'radial') {
    const gid = `${id}g`;
    if (s.gradient === 'linear') {
      const a = ((Number(s.angle) || 0) * Math.PI) / 180;
      const cx = qx + qsize / 2;
      const cy = qy + qsize / 2;
      const dx = (Math.cos(a) * qsize) / 2;
      const dy = (Math.sin(a) * qsize) / 2;
      defs.push(
        `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${n2(cx - dx)}" y1="${n2(cy - dy)}" x2="${n2(cx + dx)}" y2="${n2(cy + dy)}"><stop offset="0" stop-color="${esc(s.fg)}"/><stop offset="1" stop-color="${esc(s.fg2)}"/></linearGradient>`,
      );
    } else {
      defs.push(
        `<radialGradient id="${gid}" gradientUnits="userSpaceOnUse" cx="${n2(qx + qsize / 2)}" cy="${n2(qy + qsize / 2)}" r="${n2(qsize * 0.72)}"><stop offset="0" stop-color="${esc(s.fg)}"/><stop offset="1" stop-color="${esc(s.fg2)}"/></radialGradient>`,
      );
    }
    fill = `url(#${gid})`;
  }

  // Área do logo e módulos removidos atrás dele.
  const logo = s.logo;
  const hasLogo = !!logo.src;
  const dark = qr.modules.map((row) => row.slice());
  let excavated = 0;
  let dataDark = 0;
  let lbox = null;
  if (hasLogo) {
    const size = Math.max(0.08, Math.min(0.4, Number(logo.size) || 0.2)) * qsize;
    const pad = Math.max(0, Number(logo.padding) || 0) * M;
    lbox = { x: qx + (qsize - size) / 2, y: qy + (qsize - size) / 2, size, pad };
    if (logo.excavate !== false) {
      const x0 = lbox.x - pad;
      const y0 = lbox.y - pad;
      const x1 = lbox.x + size + pad;
      const y1 = lbox.y + size + pad;
      const round = logo.shape === 'circle';
      const rc = (size + 2 * pad) / 2;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (isEye(x, y, n)) continue;
          const mx0 = qx + x * M;
          const my0 = qy + y * M;
          let hit = mx0 + M > x0 && mx0 < x1 && my0 + M > y0 && my0 < y1;
          if (hit && round) {
            const ccx = qx + qsize / 2;
            const ccy = qy + qsize / 2;
            const nx = Math.max(mx0, Math.min(ccx, mx0 + M));
            const ny = Math.max(my0, Math.min(ccy, my0 + M));
            hit = Math.hypot(nx - ccx, ny - ccy) < rc;
          }
          if (hit) {
            if (dark[y][x]) excavated++;
            dark[y][x] = false;
          }
        }
      }
    }
  }

  // Remove os olhos da camada de pontos (são desenhados à parte).
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (isEye(x, y, n)) dark[y][x] = false;
      else if (qr.modules[y][x]) dataDark++;
    }
  }

  parts.push(`<path fill="${fill}" d="${dotsPath(s.dots, dark, n, qx, qy)}"/>`);

  const eyes = [
    [qx, qy, 'tl'],
    [qx + (n - 7) * M, qy, 'tr'],
    [qx, qy + (n - 7) * M, 'bl'],
  ];
  const frameFill = s.eyeFrameColor ? esc(s.eyeFrameColor) : fill;
  const ballFill = s.eyeBallColor ? esc(s.eyeBallColor) : fill;
  let ef = '';
  let eb = '';
  for (const [x, y, w] of eyes) {
    ef += eyeFramePath(s.eyeFrame, x, y, w);
    eb += eyeBallPath(s.eyeBall, x + 2 * M, y + 2 * M, w);
  }
  parts.push(`<path fill="${frameFill}" fill-rule="evenodd" d="${ef}"/>`);
  parts.push(`<path fill="${ballFill}" d="${eb}"/>`);

  // Logo.
  if (hasLogo && lbox) {
    const { x, y, size, pad } = lbox;
    const outer = size + 2 * pad;
    const ox = x - pad;
    const oy = y - pad;
    const shapePath =
      logo.shape === 'circle'
        ? circle(ox + outer / 2, oy + outer / 2, outer / 2)
        : rrect(ox, oy, outer, outer, Array(4).fill(logo.shape === 'rounded' ? outer * 0.18 : 0));
    if (logo.bg && logo.bg !== 'none') parts.push(`<path fill="${esc(logo.bg)}" d="${shapePath}"/>`);
    const cid = `${id}c`;
    const inner =
      logo.shape === 'circle'
        ? circle(x + size / 2, y + size / 2, size / 2)
        : rrect(x, y, size, size, Array(4).fill(logo.shape === 'rounded' ? size * 0.14 : 0));
    defs.push(`<clipPath id="${cid}"><path d="${inner}"/></clipPath>`);
    parts.push(
      `<image href="${esc(logo.src)}" x="${n2(x)}" y="${n2(y)}" width="${n2(size)}" height="${n2(size)}" preserveAspectRatio="xMidYMid ${logo.shape === 'circle' ? 'slice' : 'meet'}" clip-path="url(#${cid})"/>`,
    );
  }

  // Moldura com texto.
  const font = `font-family="Arial, Helvetica, sans-serif" font-weight="700" text-anchor="middle" dominant-baseline="central"`;
  if (frameText && frameStyle !== 'none') {
    if (frameStyle === 'label' || frameStyle === 'top') {
      const fs = fitText(frameText, W - 4 * M, M * 2.6);
      const ty = frameStyle === 'top' ? t + bar / 2 : H - t / 2 - bar / 2;
      parts.push(`<text x="${n2(W / 2)}" y="${n2(ty)}" font-size="${n2(fs)}" ${font} fill="${esc(fr.textColor)}">${esc(frameText)}</text>`);
    } else if (frameStyle === 'pill') {
      const pw = Math.min(W - 2 * M, Math.max(W * 0.55, textWidthEstimate(frameText, M * 2.2) + 5 * M));
      const ph = M * 4.6;
      const py = block + M * 0.8;
      parts.push(`<rect x="${n2((W - pw) / 2)}" y="${n2(py)}" width="${n2(pw)}" height="${ph}" rx="${ph / 2}" fill="${esc(fr.color)}"/>`);
      const fs = fitText(frameText, pw - 3 * M, M * 2.2);
      parts.push(`<text x="${n2(W / 2)}" y="${n2(py + ph / 2)}" font-size="${n2(fs)}" ${font} fill="${esc(fr.textColor)}">${esc(frameText)}</text>`);
    } else if (frameStyle === 'bubble') {
      const top = block + 2 * t + M * 1.2;
      const bh = H - top;
      const tail = M * 1.6;
      parts.push(
        `<path fill="${esc(fr.color)}" d="M${n2(W / 2 - tail)} ${n2(top + 0.5)}L${n2(W / 2)} ${n2(top - tail + 0.5)}L${n2(W / 2 + tail)} ${n2(top + 0.5)}Z${rrect(0, top, W, bh, [2 * M, 2 * M, 2 * M, 2 * M])}"/>`,
      );
      const fs = fitText(frameText, W - 4 * M, M * 2.6);
      parts.push(`<text x="${n2(W / 2)}" y="${n2(top + bh / 2)}" font-size="${n2(fs)}" ${font} fill="${esc(fr.textColor)}">${esc(frameText)}</text>`);
    } else if (frameStyle === 'corners') {
      const L = M * 4;
      const w = M * 0.9;
      const x0 = M * 0.5;
      const y0 = M * 0.5;
      const x1 = W - M * 0.5;
      const y1 = block + 4 * M - M * 0.5;
      const d =
        `M${x0} ${y0 + L}V${y0}H${x0 + L}` +
        `M${x1 - L} ${y0}H${x1}V${y0 + L}` +
        `M${x1} ${y1 - L}V${y1}H${x1 - L}` +
        `M${x0 + L} ${y1}H${x0}V${y1 - L}`;
      parts.push(`<path d="${d}" fill="none" stroke="${esc(fr.color)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
      const fs = fitText(frameText, W - 2 * M, M * 2.4);
      parts.push(`<text x="${n2(W / 2)}" y="${n2(H - M * 2.6)}" font-size="${n2(fs)}" ${font} fill="${esc(fr.color)}">${esc(frameText)}</text>`);
    }
  }
  if (frameStyle === 'corners' && !frameText) {
    const L = M * 4;
    const x0 = M * 0.5;
    const x1 = W - M * 0.5;
    const y1 = H - M * 0.5;
    const d = `M${x0} ${x0 + L}V${x0}H${x0 + L}M${x1 - L} ${x0}H${x1}V${x0 + L}M${x1} ${y1 - L}V${y1}H${x1 - L}M${x0 + L} ${y1}H${x0}V${y1 - L}`;
    parts.push(`<path d="${d}" fill="none" stroke="${esc(fr.color)}" stroke-width="${M * 0.9}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(W)} ${n2(H)}" width="${n2(W)}" height="${n2(H)}" shape-rendering="geometricPrecision">` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    parts.join('') +
    `</svg>`;

  return {
    svg,
    width: W,
    height: H,
    qr: { x: qx, y: qy, size: qsize, modules: n },
    background: bgFill,
    logo: { excavated, coverage: dataDark ? excavated / dataDark : 0 },
  };
}

// Contraste WCAG entre duas cores hex.
export function contrast(a, b) {
  const lum = (hex) => {
    const h = String(hex).replace('#', '');
    const full = h.length === 3 ? h.replace(/./g, '$&$&') : h.padEnd(6, '0');
    const c = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const la = lum(a);
  const lb = lum(b);
  return { ratio: (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05), inverted: la > lb };
}

// Miniaturas das opções de estilo (para os botões da interface).
const SAMPLE = [
  [1, 1, 0, 1, 0],
  [1, 0, 0, 1, 1],
  [0, 1, 1, 1, 0],
  [1, 1, 0, 0, 1],
  [0, 1, 1, 0, 1],
].map((r) => r.map(Boolean));

export function swatch(kind, style, color = '#111215') {
  if (kind === 'dots') {
    const d = dotsPath(style, SAMPLE, 5, 0, 0);
    return `<svg viewBox="-6 -6 62 62" xmlns="http://www.w3.org/2000/svg"><path fill="${color}" d="${d}"/></svg>`;
  }
  const frame = kind === 'eyeFrame' ? style : 'square';
  const ball = kind === 'eyeBall' ? style : 'square';
  return (
    `<svg viewBox="-8 -8 86 86" xmlns="http://www.w3.org/2000/svg">` +
    `<path fill="${color}" fill-rule="evenodd" d="${eyeFramePath(frame, 0, 0, 'tl')}"/>` +
    `<path fill="${color}" d="${eyeBallPath(ball, 2 * M, 2 * M, 'tl')}"/></svg>`
  );
}
