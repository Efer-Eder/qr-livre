import { TYPES, TYPE_BY_ID, describe } from './payloads.js';
import { encode } from './qr/encoder.js';
import { readImage } from './qr/locator.js';
import {
  DEFAULT_STYLE,
  DOT_STYLES,
  EYE_BALL_STYLES,
  EYE_FRAME_STYLES,
  FRAME_STYLES,
  contrast,
  renderSvg,
  swatch,
} from './render.js';
import { verify } from './check.js';
import { hydrateIcons, icon } from './icons.js';
import { canvasBlob, download, jpegToPdf, safeFilename, svgBlob, svgToCanvas, zip } from './files.js';

const $ = (id) => document.getElementById(id);

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('qrlivre:' + key);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('qrlivre:' + key, JSON.stringify(value));
    } catch {
    }
  },
};

function mergeStyle(base, extra = {}) {
  return {
    ...base,
    ...extra,
    logo: { ...base.logo, ...(extra.logo || {}) },
    frame: { ...base.frame, ...(extra.frame || {}) },
  };
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) node.append(c.nodeType ? c : document.createTextNode(String(c)));
  return node;
}
function ponto(tipo, titulo, texto) {
  document.dispatchEvent(new CustomEvent('ponto:evento', { detail: { tipo, titulo, texto } }));
}

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3200);
}

const params = new URLSearchParams(location.search);
const state = {
  type: TYPE_BY_ID[params.get('tipo')] ? params.get('tipo') : store.get('type', 'url'),
  values: { url: { url: 'https://efer.online/projeto/qr-livre/' } },
  style: mergeStyle(DEFAULT_STYLE, store.get('style', {})),
  ecc: store.get('ecc', 'M'),
  boostEcc: store.get('boost', true),
};
if (!TYPE_BY_ID[state.type]) state.type = 'url';

let current = null;
let renderToken = 0;

function saveStyle() {
  const s = state.style;
  const keepLogo = (s.logo.src || '').length < 400000;
  store.set('style', keepLogo ? s : { ...s, logo: { ...s.logo, src: '' } });
  store.set('ecc', state.ecc);
  store.set('boost', state.boostEcc);
}

function renderTypes() {
  const box = $('types');
  box.textContent = '';
  for (const t of TYPES) {
    const b = el(
      'button',
      {
        type: 'button',
        class: 'type glass',
        'data-mola': true,
        role: 'radio',
        'aria-checked': String(t.id === state.type),
        'data-type': t.id,
        onclick: () => selectType(t.id),
      },
      el('span', { html: icon(t.icon) }),
      t.label,
    );
    box.append(b);
  }
  box.addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const i = TYPES.findIndex((t) => t.id === state.type);
    const next = TYPES[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + TYPES.length) % TYPES.length];
    selectType(next.id);
    box.querySelector(`[data-type="${next.id}"]`).focus();
    e.preventDefault();
  });
}

