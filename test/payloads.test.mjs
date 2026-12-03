import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPE_BY_ID, buildPix, buildWifi, buildVcard, buildMecard, buildEvent, buildCrypto, buildSocial,
  crc16, parseEmv, phoneE164, pixKey, parseAmount, validCpf, validCnpj, describe,
} from '../site/js/payloads.js';

test('Pix: reproduz o exemplo do manual do BR Code', () => {
  const { payload } = buildPix({
    keyType: 'aleatoria', key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA',
  });
  assert.equal(payload,
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D');
});

test('Pix: valor, descrição, txid, acentos e limites', () => {
  const { payload } = buildPix({
    keyType: 'telefone', key: '(11) 98765-4321', name: 'José da Conceição Ferreira Júnior', city: 'São José dos Campos',
    amount: '1.234,50', message: 'Pedido nº 12', txid: 'PED-0001',
  });
  const p = parseEmv(payload);
  assert.equal(p.crcOk, true);
  assert.equal(p.key, '+5511987654321');
  assert.equal(p.amount, '1234.50');
  assert.equal(p.name, 'Jose da Conceicao Ferreir');
  assert.equal(p.city, 'Sao Jose dos Ca');
  assert.equal(p.txid, 'PED0001');
  assert.equal(p.message, 'Pedido n 12');
  assert.ok(payload.length < 512);
});

test('Pix: rejeita valor inválido e chave vazia', () => {
  assert.throws(() => buildPix({ key: '', name: 'A', city: 'B' }));
  assert.throws(() => buildPix({ key: 'a@b.com', keyType: 'email', name: 'A', city: 'B', amount: 'abc' }));
  assert.equal(parseAmount('R$ 10'), '10.00');
  assert.equal(parseAmount('0,5'), '0.50');
  assert.equal(parseAmount('-3'), null);
});

test('Pix: CRC adulterado é detectado', () => {
  const { payload } = buildPix({ keyType: 'email', key: 'Loja@Exemplo.com', name: 'Loja', city: 'Recife', amount: '9,90' });
  assert.equal(parseEmv(payload).key, 'loja@exemplo.com');
  const forged = payload.replace('9.90', '1.90');
  assert.equal(parseEmv(forged).crcOk, false);
  assert.equal(crc16('123456789'), '29B1');
});

test('CPF, CNPJ e telefone', () => {
  assert.equal(validCpf('529.982.247-25'), true);
  assert.equal(validCpf('111.111.111-11'), false);
  assert.equal(validCnpj('11.222.333/0001-81'), true);
  assert.equal(validCnpj('11.222.333/0001-82'), false);
  assert.equal(pixKey('cpf', '529.982.247-25').key, '52998224725');
  assert.equal(phoneE164('11 98765-4321'), '+5511987654321');
  assert.equal(phoneE164('+1 (415) 555-0100'), '+14155550100');
  assert.equal(phoneE164('55 11 98765 4321'), '+5511987654321');
});

test('Wi-Fi com caracteres especiais', () => {
  const BS = String.fromCharCode(92);
  assert.equal(
    buildWifi({ ssid: 'Casa;1', password: `a:b"c${BS}d`, security: 'WPA' }),
    `WIFI:T:WPA;S:Casa${BS};1;P:a${BS}:b${BS}"c${BS}${BS}d;;`,
  );
  assert.equal(buildWifi({ ssid: 'Livre', security: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Livre;H:true;;');
  assert.throws(() => buildWifi({ ssid: 'x', security: 'WPA', password: '' }));
});

test('vCard e MeCard', () => {
  const v = buildVcard({ firstName: 'Ana', lastName: 'Lima', org: 'Padaria, Café; e Cia', mobile: '11987654321', email: 'ana@x.com', note: 'linha 1\nlinha 2' });
  assert.match(v, /^BEGIN:VCARD\r\nVERSION:3.0\r\nN:Lima;Ana;;;\r\nFN:Ana Lima\r\n/);
  const BS = String.fromCharCode(92);
  assert.ok(v.includes(`ORG:Padaria${BS}, Café${BS}; e Cia`));
  assert.ok(v.includes('TEL;TYPE=CELL:+5511987654321'));
  assert.ok(v.includes(`NOTE:linha 1${BS}nlinha 2`));
  assert.equal(buildMecard({ firstName: 'Ana', lastName: 'Lima', mobile: '11987654321' }), 'MECARD:N:Lima,Ana;TEL:+5511987654321;;');
});

test('Evento com hora e dia inteiro', () => {
  const e = buildEvent({ title: 'Lançamento', startDate: '2026-12-20', startTime: '19:30', endDate: '2026-12-20', endTime: '22:00', location: 'Rua A, 10' });
  assert.equal(e, 'BEGIN:VEVENT\r\nSUMMARY:Lançamento\r\nDTSTART:20261220T193000\r\nDTEND:20261220T220000\r\nLOCATION:Rua A' + String.fromCharCode(92) + ', 10\r\nEND:VEVENT');
  const d = buildEvent({ title: 'Feriado', allDay: true, startDate: '2026-12-25' });
  assert.match(d, /DTSTART;VALUE=DATE:20261225/);
  assert.throws(() => buildEvent({ title: 'x', startDate: '2026-12-20', startTime: '10:00', endDate: '2026-12-19', endTime: '10:00' }));
});

test('Tipos simples', () => {
  assert.equal(TYPE_BY_ID.url.build({ url: 'efer.online', utm_source: 'panfleto' }), 'https://efer.online?utm_source=panfleto');
  assert.equal(TYPE_BY_ID.whatsapp.build({ phone: '(11) 98765-4321', text: 'Oi, tudo bem?' }), 'https://wa.me/5511987654321?text=Oi%2C%20tudo%20bem%3F');
  assert.equal(TYPE_BY_ID.tel.build({ phone: '1134567890' }), 'tel:+551134567890');
  assert.equal(TYPE_BY_ID.sms.build({ phone: '11987654321', text: 'Oi' }), 'SMSTO:+5511987654321:Oi');
  assert.equal(TYPE_BY_ID.email.build({ to: 'a@b.com', subject: 'Olá mundo' }), 'mailto:a@b.com?subject=Ol%C3%A1%20mundo');
  assert.equal(TYPE_BY_ID.geo.build({ mode: 'coords', lat: '-23,56', lng: '-46.65' }), 'geo:-23.56,-46.65');
  assert.equal(buildSocial({ network: 'instagram', user: '@efer' }), 'https://instagram.com/efer');
  assert.equal(buildCrypto({ coin: 'bitcoin', address: 'bc1qxyz', amount: '0,001', label: 'Loja' }), 'bitcoin:bc1qxyz?amount=0.001&label=Loja');
  assert.equal(describe('WIFI:T:WPA;S:x;P:y;;').kind, 'wifi');
  const ok = buildPix({ keyType: 'email', key: 'a@b.com', name: 'Fulano de Tal', city: 'Recife' }).payload;
  assert.equal(describe(ok).kind, 'pix');
  assert.equal(describe(ok.replace('Fulano de Tal', 'Golpista Tal')).kind, 'pix-bad');
  assert.equal(describe(ok.replace('Fulano de Tal', 'Fulano de Mal')).pix.crcOk, false);
});
