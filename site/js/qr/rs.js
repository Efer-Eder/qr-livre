// Aritmética em GF(256) e códigos Reed-Solomon do QR code.
// Polinômio primitivo x^8 + x^4 + x^3 + x^2 + 1 (0x11D), gerador alfa = 2.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

export function mul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

export function div(a, b) {
  if (b === 0) throw new Error('divisão por zero em GF(256)');
  if (a === 0) return 0;
  return EXP[(LOG[a] + 255 - LOG[b]) % 255];
}

export function pow2(e) {
  return EXP[((e % 255) + 255) % 255];
}

const generatorCache = new Map();

// Coeficientes do polinômio gerador de grau n (sem o termo líder 1),
// do maior grau para o menor: prod (x - alfa^i), i = 0..n-1.
export function generator(n) {
  if (generatorCache.has(n)) return generatorCache.get(n);
  const g = new Uint8Array(n);
  g[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      g[j] = mul(g[j], root);
      if (j + 1 < n) g[j] ^= g[j + 1];
    }
    root = mul(root, 2);
  }
  generatorCache.set(n, g);
  return g;
}

// Resto da divisão de data(x) * x^n pelo gerador: os bytes de correção.
export function encodeBlock(data, n) {
  const g = generator(n);
  const rem = new Uint8Array(n);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[n - 1] = 0;
    for (let i = 0; i < n; i++) rem[i] ^= mul(g[i], factor);
  }
  return rem;
}

/**
 * Corrige um bloco (dados + correção, maior grau primeiro).
 * Devolve { data, errors } ou null se houver mais erros do que o código aguenta.
 * @param {ArrayLike<number>} block
 * @param {number} nsym quantidade de bytes de correção
 */
export function decodeBlock(block, nsym) {
  const msg = Uint8Array.from(block);
  const n = msg.length;

  // Síndromes S_j = r(alfa^j), j = 0..nsym-1.
  const S = new Uint8Array(nsym);
  let clean = true;
  for (let j = 0; j < nsym; j++) {
    const a = pow2(j);
    let y = 0;
    for (let i = 0; i < n; i++) y = mul(y, a) ^ msg[i];
    S[j] = y;
    if (y) clean = false;
  }
  if (clean) return { data: msg.subarray(0, n - nsym), errors: 0 };

  // Berlekamp-Massey: localizador de erros Lambda(x), menor grau primeiro.
  let C = [1];
  let B = [1];
  let L = 0;
  let m = 1;
  let b = 1;
  for (let k = 0; k < nsym; k++) {
    let d = S[k];
    for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[k - i]);
    if (d === 0) {
      m++;
      continue;
    }
    const coef = div(d, b);
    const next = C.slice();
    while (next.length < B.length + m) next.push(0);
    for (let i = 0; i < B.length; i++) next[i + m] ^= mul(coef, B[i]);
    if (2 * L <= k) {
      B = C;
      L = k + 1 - L;
      b = d;
      m = 1;
    } else {
      m++;
    }
    C = next;
  }
  while (C.length > 1 && C[C.length - 1] === 0) C.pop();
  if (C.length - 1 !== L || 2 * L > nsym) return null;

  // Chien: posições onde Lambda(X^-1) = 0, com X = alfa^p e p = n-1-índice.
  const positions = [];
  const X = [];
  for (let idx = 0; idx < n; idx++) {
    const p = n - 1 - idx;
    const xinv = pow2(-p);
    let y = 0;
    for (let i = C.length - 1; i >= 0; i--) y = mul(y, xinv) ^ C[i];
    if (y === 0) {
      positions.push(idx);
      X.push(pow2(p));
    }
  }
  if (positions.length !== L) return null;

  // Omega(x) = S(x) * Lambda(x) mod x^nsym.
  const omega = new Uint8Array(nsym);
  for (let i = 0; i < nsym; i++) {
    for (let j = 0; j < C.length && i + j < nsym; j++) omega[i + j] ^= mul(S[i], C[j]);
  }

  // Forney (primeira raiz alfa^0): e_k = Omega(X_k^-1) / prod_{j!=k} (1 + X_j X_k^-1).
  for (let k = 0; k < X.length; k++) {
    const xinv = div(1, X[k]);
    let num = 0;
    for (let i = nsym - 1; i >= 0; i--) num = mul(num, xinv) ^ omega[i];
    let den = 1;
    for (let j = 0; j < X.length; j++) if (j !== k) den = mul(den, 1 ^ mul(X[j], xinv));
    if (den === 0) return null;
    msg[positions[k]] ^= div(num, den);
  }

  // Confere: depois da correção as síndromes precisam zerar.
  for (let j = 0; j < nsym; j++) {
    const a = pow2(j);
    let y = 0;
    for (let i = 0; i < n; i++) y = mul(y, a) ^ msg[i];
    if (y) return null;
  }
  return { data: msg.subarray(0, n - nsym), errors: L };
}