function selectType(id) {
  state.type = id;
  store.set('type', id);
  for (const b of $('types').children) {
    const on = b.dataset.type === id;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  buildForm();
  scheduleUpdate();
}

function values() {
  const t = TYPE_BY_ID[state.type];
  if (!state.values[t.id]) state.values[t.id] = {};
  const v = state.values[t.id];
  for (const f of t.fields) if (f.type === 'select' && v[f.name] == null) v[f.name] = f.options[0][0];
  return v;
}

const PIX_PLACEHOLDER = {
  aleatoria: '123e4567-e12b-12d1-a456-426655440000',
  cpf: '123.456.789-09',
  telefone: '(11) 98765-4321',
  email: 'voce@exemplo.com',
};

function buildForm() {
  const t = TYPE_BY_ID[state.type];
  const v = values();
  const form = $('fields');
  form.textContent = '';
  $('typeHint').textContent = t.hint;
  const groups = new Map();
  for (const f of t.fields) {
    const id = `f-${t.id}-${f.name}`;
    let node;
    if (f.type === 'checkbox') {
      node = el(
        'label',
        { class: 'check full' },
        el('input', {
          type: 'checkbox',
          id,
          checked: !!v[f.name],
          onchange: (e) => {
            v[f.name] = e.target.checked;
            refreshVisibility();
            scheduleUpdate();
          },
        }),
        el('span', { text: f.label }),
      );
    } else {
      let input;
      if (f.type === 'select') {
        input = el('select', { id, class: 'field glass' });
        for (const [val, label] of f.options) input.append(el('option', { value: val, text: label, selected: v[f.name] === val }));
        input.addEventListener('change', () => {
          v[f.name] = input.value;
          if (t.id === 'pix' && f.name === 'keyType') $('f-pix-key').placeholder = PIX_PLACEHOLDER[input.value];
          refreshVisibility();
          scheduleUpdate();
        });
      } else if (f.type === 'textarea') {
        input = el('textarea', { id, class: 'field glass', rows: f.rows || 3, placeholder: f.placeholder || '' });
        input.value = v[f.name] || '';
      } else {
        input = el('input', {
          id,
          class: 'field glass',
          type: f.type || 'text',
          placeholder: f.placeholder || '',
          maxlength: f.maxlength,
          inputmode: f.inputmode,
          autocomplete: f.autocomplete || 'off',
          spellcheck: 'false',
        });
        input.value = v[f.name] || '';
      }
      if (f.type !== 'select') {
        input.addEventListener('input', () => {
          v[f.name] = input.value;
          scheduleUpdate();
        });
      }
      node = el(
        'label',
        { class: `fld ${f.half ? '' : 'full'}`, for: id },
        el('span', { text: f.label + (f.required ? '' : '') }),
        input,
        f.help ? el('span', { class: 'help', text: f.help }) : null,
        el('span', { class: 'warn', 'data-warn': f.name, hidden: true }),
      );
    }
    node.dataset.field = f.name;
    if (f.group) {
      if (!groups.has(f.group)) {
        const fs = el('fieldset', {}, el('legend', { text: f.group }));
        groups.set(f.group, fs);
        form.append(fs);
      }
      groups.get(f.group).append(node);
    } else {
      form.append(node);
    }
  }
  if (t.id === 'pix') $('f-pix-key').placeholder = PIX_PLACEHOLDER[v.keyType] || PIX_PLACEHOLDER.aleatoria;
  refreshVisibility();
}

function refreshVisibility() {
  const t = TYPE_BY_ID[state.type];
  const v = values();
  for (const f of t.fields) {
    const node = $('fields').querySelector(`[data-field="${f.name}"]`);
    if (node) node.hidden = f.showIf ? !f.showIf(v) : false;
  }
}

function isEmpty(t, v) {
  return t.fields.filter((f) => f.type !== 'select' && f.type !== 'checkbox').every((f) => !String(v[f.name] ?? '').trim());
}

let updateTimer = 0;
function scheduleUpdate() {
  clearTimeout(updateTimer);
  updateTimer = setTimeout(update, 90);
}

function setStatus(kind, msg) {
  const s = $('checkStatus');
  s.className = `check-status ${kind}`;
  s.querySelector('.msg').textContent = msg;
}

function setMeta(items) {
  const meta = $('meta');
  meta.textContent = '';
  for (const [k, v] of items) meta.append(el('div', {}, el('dt', { text: k }), el('dd', { text: v })));
}

function setDownloads(enabled) {
  for (const id of ['dlPng', 'dlSvg', 'dlJpg', 'dlPdf', 'copyImg', 'copyPayload']) $(id).disabled = !enabled;
}

function update() {
  const t = TYPE_BY_ID[state.type];
  const v = values();
  const err = $('formError');
  const warnNodes = $('fields').querySelectorAll('[data-warn]');
  for (const w of warnNodes) w.hidden = true;
  let payload;
  let warning = '';
  try {
    const out = t.build(v);
    payload = typeof out === 'string' ? out : out.payload;
    warning = typeof out === 'string' ? '' : out.warning || '';
    err.hidden = true;
  } catch (e) {
    current = null;
    $('qrHolder').innerHTML = `<p class="empty">${isEmpty(t, v) ? 'Preencha os campos para ver o QR.' : 'Falta um detalhe no formulário.'}</p>`;
    err.hidden = isEmpty(t, v);
    err.textContent = e.message;
    setStatus('', 'Aguardando conteúdo.');
    setMeta([]);
    $('payload').textContent = '';
    $('payloadCount').textContent = '';
    setDownloads(false);
    return;
  }
  if (warning) {
    const w = $('fields').querySelector('[data-warn="key"]');
    if (w) {
      w.textContent = warning;
      w.hidden = false;
    }
  }

  let qr;
  try {
    qr = encode(payload, { ecc: state.ecc, boostEcc: state.boostEcc });
  } catch (e) {
    current = null;
    $('qrHolder').innerHTML = '<p class="empty">Conteúdo grande demais para um QR code.</p>';
    setStatus('bad', e.message + ' Encurte o texto ou baixe a correção em Avançado.');
    setDownloads(false);
    return;
  }

  const r = renderSvg(qr, state.style, { idPrefix: 'p' });
  current = { r, payload, qr, type: t.id };
  $('qrHolder').innerHTML = r.svg;
  $('stage').classList.toggle('transparent', !!state.style.transparent);
  const bytes = new TextEncoder().encode(payload).length;
  setMeta([
    ['versão', String(qr.version)],
    ['módulos', `${qr.size}x${qr.size}`],
    ['correção', qr.ecc],
    ['bytes', String(bytes)],
  ]);
  $('payloadLabel').textContent = t.id === 'pix' ? 'Pix copia e cola' : 'Conteúdo do QR';
  $('payload').textContent = payload;
  $('payloadCount').textContent = `${payload.length} caracteres`;
  if (t.id === 'pix') $('payloadBox').open = true;
  setDownloads(true);
  setStatus('', 'Conferindo leitura...');

  const token = ++renderToken;
  verify(r, payload)
    .then((res) => {
      if (token !== renderToken) return;
      reportCheck(res, qr);
    })
    .catch(() => {
      if (token === renderToken) setStatus('warn', 'Não deu para conferir a leitura neste navegador. Teste com a câmera do celular.');
    });
}
let announceTimer = 0;
let announceSeen = '';
let interacted = false;
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => (interacted = true), { once: true, capture: true });

function announceGenerated(kind, payload, msg) {
  clearTimeout(announceTimer);
  if (!interacted) return;
  announceTimer = setTimeout(() => {
    const key = `${kind}|${payload}|${msg}`;
    if (key === announceSeen) return;
    announceSeen = key;
    if (kind === 'bad') ponto('erro', 'QR sem leitura', msg);
    else if (kind === 'warn') ponto('info', 'QR gerado, com ressalva', msg);
    else ponto('sucesso', 'QR gerado', msg);
  }, 1600);
}

