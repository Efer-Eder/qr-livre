import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TYPES } from '../site/js/payloads.js';

const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

test('página: a contagem de tipos bate com o código', () => {
  const total = TYPES.length;
  assert.match(html, new RegExp(`${total} tipos de conteúdo`));
  // O texto do topo cita 6 tipos pelo nome e "mais N tipos".
  assert.match(html, new RegExp(`evento e mais ${total - 6} tipos`));
  assert.match(html, new RegExp(`São ${total}: `));
});

test('página: sem travessão nem emoji nos textos', () => {
  assert.doesNotMatch(html, /[–—]/);
  assert.doesNotMatch(html, /[\u{1F300}-\u{1FAFF}☀-➿]/u);
});
