// Tipos de conteúdo do QR Livre. Cada tipo descreve os campos do formulário
// e monta o texto que vai dentro do QR. Tudo é estático: o QR nunca expira.

// ---------- utilidades ----------

export function digits(s) {
  return String(s || '').replace(/\D+/g, '');
}

export function stripAccents(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const trim = (s) => String(s ?? '').trim();

// Telefone em formato internacional. Número brasileiro sem DDI ganha +55.
export function phoneE164(raw) {
  const s = trim(raw);
  if (!s) return '';
  const d = digits(s);
  if (s.startsWith('+')) return '+' + d;
  if (d.startsWith('00')) return '+' + d.slice(2);
  if (d.length === 10 || d.length === 11) return '+55' + d;
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return '+' + d;
  return d ? '+' + d : '';
}

export function normalizeUrl(raw) {
  const s = trim(raw);
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return 'https://' + s;
}

// Escape do formato WIFI: e MECARD: (barra invertida antes de \ ; , : ").
function escMe(s) {
  return String(s ?? '').replace(/([\\;,:"])/g, '\\$1');
}

// Escape de valores de vCard e iCalendar.
function escV(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

function query(params) {
  const parts = Object.entries(params)
    .filter(([, v]) => trim(v) !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(trim(v))}`);
  return parts.length ? '?' + parts.join('&') : '';
}

// ---------- Pix (BR Code estático, padrão EMV do Banco Central) ----------

export function crc16(str) {
  let crc = 0xffff;
  for (const b of new TextEncoder().encode(str)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id, value) {
  const v = String(value);
  if (v.length > 99) throw new Error(`Campo ${id} do Pix passou de 99 caracteres.`);
  return id + String(v.length).padStart(2, '0') + v;
}

function pixText(s, max) {
  return stripAccents(s)
    .replace(/[^A-Za-z0-9 .,\-/@&()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function validCpf(cpf) {
  const d = digits(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(d[len])) return false;
  }
  return true;
}

export function validCnpj(cnpj) {
  const d = digits(cnpj);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * w[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** Normaliza a chave Pix conforme o tipo. Devolve { key, warning }. */
export function pixKey(kind, raw) {
  const s = trim(raw);
  if (!s) return { key: '', warning: '' };
  switch (kind) {
    case 'cpf': {
      const d = digits(s);
      if (d.length === 14) return { key: d, warning: validCnpj(d) ? '' : 'CNPJ com dígito verificador inválido.' };
      return { key: d, warning: validCpf(d) ? '' : 'CPF com dígito verificador inválido.' };
    }
    case 'telefone':
      return { key: phoneE164(s), warning: digits(s).length < 10 ? 'Telefone curto demais: use DDD + número.' : '' };
    case 'email':
      return { key: s.toLowerCase(), warning: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? '' : 'E-mail parece incompleto.' };
    default: {
      const k = s.toLowerCase();
      return {
        key: k,
        warning: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k) ? '' : 'Chave aleatória costuma ter 36 caracteres (8-4-4-4-12).',
      };
    }
  }
}

export function parseAmount(raw) {
  const s = trim(raw).replace(/^R\$\s*/i, '');
  if (!s) return '';
  // Aceita 1.234,56 / 1234,56 / 1234.56
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(norm);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n.toFixed(2);
}

export function buildPix({ keyType = 'aleatoria', key, name, city, amount, txid, message }) {
  const k = pixKey(keyType, key);
  if (!k.key) throw new Error('Informe a chave Pix.');
  const nm = pixText(name, 25);
  const ct = pixText(city, 15);
  if (!nm) throw new Error('Informe o nome de quem recebe.');
  if (!ct) throw new Error('Informe a cidade de quem recebe.');
  const value = parseAmount(amount);
  if (value === null) throw new Error('Valor inválido. Use, por exemplo, 25,90.');
  const id = stripAccents(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const maxMsg = 99 - 18 - (4 + k.key.length) - 4;
  const msg = pixText(message, Math.max(0, maxMsg));

  let mai = tlv('00', 'br.gov.bcb.pix') + tlv('01', k.key);
  if (msg) mai += tlv('02', msg);

  let p = tlv('00', '01') + tlv('26', mai) + tlv('52', '0000') + tlv('53', '986');
  if (value) p += tlv('54', value);
  p += tlv('58', 'BR') + tlv('59', nm) + tlv('60', ct) + tlv('62', tlv('05', id)) + '6304';
  return { payload: p + crc16(p), warning: k.warning };
}

/** Lê um BR Code (TLV). Devolve campos ou null se não for EMV. */
export function parseEmv(str) {
  const s = String(str || '');
  const read = (text) => {
    const out = {};
    let i = 0;
    while (i < text.length) {
      const id = text.slice(i, i + 2);
      const len = Number(text.slice(i + 2, i + 4));
      if (!/^\d{2}$/.test(id) || !Number.isInteger(len) || i + 4 + len > text.length) return null;
      out[id] = text.slice(i + 4, i + 4 + len);
      i += 4 + len;
    }
    return out;
  };
  if (!s.startsWith('000201')) return null;
  const top = read(s);
  if (!top || !top['63']) return null;
  const crcOk = crc16(s.slice(0, -4)) === s.slice(-4).toUpperCase();
  const info = { crcOk, raw: top };
  for (const id of Object.keys(top)) {
    const n = Number(id);
    if (n >= 26 && n <= 51) {
      const sub = read(top[id]);
      if (sub && String(sub['00']).toLowerCase() === 'br.gov.bcb.pix') {
        info.pix = true;
        info.key = sub['01'] || '';
        info.message = sub['02'] || '';
        info.url = sub['25'] || '';
      }
    }
  }
  info.amount = top['54'] || '';
  info.name = top['59'] || '';
  info.city = top['60'] || '';
  const add = top['62'] ? read(top['62']) : null;
  info.txid = add?.['05'] || '';
  return info;
}

// ---------- outros formatos ----------

export function buildWifi({ ssid, password, security = 'WPA', hidden }) {
  if (!trim(ssid)) throw new Error('Informe o nome da rede (SSID).');
  let s = `WIFI:T:${security === 'nopass' ? 'nopass' : security};S:${escMe(ssid)};`;
  if (security !== 'nopass') {
    if (!password) throw new Error('Informe a senha da rede ou escolha "Sem senha".');
    s += `P:${escMe(password)};`;
  }
  if (hidden) s += 'H:true;';
  return s + ';';
}

export function buildVcard(f) {
  const first = trim(f.firstName);
  const last = trim(f.lastName);
  if (!first && !last && !trim(f.org)) throw new Error('Informe ao menos o nome ou a empresa.');
  const L = ['BEGIN:VCARD', 'VERSION:3.0'];
  L.push(`N:${escV(last)};${escV(first)};;;`);
  L.push(`FN:${escV([first, last].filter(Boolean).join(' ') || f.org)}`);
  if (trim(f.org)) L.push(`ORG:${escV(f.org)}`);
  if (trim(f.title)) L.push(`TITLE:${escV(f.title)}`);
  if (trim(f.mobile)) L.push(`TEL;TYPE=CELL:${phoneE164(f.mobile)}`);
  if (trim(f.phone)) L.push(`TEL;TYPE=WORK,VOICE:${phoneE164(f.phone)}`);
  if (trim(f.email)) L.push(`EMAIL;TYPE=INTERNET:${trim(f.email)}`);
  if (trim(f.website)) L.push(`URL:${normalizeUrl(f.website)}`);
  if ([f.street, f.city, f.state, f.zip, f.country].some((v) => trim(v))) {
    L.push(`ADR;TYPE=WORK:;;${escV(f.street)};${escV(f.city)};${escV(f.state)};${escV(f.zip)};${escV(f.country)}`);
  }
  if (trim(f.note)) L.push(`NOTE:${escV(f.note)}`);
  L.push('END:VCARD');
  return L.join('\r\n');
}

export function buildMecard(f) {
  const first = trim(f.firstName);
  const last = trim(f.lastName);
  if (!first && !last) throw new Error('Informe o nome.');
  let s = `MECARD:N:${escMe(last)}${last && first ? ',' : ''}${escMe(first)};`;
  if (trim(f.mobile)) s += `TEL:${phoneE164(f.mobile)};`;
  if (trim(f.email)) s += `EMAIL:${escMe(trim(f.email))};`;
  if (trim(f.website)) s += `URL:${escMe(normalizeUrl(f.website))};`;
  if (trim(f.org)) s += `ORG:${escMe(f.org)};`;
  const adr = [f.street, f.city, f.state, f.zip, f.country].map(trim).filter(Boolean).join(', ');
  if (adr) s += `ADR:${escMe(adr)};`;
  if (trim(f.note)) s += `NOTE:${escMe(f.note)};`;
  return s + ';';
}

function icsDate(date, time) {
  const d = digits(date);
  if (d.length !== 8) return null;
  if (!time) return { value: d, allDay: true };
  const t = digits(time).padEnd(4, '0').slice(0, 4);
  return { value: `${d}T${t}00`, allDay: false };
}

export function buildEvent(f) {
  if (!trim(f.title)) throw new Error('Dê um nome ao evento.');
  const start = icsDate(f.startDate, f.allDay ? '' : f.startTime);
  if (!start) throw new Error('Informe a data de início.');
  let end = icsDate(f.endDate || f.startDate, f.allDay ? '' : f.endTime || '');
  const L = ['BEGIN:VEVENT', `SUMMARY:${escV(f.title)}`];
  if (start.allDay) {
    L.push(`DTSTART;VALUE=DATE:${start.value}`);
    if (end && end.value !== start.value) L.push(`DTEND;VALUE=DATE:${end.value}`);
  } else {
    L.push(`DTSTART:${start.value}`);
    if (end && !end.allDay) {
      if (end.value < start.value) throw new Error('O fim do evento está antes do início.');
      L.push(`DTEND:${end.value}`);
    }
  }
  if (trim(f.location)) L.push(`LOCATION:${escV(f.location)}`);
  if (trim(f.description)) L.push(`DESCRIPTION:${escV(f.description)}`);
  if (trim(f.url)) L.push(`URL:${normalizeUrl(f.url)}`);
  L.push('END:VEVENT');
  return L.join('\r\n');
}

const SOCIAL = {
  instagram: (u) => `https://instagram.com/${u}`,
  tiktok: (u) => `https://www.tiktok.com/@${u}`,
  youtube: (u) => `https://www.youtube.com/@${u}`,
  x: (u) => `https://x.com/${u}`,
  linkedin: (u) => `https://www.linkedin.com/in/${u}`,
  facebook: (u) => `https://www.facebook.com/${u}`,
  threads: (u) => `https://www.threads.net/@${u}`,
  github: (u) => `https://github.com/${u}`,
  telegram: (u) => `https://t.me/${u}`,
  twitch: (u) => `https://www.twitch.tv/${u}`,
  pinterest: (u) => `https://www.pinterest.com/${u}`,
  bluesky: (u) => `https://bsky.app/profile/${u.includes('.') ? u : u + '.bsky.social'}`,
};

export function buildSocial({ network, user }) {
  const raw = trim(user);
  if (!raw) throw new Error('Informe o usuário ou cole o link do perfil.');
  if (/^https?:\/\//i.test(raw)) return raw;
  const u = raw.replace(/^@/, '').replace(/\s+/g, '');
  const fn = SOCIAL[network];
  if (!fn) throw new Error('Rede desconhecida.');
  return fn(u);
}

const CRYPTO = {
  bitcoin: { scheme: 'bitcoin', amountParam: 'amount' },
  litecoin: { scheme: 'litecoin', amountParam: 'amount' },
  dogecoin: { scheme: 'dogecoin', amountParam: 'amount' },
  bitcoincash: { scheme: 'bitcoincash', amountParam: 'amount' },
  ethereum: { scheme: 'ethereum', amountParam: '' },
  solana: { scheme: 'solana', amountParam: 'amount' },
};

export function buildCrypto({ coin = 'bitcoin', address, amount, label, message }) {
  const a = trim(address).replace(/^[a-z]+:/i, '');
  if (!a) throw new Error('Informe o endereço da carteira.');
  const c = CRYPTO[coin];
  const params = {};
  if (c.amountParam && trim(amount)) {
    const n = Number(trim(amount).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) throw new Error('Quantidade inválida.');
    params[c.amountParam] = String(n);
  }
  if (coin !== 'ethereum') {
    params.label = label;
    params.message = message;
  }
  return `${c.scheme}:${a}${query(params)}`;
}

// ---------- catálogo de tipos ----------

const f = (name, label, extra = {}) => ({ name, label, type: 'text', ...extra });

export const TYPES = [
  {
    id: 'url',
    label: 'Link',
    icon: 'link',
    hint: 'Site, cardápio, formulário, vídeo, Drive, qualquer endereço.',
    fields: [
      f('url', 'Endereço', { placeholder: 'efer.online', required: true, inputmode: 'url', autocomplete: 'url' }),
      f('utm_source', 'utm_source', { group: 'Rastreamento opcional (UTM)', placeholder: 'panfleto' }),
      f('utm_medium', 'utm_medium', { group: 'Rastreamento opcional (UTM)', placeholder: 'qr' }),
      f('utm_campaign', 'utm_campaign', { group: 'Rastreamento opcional (UTM)', placeholder: 'dezembro' }),
    ],
    build(v) {
      const url = normalizeUrl(v.url);
      if (!url) throw new Error('Informe o endereço.');
      const utm = { utm_source: v.utm_source, utm_medium: v.utm_medium, utm_campaign: v.utm_campaign };
      const q = query(utm);
      if (!q) return url;
      return url + (url.includes('?') ? '&' + q.slice(1) : q);
    },
  },
  {
    id: 'pix',
    label: 'Pix',
    icon: 'pix',
    hint: 'QR Pix estático (BR Code) com valor opcional. Serve em qualquer banco.',
    fields: [
      f('keyType', 'Tipo de chave', {
        type: 'select',
        options: [
          ['aleatoria', 'Chave aleatória'],
          ['cpf', 'CPF ou CNPJ'],
          ['telefone', 'Celular'],
          ['email', 'E-mail'],
        ],
      }),
      f('key', 'Chave Pix', { required: true, placeholder: '123e4567-e12b-12d1-a456-426655440000', autocomplete: 'off' }),
      f('name', 'Nome de quem recebe', { required: true, maxlength: 25, placeholder: 'Maria Souza' }),
      f('city', 'Cidade', { required: true, maxlength: 15, placeholder: 'Sao Paulo' }),
      f('amount', 'Valor (opcional)', { placeholder: '25,90', inputmode: 'decimal' }),
      f('message', 'Descrição (opcional)', { placeholder: 'Pedido 123' }),
      f('txid', 'Identificador (opcional)', { placeholder: 'PEDIDO123', maxlength: 25, help: 'Só letras e números, até 25. Vazio vira ***.' }),
    ],
    build(v) {
      return buildPix(v);
    },
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    icon: 'whatsapp',
    hint: 'Abre a conversa com a mensagem já escrita.',
    fields: [
      f('phone', 'Número com DDD', { required: true, placeholder: '(11) 98765-4321', inputmode: 'tel', autocomplete: 'tel' }),
      f('text', 'Mensagem (opcional)', { type: 'textarea', placeholder: 'Oi! Vi seu QR code.' }),
    ],
    build(v) {
      const p = digits(phoneE164(v.phone));
      if (p.length < 10) throw new Error('Informe o número com DDD.');
      return `https://wa.me/${p}${query({ text: v.text })}`;
    },
  },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: 'wifi',
    hint: 'Conecta na rede sem digitar a senha.',
    fields: [
      f('ssid', 'Nome da rede (SSID)', { required: true, placeholder: 'MinhaCasa', autocomplete: 'off' }),
      f('security', 'Segurança', {
        type: 'select',
        options: [
          ['WPA', 'WPA, WPA2 ou WPA3'],
          ['WEP', 'WEP (antiga)'],
          ['nopass', 'Sem senha'],
        ],
      }),
      f('password', 'Senha', { type: 'password', autocomplete: 'off', showIf: (v) => v.security !== 'nopass' }),
      f('hidden', 'Rede oculta', { type: 'checkbox' }),
    ],
    build: buildWifi,
  },
  {
    id: 'vcard',
    label: 'Contato',
    icon: 'contact',
    hint: 'Cartão de visita: salva nome, telefone, e-mail e endereço na agenda.',
    fields: [
      f('format', 'Formato', {
        type: 'select',
        options: [
          ['vcard', 'vCard 3.0 (completo)'],
          ['mecard', 'MeCard (QR menor)'],
        ],
      }),
      f('firstName', 'Nome', { autocomplete: 'given-name', half: true }),
      f('lastName', 'Sobrenome', { autocomplete: 'family-name', half: true }),
      f('mobile', 'Celular', { inputmode: 'tel', half: true }),
      f('phone', 'Telefone fixo', { inputmode: 'tel', half: true, showIf: (v) => v.format !== 'mecard' }),
      f('email', 'E-mail', { inputmode: 'email' }),
      f('website', 'Site', { inputmode: 'url' }),
      f('org', 'Empresa', { half: true }),
      f('title', 'Cargo', { half: true, showIf: (v) => v.format !== 'mecard' }),
      f('street', 'Endereço', { group: 'Endereço (opcional)' }),
      f('city', 'Cidade', { group: 'Endereço (opcional)', half: true }),
      f('state', 'Estado', { group: 'Endereço (opcional)', half: true }),
      f('zip', 'CEP', { group: 'Endereço (opcional)', half: true }),
      f('country', 'País', { group: 'Endereço (opcional)', half: true }),
      f('note', 'Observação', { type: 'textarea' }),
    ],
    build(v) {
      return v.format === 'mecard' ? buildMecard(v) : buildVcard(v);
    },
  },
  {
    id: 'tel',
    label: 'Telefone',
    icon: 'phone',
    hint: 'Liga para o número com um toque.',
    fields: [f('phone', 'Número', { required: true, placeholder: '(11) 3456-7890', inputmode: 'tel' })],
    build(v) {
      const p = phoneE164(v.phone);
      if (!p) throw new Error('Informe o número.');
      return `tel:${p}`;
    },
  },
  {
    id: 'sms',
    label: 'SMS',
    icon: 'sms',
    hint: 'Abre o SMS com número e texto prontos.',
    fields: [
      f('phone', 'Número', { required: true, inputmode: 'tel', placeholder: '(11) 98765-4321' }),
      f('text', 'Mensagem', { type: 'textarea' }),
    ],
    build(v) {
      const p = phoneE164(v.phone);
      if (!p) throw new Error('Informe o número.');
      return `SMSTO:${p}:${trim(v.text)}`;
    },
  },
  {
    id: 'email',
    label: 'E-mail',
    icon: 'mail',
    hint: 'Abre o e-mail com destinatário, assunto e texto.',
    fields: [
      f('to', 'Para', { required: true, inputmode: 'email', placeholder: 'contato@exemplo.com' }),
      f('subject', 'Assunto'),
      f('body', 'Mensagem', { type: 'textarea' }),
      f('cc', 'Cópia (CC)', { group: 'Mais opções', inputmode: 'email' }),
    ],
    build(v) {
      if (!trim(v.to)) throw new Error('Informe o destinatário.');
      return `mailto:${trim(v.to)}${query({ cc: v.cc, subject: v.subject, body: v.body })}`;
    },
  },
  {
    id: 'text',
    label: 'Texto',
    icon: 'text',
    hint: 'Qualquer texto. Aparece na tela de quem ler.',
    fields: [f('text', 'Texto', { type: 'textarea', required: true, rows: 5 })],
    build(v) {
      if (!v.text) throw new Error('Escreva o texto.');
      return v.text;
    },
  },
  {
    id: 'geo',
    label: 'Localização',
    icon: 'pin',
    hint: 'Abre o mapa no ponto certo.',
    fields: [
      f('mode', 'Como informar', {
        type: 'select',
        options: [
          ['address', 'Endereço (abre no Google Maps)'],
          ['coords', 'Coordenadas (geo:, qualquer app de mapa)'],
        ],
      }),
      f('address', 'Endereço', { placeholder: 'Av. Paulista, 1578, São Paulo', showIf: (v) => v.mode !== 'coords' }),
      f('lat', 'Latitude', { placeholder: '-23.5614', inputmode: 'decimal', half: true, showIf: (v) => v.mode === 'coords' }),
      f('lng', 'Longitude', { placeholder: '-46.6559', inputmode: 'decimal', half: true, showIf: (v) => v.mode === 'coords' }),
    ],
    build(v) {
      if (v.mode === 'coords') {
        const lat = Number(String(v.lat).replace(',', '.'));
        const lng = Number(String(v.lng).replace(',', '.'));
        if (!Number.isFinite(lat) || Math.abs(lat) > 90 || trim(v.lat) === '') throw new Error('Latitude inválida (de -90 a 90).');
        if (!Number.isFinite(lng) || Math.abs(lng) > 180 || trim(v.lng) === '') throw new Error('Longitude inválida (de -180 a 180).');
        return `geo:${lat},${lng}`;
      }
      if (!trim(v.address)) throw new Error('Informe o endereço.');
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trim(v.address))}`;
    },
  },
  {
    id: 'event',
    label: 'Evento',
    icon: 'calendar',
    hint: 'Adiciona o compromisso na agenda de quem ler.',
    fields: [
      f('title', 'Nome do evento', { required: true }),
      f('allDay', 'Dia inteiro', { type: 'checkbox' }),
      f('startDate', 'Começa em', { type: 'date', required: true, half: true }),
      f('startTime', 'Hora', { type: 'time', half: true, showIf: (v) => !v.allDay }),
      f('endDate', 'Termina em', { type: 'date', half: true }),
      f('endTime', 'Hora', { type: 'time', half: true, showIf: (v) => !v.allDay }),
      f('location', 'Local'),
      f('description', 'Descrição', { type: 'textarea' }),
    ],
    build: buildEvent,
  },
  {
    id: 'social',
    label: 'Rede social',
    icon: 'at',
    hint: 'Leva direto para o seu perfil.',
    fields: [
      f('network', 'Rede', {
        type: 'select',
        options: [
          ['instagram', 'Instagram'],
          ['tiktok', 'TikTok'],
          ['youtube', 'YouTube'],
          ['linkedin', 'LinkedIn'],
          ['x', 'X'],
          ['facebook', 'Facebook'],
          ['threads', 'Threads'],
          ['bluesky', 'Bluesky'],
          ['telegram', 'Telegram'],
          ['github', 'GitHub'],
          ['twitch', 'Twitch'],
          ['pinterest', 'Pinterest'],
        ],
      }),
      f('user', 'Usuário ou link do perfil', { required: true, placeholder: '@seuperfil' }),
    ],
    build: buildSocial,
  },
  {
    id: 'review',
    label: 'Avaliação',
    icon: 'star',
    hint: 'Pede uma avaliação do seu negócio no Google.',
    fields: [
      f('placeId', 'Place ID do Google', {
        required: true,
        placeholder: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
        help: 'Ache o Place ID na ferramenta "Place ID Finder" do Google Maps Platform, ou cole o link de avaliação que o Google Perfil da Empresa oferece.',
      }),
    ],
    build(v) {
      const s = trim(v.placeId);
      if (!s) throw new Error('Informe o Place ID ou o link de avaliação.');
      if (/^https?:\/\//i.test(s)) return s;
      return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(s)}`;
    },
  },
  {
    id: 'crypto',
    label: 'Cripto',
    icon: 'coin',
    hint: 'Endereço de carteira para receber, com valor opcional.',
    fields: [
      f('coin', 'Moeda', {
        type: 'select',
        options: [
          ['bitcoin', 'Bitcoin (BTC)'],
          ['ethereum', 'Ethereum (ETH)'],
          ['solana', 'Solana (SOL)'],
          ['litecoin', 'Litecoin (LTC)'],
          ['dogecoin', 'Dogecoin (DOGE)'],
          ['bitcoincash', 'Bitcoin Cash (BCH)'],
        ],
      }),
      f('address', 'Endereço da carteira', { required: true, autocomplete: 'off' }),
      f('amount', 'Quantidade (opcional)', { inputmode: 'decimal', half: true, showIf: (v) => v.coin !== 'ethereum' }),
      f('label', 'Rótulo (opcional)', { half: true, showIf: (v) => v.coin !== 'ethereum' }),
    ],
    build: buildCrypto,
  },
];

export const TYPE_BY_ID = Object.fromEntries(TYPES.map((t) => [t.id, t]));

/** Descreve o conteúdo lido de um QR (para o leitor). */
export function describe(text) {
  const s = String(text || '');
  const pix = parseEmv(s);
  if (pix?.pix) return { kind: 'pix', label: 'Pix', pix };
  if (/^000201/.test(s) && /br\.gov\.bcb\.pix/i.test(s)) return { kind: 'pix-bad', label: 'Pix inválido' };
  if (/^https?:\/\//i.test(s)) return { kind: 'url', label: 'Link' };
  if (/^WIFI:/i.test(s)) return { kind: 'wifi', label: 'Wi-Fi' };
  if (/^BEGIN:VCARD/i.test(s) || /^MECARD:/i.test(s)) return { kind: 'contact', label: 'Contato' };
  if (/^BEGIN:VEVENT/i.test(s) || /^BEGIN:VCALENDAR/i.test(s)) return { kind: 'event', label: 'Evento' };
  if (/^mailto:/i.test(s) || /^MATMSG:/i.test(s)) return { kind: 'email', label: 'E-mail' };
  if (/^tel:/i.test(s)) return { kind: 'tel', label: 'Telefone' };
  if (/^(smsto|sms):/i.test(s)) return { kind: 'sms', label: 'SMS' };
  if (/^geo:/i.test(s)) return { kind: 'geo', label: 'Localização' };
  if (/^(bitcoin|ethereum|litecoin|dogecoin|bitcoincash|solana):/i.test(s)) return { kind: 'crypto', label: 'Cripto' };
  return { kind: 'text', label: 'Texto' };
}