function reportCheck(res, qr) {
  const s = state.style;
  const notes = [];
  if (!s.transparent) {
    const colors = s.gradient === 'none' ? [s.fg] : [s.fg, s.fg2];
    const worst = colors.map((c) => contrast(c, s.bg)).sort((a, b) => a.ratio - b.ratio)[0];
    if (worst.inverted) notes.push('Cores invertidas (pontos mais claros que o fundo): alguns leitores não leem.');
    else if (worst.ratio < 4) notes.push(`Contraste baixo (${worst.ratio.toFixed(1)}:1). O ideal é acima de 4:1.`);
  } else {
    notes.push('Fundo transparente: confira sobre a cor onde ele vai ficar.');
  }
  if (Number(s.margin) < 2) notes.push('Margem pequena: deixe espaço livre em volta ao imprimir.');
  if (s.logo.src && s.logo.excavate !== false && current?.r.logo.coverage > 0.25) notes.push('O logo cobre muita área.');

  const pct = Math.round(res.margin * 100);
  let kind;
  let msg;
  if (res.sampledOk && res.fullOk) {
    kind = res.margin >= 0.4 ? 'ok' : 'warn';
    msg =
      res.margin >= 0.4
        ? `Leitura conferida. Sobra ${pct}% da correção de erros.`
        : `Lê, mas com pouca folga: sobra ${pct}% da correção. Diminua o logo ou suba a correção.`;
  } else if (res.sampledOk) {
    kind = 'warn';
    msg = 'Os dados estão íntegros, mas o leitor não achou o QR sozinho na imagem. Use olhos mais simples ou mais contraste.';
  } else if (res.fullOk) {
    kind = 'ok';
    msg = 'Leitura conferida pelo leitor de imagem.';
  } else {
    kind = 'bad';
    msg = `Não consegui ler este QR. Diminua o logo, aumente o contraste ou suba a correção (está em ${qr.ecc}).`;
  }
  if (notes.length && kind === 'ok') kind = 'warn';
  const full = [msg, ...notes].join(' ');
  setStatus(kind, full);
  if (current) announceGenerated(kind, current.payload, full);
}

const PRESETS = [
  ['Clássico', { dots: 'square', eyeFrame: 'square', eyeBall: 'square', fg: '#000000', gradient: 'none', bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Grafite', { dots: 'rounded', eyeFrame: 'extra', eyeBall: 'rounded', fg: '#16171b', gradient: 'none', bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '#5b5fd6', frame: { style: 'none' } }],
  ['Índigo', { dots: 'dots', eyeFrame: 'circle', eyeBall: 'circle', fg: '#5b5fd6', fg2: '#1f2179', gradient: 'linear', angle: 45, bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Pôr do sol', { dots: 'extra', eyeFrame: 'rounded', eyeBall: 'circle', fg: '#c2410c', fg2: '#9f1239', gradient: 'radial', bg: '#fff7ed', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Folha', { dots: 'classy', eyeFrame: 'leaf', eyeBall: 'leaf', fg: '#14532d', fg2: '#15803d', gradient: 'linear', angle: 90, bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Oceano', { dots: 'vbars', eyeFrame: 'drop', eyeBall: 'drop', fg: '#0c4a6e', fg2: '#0e7490', gradient: 'linear', angle: 135, bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Coração', { dots: 'heart', eyeFrame: 'extra', eyeBall: 'circle', fg: '#be123c', gradient: 'none', bg: '#fff1f2', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'none' } }],
  ['Cardápio', { dots: 'small', eyeFrame: 'rounded', eyeBall: 'rounded', fg: '#1c1917', gradient: 'none', bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'label', text: 'CARDÁPIO', color: '#1c1917', textColor: '#ffffff' } }],
  ['Pix', { dots: 'rounded', eyeFrame: 'rounded', eyeBall: 'rounded', fg: '#0f3d3a', fg2: '#0f766e', gradient: 'linear', angle: 90, bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'pill', text: 'PAGUE COM PIX', color: '#0f766e', textColor: '#ffffff' } }],
  ['Wi-Fi', { dots: 'dots', eyeFrame: 'rounded', eyeBall: 'circle', fg: '#1e1b4b', gradient: 'none', bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'bubble', text: 'WI-FI GRÁTIS', color: '#1e1b4b', textColor: '#ffffff' } }],
  ['Cantos', { dots: 'diamond', eyeFrame: 'square', eyeBall: 'diamond', fg: '#111215', gradient: 'none', bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'corners', text: 'ESCANEIE AQUI', color: '#111215', textColor: '#ffffff' } }],
  ['Barras', { dots: 'hbars', eyeFrame: 'extra', eyeBall: 'rounded', fg: '#3b0764', fg2: '#a21caf', gradient: 'linear', angle: 0, bg: '#ffffff', eyeFrameColor: '', eyeBallColor: '', frame: { style: 'top', text: 'ME SIGA', color: '#3b0764', textColor: '#ffffff' } }],
];

let sampleQr = null;
function miniature(style, idPrefix) {
  if (!sampleQr) sampleQr = encode('QR Livre', { ecc: 'L' });
  return renderSvg(sampleQr, mergeStyle(DEFAULT_STYLE, { ...style, margin: 2, logo: { src: '' } }), { idPrefix }).svg;
}

function applyStyle(partial) {
  state.style = mergeStyle(state.style, partial);
  saveStyle();
  syncControls();
  scheduleUpdate();
}

function swatchButton({ label, art, pressed, onClick, extra }) {
  return el(
    'button',
    { type: 'button', class: 'swatch glass', 'data-mola': true, 'aria-pressed': pressed == null ? false : String(pressed), onclick: onClick },
    el('span', { class: 'art', html: art }),
    el('span', { text: label }),
    extra || null,
  );
}

function renderPresets() {
  const box = $('presets');
  box.textContent = '';
  PRESETS.forEach(([name, style], i) => {
    box.append(
      swatchButton({
        label: name,
        art: miniature(style, `pr${i}`),
        onClick: () => {
          applyStyle({ ...style, transparent: false });
          toast(`Modelo "${name}" aplicado.`);
        },
      }),
    );
  });
}

function renderSaved() {
  const list = store.get('saved', []);
  const box = $('savedStyles');
  box.textContent = '';
  $('savedEmpty').hidden = list.length > 0;
  list.forEach((style, i) => {
    const del = el('span', {
      class: 'del',
      role: 'button',
      tabindex: '0',
      'aria-label': 'Apagar estilo',
      html: icon('x'),
      onclick: (e) => {
        e.stopPropagation();
        const l = store.get('saved', []);
        l.splice(i, 1);
        store.set('saved', l);
        renderSaved();
      },
    });
    box.append(swatchButton({ label: `Estilo ${i + 1}`, art: miniature(style, `sv${i}`), onClick: () => applyStyle(style), extra: del }));
  });
}

function renderStyleOptions() {
  const groups = [
    ['dotStyles', DOT_STYLES, 'dots'],
    ['eyeFrameStyles', EYE_FRAME_STYLES, 'eyeFrame'],
    ['eyeBallStyles', EYE_BALL_STYLES, 'eyeBall'],
  ];
  for (const [boxId, list, key] of groups) {
    const box = $(boxId);
    box.textContent = '';
    for (const [value, label] of list) {
      const b = swatchButton({ label, art: swatch(key, value), pressed: state.style[key] === value, onClick: () => applyStyle({ [key]: value }) });
      b.dataset.value = value;
      box.append(b);
    }
  }
  const fbox = $('frameStyles');
  fbox.textContent = '';
  FRAME_STYLES.forEach(([value, label], i) => {
    const b = swatchButton({
      label,
      art: miniature({ frame: { style: value, text: 'LEIA', color: '#111215', textColor: '#ffffff' } }, `fr${i}`),
      pressed: state.style.frame.style === value,
      onClick: () => applyStyle({ frame: { style: value } }),
    });
    b.dataset.value = value;
    fbox.append(b);
  });
  const chips = $('frameTexts');
  chips.textContent = '';
  for (const text of ['ESCANEIE AQUI', 'PAGUE COM PIX', 'WI-FI GRÁTIS', 'CARDÁPIO', 'ME SIGA', 'SALVE MEU CONTATO']) {
    chips.append(el('button', { type: 'button', class: 'chip glass', 'data-mola': true, text, onclick: () => applyStyle({ frame: { text, style: state.style.frame.style === 'none' ? 'label' : state.style.frame.style } }) }));
  }
}

function markPressed() {
  for (const [boxId, key] of [['dotStyles', 'dots'], ['eyeFrameStyles', 'eyeFrame'], ['eyeBallStyles', 'eyeBall']]) {
    for (const b of $(boxId).children) b.setAttribute('aria-pressed', String(b.dataset.value === state.style[key]));
  }
  for (const b of $('frameStyles').children) b.setAttribute('aria-pressed', String(b.dataset.value === state.style.frame.style));
}

function syncControls() {
  const s = state.style;
  markPressed();
  $('gradient').value = s.gradient;
  $('fg').value = s.fg;
  $('fgHex').value = s.fg;
  $('fg2').value = s.fg2;
  $('fg2Hex').value = s.fg2;
  $('angle').value = s.angle;
  $('angleOut').textContent = `${s.angle} graus`;
  for (const node of document.querySelectorAll('[data-show="gradient"]')) node.hidden = s.gradient === 'none';
  for (const node of document.querySelectorAll('[data-show="linear"]')) node.hidden = s.gradient !== 'linear';
  $('eyeFrameOwn').checked = !!s.eyeFrameColor;
  $('eyeFrameColor').value = s.eyeFrameColor || s.fg;
  $('eyeFrameColor').disabled = !s.eyeFrameColor;
  $('eyeBallOwn').checked = !!s.eyeBallColor;
  $('eyeBallColor').value = s.eyeBallColor || s.fg;
  $('eyeBallColor').disabled = !s.eyeBallColor;
  $('bg').value = s.bg;
  $('bgHex').value = s.bg;
  $('transparent').checked = !!s.transparent;

  const L = s.logo;
  $('logoCurrent').hidden = !L.src;
  if (L.src) $('logoThumb').src = L.src;
  $('logoOptions').hidden = !L.src;
  $('logoSize').value = L.size;
  $('logoSizeOut').textContent = `${Math.round(L.size * 100)}%`;
  $('logoPad').value = L.padding;
  $('logoPadOut').textContent = `${L.padding} módulo${L.padding === 1 ? '' : 's'}`;
  $('logoShape').value = L.shape;
  $('logoBgOn').checked = L.bg !== 'none';
  $('logoBg').value = L.bg !== 'none' ? L.bg : '#ffffff';
  $('logoBg').disabled = L.bg === 'none';
  $('excavate').checked = L.excavate !== false;

  $('frameText').value = s.frame.text;
  $('frameColor').value = s.frame.color;
  $('frameTextColor').value = s.frame.textColor;

  $('ecc').value = state.ecc;
  $('margin').value = s.margin;
  $('marginOut').textContent = `${s.margin} módulo${Number(s.margin) === 1 ? '' : 's'}`;
  $('boostEcc').checked = state.boostEcc;
}

const HEX = /^#[0-9a-f]{6}$/i;

function bindColor(pickerId, hexId, key) {
  $(pickerId).addEventListener('input', (e) => applyStyle({ [key]: e.target.value }));
  if (hexId) {
    $(hexId).addEventListener('change', (e) => {
      let v = e.target.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      if (HEX.test(v)) applyStyle({ [key]: v.toLowerCase() });
      else e.target.value = state.style[key];
    });
  }
}

function bindStyleControls() {
  $('gradient').addEventListener('change', (e) => applyStyle({ gradient: e.target.value }));
  bindColor('fg', 'fgHex', 'fg');
  bindColor('fg2', 'fg2Hex', 'fg2');
  bindColor('bg', 'bgHex', 'bg');
  $('angle').addEventListener('input', (e) => applyStyle({ angle: Number(e.target.value) }));
  $('eyeFrameOwn').addEventListener('change', (e) => applyStyle({ eyeFrameColor: e.target.checked ? $('eyeFrameColor').value : '' }));
  $('eyeFrameColor').addEventListener('input', (e) => applyStyle({ eyeFrameColor: e.target.value }));
  $('eyeBallOwn').addEventListener('change', (e) => applyStyle({ eyeBallColor: e.target.checked ? $('eyeBallColor').value : '' }));
  $('eyeBallColor').addEventListener('input', (e) => applyStyle({ eyeBallColor: e.target.value }));
  $('transparent').addEventListener('change', (e) => applyStyle({ transparent: e.target.checked }));
  $('swapColors').addEventListener('click', () => applyStyle({ fg: state.style.bg, bg: state.style.fg, gradient: 'none' }));

  $('logoSize').addEventListener('input', (e) => applyStyle({ logo: { size: Number(e.target.value) } }));
  $('logoPad').addEventListener('input', (e) => applyStyle({ logo: { padding: Number(e.target.value) } }));
  $('logoShape').addEventListener('change', (e) => applyStyle({ logo: { shape: e.target.value } }));
  $('logoBgOn').addEventListener('change', (e) => applyStyle({ logo: { bg: e.target.checked ? $('logoBg').value : 'none' } }));
  $('logoBg').addEventListener('input', (e) => applyStyle({ logo: { bg: e.target.value } }));
  $('excavate').addEventListener('change', (e) => applyStyle({ logo: { excavate: e.target.checked } }));
  $('logoRemove').addEventListener('click', () => applyStyle({ logo: { src: '' } }));

  $('frameText').addEventListener('input', (e) => applyStyle({ frame: { text: e.target.value } }));
  $('frameColor').addEventListener('input', (e) => applyStyle({ frame: { color: e.target.value } }));
  $('frameTextColor').addEventListener('input', (e) => applyStyle({ frame: { textColor: e.target.value } }));

  $('ecc').addEventListener('change', (e) => {
    state.ecc = e.target.value;
    saveStyle();
    scheduleUpdate();
  });
  $('margin').addEventListener('input', (e) => applyStyle({ margin: Number(e.target.value) }));
  $('boostEcc').addEventListener('change', (e) => {
    state.boostEcc = e.target.checked;
    saveStyle();
    scheduleUpdate();
  });

  $('saveStyle').addEventListener('click', () => {
    const list = store.get('saved', []);
    const s = state.style;
    list.unshift((s.logo.src || '').length < 200000 ? s : { ...s, logo: { ...s.logo, src: '' } });
    store.set('saved', list.slice(0, 12));
    renderSaved();
    toast('Estilo salvo neste navegador.');
  });
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
  };
  tabs.forEach((t, i) => {
    t.tabIndex = i === 0 ? 0 : -1;
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
}

function useLogo(src) {
  const firstLogo = !state.style.logo.src;
  applyStyle({ logo: { src } });
  if (firstLogo && state.ecc !== 'H') {
    state.ecc = 'H';
    saveStyle();
    syncControls();
    scheduleUpdate();
    toast('Correção de erros subiu para H por causa do logo.');
  }
}

async function readLogoFile(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) return toast('Escolha um arquivo de imagem.');
  if (file.size > 8 * 1024 * 1024) return toast('Imagem acima de 8 MB. Use uma menor.');
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml') return useLogo(dataUrl);
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const max = 600;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && file.size < 300000) return useLogo(dataUrl);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  useLogo(c.toDataURL('image/png'));
}

const ICON_LOGOS = ['link', 'wifi', 'pix', 'whatsapp', 'phone', 'mail', 'pin', 'star', 'calendar', 'contact', 'at', 'heart', 'coin', 'sms'];

function iconLogo(name, color) {
  const body = icon(name).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${color}"/><g transform="translate(10 10) scale(1.1667)" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

function renderIconLogos() {
  const box = $('iconLogos');
  box.textContent = '';
  for (const name of ICON_LOGOS) {
    box.append(
      swatchButton({
        label: { link: 'Link', wifi: 'Wi-Fi', pix: 'Pix', whatsapp: 'Conversa', phone: 'Telefone', mail: 'E-mail', pin: 'Local', star: 'Estrela', calendar: 'Agenda', contact: 'Contato', at: 'Arroba', heart: 'Coração', coin: 'Moeda', sms: 'Mensagem' }[name],
        art: icon(name),
        onClick: () => {
          const color = state.style.gradient === 'none' ? state.style.fg : state.style.fg2;
          useLogo(iconLogo(name, color));
          applyStyle({ logo: { shape: 'circle', bg: state.style.transparent ? 'none' : state.style.bg, size: 0.22 } });
        },
      }),
    );
  }
}

function bindDrop(zone, input, onFile) {
  input.addEventListener('change', () => {
    onFile(input.files[0]);
    input.value = '';
  });
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('over');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('over');
    onFile(e.dataTransfer.files[0]);
  });
}

function baseName() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `qr-${current?.type || 'code'}-${stamp}`;
}

function sizedSvg(r, widthPx) {
  const h = Math.round((widthPx * r.height) / r.width);
  return r.svg.replace(/width="[^"]+" height="[^"]+"/, `width="${widthPx}" height="${h}"`);
}

async function exportCanvas(widthPx, background) {
  const r = current.r;
  return svgToCanvas(r.svg, r.width, r.height, widthPx, background);
}

function bindDownloads() {
  $('dlPng').addEventListener('click', async () => {
    if (!current) return;
    const size = Number($('pngSize').value);
    try {
      const canvas = await exportCanvas(size, null);
      download(await canvasBlob(canvas, 'image/png'), `${baseName()}.png`);
      ponto('sucesso', 'Download concluído', `PNG de ${size} px salvo. Antes de imprimir em quantidade, teste com a câmera de dois celulares.`);
    } catch {
      ponto('erro', 'Não consegui baixar', 'Falhou ao montar o PNG. Tente um tamanho menor ou baixe o SVG.');
    }
  });
  $('dlSvg').addEventListener('click', () => {
    if (!current) return;
    download(svgBlob(sizedSvg(current.r, 1024)), `${baseName()}.svg`);
    ponto('sucesso', 'Download concluído', 'SVG salvo. Ele não perde qualidade em nenhum tamanho, bom para gráfica.');
  });
  $('dlJpg').addEventListener('click', async () => {
    if (!current) return;
    try {
      const canvas = await exportCanvas(Number($('pngSize').value), state.style.transparent ? '#ffffff' : state.style.bg);
      download(await canvasBlob(canvas, 'image/jpeg', 0.95), `${baseName()}.jpg`);
      ponto('sucesso', 'Download concluído', 'JPG salvo. JPG não tem transparência: o fundo foi pintado.');
    } catch {
      ponto('erro', 'Não consegui baixar', 'Falhou ao montar o JPG. Tente um tamanho menor.');
    }
  });
  $('dlPdf').addEventListener('click', async () => {
    if (!current) return;
    const mm = Number($('pdfWidth').value);
    try {
      const px = Math.min(2400, Math.round((mm / 25.4) * 300));
      const canvas = await exportCanvas(px, '#ffffff');
      const jpg = new Uint8Array(await (await canvasBlob(canvas, 'image/jpeg', 0.95)).arrayBuffer());
      download(jpegToPdf(jpg, canvas.width, canvas.height, { widthMm: mm, page: 'a4' }), `${baseName()}.pdf`);
      ponto('sucesso', 'Download concluído', `PDF em A4 salvo, com o QR em ${mm / 10} cm de largura.`);
    } catch {
      ponto('erro', 'Não consegui baixar', 'Falhou ao montar o PDF. Tente uma largura menor.');
    }
  });
  $('copyImg').addEventListener('click', async () => {
    if (!current) return;
    try {
      const canvas = await exportCanvas(1024, null);
      const blob = await canvasBlob(canvas, 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast('Imagem copiada.');
      ponto('sucesso', 'Imagem copiada', 'Já pode colar o QR onde quiser.');
    } catch {
      toast('Este navegador não deixou copiar a imagem. Use o download.');
      ponto('erro', 'Não consegui copiar', 'Este navegador não deixou copiar a imagem. Use o botão de baixar PNG.');
    }
  });
  $('copyPayload').addEventListener('click', async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(current.payload);
      toast(current.type === 'pix' ? 'Pix copia e cola copiado.' : 'Texto copiado.');
    } catch {
      toast('Não deu para copiar. Selecione o texto e copie.');
    }
  });
}

function imageDataFrom(source, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return { canvas: c, data: ctx.getImageData(0, 0, c.width, c.height) };
}

async function nativeDetect(source) {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    const codes = await det.detect(source);
    return codes[0] ? { text: codes[0].rawValue } : null;
  } catch {
    return null;
  }
}

async function readFromImage(file) {
  if (!file || !/^image\//.test(file.type)) {
    ponto('erro', 'Isso não é uma imagem', 'Escolha uma foto ou um print em PNG, JPG ou WEBP.');
    return toast('Escolha uma imagem.');
  }
  const out = $('readOut');
  out.textContent = '';
  out.append(el('p', { class: 'muted', text: 'Lendo...' }));
  try {
    const bmp = await createImageBitmap(file);
    let res = null;
    for (const max of [1400, 900, 600, 2000]) {
      const { data } = imageDataFrom(bmp, bmp.width, bmp.height, max);
      res = readImage(data);
      if (res) break;
    }
    if (!res) res = await nativeDetect(bmp);
    showResult(res);
  } catch {
    showResult(null);
  }
}

function announceRead(res) {
  if (!res) {
    ponto('erro', 'Não achei um QR', 'Tente uma foto mais de perto, reta e com boa luz, ou recorte só o QR.');
    return;
  }
  const d = describe(res.text);
  if (d.kind === 'pix') {
    if (d.pix.crcOk) ponto('sucesso', 'Pix lido', `Recebedor: ${d.pix.name || 'não informado'}. Confira se o nome bate com quem está cobrando.`);
    else ponto('erro', 'Pix com problema', 'O CRC não confere: o código pode ter sido alterado. Não pague sem confirmar com quem cobra.');
  } else if (d.kind === 'pix-bad') {
    ponto('erro', 'Pix com problema', 'A estrutura do código está quebrada. Não pague sem confirmar com quem cobra.');
  } else if (d.kind === 'url') {
    ponto('sucesso', 'QR lido', 'É um link. Confira o endereço antes de abrir.');
  } else {
    ponto('sucesso', 'QR lido', `Tipo: ${d.label}.`);
  }
}

function parseWifi(s) {
  const get = (k) => {
    const m = s.match(new RegExp(`[:;]${k}:((?:\\\\.|[^;])*)`));
    return m ? m[1].replace(/\\(.)/g, '$1') : '';
  };
  return { ssid: get('S'), password: get('P'), security: get('T') || 'nopass' };
}

function showResult(res) {
  const out = $('readOut');
  out.textContent = '';
  announceRead(res);
  if (!res) {
    out.append(
      el('div', { class: 'alert warn', html: icon('alert') }, el('span', { text: 'Não achei um QR code nesta imagem. Tente uma foto mais de perto, reta e com boa luz.' })),
    );
    return;
  }
  const text = res.text;
  const d = describe(text);
  out.append(el('h3', {}, el('span', { class: 'result-type', text: d.label })));

  if (d.kind === 'pix') {
    const p = d.pix;
    out.append(
      p.crcOk
        ? el('div', { class: 'alert ok', html: icon('shield') }, el('span', { text: 'Código de verificação (CRC) confere: o conteúdo não foi alterado depois de gerado.' }))
        : el('div', { class: 'alert bad', html: icon('alert') }, el('span', { text: 'CRC não confere. Este Pix pode ter sido alterado. Não pague sem confirmar com quem cobra.' })),
    );
    const kv = el('dl', { class: 'kv' });
    const row = (k, v) => v && kv.append(el('dt', { text: k }), el('dd', { text: v }));
    row('Recebedor', p.name);
    row('Cidade', p.city);
    row('Chave', p.key || (p.url ? 'Pix dinâmico (cobrança do banco)' : ''));
    row('Valor', p.amount ? `R$ ${Number(p.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Livre (quem paga digita)');
    row('Descrição', p.message);
    row('Identificador', p.txid && p.txid !== '***' ? p.txid : '');
    row('Endereço da cobrança', p.url);
    out.append(kv);
    out.append(el('p', { class: 'muted small', text: 'Confira se o nome do recebedor bate com quem está cobrando. O app do banco mostra o mesmo nome antes de confirmar.' }));
  } else if (d.kind === 'pix-bad') {
    out.append(
      el('div', { class: 'alert bad', html: icon('alert') }, el('span', { text: 'Parece um Pix, mas a estrutura do código está quebrada (tamanhos dos campos não batem). Pode ter sido alterado. Não pague.' })),
    );
  } else if (d.kind === 'url') {
    let host = '';
    try {
      host = new URL(text).host;
    } catch {
      host = '';
    }
    out.append(el('dl', { class: 'kv' }, el('dt', { text: 'Site' }), el('dd', { class: 'mono', text: host })));
    out.append(el('p', { class: 'muted small', text: 'Confira o endereço antes de abrir. QR colado por cima de outro é um golpe comum.' }));
  } else if (d.kind === 'wifi') {
    const w = parseWifi(text);
    out.append(
      el('dl', { class: 'kv' }, el('dt', { text: 'Rede' }), el('dd', { text: w.ssid }), el('dt', { text: 'Senha' }), el('dd', { class: 'mono', text: w.password || '(sem senha)' }), el('dt', { text: 'Segurança' }), el('dd', { text: w.security })),
    );
  }

  out.append(el('pre', { class: 'raw mono', text }));
  const actions = el('div', { class: 'row' });
  actions.append(
    el('button', {
      type: 'button',
      class: 'btn btn-sm glass',
      html: icon('copy') + 'Copiar',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast('Copiado.');
        } catch {
          toast('Não deu para copiar.');
        }
      },
    }),
  );
  if (d.kind === 'url') {
    actions.append(el('a', { class: 'btn btn-sm glass', href: text, target: '_blank', rel: 'noopener noreferrer nofollow', html: icon('out') + 'Abrir link' }));
  }
  actions.append(
    el('button', {
      type: 'button',
      class: 'btn btn-sm btn-tinted glass',
      html: icon('refresh') + 'Usar no gerador',
      onclick: () => {
        if (d.kind === 'url') {
          state.values.url = { url: text };
          selectType('url');
        } else {
          state.values.text = { text };
          selectType('text');
        }
        location.hash = '#gerar';
      },
    }),
  );
  out.append(actions);
}

let camStream = null;
let camTimer = 0;

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    ponto('erro', 'Sem acesso à câmera', 'Este navegador não dá acesso à câmera. Envie uma foto do QR.');
    return toast('Este navegador não dá acesso à câmera. Envie uma foto.');
  }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
  } catch {
    ponto('erro', 'Câmera negada', 'Sem permissão para a câmera. Libere no cadeado da barra de endereço ou envie uma foto do QR.');
    return toast('Sem permissão para a câmera.');
  }
  const video = $('camVideo');
  video.srcObject = camStream;
  await video.play();
  $('camBox').hidden = false;
  $('camStop').hidden = false;
  $('camBtn').hidden = true;
  const tick = async () => {
    if (!camStream) return;
    if (video.videoWidth) {
      const { data } = imageDataFrom(video, video.videoWidth, video.videoHeight, 640);
      let res = readImage(data);
      if (!res) res = await nativeDetect(video);
      if (res) {
        stopCamera();
        showResult(res);
        return;
      }
    }
    camTimer = setTimeout(tick, 180);
  };
  tick();
}

function stopCamera() {
  clearTimeout(camTimer);
  if (camStream) for (const t of camStream.getTracks()) t.stop();
  camStream = null;
  $('camBox').hidden = true;
  $('camStop').hidden = true;
  $('camBtn').hidden = false;
}

function bindReader() {
  bindDrop($('readDrop'), $('readFile'), readFromImage);
  $('camBtn').addEventListener('click', startCamera);
  $('camStop').addEventListener('click', stopCamera);
  document.addEventListener('paste', (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (!item) return;
    e.preventDefault();
    readFromImage(item.getAsFile());
    document.getElementById('ler').scrollIntoView();
  });
}

function batchLines() {
  return $('batchText')
    .value.split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim())
    .map((l) => {
      const tab = l.indexOf('\t');
      return tab > 0 ? { name: l.slice(0, tab).trim(), content: l.slice(tab + 1).trim() } : { name: '', content: l.trim() };
    })
    .filter((x) => x.content);
}

function updateBatchCount() {
  const n = batchLines().length;
  $('batchCount').textContent = n ? `${n} item${n === 1 ? '' : 's'}` : '';
}

async function loadBatchFile(file) {
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.filter((l) => l.includes(';')).length > lines.length / 2 ? ';' : lines.filter((l) => l.includes('\t')).length > lines.length / 2 ? '\t' : null;
  const out = [];
  lines.forEach((l, i) => {
    if (i === 0 && /^(nome|name|arquivo)\s*[;\t,]/i.test(l)) return;
    if (sep) {
      const k = l.indexOf(sep);
      const name = l.slice(0, k).replace(/^"|"$/g, '');
      const content = l.slice(k + 1).replace(/^"|"$/g, '');
      out.push(name ? `${name}\t${content}` : content);
    } else {
      out.push(l);
    }
  });
  $('batchText').value = out.join('\n');
  updateBatchCount();
}

async function runBatch() {
  const items = batchLines();
  const status = $('batchStatus');
  if (!items.length) {
    status.textContent = 'Cole ao menos uma linha.';
    ponto('erro', 'Lista vazia', 'Cole ao menos uma linha, com um conteúdo por linha.');
    return;
  }
  if (items.length > 1000) {
    status.textContent = 'Até 1000 por vez.';
    ponto('erro', 'Lista grande demais', 'São até 1000 por vez. Divida a lista em partes.');
    return;
  }
  const fmt = $('batchFormat').value;
  const size = Number($('batchSize').value);
  const files = [];
  const used = new Set();
  const failed = [];
  $('batchGo').disabled = true;
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      status.textContent = `Gerando ${i + 1} de ${items.length}...`;
      let qr;
      try {
        qr = encode(it.content, { ecc: state.ecc, boostEcc: state.boostEcc });
      } catch {
        failed.push(i + 1);
        continue;
      }
      const r = renderSvg(qr, state.style, { idPrefix: `b${i}` });
      let name = safeFilename(it.name, `qr-${String(i + 1).padStart(3, '0')}`);
      let k = 2;
      const base = name;
      while (used.has(name)) name = `${base}-${k++}`;
      used.add(name);
      if (fmt === 'svg') {
        files.push({ name: `${name}.svg`, data: new TextEncoder().encode(sizedSvg(r, 1024)) });
      } else {
        const canvas = await svgToCanvas(r.svg, r.width, r.height, size, null);
        files.push({ name: `${name}.png`, data: new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer()) });
      }
      if (i % 10 === 9) await new Promise((res) => setTimeout(res, 0));
    }
    if (files.length) download(zip(files), `qr-livre-lote-${files.length}.zip`);
    status.textContent = `${files.length} QR code${files.length === 1 ? '' : 's'} no ZIP.` + (failed.length ? ` Linhas grandes demais, puladas: ${failed.slice(0, 10).join(', ')}.` : '');
    if (files.length) ponto(failed.length ? 'info' : 'sucesso', 'ZIP concluído', status.textContent);
    else ponto('erro', 'Nenhum QR gerado', 'Todas as linhas ficaram grandes demais para um QR. Encurte o conteúdo.');
  } finally {
    $('batchGo').disabled = false;
  }
}

function bindBatch() {
  $('batchText').addEventListener('input', updateBatchCount);
  $('batchText').addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const t = e.target;
      const s = t.selectionStart;
      t.value = t.value.slice(0, s) + '\t' + t.value.slice(t.selectionEnd);
      t.selectionStart = t.selectionEnd = s + 1;
      updateBatchCount();
    }
  });
  bindDrop($('batchFile').closest('label'), $('batchFile'), loadBatchFile);
  $('batchGo').addEventListener('click', runBatch);
}

async function loadGithub() {
  try {
    const res = await fetch('https://api.github.com/repos/Efer-Eder/qr-livre', { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error();
    const j = await res.json();
    $('ghStars').textContent = String(j.stargazers_count);
    $('ghForks').textContent = String(j.forks_count);
    $('ghPush').textContent = new Date(j.pushed_at).toLocaleDateString('pt-BR');
  } catch {
    for (const id of ['ghStars', 'ghForks', 'ghPush']) $(id).textContent = 'indisponível';
  }
}

function init() {
  hydrateIcons();
  $('year').textContent = String(new Date().getFullYear());
  renderTypes();
  for (const b of $('types').children) b.tabIndex = b.dataset.type === state.type ? 0 : -1;
  buildForm();
  renderPresets();
  renderSaved();
  renderStyleOptions();
  renderIconLogos();
  bindStyleControls();
  bindDrop($('logoDrop'), $('logoFile'), readLogoFile);
  syncControls();
  bindDownloads();
  bindReader();
  bindBatch();
  update();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        loadGithub();
      }
    });
    io.observe($('codigo'));
  } else {
    loadGithub();
  }
}

init();
